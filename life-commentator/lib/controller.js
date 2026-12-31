// 主页流程控制器：与页面、平台解耦的状态机。
// 流程：拍照 → 识别画面 → 流式解说 + 逐词字幕 → （点头收藏名场面 / 摇头换风格 / 继续直播）。
// 平台能力（相机、模型、TTS、ASR、定位、导航、存储）全部通过 deps 注入，便于在 Node 中用假实现跑全流程。
import { matchCommand, styleFromCommand, isStyleCommand, COMMAND_EXAMPLES } from './commands.js';
import { STYLES, STYLE_ORDER, DEFAULT_STYLE, getStyle, nextStyle } from './styles.js';
import { loadHighlights, saveHighlights, addHighlight, countHighlights } from './highlights.js';
import { sleep } from './timers.js';

export const PHASES = { IDLE: 'idle', LISTENING: 'listening', CAPTURING: 'capturing', IDENTIFYING: 'identifying', NARRATING: 'narrating', SAVED: 'saved', ERROR: 'error' };
export const BUSY = [PHASES.LISTENING, PHASES.CAPTURING, PHASES.IDENTIFYING, PHASES.NARRATING];
// 这些阶段下语音唤醒会先听指令
export const VOICE_READY = [PHASES.IDLE, PHASES.SAVED, PHASES.ERROR];
export const LISTEN_TIMEOUT_MS = 4000;
export const GESTURE_DEBOUNCE_MS = 1000;
export const MIN_GESTURE_CONFIDENCE = 0.5;
export const MAX_LIVE_ROUNDS = 8;
export const LIVE_GAP_MS = 2500;
const NO_ACTIONS = [];

// 每个阶段可用动作；focus 索引指向这里（最多渲染 3 个）
export const ACTIONS = {
  [PHASES.IDLE]: [
    { id: 'start', label: '解说眼前' },
    { id: 'switchStyle', label: '换风格' },
    { id: 'highlights', label: '名场面' },
  ],
  [PHASES.SAVED]: [
    { id: 'again', label: '再来一段' },
    { id: 'live', label: '继续直播' },
    { id: 'switchStyle', label: '换风格' },
  ],
  [PHASES.ERROR]: [
    { id: 'retry', label: '重试' },
    { id: 'highlights', label: '名场面' },
  ],
};

export function initialView() {
  return {
    phase: PHASES.IDLE,
    busy: false,
    styleId: DEFAULT_STYLE,
    styleLabel: STYLES[DEFAULT_STYLE].label,
    styleTag: STYLES[DEFAULT_STYLE].tag,
    title: '',
    sceneText: '',
    sentence: '',
    cueStart: 0,
    cueLen: 0,
    focus: -1,
    actions: NO_ACTIONS,
    actionCount: 0,
    round: 0,
    live: false,
    maxRounds: MAX_LIVE_ROUNDS,
    savedToHighlights: false,
    countTotal: 0,
    errorText: '',
    errorCode: '',
    hint: '',
    heard: '',
    examples: COMMAND_EXAMPLES.join(' · '),
  };
}

function createToken() {
  return { cancelled: false, cancel() { this.cancelled = true; } };
}

const actionsFor = (phase) => ACTIONS[phase] || NO_ACTIONS;

/**
 * @param {object} deps
 * @param {(patch: object) => void} deps.setData 视图输出
 * @param {() => Promise<{dataUrl: string}>} deps.capture 拍照并编码
 * @param {(system: string) => Promise<object>} deps.openModel 打开模型会话
 * @param {(session: object, dataUrl: string) => Promise<object>} deps.identify 识别画面
 * @param {(session: object, input: string) => AsyncIterable<string>} deps.stream 流式生成解说
 * @param {(text: string) => string} deps.clean 清理模型输出
 * @param {string} deps.sceneSystem 识别用系统提示词
 * @param {(styleId: string) => string} deps.commentarySystem 解说用系统提示词
 * @param {(scene: object, opts: object) => string} deps.commentaryInput 解说用用户输入
 * @param {(hooks: object) => object} deps.speaker 创建播报器 { push, endInput, start, stop }
 * @param {() => Promise<{lat: number, lng: number}>} deps.location 取当前位置
 * @param {(opts: object) => Promise<string|null>} deps.listen 听一句指令
 * @param {() => boolean} deps.asrAvailable
 * @param {{highlights: () => Promise, highlight: (id: string) => Promise}} deps.navigate
 * @param {Storage} deps.storage 名场面存储
 * @param {() => number} [deps.now]
 * @param {number} [deps.liveGapMs] 直播回合间隔（测试用）
 */
export function createController(deps) {
  const d = deps;
  const now = deps.now || Date.now;
  const liveGapMs = Number.isFinite(deps.liveGapMs) ? deps.liveGapMs : LIVE_GAP_MS;
  const state = initialView();
  let lastScene = null; // { subject, action, mood, details, lat, lng }
  let token = null;
  let speaker = null;
  let spoken = ''; // 本「场」累计的解说文本（直播多回合累加）
  let live = false;
  let round = 0;
  let saved = false;
  let exaggerate = false;
  let sceneSession = null;
  let narrateSession = null;
  let narrateStyle = null;
  let lastGestureAt = 0;

  function set(patch) {
    Object.assign(state, patch);
    d.setData(patch);
  }

  function applyPhase(phase) {
    const actions = actionsFor(phase);
    set({ phase, busy: BUSY.indexOf(phase) >= 0, actions, actionCount: actions.length, focus: -1 });
  }

  function setStyle(styleId) {
    const id = STYLES[styleId] ? styleId : DEFAULT_STYLE;
    set({ styleId: id, styleLabel: getStyle(id).label, styleTag: getStyle(id).tag });
    return id;
  }

  function actionByFocus() {
    const list = actionsFor(state.phase);
    const i = state.focus;
    return i >= 0 && i < list.length ? list[i] : null;
  }

  function go(target) {
    const nav = d.navigate && d.navigate[target];
    if (!nav) return;
    nav().catch((error) => console.warn('[lc] nav failed', target, error));
  }

  // ───────── 生命周期 ─────────

  function load() {
    applyPhase(PHASES.IDLE);
    refreshCounts();
  }

  function show() {
    refreshCounts();
  }

  function hide() {
    cancelCurrent();
  }

  // ───────── 输入 ─────────

  function activate(action) {
    if (!action) return;
    switch (action.id) {
      case 'start':
      case 'retry':
        start(state.styleId);
        break;
      case 'switchStyle':
        switchStyle();
        break;
      case 'highlights':
        go('highlights');
        break;
      case 'again':
        again();
        break;
      case 'live':
        startLive();
        break;
      default:
        break;
    }
  }

  function tapAction(event) {
    const ds = event && event.currentTarget && event.currentTarget.dataset;
    const id = ds ? ds.id : null;
    const action = actionsFor(state.phase).find((a) => a.id === id);
    if (action) activate(action);
  }

  // 眼镜按键；返回 true 表示已处理（页面据此 preventDefault）
  function keyUp(event) {
    const code = event && event.code;
    const list = actionsFor(state.phase);
    if (code === 'Enter' || code === 'GlobalHook') {
      if (state.focus < 0) {
        if (list.length) set({ focus: 0 });
        else if (state.phase === PHASES.IDLE) start(state.styleId);
      } else {
        activate(actionByFocus());
      }
      return true;
    }
    if (code === 'ArrowDown' || code === 'ArrowUp') {
      if (list.length) {
        const n = list.length;
        const cur = state.focus;
        const next = cur < 0 ? 0 : (code === 'ArrowDown' ? (cur + 1) % n : (cur - 1 + n) % n);
        set({ focus: next });
      }
      return true;
    }
    if (code === 'Backspace') {
      if (live && state.busy) {
        // 直播中按返回 = 结束直播，保留这一场
        stopLive();
        return true;
      }
      if (state.busy || state.phase === PHASES.SAVED || state.phase === PHASES.ERROR) {
        resetToIdle();
        return true;
      }
      if (state.focus >= 0) {
        set({ focus: -1 });
        return true;
      }
      return false;
    }
    return false;
  }

  // 头部手势：空闲点头 = 开始解说；解说完毕点头 = 收藏名场面，摇头 = 换风格。返回 true 表示已处理
  function headGesture(event) {
    const gesture = event && event.gesture;
    if (gesture !== 'nod' && gesture !== 'shake') return false;
    if (typeof event.confidence === 'number' && event.confidence < MIN_GESTURE_CONFIDENCE) return false;
    const t = now();
    if (t - lastGestureAt < GESTURE_DEBOUNCE_MS) return false;
    if (state.phase === PHASES.IDLE) {
      if (gesture !== 'nod') return false;
      lastGestureAt = t;
      start(state.styleId);
      return true;
    }
    if (state.phase === PHASES.SAVED) {
      lastGestureAt = t;
      if (gesture === 'nod') saveHighlight();
      else switchStyle();
      return true;
    }
    return false;
  }

  // 语音唤醒；返回 false 表示当前阶段不响应
  function voiceWakeup() {
    if (VOICE_READY.indexOf(state.phase) < 0) return false;
    handleVoiceCommand();
    return true;
  }

  async function handleVoiceCommand() {
    if (!d.asrAvailable()) {
      start(state.styleId);
      return;
    }
    applyPhase(PHASES.LISTENING);
    set({ heard: '' });
    const text = await d.listen({ timeoutMs: LISTEN_TIMEOUT_MS });
    if (state.phase !== PHASES.LISTENING) return; // 已被返回键取消
    const command = matchCommand(text);
    set({ heard: command.text });
    // 先离开「在听」（busy）阶段再分发
    applyPhase(lastScene ? PHASES.SAVED : PHASES.IDLE);
    runCommand(command);
  }

  function runCommand(command) {
    const style = styleFromCommand(command.id);
    switch (command.id) {
      case 'highlights':
        go('highlights');
        break;
      case 'live':
        if (lastScene) startLive();
        else start(state.styleId);
        break;
      case 'again':
        if (lastScene) again();
        else start(state.styleId);
        break;
      case 'exaggerate':
        exaggerate = true;
        if (lastScene) again();
        else start(state.styleId);
        break;
      case 'start':
      default:
        if (style) {
          setStyle(style);
          if (lastScene) renarrate({ restyle: true });
          else start(style);
        } else {
          start(state.styleId);
        }
        break;
    }
  }

  // ───────── 核心流程 ─────────

  async function start(styleId) {
    if (state.busy) return;
    cancelCurrent();
    const t = createToken();
    token = t;
    const id = setStyle(styleId);
    saved = false;
    set({ title: '', sceneText: '', sentence: '', cueStart: 0, cueLen: 0, errorText: '', errorCode: '', hint: '', round: 0, live: false, savedToHighlights: false });
    applyPhase(PHASES.CAPTURING);
    try {
      const scene = await captureScene(t);
      if (t.cancelled) return;
      lastScene = scene;
      set({ title: scene.subject, sceneText: [scene.action, scene.mood].filter(Boolean).join(' · ') });
      spoken = '';
      await narrate(scene, id, { continuation: false }, t);
      if (t.cancelled) return;
      round = 1;
      finishTake();
    } catch (error) {
      if (t.cancelled) return;
      showError(error);
    }
  }

  // 拍照 + 定位 + 识别；取消时返回 null
  async function captureScene(t) {
    const photo = await d.capture();
    if (t.cancelled) return null;
    const geo = await d.location();
    if (t.cancelled) return null;
    applyPhase(PHASES.IDENTIFYING);
    if (!sceneSession) sceneSession = await d.openModel(d.sceneSystem);
    const result = await d.identify(sceneSession, photo.dataUrl);
    if (t.cancelled) return null;
    if (result.uncertain) {
      throw Object.assign(new Error('没看清眼前的东西，靠近一点或换个角度再试'), { code: 'UNCERTAIN' });
    }
    return { ...result, lat: geo.lat, lng: geo.lng };
  }

  async function narrate(scene, styleId, options, t) {
    applyPhase(PHASES.NARRATING);
    if (!narrateSession || narrateStyle !== styleId) {
      narrateSession = await d.openModel(d.commentarySystem(styleId));
      narrateStyle = styleId;
    }
    const sp = d.speaker({
      voice: getStyle(styleId).voice,
      onSentenceStart: (sentence) => {
        if (t.cancelled) return;
        set({ sentence, cueStart: 0, cueLen: 0 });
      },
      onCue: (sentence, start, length) => {
        if (t.cancelled) return;
        set({ sentence, cueStart: start, cueLen: length });
      },
      onSentenceEnd: (sentence) => {
        if (t.cancelled) return;
        spoken = spoken ? `${spoken}${sentence}` : sentence;
      },
    });
    speaker = sp;
    const done = sp.start();
    const input = d.commentaryInput(scene, { exaggerate, ...options });
    let raw = '';
    let fed = 0;
    let finished = false;
    try {
      for await (const chunk of d.stream(narrateSession, input)) {
        if (t.cancelled) break;
        raw += chunk;
        const cleaned = d.clean(raw);
        if (cleaned.length > fed) {
          sp.push(cleaned.slice(fed));
          fed = cleaned.length;
        }
      }
      if (t.cancelled) return;
      sp.endInput();
      await done;
      finished = true;
      if (!t.cancelled) speaker = null;
    } finally {
      if (!finished) sp.stop();
    }
    exaggerate = false; // 「更夸张」只作用于下一段
  }

  function finishTake() {
    live = false;
    applyPhase(PHASES.SAVED);
    set({ round, live: false, hint: saved ? '已存入名场面 · 点头再收藏一场？' : '点头收藏名场面 · 摇头换风格' });
  }

  // 再来一段：同一画面、同一风格，换角度（可叠加「更夸张」）
  async function again() {
    if (state.busy || !lastScene) return;
    cancelCurrent();
    const t = createToken();
    token = t;
    spoken = '';
    saved = false;
    set({ sentence: '', cueStart: 0, cueLen: 0, errorText: '', errorCode: '', savedToHighlights: false });
    try {
      await narrate(lastScene, state.styleId, { continuation: false, restyle: false }, t);
      if (t.cancelled) return;
      round = 1;
      finishTake();
    } catch (error) {
      if (t.cancelled) return;
      showError(error);
    }
  }

  // 换风格：循环到下一种；有画面就重新解说，否则只切换空闲态显示
  async function switchStyle() {
    if (state.busy) return;
    const id = setStyle(nextStyle(state.styleId));
    if (!lastScene) return;
    cancelCurrent();
    const t = createToken();
    token = t;
    spoken = '';
    saved = false;
    set({ sentence: '', cueStart: 0, cueLen: 0, errorText: '', errorCode: '', savedToHighlights: false });
    try {
      await narrate(lastScene, id, { continuation: false, restyle: true }, t);
      if (t.cancelled) return;
      round = 1;
      finishTake();
    } catch (error) {
      if (t.cancelled) return;
      showError(error);
    }
  }

  async function renarrate(options) {
    if (state.busy || !lastScene) return;
    cancelCurrent();
    const t = createToken();
    token = t;
    spoken = '';
    saved = false;
    set({ sentence: '', cueStart: 0, cueLen: 0, errorText: '', errorCode: '', savedToHighlights: false });
    try {
      await narrate(lastScene, state.styleId, { continuation: false, ...options }, t);
      if (t.cancelled) return;
      round = 1;
      finishTake();
    } catch (error) {
      if (t.cancelled) return;
      showError(error);
    }
  }

  // 继续直播：每回合重新拍照识别，承接上一段继续解说；返回键结束并保留这一场
  async function startLive() {
    if (state.busy || !lastScene) return;
    cancelCurrent();
    const t = createToken();
    token = t;
    live = true;
    saved = false;
    set({ errorText: '', errorCode: '', hint: '', savedToHighlights: false, live: true });
    try {
      for (let r = round + 1; r <= MAX_LIVE_ROUNDS; r += 1) {
        applyPhase(PHASES.CAPTURING);
        const scene = await captureScene(t);
        if (t.cancelled) return;
        lastScene = scene;
        set({ title: scene.subject, sceneText: [scene.action, scene.mood].filter(Boolean).join(' · '), round: r });
        applyPhase(PHASES.NARRATING);
        await narrate(scene, state.styleId, { continuation: true }, t);
        if (t.cancelled) return;
        round = r;
        if (r === MAX_LIVE_ROUNDS) break;
        // 回合之间的停顿；期间返回键可结束
        await sleep(liveGapMs);
        if (t.cancelled) return;
        if (!live) return; // stopLive() 已结束
      }
      finishTake();
      set({ hint: `直播 ${round} 回合结束 · 点头收藏` });
    } catch (error) {
      if (t.cancelled) return;
      live = false;
      if (round >= 1 && spoken) {
        // 已经有内容：保留这一场，不丢
        console.warn('[lc] live round failed, keeping earlier rounds', error);
        finishTake();
        set({ hint: `直播中断于第 ${round + 1} 回合 · 点头收藏` });
        return;
      }
      showError(error);
    }
  }

  function stopLive() {
    if (!live) return;
    live = false;
    if (token) token.cancel();
    token = null;
    if (speaker) {
      speaker.stop();
      speaker = null;
    }
    round = Math.max(round, 1);
    finishTake();
  }

  // 点头收藏：把这一场（含直播多回合）存入名场面
  function saveHighlight() {
    if (!lastScene || saved) return false;
    const list = loadHighlights(d.storage);
    const result = addHighlight(list, {
      style: state.styleId,
      title: lastScene.subject,
      script: spoken,
      lat: lastScene.lat,
      lng: lastScene.lng,
      rounds: round,
    }, now());
    saveHighlights(result.list, d.storage);
    saved = true;
    refreshCounts();
    set({ savedToHighlights: true, hint: '已存入名场面 · 摇头换风格' });
    return true;
  }

  function showError(error) {
    const text = (error && error.message) || '出了点问题，请重试';
    console.warn('[lc] error', error);
    const detail = [error && error.code, error && error.cause].filter(Boolean).join(' · ');
    set({ errorText: text, errorCode: detail, live: false });
    applyPhase(PHASES.ERROR);
  }

  function resetToIdle() {
    cancelCurrent();
    lastScene = null;
    narrateSession = null;
    narrateStyle = null;
    sceneSession = null;
    live = false;
    round = 0;
    saved = false;
    exaggerate = false;
    applyPhase(PHASES.IDLE);
    set({ title: '', sceneText: '', sentence: '', cueStart: 0, cueLen: 0, errorText: '', errorCode: '', round: 0, live: false, savedToHighlights: false, hint: '' });
  }

  function cancelCurrent() {
    if (token) token.cancel();
    token = null;
    if (speaker) {
      speaker.stop();
      speaker = null;
    }
    live = false;
  }

  function refreshCounts() {
    set({ countTotal: countHighlights(loadHighlights(d.storage)) });
  }

  return {
    state,
    load,
    show,
    hide,
    tapAction,
    keyUp,
    headGesture,
    voiceWakeup,
    handleVoiceCommand,
    runCommand,
    start,
    again,
    switchStyle,
    startLive,
    stopLive,
    saveHighlight,
    resetToIdle,
    cancelCurrent,
    applyPhase,
    refreshCounts,
    // 仅供测试观察
    get lastScene() { return lastScene; },
    get spoken() { return spoken; },
  };
}

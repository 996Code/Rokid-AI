// 跟做引擎控制器：与页面、平台解耦的状态机。
// 流程：进入步骤 → 朗读 → 挂计时器 → 到点提醒 / 自动推进 →（暂停 / 继续）→ 出锅写记录。
// 免手输入：语音唤醒（指令 / 菜名）、头部手势（点头 / 摇头）、眼镜按键。
// 平台能力（播报、识别、存储、导航、定时器、时钟）全部通过 deps 注入，便于在 Node 中用假实现跑全流程。
// 计时器语义：以 endsAt 墙钟时间戳为准，setTimer 只是「到点唤醒」的手段——页面不可见时清掉句柄、回来按真实时间重挂，
// 炉子不会因为你看了别处而停；只有用户主动「暂停」才平移 endsAt。
import { builtinRecipes, timersOf, stepSpeech, matchDish, newIngredientsNext, totalSeconds } from './recipes.js';
import { matchCommand, HOTWORDS, looksLikeDishName } from './commands.js';
import { loadStats, saveStats, recordCompletion, weekCountOf, annotateLast, recipeMemo } from './stats.js';
import { formatClock, speakDuration, speakMinutes } from './util.js';
import { setTimer as platformSetTimer, clearTimer as platformClearTimer } from './timers.js';
import { CONFIG, fill } from '../data/config.js';

export const PHASES = { IDLE: 'idle', COOKING: 'cooking', PAUSED: 'paused', FINISHED: 'finished' };
// 可调参数统一在 data/config.js；这里保留同名导出给测试与页面用
export const TICK_MS = CONFIG.step.tickMs;
export const LISTEN_TIMEOUT_MS = CONFIG.voice.listenTimeoutMs;
export const LISTEN_GUARD_MS = CONFIG.voice.listenGuardMs;
export const GESTURE_DEBOUNCE_MS = CONFIG.gesture.debounceMs;
export const MIN_GESTURE_CONFIDENCE = CONFIG.gesture.minConfidence;
export const ASK_TIMEOUT_MS = CONFIG.voice.askTimeoutMs;
export const GENERATE_TIMEOUT_MS = CONFIG.voice.generateTimeoutMs;
export const SUMMARY_TIMEOUT_MS = CONFIG.voice.summarizeTimeoutMs;
export const LOOK_TIMEOUT_MS = CONFIG.vision.lookTimeoutMs;
export const MAX_FREE_TIMER_MINUTES = CONFIG.timer.maxFreeMinutes;
export const FINISH_TEXT = CONFIG.copy.finish;

export function initialView() {
  return {
    phase: PHASES.IDLE,
    recipeId: '',
    recipeName: '',
    stepIndex: 0,
    stepCount: 0,
    stepNo: '',
    stepText: '',
    heat: '',
    tip: '',
    canPrev: false,
    isLast: false,
    // 当前步骤的计时器 [{ key, title, remain, remainMs, done }]
    timers: [],
    // 其他步骤仍在跑的计时器 [{ key, stepNo, title, remain, remainMs }]，最快到点的在前
    others: [],
    // 「定时 N 分钟」的自由计时器 { title, remain, remainMs }
    free: null,
    listening: false,
    heard: '',
    // 逐词字幕
    sentence: '',
    cueStart: 0,
    cueLen: 0,
    hint: '',
    weekCount: 0,
    // 复做记忆：上次做完留的备注（开场提醒 + 页面上看得到）；本轮打的分
    memo: '',
    score: null,
    // 库里没有的菜正在用模型整理
    creating: false,
    // 「看一眼」正在拍照 + 判熟没熟（视觉辅助）
    looking: false,
  };
}

/**
 * @param {object} deps
 * @param {(patch: object) => void} deps.setData 视图输出
 * @param {object[]} [deps.recipes] 可跟做的菜谱（默认内置）
 * @param {(hooks: object) => object} deps.speaker 创建播报器 { push, endInput, start, stop }
 * @param {(opts: object) => Promise<string|null>} deps.listen 听一句
 * @param {() => boolean} deps.asrAvailable
 * @param {(question: string, ctx: object) => Promise<string|null>} [deps.ask] 「问一句」（第 2 周接入模型；缺省走降级）
 * @param {(ctx: { recipe, stepIndex }) => Promise<{ verdict: string, text: string }>} [deps.look] 「看一眼」（视觉辅助；reject 时 error.unavailable = true 表示环境看不了）
 * @param {Storage} [deps.storage] 跟做记录存储
 * @param {() => number} [deps.now]
 * @param {Function} [deps.setTimer]
 * @param {Function} [deps.clearTimer]
 * @param {{home: () => Promise}} [deps.navigate]
 */
export function createController(deps) {
  const d = deps;
  const now = d.now || Date.now;
  const setTimer = d.setTimer || platformSetTimer;
  const clearTimer = d.clearTimer || platformClearTimer;
  const state = initialView();
  let recipe = null;
  // key → { key, stepIndex(-1=自由), label, seconds, remind, advanceOnDone, startedAt, endsAt, pausedAt, done, handle }
  const timers = new Map();
  let pausedAt = null;
  let hidden = false;
  let listening = false;
  let listenToken = null;
  let speaker = null;
  let tickHandle = null;
  let lastGestureAt = -Infinity;
  // 一轮跟做的统计（给出锅一句话小结用）与复做记忆
  let startedAt = 0;
  let pauseCount = 0;
  let awayCount = 0;
  let pendingNote = '';
  let recorded = false;
  // 库里没有的菜正在用模型整理；sessionSeq 用来丢弃「整理期间用户已经换了菜」的迟到结果
  let creating = false;
  let sessionSeq = 0;
  // 「看一眼」进行中：不重复拍
  let looking = false;

  // 菜谱库可以是数组，也可以是「每次取最新」的函数（自创菜谱入库后立刻可见）
  const recipeList = () => (typeof d.recipes === 'function' ? d.recipes() : d.recipes || builtinRecipes());

  // 带超时的 await：用注入的 setTimer / clearTimer，测试里由假时钟驱动（lib/util.js 的 withTimeout 用的是真实定时器）。
  // 传 holder 时把「提前结束」的句柄挂在 holder.release 上，取消监听时能立刻清掉定时器、不留悬挂的 promise
  function timeoutAfter(promise, ms, makeError, holder) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const handle = setTimer(() => {
        if (settled) return;
        settled = true;
        reject(makeError());
      }, ms);
      const settle = (fn, value) => {
        if (settled) return;
        settled = true;
        clearTimer(handle);
        fn(value);
      };
      Promise.resolve(promise).then(
        (value) => settle(resolve, value),
        (error) => settle(reject, error),
      );
      if (holder) holder.release = () => settle(reject, Object.assign(new Error('cancelled'), { cancelled: true }));
    });
  }

  // ───────── 视图输出 ─────────

  function set(patch) {
    Object.assign(state, patch);
    d.setData(patch);
  }

  function remainingOf(t) {
    if (t.done) return 0;
    if (t.startedAt === null) return t.seconds * 1000; // 暂停中进入的步骤，还没起步
    if (t.pausedAt !== null) return Math.max(0, t.endsAt - t.pausedAt);
    return Math.max(0, t.endsAt - now());
  }

  function renderTimers() {
    const mine = [];
    const others = [];
    let free = null;
    for (const t of timers.values()) {
      const remainMs = remainingOf(t);
      if (t.stepIndex < 0) {
        if (!t.done) free = { title: t.label, remain: formatClock(remainMs), remainMs };
      } else if (t.stepIndex === state.stepIndex) {
        mine.push({ key: t.key, title: t.label || '计时', remain: formatClock(remainMs), remainMs, done: t.done });
      } else if (!t.done) {
        others.push({ key: t.key, stepNo: t.stepIndex + 1, title: t.label || '计时', remain: formatClock(remainMs), remainMs });
      }
    }
    others.sort((a, b) => a.remainMs - b.remainMs);
    set({ timers: mine, others, free });
  }

  function renderHint() {
    let hint;
    if (state.phase === PHASES.PAUSED) hint = '已暂停 · 点头或说「继续」';
    else if (state.phase === PHASES.FINISHED) hint = '说「三分」打分 · 说「备注少盐」留调整 · 点头回主页';
    else if (state.creating) hint = '正在整理菜谱 · 计时照常';
    else if (state.looking) hint = '看一眼中 · 稍等';
    else if (listening) hint = '在听 · 说指令、菜名或直接提问';
    else if (state.isLast) hint = '点头出锅 · 摇头上一步 · 可说「看一眼」';
    else hint = '点头下一步 · 摇头上一步 · 可说「看一眼」「暂停」「还剩多久」';
    set({ hint });
  }

  // ───────── 播报 ─────────

  function ensureSpeaker() {
    if (speaker) return speaker;
    const sp = d.speaker({
      onSentenceStart: (sentence) => { if (speaker === sp) set({ sentence, cueStart: 0, cueLen: 0 }); },
      onCue: (sentence, start, length) => { if (speaker === sp) set({ sentence, cueStart: start, cueLen: length }); },
      onError: (error) => console.warn('[cc] tts sentence failed', error),
    });
    speaker = sp;
    sp.start();
    return sp;
  }

  // 所有朗读文本都以句末标点结尾：TTS 只放出完整的句子，没有句末标点的残余会一直压在缓冲里
  function say(text) {
    if (hidden) return;
    const t = String(text || '');
    if (!t) return;
    ensureSpeaker().push(/[。！？!?]$/.test(t) ? t : `${t}。`);
  }

  function stopSpeaker() {
    if (!speaker) return;
    speaker.stop();
    speaker = null;
  }

  // ───────── 计时器 ─────────

  function dropHandle(t) {
    if (t.handle !== null) {
      clearTimer(t.handle);
      t.handle = null;
    }
  }

  function startTimer(t) {
    t.startedAt = now();
    t.endsAt = t.startedAt + t.seconds * 1000;
    t.pausedAt = null;
    t.handle = setTimer(() => onTimerDone(t.key), t.seconds * 1000);
  }

  function armStepTimers(index) {
    timersOf(recipe.steps[index]).forEach((spec, j) => {
      const key = `s${index}t${j}`;
      if (timers.has(key)) return; // 已挂过（在跑 / 已到点），不重复
      const t = {
        key, stepIndex: index, label: spec.label, seconds: spec.seconds,
        remind: spec.remind, advanceOnDone: spec.advanceOnDone,
        startedAt: null, endsAt: null, pausedAt: null, done: false, handle: null,
      };
      timers.set(key, t);
      if (pausedAt === null) startTimer(t); // 暂停中进入：等恢复再起步
    });
  }

  function onTimerDone(key) {
    const t = timers.get(key);
    if (!t || t.done) return;
    t.done = true;
    t.handle = null;
    if (t.stepIndex < 0) {
      say(`${t.label}${CONFIG.copy.timeUp}`);
    } else {
      const here = t.stepIndex === state.stepIndex;
      if (!here) awayCount += 1;
      const remind = t.remind || (t.label ? `${t.label}${CONFIG.copy.timeUp}` : CONFIG.copy.timeUp);
      // 用户已翻去别的步骤：只报第几步到点，不拉回（长炖煮不阻塞浏览）
      say(here ? remind : fill(CONFIG.copy.stepTimeUp, { step: t.stepIndex + 1, remind }));
      if (t.advanceOnDone && here && state.phase === PHASES.COOKING) next();
    }
    renderTimers();
    renderHint();
  }

  function hasActiveTimers() {
    for (const t of timers.values()) if (!t.done) return true;
    return false;
  }

  function startTick() {
    if (tickHandle !== null || hidden || pausedAt !== null || state.phase !== PHASES.COOKING || !hasActiveTimers()) return;
    tickHandle = setTimer(onTick, TICK_MS);
  }

  function stopTick() {
    if (tickHandle === null) return;
    clearTimer(tickHandle);
    tickHandle = null;
  }

  function onTick() {
    tickHandle = null;
    if (hidden || pausedAt !== null || state.phase !== PHASES.COOKING) return;
    renderTimers();
    startTick();
  }

  // 「定时 N 分钟」：不绑步骤的厨房计时器，到点只提醒；再次定时会重置
  function addTimer(minutes) {
    const m = Number(minutes);
    if (state.phase === PHASES.IDLE || !(m > 0) || m > MAX_FREE_TIMER_MINUTES) return false;
    const old = timers.get('free');
    if (old) {
      dropHandle(old);
      timers.delete('free');
    }
    const t = {
      key: 'free', stepIndex: -1, label: '定时', seconds: Math.round(m * 60), remind: '', advanceOnDone: false,
      startedAt: null, endsAt: null, pausedAt: null, done: false, handle: null,
    };
    timers.set('free', t);
    if (pausedAt === null) startTimer(t);
    say(m === 0.5 ? CONFIG.copy.timerSetHalf : fill(CONFIG.copy.timerSet, { minutes: m }));
    startTick();
    renderTimers();
    return true;
  }

  // ───────── 步骤推进 ─────────

  function enterStep(index) {
    const steps = recipe.steps;
    const step = steps[index];
    set({
      stepIndex: index,
      stepNo: `第 ${index + 1} 步 / ${steps.length}`,
      stepText: step.action,
      heat: step.heat || '',
      tip: step.tip || '',
      canPrev: index > 0,
      isLast: index === steps.length - 1,
    });
    say(stepSpeech(step, index, steps.length));
    // 灶台前手忙：下一步第一次用到的主料，现在就提一句，别等到要下锅才发现没切
    if (CONFIG.step.announceNextIngredients) {
      const names = newIngredientsNext(recipe, index);
      if (names.length) say(fill(CONFIG.copy.prepNext, { names: names.join('、') }));
    }
    armStepTimers(index);
    startTick();
    renderTimers();
    renderHint();
  }

  function load(recipeId) {
    const list = recipeList();
    const target = list.find((r) => r.id === recipeId) || list[0];
    if (!target) return false;
    stopAll();
    sessionSeq += 1;
    recipe = target;
    pausedAt = null;
    startedAt = now();
    pauseCount = 0;
    awayCount = 0;
    pendingNote = '';
    recorded = false;
    const memo = recipeMemo(loadStats(d.storage), recipe.id);
    set({
      recipeId: recipe.id, recipeName: recipe.name, stepCount: recipe.steps.length, sentence: '', cueStart: 0, cueLen: 0, heard: '',
      memo: memo.note, score: null,
    });
    refreshWeekCount();
    set({ phase: PHASES.COOKING });
    // 复做记忆：上次留的调整，开火前提一句
    if (memo.note) say(fill(CONFIG.copy.memo, { note: memo.note }));
    enterStep(0);
    return true;
  }

  function activeRecipe() {
    return recipe && state.phase !== PHASES.IDLE ? recipe : null;
  }

  function next() {
    if (!activeRecipe() || state.phase === PHASES.FINISHED) return false;
    if (state.stepIndex >= recipe.steps.length - 1) return finish();
    enterStep(state.stepIndex + 1);
    return true;
  }

  function prev() {
    if (!activeRecipe()) return false;
    if (state.phase === PHASES.FINISHED) return backFromFinished();
    if (state.stepIndex <= 0) return false;
    enterStep(state.stepIndex - 1);
    return true;
  }

  function jump(index) {
    if (!activeRecipe()) return false;
    if (state.phase === PHASES.FINISHED) {
      set({ phase: PHASES.COOKING });
      pausedAt = null;
    }
    const i = Math.max(0, Math.min(recipe.steps.length - 1, Math.floor(Number(index) || 0)));
    enterStep(i);
    return true;
  }

  function finish() {
    set({ phase: PHASES.FINISHED, sentence: '', cueStart: 0, cueLen: 0 });
    // 步骤计时器全部收掉；「定时 N 分钟」的自由计时器与菜无关，继续走
    for (const t of timers.values()) {
      if (t.stepIndex < 0) continue;
      dropHandle(t);
      t.done = true;
    }
    stopTick();
    say(FINISH_TEXT);
    // 出锅只记一次：「回看最后一步」之后再出锅不重复计数
    let stats = loadStats(d.storage);
    if (!recorded) {
      stats = recordCompletion(stats, { recipeId: recipe.id, at: now() });
      recorded = true;
    }
    // 跟做中随口说的「下次少放盐」：写进这一笔
    if (pendingNote) {
      stats = annotateLast(stats, { recipeId: recipe.id, note: pendingNote });
      set({ memo: pendingNote });
      pendingNote = '';
    }
    saveStats(stats, d.storage);
    set({ weekCount: stats.weekCount });
    renderTimers();
    renderHint();
    startTick();
    speakSummary();
    return true;
  }

  // 出锅一句话小结：有模型、5 秒内回来、用户还在出锅页 → 补一句；否则什么都不发生
  function speakSummary() {
    if (typeof d.summarize !== 'function' || !recipe) return;
    const seq = sessionSeq;
    const context = {
      name: recipe.name,
      minutes: Math.floor((now() - startedAt) / 60000),
      plannedMinutes: Math.round(totalSeconds(recipe) / 60),
      pauses: pauseCount,
      awayCount,
      note: state.memo,
    };
    timeoutAfter(Promise.resolve().then(() => d.summarize(context)), SUMMARY_TIMEOUT_MS, () => new Error('summarize timeout'))
      .then((line) => {
        if (line && seq === sessionSeq && state.phase === PHASES.FINISHED) say(line);
      })
      .catch((error) => console.warn('[cc] summarize skipped', error));
  }

  // 完成后摇头 / 上一步：回到最后一步再看一眼
  function backFromFinished() {
    if (!recipe) return false;
    set({ phase: PHASES.COOKING });
    enterStep(recipe.steps.length - 1);
    return true;
  }

  function goHome() {
    const nav = d.navigate && d.navigate.home;
    if (!nav) return;
    nav().catch((error) => console.warn('[cc] nav failed', error));
  }

  // ───────── 暂停 / 继续 ─────────

  function pause() {
    if (state.phase !== PHASES.COOKING || pausedAt !== null) return false;
    pausedAt = now();
    pauseCount += 1;
    for (const t of timers.values()) {
      if (t.done || t.startedAt === null) continue;
      dropHandle(t);
      t.pausedAt = pausedAt;
    }
    stopTick();
    set({ phase: PHASES.PAUSED });
    renderTimers();
    renderHint();
    say(CONFIG.copy.paused);
    return true;
  }

  function resume() {
    if (state.phase !== PHASES.PAUSED || pausedAt === null) return false;
    const t0 = now();
    const shift = t0 - pausedAt;
    pausedAt = null;
    for (const t of timers.values()) {
      if (t.done) continue;
      if (t.startedAt === null) {
        startTimer(t); // 暂停中进入的步骤：现在起步
      } else {
        t.endsAt += shift;
        t.pausedAt = null;
        t.handle = setTimer(() => onTimerDone(t.key), Math.max(0, t.endsAt - t0));
      }
    }
    set({ phase: PHASES.COOKING });
    startTick();
    renderTimers();
    renderHint();
    say(CONFIG.copy.resumed);
    return true;
  }

  // ───────── 页面可见性 ─────────

  function hide() {
    hidden = true;
    cancelListening();
    for (const t of timers.values()) dropHandle(t);
    stopTick();
    stopSpeaker();
    set({ listening: false, sentence: '', cueStart: 0, cueLen: 0 });
  }

  // 回到页面：按真实时间重挂；已经过期的立刻到点（用户一回来状态就是对的）
  function show() {
    if (!hidden) return;
    hidden = false;
    if (state.phase !== PHASES.COOKING || pausedAt !== null) return;
    const t0 = now();
    for (const t of [...timers.values()]) {
      if (t.done || t.startedAt === null) continue;
      const remain = t.endsAt - t0;
      if (remain <= 0) onTimerDone(t.key);
      else t.handle = setTimer(() => onTimerDone(t.key), remain);
    }
    startTick();
    renderTimers();
  }

  function unload() {
    hide();
  }

  function stopAll() {
    cancelListening();
    for (const t of timers.values()) dropHandle(t);
    timers.clear();
    stopTick();
    stopSpeaker();
  }

  function refreshWeekCount() {
    set({ weekCount: weekCountOf(loadStats(d.storage), now()) });
  }

  // ───────── 重复 / 问一句 ─────────

  function repeat() {
    if (!recipe || state.phase === PHASES.IDLE) return false;
    if (state.phase === PHASES.FINISHED) {
      say(FINISH_TEXT);
      return true;
    }
    const i = state.stepIndex;
    say(stepSpeech(recipe.steps[i], i, recipe.steps.length));
    return true;
  }

  // 模型不可用 / 超时 / 出错 → 降级读当前步骤要点，跟做不受影响
  async function askQuestion(question) {
    if (!recipe) return;
    if (typeof d.ask === 'function') {
      try {
        const answer = await timeoutAfter(
          d.ask(question, { recipe, stepIndex: state.stepIndex, step: recipe.steps[state.stepIndex] }),
          ASK_TIMEOUT_MS,
          () => new Error('ask timeout'),
        );
        const text = answer && String(answer).trim();
        if (text) {
          say(text);
          return;
        }
      } catch (error) {
        console.warn('[cc] ask failed, degrading', error);
      }
    }
    say(CONFIG.copy.askFallback);
    if (state.tip) say(state.tip);
  }

  // 「看一眼」（视觉辅助）：只在用户开口时拍一张锅中画面 → 模型对照本步「怎么判断到位」→ 念结论。
  // 结论只是建议，推进与否永远由用户决定（食品安全）；没相机 / 没模型 / 没判出来 → 降级读要点；计时照常
  async function look() {
    if (state.phase === PHASES.FINISHED) {
      say(CONFIG.copy.lookDone);
      return false;
    }
    if (!activeRecipe()) return false;
    if (looking) {
      say(CONFIG.copy.lookBusy);
      return false;
    }
    const fallback = (unavailable) => {
      if (state.tip) say(`${unavailable ? CONFIG.copy.lookNone : CONFIG.copy.lookFallback}${state.tip}`);
      else say(unavailable ? CONFIG.copy.lookNoneNoTip : CONFIG.copy.lookFallbackNoTip);
    };
    // 环境明摆着看不了（没相机能力 / 预览沙箱）：别先应一声再改口
    if (typeof d.look !== 'function' || (typeof d.lookAvailable === 'function' && !d.lookAvailable())) {
      fallback(true);
      return false;
    }
    looking = true;
    set({ looking: true });
    renderHint();
    say(CONFIG.copy.lookAck); // 相机 + 模型要几秒，灶台前得知道听到了
    const seq = sessionSeq;
    const stepIndex = state.stepIndex;
    const lateFallback = (unavailable) => {
      if (hidden || seq !== sessionSeq) return;
      fallback(unavailable);
    };
    try {
      const result = await timeoutAfter(
        Promise.resolve().then(() => d.look({ recipe, stepIndex })),
        LOOK_TIMEOUT_MS,
        () => new Error('look timeout'),
      );
      if (hidden || seq !== sessionSeq) return false; // 页面已不可见或已换菜：不再抢着说话
      const text = result && result.text ? String(result.text).trim() : '';
      if (!text) throw Object.assign(new Error('empty verdict'), { unavailable: false });
      // 看的这几秒里用户已经翻了步骤：说清是哪一步的结论，别让人以为说的是眼前这步
      say(state.stepIndex === stepIndex ? text : fill(CONFIG.copy.lookStepPrefix, { n: stepIndex + 1 }) + text);
      return true;
    } catch (error) {
      console.warn('[cc] look failed, degrading', error);
      lateFallback(error && error.unavailable === true);
      return false;
    } finally {
      looking = false;
      set({ looking: false });
      renderHint();
    }
  }

  // 「还剩多久」：只报当前步骤的计时器和自由计时器，别的步骤的不掺和
  function speakRemaining() {
    if (!recipe || state.phase === PHASES.FINISHED) return;
    const parts = [];
    for (const t of timers.values()) {
      if (t.done) continue;
      const time = speakDuration(remainingOf(t));
      if (t.stepIndex < 0) parts.push(fill(CONFIG.copy.remainingLabeled, { label: '定时', time }));
      else if (t.stepIndex === state.stepIndex) parts.push(t.label ? fill(CONFIG.copy.remainingLabeled, { label: t.label, time }) : fill(CONFIG.copy.remaining, { time }));
    }
    say(parts.length ? parts.join('，') : CONFIG.copy.remainingNone);
  }

  // 「下一步是什么」：只预告，不推进
  function previewNext() {
    if (!recipe || state.phase === PHASES.FINISHED || state.isLast) {
      say(CONFIG.copy.previewLast);
      return;
    }
    say(fill(CONFIG.copy.previewNext, { action: recipe.steps[state.stepIndex + 1].action }));
  }

  // 出锅后打分 1–3 分，写进刚做完的那一笔
  function rate(score) {
    if (state.phase !== PHASES.FINISHED) {
      say(CONFIG.copy.rateTooEarly);
      return;
    }
    saveStats(annotateLast(loadStats(d.storage), { recipeId: recipe.id, rating: score }), d.storage);
    set({ score });
    say(fill(CONFIG.copy.rated, { score }));
  }

  // 「下次少放盐」：出锅后说的直接写；跟做中说的先记着，出锅时写进这一笔
  function takeNote(text) {
    if (!recipe || state.phase === PHASES.IDLE) return;
    if (state.phase === PHASES.FINISHED) {
      saveStats(annotateLast(loadStats(d.storage), { recipeId: recipe.id, note: text }), d.storage);
      set({ memo: text });
    } else {
      pendingNote = text;
    }
    say(CONFIG.copy.noted);
  }

  // 说一道菜：库里有就切过去；库里没有就用模型整理一份（入库后与内置菜谱等价），整理失败提示换菜
  async function cookDish(name) {
    const nm = String(name || '').trim();
    const dish = matchDish(nm, recipeList());
    if (dish) {
      if (recipe && dish.id === recipe.id) say(fill(CONFIG.copy.alreadyCooking, { name: dish.name }));
      else load(dish.id);
      return;
    }
    if (typeof d.createRecipe !== 'function') {
      say(fill(CONFIG.copy.dishUnknown, { name: nm }));
      return;
    }
    if (creating) {
      say(CONFIG.copy.createBusy);
      return;
    }
    creating = true;
    set({ creating: true });
    renderHint();
    say(fill(CONFIG.copy.createStart, { name: nm }));
    const seq = sessionSeq;
    try {
      const created = await timeoutAfter(
        Promise.resolve().then(() => d.createRecipe(nm)),
        GENERATE_TIMEOUT_MS,
        () => new Error('create timeout'),
      );
      if (!created) throw new Error('no recipe');
      // 页面已不可见，或整理期间用户已经换了菜：菜谱入库就好，不再抢着开播
      if (hidden || seq !== sessionSeq) return;
      say(fill(CONFIG.copy.createDone, { name: created.name, steps: created.steps.length, minutes: speakMinutes(created.minutes) }));
      load(created.id);
    } catch (error) {
      console.warn('[cc] create recipe failed', error);
      if (!hidden) say(CONFIG.copy.createFailed);
    } finally {
      creating = false;
      set({ creating: false });
      renderHint();
    }
  }

  function runCommand(command) {
    switch (command.id) {
      case 'next': next(); break;
      case 'prev': prev(); break;
      case 'pause': pause(); break;
      case 'resume': resume(); break;
      case 'repeat': repeat(); break;
      case 'timer': if (!addTimer(command.minutes)) say(fill(CONFIG.copy.timerTooLong, { hours: MAX_FREE_TIMER_MINUTES / 60 })); break;
      case 'ask': askQuestion(command.text); break;
      case 'look': look(); break;
      case 'scan': say(CONFIG.copy.scanWhileCooking); break;
      case 'jump': jump(command.step - 1); break;
      case 'remaining': speakRemaining(); break;
      case 'preview': previewNext(); break;
      case 'rate': rate(command.score); break;
      case 'note': takeNote(command.text); break;
      case 'cook': cookDish(command.name); break;
      case 'create': say(CONFIG.copy.createWhileCooking); break;
      default: break; // done / cancel / delete / category 属于主页与自创菜谱流程，跟做页不处理也不重复步骤
    }
  }

  // ───────── 免手语音 ─────────

  function cancelListening() {
    if (listenToken) {
      listenToken.cancelled = true;
      if (listenToken.release) listenToken.release(); // 清掉超时保护句柄，唤醒等待中的 handleVoiceCommand
    }
    listenToken = null;
    listening = false;
  }

  // 语音唤醒（「乐奇」）；返回 false 表示当前不响应
  function voiceWakeup() {
    if (state.phase === PHASES.IDLE || listening) return false;
    handleVoiceCommand();
    return true;
  }

  // 唤醒 → 听一句 → 意图（指令 / 菜名 / 问题）→ 分发。监听期间计时器照跑
  async function handleVoiceCommand() {
    if (!d.asrAvailable()) {
      repeat();
      return;
    }
    cancelListening();
    const token = { cancelled: false, release: null };
    listenToken = token;
    listening = true;
    set({ listening: true, heard: '' });
    renderHint();
    let text = null;
    try {
      // ASR 可能挂起不返回（预览沙箱的 getUserMedia 永不 resolve）：超出保护时限就解除「在听」，不然语音会永久失效
      text = await timeoutAfter(
        d.listen({ timeoutMs: LISTEN_TIMEOUT_MS, hotwords: HOTWORDS }),
        LISTEN_TIMEOUT_MS + LISTEN_GUARD_MS,
        () => new Error('listen timeout'),
        token,
      );
    } catch (error) {
      if (token.cancelled) return; // 被返回键 / hide 取消，不是故障
      console.warn('[cc] listen failed, releasing', error);
    }
    if (token.cancelled || listenToken !== token) return; // 已取消，或已被超时处理替换
    listenToken = null;
    listening = false;
    const heard = String(text || '').trim();
    set({ listening: false, heard });
    renderHint();
    if (!heard) {
      repeat();
      return;
    }
    const command = matchCommand(heard);
    if (command.id) {
      runCommand(command);
      return;
    }
    // 光说菜名（或菜名前带两个字的口头语，如「跟做紫菜蛋花汤」已由意图接住）= 切菜；再长的就不算菜名了
    const dish = matchDish(heard, recipeList());
    if (dish && (heard === dish.name || heard.length <= dish.name.length + 2)) {
      if (recipe && dish.id === recipe.id) say(fill(CONFIG.copy.alreadyCooking, { name: dish.name }));
      else load(dish.id);
      return;
    }
    // 短的、纯中文、不带疑问词 → 想做一道库里没有的菜；否则当成问题问模型
    if (looksLikeDishName(heard)) {
      cookDish(heard);
      return;
    }
    if (heard.length >= 4) {
      askQuestion(heard);
      return;
    }
    repeat();
  }

  // ───────── 手势 / 按键 ─────────

  // 点头 = 下一步 / 确认，摇头 = 上一步；置信度 ≥ 0.5、1 秒去抖。返回 true 表示已处理
  function headGesture(event) {
    const gesture = event && event.gesture;
    if (gesture !== 'nod' && gesture !== 'shake') return false;
    if (typeof event.confidence === 'number' && event.confidence < MIN_GESTURE_CONFIDENCE) return false;
    const t = now();
    if (t - lastGestureAt < GESTURE_DEBOUNCE_MS) return false;
    if (state.phase === PHASES.IDLE) return false;
    if (state.phase === PHASES.PAUSED) {
      if (gesture !== 'nod') return false;
      lastGestureAt = t;
      resume();
      return true;
    }
    lastGestureAt = t;
    if (state.phase === PHASES.FINISHED) {
      if (gesture === 'nod') goHome();
      else backFromFinished();
      return true;
    }
    if (gesture === 'nod') next();
    else prev();
    return true;
  }

  // 眼镜按键：确认 / 下 = 下一步，上 = 上一步；监听中返回 = 取消监听；其余返回键交还系统（退出页面，onHide 清句柄）。
  // GlobalHook 只是「镜腿被碰了」的原始信号，每种镜腿操作都会附带一个（模拟器实测：单击 = GlobalHook + Enter，
  // 向前滑动 = GlobalHook + ArrowDown），所以这里绝不把它当确认用，否则每个动作都会触发两次
  function keyUp(event) {
    const code = event && event.code;
    if (state.phase === PHASES.IDLE) return false;
    if (code === 'Backspace') {
      if (!listening) return false;
      cancelListening();
      set({ listening: false });
      renderHint();
      return true;
    }
    if (state.phase === PHASES.FINISHED) {
      if (code === 'Enter') {
        goHome();
        return true;
      }
      if (code === 'ArrowUp') {
        backFromFinished();
        return true;
      }
      return code === 'ArrowDown';
    }
    if (code === 'Enter' || code === 'ArrowDown') {
      next();
      return true;
    }
    if (code === 'ArrowUp') {
      prev();
      return true;
    }
    return false;
  }

  return {
    state,
    load,
    next,
    prev,
    jump,
    pause,
    resume,
    repeat,
    addTimer,
    look,
    keyUp,
    headGesture,
    voiceWakeup,
    handleVoiceCommand,
    hide,
    show,
    unload,
    refreshWeekCount,
    // 仅供测试观察
    get recipe() { return recipe; },
    get pausedAt() { return pausedAt; },
    get listening() { return listening; },
  };
}

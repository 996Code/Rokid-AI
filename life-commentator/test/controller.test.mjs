// 主页控制器全流程集成测试：用假实现替代相机 / 模型 / TTS / ASR / 定位 / 导航 / 存储，
// 跑通「拍照 → 识别画面 → 流式解说 + 字幕 → 收藏名场面」，以及换风格、再来一段、直播、取消、错误、语音指令、手势。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createController, PHASES, ACTIONS, initialView, MAX_LIVE_ROUNDS, GESTURE_DEBOUNCE_MS } from '../lib/controller.js';
import { SCENE_SYSTEM, commentarySystemPrompt, commentaryInput, STYLES, STYLE_ORDER } from '../lib/styles.js';
import { cleanCommentary } from '../lib/llm.js';
import { extractSentences } from '../lib/tts.js';
import { loadHighlights } from '../lib/highlights.js';
import { CaptureError } from '../lib/capture.js';

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const until = async (predicate, timeoutMs = 3000) => {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) throw new Error('until() timed out');
    await tick(2);
  }
};

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); }, removeItem: (k) => { map.delete(k); } };
}

const SCENE = { uncertain: false, subject: '公园里的两只柯基', action: '追一只鸽子', mood: '欢快', details: ['草地', '傍晚'] };

// 可编排的假平台：每个能力都记录调用，行为由 opts 控制
const allSpeakers = [];
test.afterEach(() => { for (const s of allSpeakers) s.stop(); });

function makePlatform(opts = {}) {
  const log = { openModel: [], identify: [], stream: [], speak: [], nav: [], location: 0, capture: 0, listen: [] };
  const speakers = [];
  const platform = {
    storage: memoryStorage(),
    now: () => opts.now ?? Date.now(),
    liveGapMs: 2,
    capture: async () => {
      log.capture += 1;
      if (opts.captureError) throw opts.captureError;
      if (opts.hangCapture || log.capture === opts.hangCaptureOn) return new Promise((r) => { platform.resolveCapture = r; });
      return { dataUrl: 'data:image/jpeg;base64,AAA' };
    },
    openModel: async (system) => {
      log.openModel.push(system);
      if (opts.modelErrorOn === log.openModel.length) throw opts.modelError;
      return { system };
    },
    identify: async (session, dataUrl) => {
      log.identify.push(dataUrl);
      const r = typeof opts.identify === 'function' ? await opts.identify(log.identify.length) : opts.identify;
      if (r instanceof Error) throw r;
      return r || SCENE;
    },
    stream: async function* (session, input) {
      log.stream.push(input);
      const chunks = opts.chunks || ['好球！柯基带球突进，', '鸽子被迫起飞。', '这是一次精彩的配合！'];
      for (let i = 0; i < chunks.length; i += 1) {
        if (opts.streamGate) await opts.streamGate(chunks[i], i);
        yield chunks[i];
      }
      if (opts.streamError && (opts.streamErrorAlways || log.stream.length === 1)) throw opts.streamError;
    },
    clean: cleanCommentary,
    sceneSystem: SCENE_SYSTEM,
    commentarySystem: commentarySystemPrompt,
    commentaryInput,
    speaker: (hooks) => {
      const queue = [];
      let buffer = '';
      let ended = false;
      let stopped = false;
      const sp = {
        hooks, stopped: false, pushed: '',
        async run() {
          while (!stopped) {
            if (queue.length) {
              const s = queue.shift();
              log.speak.push(s);
              hooks.onSentenceStart(s);
              hooks.onCue(s, 0, s.length);
              hooks.onSentenceEnd(s);
            } else if (ended) break;
            else await tick(1);
          }
        },
        push(text) { if (stopped) return; sp.pushed += text; buffer += text; const r = extractSentences(buffer); r.complete.forEach((s) => queue.push(s)); buffer = r.rest; },
        endInput() { ended = true; if (buffer.trim()) queue.push(buffer.trim()); buffer = ''; },
        start() { return sp.run(); },
        stop() { stopped = true; sp.stopped = true; queue.length = 0; },
      };
      speakers.push(sp);
      allSpeakers.push(sp);
      return sp;
    },
    location: async () => { log.location += 1; return opts.location || { lat: 31.2, lng: 121.4 }; },
    listen: async (o) => { log.listen.push(o); return typeof opts.listen === 'function' ? opts.listen(log.listen.length) : opts.listen; },
    asrAvailable: () => opts.asrAvailable ?? true,
    navigate: { highlights: async () => { log.nav.push('highlights'); } },
  };
  return { platform, log, speakers };
}

function makeHome(opts = {}) {
  const { platform, log, speakers } = makePlatform(opts);
  const phases = [];
  const view = initialView();
  const controller = createController({
    ...platform,
    setData: (patch) => {
      if (patch.phase) phases.push(patch.phase);
      Object.assign(view, patch);
    },
  });
  return { controller, view, phases, log, speakers, platform };
}

const idleToSaved = async (c, style) => { await c.start(style); assert.equal(c.state.phase, 'saved'); };

test('初始：idle，三个动作，默认足球解说风格，名场面计数 0', () => {
  const { controller, view } = makeHome();
  controller.load();
  assert.equal(view.phase, 'idle');
  assert.equal(view.busy, false);
  assert.deepEqual(view.actions.map((a) => a.id), ['start', 'switchStyle', 'highlights']);
  assert.equal(view.styleId, 'football');
  assert.equal(view.styleLabel, '足球解说');
  assert.equal(view.styleTag, '绿茵场外');
  assert.equal(view.examples, '解说一下 · 动物世界 · 再来一段 · 继续直播 · 名场面');
  assert.equal(view.countTotal, 0);
  assert.equal(view.maxRounds, MAX_LIVE_ROUNDS);
  assert.deepEqual(controller.state, view);
});

test('全流程：拍照 → 定位 → 识别画面 → 流式解说 + 字幕 → saved（不自动收藏）', async () => {
  const { controller, view, log, speakers, platform, phases } = makeHome();
  controller.load();
  await controller.start();
  assert.equal(view.phase, 'saved');
  assert.deepEqual(phases.slice(1), ['capturing', 'identifying', 'narrating', 'saved']);
  assert.equal(log.capture, 1);
  assert.equal(log.location, 1);
  assert.deepEqual(log.identify, ['data:image/jpeg;base64,AAA']);
  assert.equal(log.openModel[0], SCENE_SYSTEM);
  assert.equal(log.openModel[1], commentarySystemPrompt('football'));
  assert.equal(log.stream[0], commentaryInput(SCENE, { continuation: false }));
  assert.equal(speakers[0].hooks.voice, STYLES.football.voice);
  assert.deepEqual(log.speak, ['好球！', '柯基带球突进，鸽子被迫起飞。', '这是一次精彩的配合！']);
  assert.equal(view.title, '公园里的两只柯基');
  assert.equal(view.sceneText, '追一只鸽子 · 欢快');
  assert.equal(view.sentence, '这是一次精彩的配合！');
  assert.equal(view.cueLen, view.sentence.length);
  assert.equal(view.styleLabel, '足球解说');
  assert.equal(view.round, 1);
  assert.equal(view.live, false);
  assert.equal(view.savedToHighlights, false);
  assert.equal(view.hint, '点头收藏名场面 · 摇头换风格');
  assert.equal(controller.spoken, '好球！柯基带球突进，鸽子被迫起飞。这是一次精彩的配合！');
  assert.deepEqual(view.actions.map((a) => a.id), ['again', 'live', 'switchStyle']);
  assert.equal(loadHighlights(platform.storage).items.length, 0, '解说不自动收藏');
});

test('saved 后点头 → 收藏名场面（含风格 / 标题 / 全文 / 坐标 / 回合），再点头不重复', async () => {
  const { controller, view, platform } = makeHome();
  controller.load();
  await idleToSaved(controller);
  assert.equal(controller.headGesture({ gesture: 'nod', confidence: 0.9 }), true);
  assert.equal(view.savedToHighlights, true);
  assert.equal(view.countTotal, 1);
  assert.equal(view.hint, '已存入名场面 · 摇头换风格');
  const items = loadHighlights(platform.storage).items;
  assert.equal(items.length, 1);
  assert.equal(items[0].style, 'football');
  assert.equal(items[0].title, '公园里的两只柯基');
  assert.equal(items[0].script, controller.spoken);
  assert.equal(items[0].lat, 31.2);
  assert.equal(items[0].rounds, 1);
  await new Promise((r) => setTimeout(r, GESTURE_DEBOUNCE_MS + 5));
  controller.headGesture({ gesture: 'nod' });
  assert.equal(loadHighlights(platform.storage).items.length, 1, '同一场不重复收藏');
});

test('saved 后摇头 → 换下一种风格（不重新拍照）重新解说；再来一段 → 同风格换角度', async () => {
  const { controller, view, log, speakers } = makeHome();
  controller.load();
  await idleToSaved(controller);
  controller.headGesture({ gesture: 'shake' });
  await until(() => view.phase === 'saved' && view.styleId === STYLE_ORDER[1]);
  assert.equal(view.styleId, 'animal');
  assert.equal(view.styleLabel, '动物世界');
  assert.equal(log.capture, 1, '换风格不重新拍照');
  assert.equal(log.openModel.at(-1), commentarySystemPrompt('animal'));
  assert.equal(log.stream.at(-1), commentaryInput(SCENE, { continuation: false, restyle: true }));
  assert.equal(speakers.at(-1).hooks.voice, STYLES.animal.voice);
  assert.equal(view.savedToHighlights, false);
  assert.equal(controller.spoken, '好球！柯基带球突进，鸽子被迫起飞。这是一次精彩的配合！', '只保留最新一段');

  const before = log.stream.length;
  await controller.again();
  assert.equal(view.phase, 'saved');
  assert.equal(log.stream.length, before + 1);
  assert.equal(log.stream.at(-1), commentaryInput(SCENE, { continuation: false, restyle: false }));
  assert.equal(view.styleId, 'animal');
  assert.equal(log.capture, 1);
});

test('「更夸张」只作用于下一段', async () => {
  const { controller, view, log } = makeHome({ listen: () => undefined });
  controller.load();
  await idleToSaved(controller);
  controller.runCommand({ id: 'exaggerate', style: null, text: '更夸张点', matched: true });
  await until(() => view.phase === 'saved' && log.stream.length === 2);
  assert.equal(log.stream[1], commentaryInput(SCENE, { continuation: false, exaggerate: true }));
  await controller.again();
  assert.equal(log.stream[2], commentaryInput(SCENE, { continuation: false }), '下一段不再带更夸张');
});

test('继续直播：每回合重新拍照识别并承接上文；返回键结束并保留；点头收藏整场', async () => {
  // 第 3 回合的拍照挂起，保证返回键落在第 3 回合取景中（结果确定）
  const { controller, view, log, speakers, platform } = makeHome({ hangCaptureOn: 3 });
  controller.load();
  await idleToSaved(controller);
  const p = controller.startLive();
  await until(() => view.phase === 'capturing' && view.live);
  assert.equal(view.round, 1);
  await until(() => view.phase === 'narrating' && view.round === 2);
  assert.equal(log.capture, 2);
  assert.equal(log.identify.length, 2);
  assert.equal(log.stream.at(-1), commentaryInput(SCENE, { continuation: true }));
  assert.equal(speakers.at(-1).hooks.voice, STYLES.football.voice);
  const spokenAfter2 = controller.spoken;
  assert.ok(spokenAfter2.length > '好球！柯基带球突进，鸽子被迫起飞。这是一次精彩的配合！'.length, '直播累加全文');
  // 第 3 回合取景期间：round 仍是已完成的 2（模板显示 round + 1），第 3 次拍照已发起且挂起
  await until(() => view.phase === 'capturing' && view.round === 2 && log.capture === 3);
  // 第 3 回合取景时按返回键 → 结束直播，保留已完成的 2 回合
  assert.equal(controller.keyUp({ code: 'Backspace' }), true);
  platform.resolveCapture({ dataUrl: 'x' });
  await p;
  assert.equal(view.phase, 'saved');
  assert.equal(view.live, false);
  assert.equal(view.round, 2, '只算完成的回合');
  assert.ok(view.hint.startsWith('点头收藏'));
  assert.equal(controller.spoken.length, spokenAfter2.length, '未完成的回合不计入全文');
  assert.equal(controller.saveHighlight(), true);
  assert.equal(loadHighlights(platform.storage).items[0].rounds, 2);
});

test('直播跑满最大回合后自动结束；直播中途出错时保留已有回合', async () => {
  const a = makeHome();
  a.controller.load();
  await idleToSaved(a.controller);
  await a.controller.startLive();
  assert.equal(a.view.phase, 'saved');
  assert.equal(a.view.round, MAX_LIVE_ROUNDS);
  assert.match(a.view.hint, new RegExp(`直播 ${MAX_LIVE_ROUNDS} 回合结束`));
  assert.equal(a.log.capture, MAX_LIVE_ROUNDS);

  const b = makeHome({ identify: (n) => (n >= 3 ? new Error('识别挂了') : undefined) });
  b.controller.load();
  await idleToSaved(b.controller);
  await b.controller.startLive();
  assert.equal(b.view.phase, 'saved', '不丢已有内容');
  assert.equal(b.view.round, 2);
  assert.match(b.view.hint, /直播中断于第 3 回合/);
  assert.equal(b.view.live, false);
});

test('没有画面时 startLive / again / saveHighlight 都是空操作；idle 的换风格只切显示', () => {
  const { controller, view, log } = makeHome();
  controller.load();
  assert.equal(controller.saveHighlight(), false);
  controller.startLive();
  controller.again();
  assert.equal(view.phase, 'idle');
  assert.equal(log.capture, 0);
  controller.switchStyle();
  assert.equal(view.styleId, 'animal');
  assert.equal(view.styleLabel, '动物世界');
  assert.equal(log.stream.length, 0);
  controller.switchStyle();
  assert.equal(view.styleId, 'food');
});

test('错误：相机拒绝 / 识别不确定 / 模型不可用 / 流中断 → error 态带错误码，播报器停止', async () => {
  const cam = makeHome({ captureError: new CaptureError('CAMERA_DENIED', '相机权限未开启') });
  cam.controller.load();
  await cam.controller.start();
  assert.equal(cam.view.phase, 'error');
  assert.equal(cam.view.errorText, '相机权限未开启');
  assert.equal(cam.view.errorCode, 'CAMERA_DENIED');

  const unc = makeHome({ identify: { uncertain: true } });
  unc.controller.load();
  await unc.controller.start();
  assert.equal(unc.view.phase, 'error');
  assert.equal(unc.view.errorCode, 'UNCERTAIN');
  assert.equal(unc.view.errorText, '没看清眼前的东西，靠近一点或换个角度再试');

  const model = makeHome({ modelErrorOn: 1, modelError: Object.assign(new Error('模型服务暂不可用'), { code: 'MODEL_UNAVAILABLE' }) });
  model.controller.load();
  await model.controller.start();
  assert.equal(model.view.errorCode, 'MODEL_UNAVAILABLE');

  const stream = makeHome({ streamError: Object.assign(new Error('解说生成中断'), { code: 'STREAM_FAILED' }) });
  stream.controller.load();
  await stream.controller.start();
  assert.equal(stream.view.phase, 'error');
  assert.equal(stream.view.errorCode, 'STREAM_FAILED');
  assert.equal(stream.speakers[0].stopped, true);
  assert.deepEqual(stream.view.actions.map((x) => x.id), ['retry', 'highlights']);
  // 重试：聚焦后 Enter
  stream.controller.keyUp({ code: 'Enter' });
  stream.controller.keyUp({ code: 'Enter' });
  await until(() => stream.view.phase === 'saved');
  assert.equal(stream.log.capture, 2);
});

test('取消：取景中返回 → idle，迟到的照片不往下走；讲解中返回 → 停播、不收藏', async () => {
  const a = makeHome({ hangCapture: true });
  a.controller.load();
  const p = a.controller.start();
  assert.equal(a.view.phase, 'capturing');
  assert.equal(a.controller.keyUp({ code: 'Backspace' }), true);
  assert.equal(a.view.phase, 'idle');
  a.platform.resolveCapture({ dataUrl: 'x' });
  await p;
  await tick(10);
  assert.equal(a.view.phase, 'idle');
  assert.equal(a.log.identify.length, 0);

  let release;
  const gate = (chunk, i) => (i >= 1 ? new Promise((r) => { release = r; }) : null);
  const b = makeHome({ streamGate: gate });
  b.controller.load();
  const p2 = b.controller.start();
  await until(() => b.view.phase === 'narrating' && b.speakers[0].pushed.length > 0);
  assert.equal(b.controller.keyUp({ code: 'Backspace' }), true);
  assert.equal(b.view.phase, 'idle');
  assert.equal(b.speakers[0].stopped, true);
  release();
  await p2;
  assert.equal(b.controller.lastScene, null, 'resetToIdle 清掉画面');
  assert.equal(b.controller.saveHighlight(), false);
  assert.equal(loadHighlights(b.platform.storage).items.length, 0);
});

test('按键导航：上下循环、返回退出聚焦、空闲无聚焦时返回键交还系统、动作触发', async () => {
  const { controller, view, log } = makeHome();
  controller.load();
  assert.equal(controller.keyUp({ code: 'ArrowDown' }), true);
  assert.equal(view.focus, 0);
  controller.keyUp({ code: 'ArrowDown' });
  controller.keyUp({ code: 'ArrowDown' });
  assert.equal(view.focus, 2);
  controller.keyUp({ code: 'ArrowDown' });
  assert.equal(view.focus, 0, '循环');
  controller.keyUp({ code: 'ArrowUp' });
  assert.equal(view.focus, 2);
  assert.equal(controller.keyUp({ code: 'Backspace' }), true);
  assert.equal(view.focus, -1);
  assert.equal(controller.keyUp({ code: 'Backspace' }), false);
  controller.keyUp({ code: 'ArrowUp' }); // 第一次方向键从无聚焦进入第一个
  assert.equal(view.focus, 0);
  controller.keyUp({ code: 'ArrowUp' }); // 聚焦「名场面」
  assert.equal(view.focus, 2);
  controller.keyUp({ code: 'Enter' });
  assert.deepEqual(log.nav, ['highlights']);
  // 模板点击「换风格」
  controller.tapAction({ currentTarget: { dataset: { id: 'switchStyle' } } });
  assert.equal(view.styleId, 'animal');
  controller.tapAction({ currentTarget: { dataset: { id: 'nope' } } });
  controller.tapAction(null);
  // 焦点仍停在「名场面」上：先返回键退出聚焦，再两次 Enter 开始解说（风格沿用 animal）
  assert.equal(controller.keyUp({ code: 'Backspace' }), true);
  assert.equal(view.focus, -1);
  controller.keyUp({ code: 'Enter' });
  controller.keyUp({ code: 'Enter' });
  await until(() => view.phase === 'saved');
  assert.equal(view.styleId, 'animal');
  assert.equal(controller.keyUp({ code: 'OtherKey' }), false);
});

test('手势：空闲点头开始解说；摇头忽略；低置信度忽略；去抖；忙碌阶段不响应', async () => {
  let clock = 1000;
  const { controller, view, platform } = makeHome({ hangCapture: true, now: () => clock });
  controller.load();
  assert.equal(controller.headGesture({ gesture: 'shake' }), false);
  assert.equal(controller.headGesture({ gesture: 'nod', confidence: 0.3 }), false);
  assert.equal(controller.headGesture({ gesture: 'tilt' }), false);
  assert.equal(controller.headGesture(null), false);
  assert.equal(view.phase, 'idle');
  assert.equal(controller.headGesture({ gesture: 'nod', confidence: 0.5 }), true);
  assert.equal(view.phase, 'capturing');
  assert.equal(controller.headGesture({ gesture: 'nod' }), false, '去抖');
  clock += GESTURE_DEBOUNCE_MS * 2;
  assert.equal(controller.headGesture({ gesture: 'shake' }), false, '取景中不响应');
  platform.resolveCapture({ dataUrl: 'x' });
  await until(() => view.phase === 'saved');
  clock += GESTURE_DEBOUNCE_MS * 2;
  assert.equal(controller.headGesture({ gesture: 'shake' }), true, 'saved 后摇头换风格');
});

test('语音指令：唤醒 → 监听 → 分发；各指令行为正确', async () => {
  const cases = [['动物世界', 'animal'], ['解说一下', 'football'], ['舌尖上的', 'food']];
  for (const [heard, style] of cases) {
    const { controller, view, log } = makeHome({ listen: heard });
    controller.load();
    assert.equal(controller.voiceWakeup(), true);
    assert.equal(view.phase, 'listening');
    assert.equal(view.busy, true);
    await until(() => view.phase === 'saved');
    assert.equal(view.heard, heard);
    assert.equal(view.styleId, style);
    assert.equal(log.listen.length, 1);
  }
  const nav = makeHome({ listen: '名场面' });
  nav.controller.load();
  nav.controller.voiceWakeup();
  await until(() => nav.log.nav.length === 1);
  assert.deepEqual(nav.log.nav, ['highlights']);
  assert.equal(nav.view.phase, 'idle');
});

test('语音指令：讲解过之后「动物世界」= 换风格重讲；「再来一段」/「继续直播」/「更夸张」；没说指令 → 直接解说', async () => {
  const a = makeHome({ listen: '动物世界' });
  a.controller.load();
  await idleToSaved(a.controller);
  await a.controller.handleVoiceCommand();
  await until(() => a.view.phase === 'saved' && a.view.styleId === 'animal');
  assert.equal(a.log.capture, 1, '有画面时不重新拍照');
  assert.equal(a.log.stream.at(-1), commentaryInput(SCENE, { continuation: false, restyle: true }));

  const b = makeHome({ listen: '继续直播' });
  b.controller.load();
  await idleToSaved(b.controller);
  const p = b.controller.handleVoiceCommand();
  await until(() => b.view.round === 2);
  assert.equal(b.view.live, true);
  b.controller.stopLive();
  await p;
  assert.equal(b.view.phase, 'saved');

  const c = makeHome({ listen: '再来一段' });
  c.controller.load();
  await idleToSaved(c.controller);
  const before = c.log.stream.length;
  await c.controller.handleVoiceCommand();
  await until(() => c.log.stream.length === before + 1 && c.view.phase === 'saved');
  assert.equal(c.log.capture, 1);

  const d = makeHome({ listen: '更夸张点' });
  d.controller.load();
  await idleToSaved(d.controller);
  await d.controller.handleVoiceCommand();
  await until(() => d.log.stream.length === 2 && d.view.phase === 'saved');
  assert.match(d.log.stream[1], /更夸张/);

  const e = makeHome({ listen: null });
  e.controller.load();
  e.controller.voiceWakeup();
  await until(() => e.view.phase === 'saved');
  assert.equal(e.view.heard, '');
  assert.equal(e.view.styleId, 'football');
});

test('ASR 不可用：不经监听直接解说；忙碌阶段不响应唤醒；监听中返回取消后迟到的识别结果被忽略', async () => {
  const a = makeHome({ asrAvailable: false });
  a.controller.load();
  a.controller.voiceWakeup();
  assert.equal(a.view.phase, 'capturing');
  await until(() => a.view.phase === 'saved');
  assert.equal(a.log.listen.length, 0);

  let resolveListen;
  const b = makeHome({ listen: () => new Promise((r) => { resolveListen = r; }) });
  b.controller.load();
  b.controller.voiceWakeup();
  assert.equal(b.view.phase, 'listening');
  assert.equal(b.controller.voiceWakeup(), false);
  assert.equal(b.controller.keyUp({ code: 'Backspace' }), true);
  assert.equal(b.view.phase, 'idle');
  resolveListen('名场面');
  await tick(10);
  assert.deepEqual(b.log.nav, []);
});

test('hide / unload 取消当前流程；busy 时重复 start 被忽略；resetToIdle 后一切归零', async () => {
  const a = makeHome();
  a.controller.load();
  const p1 = a.controller.start();
  const p2 = a.controller.start();
  await Promise.all([p1, p2]);
  assert.equal(a.log.capture, 1);

  let release;
  const gate = (chunk, i) => (i >= 1 ? new Promise((r) => { release = r; }) : null);
  const b = makeHome({ streamGate: gate });
  b.controller.load();
  const p3 = b.controller.start();
  await until(() => b.view.phase === 'narrating');
  b.controller.hide();
  release();
  await p3;
  assert.equal(b.speakers[0].stopped, true);
  b.controller.resetToIdle();
  assert.equal(b.view.phase, 'idle');
  assert.equal(b.view.title, '');
  assert.equal(b.view.styleId, 'football', '风格保留默认');
});

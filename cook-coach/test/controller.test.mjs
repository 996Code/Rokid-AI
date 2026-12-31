// 跟做引擎控制器全流程测试：假时钟 + 假平台（speaker / listen / storage / navigate），
// 跑通「进入步骤 → 朗读 → 挂计时器 → 到点提醒 / 自动推进 → 暂停恢复 → 免手语音 / 手势 → 出锅写记录」。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createController, PHASES, initialView, TICK_MS, GESTURE_DEBOUNCE_MS, LISTEN_TIMEOUT_MS, LISTEN_GUARD_MS, ASK_TIMEOUT_MS, GENERATE_TIMEOUT_MS, SUMMARY_TIMEOUT_MS, LOOK_TIMEOUT_MS, FINISH_TEXT } from '../lib/controller.js';
import { builtinRecipes, stepSpeech } from '../lib/recipes.js';
import { HOTWORDS } from '../lib/commands.js';
import { loadStats } from '../lib/stats.js';
import { extractSentences } from '../lib/tts.js';
import { CONFIG } from '../data/config.js';

const flush = () => new Promise((r) => setImmediate(r));
const T0 = new Date(2027, 0, 4, 18, 0).getTime(); // 2027-01-04 周一 → 2027-W01

// 假时钟：setTimer/clearTimer 全部可控；advance() 按到期先后触发，不真 sleep
function fakeClock(start = T0) {
  let t = start;
  let seq = 0;
  const pending = new Map();
  return {
    now: () => t,
    setTimer(fn, ms) {
      seq += 1;
      pending.set(seq, { at: t + Math.max(0, Number(ms) || 0), fn });
      return seq;
    },
    clearTimer(id) { pending.delete(id); },
    get pendingCount() { return pending.size; },
    async advance(ms) {
      const target = t + ms;
      for (let guard = 0; guard < 100000; guard += 1) {
        let nextId = null;
        for (const [id, p] of pending) {
          if (p.at <= target && (nextId === null || p.at < pending.get(nextId).at)) nextId = id;
        }
        if (nextId === null) break;
        const p = pending.get(nextId);
        pending.delete(nextId);
        t = p.at;
        p.fn();
        await flush();
      }
      t = target;
      await flush();
    },
  };
}

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); }, removeItem: (k) => { map.delete(k); } };
}

// 假平台：每个能力都记录调用，行为由 opts 控制
function makePlatform(clock, opts = {}) {
  const log = { speak: [], listen: [], nav: [], ask: [], create: [], summarize: [], look: [] };
  const speakers = [];
  const platform = {
    recipes: opts.recipes,
    storage: opts.storage || memoryStorage(),
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    speaker(hooks) {
      const sp = {
        hooks, pushed: '', stopped: false,
        push(text) {
          if (sp.stopped) return;
          sp.pushed += text;
          for (const s of extractSentences(text).complete) {
            log.speak.push(s);
            if (hooks.onSentenceStart) hooks.onSentenceStart(s);
            if (hooks.onCue) hooks.onCue(s, 0, s.length);
            if (hooks.onSentenceEnd) hooks.onSentenceEnd(s);
          }
        },
        endInput() {},
        start() { return Promise.resolve(); },
        stop() { sp.stopped = true; },
      };
      speakers.push(sp);
      return sp;
    },
    listen: async (o) => {
      log.listen.push(o);
      return typeof opts.listen === 'function' ? opts.listen(log.listen.length) : opts.listen;
    },
    asrAvailable: () => opts.asrAvailable ?? true,
    ask: opts.ask,
    look: opts.look ? async (ctx) => { log.look.push(ctx); return opts.look(ctx); } : undefined,
    lookAvailable: opts.lookAvailable,
    createRecipe: opts.createRecipe ? async (name) => { log.create.push(name); return opts.createRecipe(name); } : undefined,
    summarize: opts.summarize ? async (ctx) => { log.summarize.push(ctx); return opts.summarize(ctx); } : undefined,
    navigate: { home: async () => { log.nav.push('home'); } },
  };
  return { platform, log, speakers };
}

function makeCook(opts = {}, clock = fakeClock()) {
  const { platform, log, speakers } = makePlatform(clock, opts);
  const view = initialView();
  const patches = [];
  const controller = createController({ ...platform, setData: (patch) => { patches.push(patch); Object.assign(view, patch); } });
  return { controller, view, log, speakers, clock, platform, patches };
}

const speechOf = (recipe) => recipe.steps.flatMap((s, i) => extractSentences(stepSpeech(s, i, recipe.steps.length)).complete);

// ───────── 初始 / 进入步骤 ─────────

test('initialView：字段齐全、phase idle；load 前 next/pause/手势都是空操作', () => {
  const view = initialView();
  assert.equal(view.phase, PHASES.IDLE);
  for (const key of ['recipeId', 'recipeName', 'stepIndex', 'stepCount', 'stepText', 'stepNo', 'heat', 'tip', 'timers', 'others', 'free', 'listening', 'heard', 'sentence', 'cueStart', 'cueLen', 'hint', 'weekCount', 'memo', 'score', 'creating']) {
    assert.ok(key in view, key);
  }
  const { controller, view: v, log } = makeCook();
  assert.equal(controller.next(), false);
  assert.equal(controller.pause(), false);
  assert.equal(controller.headGesture({ gesture: 'nod', confidence: 1 }), false);
  assert.equal(controller.voiceWakeup(), false);
  assert.equal(v.phase, PHASES.IDLE);
  assert.deepEqual(log.speak, []);
});

test('load：进入第 1 步、朗读步骤文本（带要点）、无计时的步骤不挂计时器、读本周次数、未知 id 回退第一道', () => {
  const { controller, view, log, clock } = makeCook();
  controller.load('tomato-egg');
  assert.equal(view.phase, PHASES.COOKING);
  assert.equal(view.recipeId, 'tomato-egg');
  assert.equal(view.recipeName, '番茄炒蛋');
  assert.equal(view.stepIndex, 0);
  assert.equal(view.stepCount, 6);
  assert.equal(view.stepText, '番茄切块，鸡蛋加少许盐打散');
  assert.equal(view.tip, '蛋液打匀起小泡更蓬松');
  assert.equal(view.stepNo, '第 1 步 / 6');
  assert.equal(view.canPrev, false);
  assert.equal(view.isLast, false);
  assert.deepEqual(log.speak, ['第 1 步，番茄切块，鸡蛋加少许盐打散。', '蛋液打匀起小泡更蓬松。']);
  assert.equal(view.sentence, '蛋液打匀起小泡更蓬松。', '字幕跟随最后一句');
  assert.equal(view.cueLen, view.sentence.length);
  assert.deepEqual(view.timers, []);
  assert.equal(view.free, null);
  assert.equal(view.weekCount, 0);
  assert.equal(clock.pendingCount, 0, '没有计时器就没有任何句柄（tick 也不跑）');
  const other = makeCook();
  other.controller.load('nope');
  assert.equal(other.view.recipeId, 'tomato-egg');
});

// ───────── 步骤推进与计时器 ─────────

test('next/prev/jump：边界校验；进入带 seconds 的步骤自动挂计时器并每秒刷新倒计时', async () => {
  const { controller, view, log, clock } = makeCook();
  controller.load('tomato-egg');
  assert.equal(controller.prev(), false, '第 1 步不能再退');
  assert.equal(controller.next(), true);
  assert.equal(view.stepIndex, 1);
  assert.equal(view.stepText, '热锅倒油，倒入蛋液');
  assert.equal(view.heat, '大火');
  assert.equal(view.tip, '油面微微起波纹就倒蛋液');
  assert.equal(view.canPrev, true);
  assert.equal(view.timers.length, 1);
  assert.equal(view.timers[0].title, '计时');
  assert.equal(view.timers[0].remain, '0:10');
  assert.equal(view.timers[0].done, false);
  await clock.advance(3000);
  assert.equal(view.timers[0].remain, '0:07', 'tick 每秒刷新剩余时间');
  const spoken = log.speak.length;
  controller.next(); controller.prev();
  assert.equal(view.stepIndex, 1);
  assert.equal(log.speak.length, spoken + 4, '重新进入会重新朗读（第 3 步 2 句 + 第 2 步 2 句）');
  controller.jump(4); assert.equal(view.stepIndex, 4);
  controller.jump(99); assert.equal(view.stepIndex, 5, '越界夹到最后一步');
  controller.jump(-3); assert.equal(view.stepIndex, 0, '越界夹到第一步');
  controller.jump(3); assert.equal(view.stepIndex, 3);
  // 翻过的步骤计时器还在跑：others 里按最快到点排序（t=3s 时：第 2 步 7s、第 5 步 30s、第 3 步 60s）
  assert.deepEqual(view.others.map((o) => [o.stepNo, o.remain]), [[2, '0:07'], [5, '0:30'], [3, '1:00']]);
});

test('计时到点（在当前步、advanceOnDone）：语音提醒 + 自动进入下一步并挂上它的计时器', async () => {
  const { controller, view, log, clock } = makeCook();
  controller.load('tomato-egg');
  controller.next(); // 第 2 步 10 秒
  const before = log.speak.length;
  await clock.advance(10_000);
  assert.equal(view.stepIndex, 2);
  assert.deepEqual(log.speak.slice(before), ['时间到。', '第 3 步，炒鸡蛋至定型盛出，大火。', '八成熟就盛，回锅再熟不显瘦老。']);
  assert.equal(view.timers[0].remain, '1:00');
  assert.equal(clock.pendingCount, 2, '1 个计时器 + 1 个 tick');
  await clock.advance(60_000);
  assert.equal(view.stepIndex, 3);
  assert.equal(view.timers[0].remain, '1:30');
});

test('用户已翻到别的步骤：到点只报「第 N 步，时间到」，不拉回；长计时器不阻塞浏览', async () => {
  const { controller, view, log, clock } = makeCook();
  controller.load('tomato-egg');
  controller.next();
  await clock.advance(10_000); // 自动到第 3 步（60 秒）
  controller.next();           // 用户跳到第 4 步，第 3 步的蛋还在锅里
  assert.equal(view.stepIndex, 3);
  assert.equal(view.others.length, 1);
  assert.equal(view.others[0].stepNo, 3);
  assert.equal(view.others[0].remain, '1:00');
  const before = log.speak.length;
  await clock.advance(60_000);
  assert.equal(view.stepIndex, 3, '不拉回');
  assert.deepEqual(log.speak.slice(before), ['第 3 步，时间到。']);
  assert.equal(view.others.length, 0);
  assert.equal(view.timers[0].remain, '0:30');
});

test('显式 timers：每步两个并行、默认只提醒不推进、remind 自定义提醒语', async () => {
  const stew = {
    id: 'stew', name: '炖菜', minutes: 30, ingredients: [{ name: '肉' }],
    steps: [
      { action: '焯水', seconds: 30 },
      { action: '小火慢炖', timers: [{ label: '翻面', seconds: 120, advanceOnDone: true }, { seconds: 600, remind: '该关火了' }] },
      { action: '出锅' },
    ],
  };
  const { controller, view, log, clock } = makeCook({ recipes: [stew] });
  controller.load('stew');
  await clock.advance(30_000);
  assert.equal(view.stepIndex, 1, '第 1 步 30 秒到点自动进第 2 步');
  assert.deepEqual(view.timers.map((t) => [t.title, t.remain, t.done]), [['翻面', '2:00', false], ['计时', '10:00', false]]);
  await clock.advance(120_000); // 翻面到点 → advanceOnDone → 进第 3 步；10 分钟的还在跑
  assert.equal(view.stepIndex, 2);
  assert.deepEqual(view.timers, []);
  assert.equal(view.others.length, 1);
  assert.equal(view.others[0].stepNo, 2);
  assert.equal(view.others[0].remain, '8:00');
  const before = log.speak.length;
  await clock.advance(8 * 60_000);
  assert.equal(view.stepIndex, 2, '不推进');
  assert.deepEqual(log.speak.slice(before), ['第 2 步，该关火了。'], '人已在第 3 步：报第几步到点');
  assert.equal(view.others.length, 0);
});

test('暂停：计时器冻结、不留任何定时句柄、到点不触发；继续：从剩余时间接着走；重复调用安全', async () => {
  const { controller, view, log, clock } = makeCook();
  controller.load('tomato-egg');
  controller.next(); // 10 秒
  await clock.advance(4_000);
  assert.equal(controller.pause(), true);
  assert.equal(view.phase, PHASES.PAUSED);
  assert.equal(view.timers[0].remain, '0:06');
  assert.equal(clock.pendingCount, 0, '暂停时没有任何句柄（含 tick）');
  const before = log.speak.length;
  await clock.advance(5 * 60_000);
  assert.equal(view.phase, PHASES.PAUSED);
  assert.equal(view.stepIndex, 1);
  assert.equal(view.timers[0].remain, '0:06');
  assert.equal(log.speak.length, before);
  assert.equal(controller.pause(), false, '已暂停再暂停是空操作');
  assert.equal(controller.resume(), true);
  assert.equal(view.phase, PHASES.COOKING);
  await clock.advance(5_999);
  assert.equal(view.stepIndex, 1);
  await clock.advance(1);
  assert.equal(view.stepIndex, 2, '剩余 6 秒走完才到点');
  assert.equal(controller.resume(), false, '没暂停时继续是空操作');
  // 暂停中翻页：新步骤的计时器等恢复后才开始
  controller.pause();
  controller.next(); // 第 4 步 90 秒
  assert.equal(view.stepIndex, 3);
  assert.equal(view.timers[0].remain, '1:30');
  await clock.advance(60_000);
  assert.equal(view.timers[0].remain, '1:30', '暂停期间不走');
  controller.resume();
  await clock.advance(1_000);
  assert.equal(view.timers[0].remain, '1:29');
});

test('定时 N 分钟：挂一个不绑步骤的自由计时器，到点只提醒不推进；再次定时会重置；暂停时也冻结', async () => {
  const { controller, view, log, clock } = makeCook();
  controller.load('tomato-egg');
  assert.equal(controller.addTimer(2), true);
  assert.equal(view.free.remain, '2:00');
  assert.equal(view.free.title, '定时');
  assert.ok(log.speak.includes('好，定时 2 分钟。'));
  controller.addTimer(0.5);
  assert.equal(view.free.remain, '0:30');
  assert.ok(log.speak.includes('好，定时半分钟。'));
  await clock.advance(30_000);
  assert.equal(view.free, null);
  assert.equal(view.stepIndex, 0, '不推进');
  assert.ok(log.speak.includes('定时时间到。'));
  controller.addTimer(3);
  controller.pause();
  await clock.advance(60_000);
  assert.equal(view.free.remain, '3:00');
  controller.resume();
  await clock.advance(3 * 60_000);
  assert.equal(view.free, null);
  assert.equal(controller.addTimer(0), false);
  assert.equal(controller.addTimer(500), false);
});

// ───────── 完成 ─────────

test('最后一步再 next → finished：朗读出锅、停掉全部句柄、写 cc.stats.v1、本周次数 +1', async () => {
  const { controller, view, log, platform, clock } = makeCook();
  controller.load('stir-greens');
  controller.jump(3);
  controller.next();
  assert.equal(view.phase, PHASES.FINISHED);
  assert.ok(log.speak.includes(`${FINISH_TEXT}。`));
  assert.equal(clock.pendingCount, 0);
  const stats = loadStats(platform.storage);
  assert.equal(stats.weekKey, '2027-W01');
  assert.equal(stats.weekCount, 1);
  assert.equal(stats.total, 1);
  assert.equal(stats.history[0].recipeId, 'stir-greens');
  assert.equal(view.weekCount, 1);
  assert.equal(controller.next(), false);
  assert.equal(controller.pause(), false);
  // 第二次完成累加（同一存储、同一周）
  const again = makeCook({ storage: platform.storage }, fakeClock(T0 + 3600_000));
  again.controller.load('stir-greens');
  again.controller.jump(3);
  again.controller.next();
  assert.equal(again.view.weekCount, 2);
  assert.equal(loadStats(platform.storage).total, 2);
});

// ───────── 页面可见性 ─────────

test('hide/show：不可见时不留句柄；回来按真实时间重挂，已过期的立刻到点；反复 hide/show 不重复挂', async () => {
  const { controller, view, log, speakers, clock } = makeCook();
  controller.load('tomato-egg');
  controller.next(); // 10 秒
  assert.equal(clock.pendingCount, 2);
  controller.hide();
  assert.equal(clock.pendingCount, 0);
  assert.equal(speakers[0].stopped, true, '离开页面停止播报');
  await clock.advance(45_000);
  controller.show();
  await flush();
  assert.equal(view.stepIndex, 2, '10 秒早该到点 → 立刻自动进第 3 步');
  assert.equal(view.timers[0].remain, '1:00', '第 3 步从回来那一刻开始计');
  controller.hide();
  controller.show();
  controller.hide();
  controller.show();
  await clock.advance(0);
  assert.equal(clock.pendingCount, 2, '1 个计时器 + 1 个 tick，不重复');
  // 暂停态下 hide/show 不会偷偷恢复
  controller.pause();
  controller.hide();
  controller.show();
  await clock.advance(60_000);
  assert.equal(view.phase, PHASES.PAUSED);
});

// ───────── 免手语音 ─────────

test('语音：唤醒 → 监听（带热词）→ 分发各指令；未命中 → 重复当前步骤；监听期间计时器照跑', async () => {
  const scripted = ['下一步', '暂停', '继续', '再说一遍', '定时 1 分钟', '随便说点什么'];
  const { controller, view, log } = makeCook({ listen: (n) => scripted[n - 1] });
  controller.load('tomato-egg');
  assert.equal(controller.voiceWakeup(), true);
  assert.equal(view.listening, true);
  assert.equal(controller.voiceWakeup(), false, '监听中不重复唤醒');
  await flush();
  assert.equal(view.listening, false);
  assert.equal(view.stepIndex, 1, '下一步');
  assert.equal(log.listen[0].timeoutMs, LISTEN_TIMEOUT_MS);
  assert.deepEqual(log.listen[0].hotwords, HOTWORDS);
  assert.equal(view.heard, '下一步');

  await controller.voiceWakeup(); await flush();
  assert.equal(view.phase, PHASES.PAUSED, '暂停');
  await controller.voiceWakeup(); await flush();
  assert.equal(view.phase, PHASES.COOKING, '继续');

  const n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['第 2 步，热锅倒油，倒入蛋液，大火。', '油面微微起波纹就倒蛋液。'], '重复一遍');
  await controller.voiceWakeup(); await flush();
  assert.equal(view.free.remain, '1:00', '定时 1 分钟');
  const m = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(m), ['先看步骤要点。', '油面微微起波纹就倒蛋液。'], '不是指令、也不是菜名的长句 → 当问题问（无模型时降级读要点）');
  assert.equal(view.heard, '随便说点什么');
  assert.equal(log.listen.length, 6);
});

test('语音切菜：说菜名切到对应菜谱从头开始；说正在做的菜只提示不重来', async () => {
  const scripted = ['跟做紫菜蛋花汤', '紫菜蛋花汤', '番茄炒蛋'];
  const { controller, view, log } = makeCook({ listen: (n) => scripted[n - 1] });
  controller.load('tomato-egg');
  controller.next();
  await controller.voiceWakeup(); await flush();
  assert.equal(view.recipeId, 'seaweed-egg-soup');
  assert.equal(view.recipeName, '紫菜蛋花汤');
  assert.equal(view.stepIndex, 0);
  assert.equal(view.phase, PHASES.COOKING);
  // 正在做的菜：只提示，不重来
  controller.next();
  const n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.equal(view.recipeId, 'seaweed-egg-soup');
  assert.equal(view.stepIndex, 1, '不重来');
  assert.deepEqual(log.speak.slice(n), ['正在做紫菜蛋花汤。']);
  // 切到另一道：从头开始
  await controller.voiceWakeup(); await flush();
  assert.equal(view.recipeId, 'tomato-egg');
  assert.equal(view.stepIndex, 0);
  assert.equal(view.timers.length, 0, '旧菜的计时器不再显示');
});

test('语音：ASR 不可用 → 唤醒直接重复当前步骤；没听到（null）也重复；监听中返回取消，迟到的结果被忽略', async () => {
  const noAsr = makeCook({ asrAvailable: false, listen: () => '下一步' });
  noAsr.controller.load('tomato-egg');
  assert.equal(noAsr.controller.voiceWakeup(), true);
  await flush();
  assert.equal(noAsr.view.stepIndex, 0, '不走监听');
  assert.equal(noAsr.log.listen.length, 0);
  assert.ok(noAsr.log.speak.filter((s) => s.startsWith('第 1 步')).length >= 2, '重复了当前步骤');

  const silent = makeCook({ listen: () => null });
  silent.controller.load('tomato-egg');
  await silent.controller.voiceWakeup(); await flush();
  assert.equal(silent.view.stepIndex, 0);
  assert.equal(silent.view.heard, '');

  // 迟到结果：listen 挂起，返回键取消后才返回「下一步」
  let release = null;
  const late = makeCook({ listen: () => new Promise((r) => { release = r; }) });
  late.controller.load('tomato-egg');
  late.controller.voiceWakeup();
  assert.equal(late.controller.keyUp({ code: 'Backspace' }), true, '监听中返回 = 取消监听，不退出页面');
  assert.equal(late.view.listening, false);
  release('下一步');
  await flush();
  await flush();
  assert.equal(late.view.stepIndex, 0, '迟到的识别结果被忽略');
});

test('问一句：第 1 周无模型 → 降级读步骤要点；有 ask 时朗读回答，失败/超时也降级', async () => {
  const none = makeCook({ listen: () => '问一句，盐什么时候放' });
  none.controller.load('tomato-egg');
  none.controller.jump(3); // 第 4 步有要点
  const n = none.log.speak.length;
  await none.controller.voiceWakeup(); await flush();
  assert.deepEqual(none.log.speak.slice(n), ['先看步骤要点。', '用锅铲轻压番茄加速出汁。']);

  const ok = makeCook({ listen: () => '问一句，盐什么时候放', ask: async (q) => { ok.log.ask.push(q); return '最后放盐，早放会出水。'; } });
  ok.controller.load('tomato-egg');
  const m = ok.log.speak.length;
  await ok.controller.voiceWakeup(); await flush();
  assert.deepEqual(ok.log.ask, ['盐什么时候放']);
  assert.deepEqual(ok.log.speak.slice(m), ['最后放盐，早放会出水。']);

  const bad = makeCook({ listen: () => '怎么办', ask: async () => { throw new Error('model down'); } });
  bad.controller.load('tomato-egg');
  await bad.controller.voiceWakeup(); await flush();
  assert.ok(bad.log.speak.includes('先看步骤要点。'));
  assert.equal(bad.view.phase, PHASES.COOKING, '跟做不受影响');

  // 模型挂起不回：8 秒后同样降级（假时钟驱动）
  const slow = makeCook({ listen: () => '问一句，盐什么时候放', ask: () => new Promise(() => {}) });
  slow.controller.load('tomato-egg');
  const k = slow.log.speak.length;
  await slow.controller.voiceWakeup(); await flush();
  assert.equal(slow.log.speak.length, k, '挂起期间不说话');
  await slow.clock.advance(ASK_TIMEOUT_MS);
  assert.deepEqual(slow.log.speak.slice(k), ['先看步骤要点。', '蛋液打匀起小泡更蓬松。'], '降级读步骤要点（第 1 步有 tip）');
  assert.equal(slow.clock.pendingCount, 0, '降级后不留句柄');
});

// ───────── 手势 ─────────

test('手势：点头 next、摇头 prev；置信度 < 0.5 忽略；1 秒去抖；暂停时点头=继续；完成后点头回主页', async () => {
  const { controller, view, log, clock } = makeCook();
  controller.load('tomato-egg');
  assert.equal(controller.headGesture({ gesture: 'nod', confidence: 0.9 }), true);
  assert.equal(view.stepIndex, 1);
  assert.equal(controller.headGesture({ gesture: 'shake', confidence: 0.9 }), false, '去抖窗口内忽略');
  await clock.advance(GESTURE_DEBOUNCE_MS);
  assert.equal(controller.headGesture({ gesture: 'shake', confidence: 0.49 }), false, '置信度不够');
  await clock.advance(GESTURE_DEBOUNCE_MS);
  assert.equal(controller.headGesture({ gesture: 'shake' }), true, '没带 confidence 视为可信');
  assert.equal(view.stepIndex, 0);
  await clock.advance(GESTURE_DEBOUNCE_MS);
  assert.equal(controller.headGesture({ gesture: 'blink', confidence: 1 }), false);
  controller.pause();
  await clock.advance(GESTURE_DEBOUNCE_MS);
  assert.equal(controller.headGesture({ gesture: 'shake' }), false, '暂停时摇头无意义');
  await clock.advance(GESTURE_DEBOUNCE_MS);
  assert.equal(controller.headGesture({ gesture: 'nod' }), true, '暂停时点头 = 继续');
  assert.equal(view.phase, PHASES.COOKING);
  controller.jump(5);
  controller.next();
  assert.equal(view.phase, PHASES.FINISHED);
  await clock.advance(GESTURE_DEBOUNCE_MS);
  assert.equal(controller.headGesture({ gesture: 'nod' }), true);
  await flush();
  assert.deepEqual(log.nav, ['home']);
});

// ───────── 按键 ─────────

test('按键：确认/下 = 下一步，上 = 上一步；完成后确认 = 回主页；跟做中返回键交还系统（退出）', async () => {
  const { controller, view, log } = makeCook();
  controller.load('tomato-egg');
  assert.equal(controller.keyUp({ code: 'Enter' }), true);
  assert.equal(view.stepIndex, 1);
  assert.equal(controller.keyUp({ code: 'ArrowDown' }), true);
  assert.equal(view.stepIndex, 2);
  assert.equal(controller.keyUp({ code: 'GlobalHook' }), false, 'GlobalHook 不当确认');
  assert.equal(controller.keyUp({ code: 'Enter' }), true);
  assert.equal(view.stepIndex, 3);
  assert.equal(controller.keyUp({ code: 'ArrowUp' }), true);
  assert.equal(view.stepIndex, 2);
  assert.equal(controller.keyUp({ code: 'KeyA' }), false, '无关按键不拦');
  assert.equal(controller.keyUp({ code: 'Backspace' }), false, '返回键不拦 → 系统退出页面（onHide 清句柄）');
  controller.jump(5);
  assert.equal(controller.keyUp({ code: 'Enter' }), true);
  assert.equal(view.phase, PHASES.FINISHED);
  assert.equal(controller.keyUp({ code: 'Enter' }), true);
  await flush();
  assert.deepEqual(log.nav, ['home']);
});

test('按键：GlobalHook 只是「镜腿被碰了」的原始信号，每种操作都会附带——跟做页不当确认用；GlobalHook+Enter 连发只进一步', () => {
  // Studio 模拟器实测（2026-12-31）：单击派发 GlobalHook + Enter，向前滑动派发 GlobalHook + ArrowDown
  const { controller, view } = makeCook();
  controller.load('tomato-egg');
  assert.equal(controller.keyUp({ code: 'GlobalHook' }), false, '单独的 GlobalHook 不处理');
  assert.equal(view.stepIndex, 0);
  assert.equal(controller.keyUp({ code: 'GlobalHook' }), false);
  assert.equal(controller.keyUp({ code: 'Enter' }), true);
  assert.equal(view.stepIndex, 1, '连发只进一步');
  assert.equal(controller.keyUp({ code: 'GlobalHook' }), false);
  assert.equal(controller.keyUp({ code: 'ArrowDown' }), true);
  assert.equal(view.stepIndex, 2);
  controller.jump(5);
  controller.next();
  assert.equal(view.phase, PHASES.FINISHED);
  assert.equal(controller.keyUp({ code: 'GlobalHook' }), false, '出锅页同样不理 GlobalHook');
});

test('语音：ASR 挂起不响应时，超过保护时限自动解除「在听」，后续唤醒仍可用；迟到的结果被忽略', async () => {
  // Studio 模拟器实测：会话路径卡在 getUserMedia 永不 resolve → 曾导致第一次唤醒后语音永久失效
  const releases = [];
  const { controller, view, clock } = makeCook({ listen: () => new Promise((r) => { releases.push(r); }) });
  controller.load('tomato-egg');
  assert.equal(controller.voiceWakeup(), true);
  assert.equal(view.listening, true);
  assert.equal(controller.voiceWakeup(), false, '在听时不重复唤醒');
  await clock.advance(LISTEN_TIMEOUT_MS);
  assert.equal(view.listening, true, '正常监听窗口内不打断');
  await clock.advance(LISTEN_GUARD_MS);
  assert.equal(view.listening, false, '超时解除');
  assert.equal(view.phase, PHASES.COOKING);
  assert.equal(view.stepIndex, 0, '超时不改变步骤');
  assert.equal(controller.voiceWakeup(), true, '可以再次唤醒');
  releases[0]('下一步'); // 上一次挂起的迟到结果
  await flush(); await flush();
  assert.equal(view.stepIndex, 0, '迟到结果被忽略');
  assert.equal(view.listening, true, '第二次监听仍在进行');
  releases[1]('上一步');
  await flush(); await flush();
  assert.equal(view.listening, false);
  assert.equal(view.stepIndex, 0, '第 1 步的上一步是空操作，但结果被正常处理了');
  assert.equal(view.heard, '上一步');
});

// ───────── 第 2 周：自然语言路由 / 复做记忆 / 备料提醒 / 自创菜谱 / 一句话小结 ─────────

const MEICAI = {
  id: 'c-mckr', name: '梅菜扣肉', tags: ['家常'], minutes: 60,
  ingredients: [{ name: '五花肉', amount: '500 克' }],
  steps: [
    { action: '五花肉切块，冷水下锅焯水', tip: '煮出浮沫就捞出来' },
    { action: '煸炒到微焦，加酱油和水', heat: '中火' },
    { action: '小火炖', heat: '小火', timers: [{ label: '炖好', seconds: 1800, remind: '该收汁了' }], tip: '汤剩三分之一' },
    { action: '大火收汁出锅', heat: '大火' },
  ],
  qa: [],
};

test('自然语言路由：问句 → 问一句；短的像菜名但库里没有 → 提示；带引导词的菜名 → 走切菜', async () => {
  const scripted = ['番茄炒蛋怎么做', '梅菜扣肉', '没有生抽', '呃'];
  const { controller, view, log } = makeCook({ listen: (n) => scripted[n - 1] });
  controller.load('tomato-egg');
  let n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['先看步骤要点。', '蛋液打匀起小泡更蓬松。'], '问句（不是指令、不是菜名）→ 当问题问，无模型降级读要点');
  n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['菜谱库里没有梅菜扣肉。'], '短的、像菜名、库里没有、又没有模型 → 提示');
  n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['先看步骤要点。', '蛋液打匀起小泡更蓬松。'], '「没有生抽」不像菜名 → 当问题问');
  n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['第 1 步，番茄切块，鸡蛋加少许盐打散。', '蛋液打匀起小泡更蓬松。'], '太短的闲话 → 重复当前步骤');
  assert.equal(view.recipeId, 'tomato-egg');
  assert.equal(view.phase, PHASES.COOKIE ?? PHASES.COOKING);
});

test('库里没有的菜：「跟做梅菜扣肉」→ 用 createRecipe 整理 → 入库后立刻可跟做；整理失败 / 超时 → 提示换菜；期间计时照跑、不重复整理', async () => {
  let library = builtinRecipes();
  let release = null;
  const calls = [];
  const ok = makeCook({
    recipes: () => library,
    createRecipe: (name) => { calls.push(name); return new Promise((r) => { release = r; }); },
    listen: (n) => ['跟做梅菜扣肉', '跟做梅菜扣肉', '再来一份梅菜扣肉'][n - 1],
  });
  const { controller, view, log, clock } = ok;
  controller.load('tomato-egg');
  controller.next(); // 第 2 步带 10 秒计时
  const n = log.speak.length;
  controller.voiceWakeup();
  await flush(); await flush();
  assert.deepEqual(log.speak.slice(n), ['菜谱库里没有梅菜扣肉，按家常做法整理一份，稍等。']);
  assert.equal(view.creating, true);
  assert.deepEqual(calls, ['梅菜扣肉']);
  // 整理中再次说同一道：不重复整理
  const m = log.speak.length;
  controller.voiceWakeup();
  await flush(); await flush();
  assert.deepEqual(log.speak.slice(m), ['正在整理，稍等。']);
  assert.deepEqual(calls, ['梅菜扣肉']);
  assert.equal(view.creating, true, '第二次唤醒不打断进行中的整理');
  // 计时照跑：10 秒到点自动推进
  await clock.advance(10_000);
  assert.equal(view.stepIndex, 2, '整理期间到点照常自动推进');
  // 整理完成：先说「整理好了」，再进第 1 步
  library = [...builtinRecipes(), MEICAI];
  release(MEICAI);
  await flush(); await flush(); await flush();
  assert.equal(view.creating, false);
  assert.equal(view.recipeId, 'c-mckr');
  assert.equal(view.recipeName, '梅菜扣肉');
  assert.equal(view.stepIndex, 0);
  assert.equal(view.phase, PHASES.COOKING);
  assert.equal(log.speak.at(-3), '整理好了，梅菜扣肉，4 步，大约 1 小时。');
  assert.equal(log.speak.at(-2), '第 1 步，五花肉切块，冷水下锅焯水。');

  // 整理失败：提示换菜，跟做不受影响
  const bad = makeCook({ createRecipe: async () => null, listen: () => '跟做梅菜扣肉' });
  bad.controller.load('tomato-egg');
  const k = bad.log.speak.length;
  await bad.controller.voiceWakeup(); await flush(); await flush();
  assert.deepEqual(bad.log.speak.slice(k), ['菜谱库里没有梅菜扣肉，按家常做法整理一份，稍等。', '这道菜没整理出来，换个菜吧。']);
  assert.equal(bad.view.creating, false);
  assert.equal(bad.view.recipeId, 'tomato-egg');
  assert.equal(bad.view.phase, PHASES.COOKING);

  // 整理挂起：20 秒后放弃，不留句柄
  const slow = makeCook({ createRecipe: () => new Promise(() => {}), listen: () => '跟做梅菜扣肉' });
  slow.controller.load('tomato-egg');
  const j = slow.log.speak.length;
  await slow.controller.voiceWakeup(); await flush(); await flush();
  assert.equal(slow.view.creating, true);
  await slow.clock.advance(GENERATE_TIMEOUT_MS);
  assert.deepEqual(slow.log.speak.slice(j), ['菜谱库里没有梅菜扣肉，按家常做法整理一份，稍等。', '这道菜没整理出来，换个菜吧。']);
  assert.equal(slow.view.creating, false);
  assert.equal(slow.clock.pendingCount, 0);
});

test('出锅后：打分 / 备注 → 写进 cc.stats.v1 最新一笔；再做同一道菜 → 开场提醒上次备注；跟做中先说的备注出锅时一并记下', async () => {
  const scripted = ['三分', '备注少放盐', '两分'];
  const { controller, view, platform, log } = makeCook({ listen: (n) => scripted[n - 1] });
  controller.load('tomato-egg');
  assert.equal(view.memo, '');
  controller.jump(5);
  controller.next();
  assert.equal(view.phase, PHASES.FINISHED);
  let n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['记下了，3 分。']);
  assert.equal(view.score, 3);
  assert.equal(loadStats(platform.storage).history[0].rating, 3);
  n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['记下了。']);
  assert.equal(loadStats(platform.storage).history[0].note, '少放盐');
  // 再打一次分：覆盖
  await controller.voiceWakeup(); await flush();
  assert.equal(loadStats(platform.storage).history[0].rating, 2);
  assert.match(view.hint, /打分/);
  // 第二次做同一道：开场先提醒上次备注，页面上也看得到
  n = log.speak.length;
  controller.load('tomato-egg');
  assert.equal(log.speak[n], '上次你备注：少放盐。');
  assert.equal(log.speak[n + 1], '第 1 步，番茄切块，鸡蛋加少许盐打散。');
  assert.equal(view.memo, '少放盐');
  assert.equal(view.score, null, '新一轮的打分从空开始');

  // 跟做中说的备注：出锅时写进这一笔
  const mid = makeCook({ listen: () => '下次少糖' });
  mid.controller.load('tomato-egg');
  const k = mid.log.speak.length;
  await mid.controller.voiceWakeup(); await flush();
  assert.deepEqual(mid.log.speak.slice(k), ['记下了。']);
  mid.controller.jump(5);
  mid.controller.next();
  assert.equal(loadStats(mid.platform.storage).history[0].note, '少糖');

  // 出锅前打分：提示出锅后再打
  const early = makeCook({ listen: () => '打三分' });
  early.controller.load('tomato-egg');
  const j = early.log.speak.length;
  await early.controller.voiceWakeup(); await flush();
  assert.deepEqual(early.log.speak.slice(j), ['出锅以后再打分。']);
  assert.equal(loadStats(early.platform.storage).total, 0, '没出锅不该写任何记录');
});

test('备料提醒：下一步第一次用到的主料，进入当前步骤时顺带提醒；调料不提醒；最后一步不提醒；可在 config 关闭', () => {
  const { controller, view, log } = makeCook();
  controller.load('seaweed-egg-soup');
  // 第 1 步：下一步（第 2 步）第一次用到虾皮
  assert.equal(log.speak.at(-1), '下一步用到虾皮，先备好。');
  let n = log.speak.length;
  controller.jump(2); // 第 3 步：下一步第一次用到鸡蛋
  assert.deepEqual(log.speak.slice(n), ['第 3 步，水开后下紫菜，大火。', '紫菜散开变绿就行。', '下一步用到鸡蛋，先备好。']);
  n = log.speak.length;
  controller.jump(3); // 第 4 步：下一步只用到香油 / 盐（调料）→ 不提醒
  assert.deepEqual(log.speak.slice(n), ['第 4 步，转小火，淋入打散的鸡蛋液，小火。', '蛋液绕圈细线淋入，蛋花更漂亮。']);
  n = log.speak.length;
  controller.jump(4); // 最后一步
  assert.equal(log.speak.slice(n).length, 1);
  assert.equal(view.stepIndex, 4);
  // 配置关闭后不再提醒
  const before = CONFIG.step.announceNextIngredients;
  CONFIG.step.announceNextIngredients = false;
  try {
    const off = makeCook();
    off.controller.load('seaweed-egg-soup');
    assert.equal(off.log.speak.at(-1), '去浮尘，汤更清。');
  } finally {
    CONFIG.step.announceNextIngredients = before;
  }
});

test('跳步 / 还剩多久 / 下一步是什么：眼睛不离锅也能问', async () => {
  const scripted = ['跳到第三步', '还剩多久', '下一步是什么', '去第 99 步', '还剩多久', '定时两分钟', '还剩多久', '下一步是什么'];
  const { controller, view, log, clock } = makeCook({ listen: (n) => scripted[n - 1] });
  controller.load('tomato-egg');
  let n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.equal(view.stepIndex, 2, '跳到第三步');
  assert.deepEqual(log.speak.slice(n), ['第 3 步，炒鸡蛋至定型盛出，大火。', '八成熟就盛，回锅再熟不显瘦老。']);
  await clock.advance(20_000);
  n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['还有 40 秒。']);
  n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['下一步，补少许油，下番茄炒出汁。']);
  await controller.voiceWakeup(); await flush();
  assert.equal(view.stepIndex, 5, '越界的跳步钳到最后一步');
  n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['这一步没有计时。']);
  n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['好，定时 2 分钟。']);
  n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['定时还有 2 分钟。']);
  n = log.speak.length;
  await controller.voiceWakeup(); await flush();
  assert.deepEqual(log.speak.slice(n), ['这已经是最后一步。']);
});

test('出锅一句话小结：有 summarize 时在出锅提示后补一句；失败 / 超时 / 没有都不影响出锅；上下文带用时 / 暂停 / 备注', async () => {
  const ok = makeCook({ summarize: async () => '蛋液嫩度刚好。' });
  ok.controller.load('tomato-egg');
  ok.controller.pause();
  await ok.clock.advance(30_000);
  ok.controller.resume();
  await ok.clock.advance(90_000); // 第 1 步没有计时：只是让用时变长
  ok.controller.jump(5);
  const n = ok.log.speak.length;
  ok.controller.next();
  await flush();
  assert.equal(ok.view.phase, PHASES.FINISHED);
  assert.deepEqual(ok.log.speak.slice(n), [`${FINISH_TEXT}。`, '蛋液嫩度刚好。']);
  const ctx = ok.log.summarize[0];
  assert.equal(ctx.name, '番茄炒蛋');
  assert.equal(ctx.plannedMinutes, 3);
  assert.equal(ctx.minutes, 2, '实际用时按分钟向下取整');
  assert.equal(ctx.pauses, 1);
  assert.equal(ctx.awayCount, 0);
  assert.equal(ctx.note, '');

  const none = makeCook();
  none.controller.load('tomato-egg');
  none.controller.jump(5);
  const k = none.log.speak.length;
  none.controller.next();
  assert.deepEqual(none.log.speak.slice(k), [`${FINISH_TEXT}。`]);

  const slow = makeCook({ summarize: () => new Promise(() => {}) });
  slow.controller.load('tomato-egg');
  slow.controller.jump(5);
  const j = slow.log.speak.length;
  slow.controller.next();
  await slow.clock.advance(SUMMARY_TIMEOUT_MS);
  assert.deepEqual(slow.log.speak.slice(j), [`${FINISH_TEXT}。`], '超时就不说');
  assert.equal(slow.clock.pendingCount, 0);
  assert.equal(slow.view.phase, PHASES.FINISHED);

  const bad = makeCook({ summarize: async () => { throw new Error('model down'); } });
  bad.controller.load('tomato-egg');
  bad.controller.jump(5);
  const i = bad.log.speak.length;
  bad.controller.next();
  await flush();
  assert.deepEqual(bad.log.speak.slice(i), [`${FINISH_TEXT}。`]);
  assert.equal(bad.view.weekCount, 1, '出锅记录照常写');
});

// ───────── 全流程集成 ─────────

test('全流程：3 道内置菜谱从开火到出锅完整跟做（假时钟推进，每一步都朗读到）', async () => {
  for (const recipe of builtinRecipes()) {
    const { controller, view, log, clock, platform } = makeCook();
    controller.load(recipe.id);
    let guard = 0;
    while (view.phase !== PHASES.FINISHED && guard < 300) {
      guard += 1;
      const pending = view.timers.filter((t) => !t.done);
      if (pending.length) await clock.advance(Math.min(...pending.map((t) => t.remainMs)) + 1);
      else controller.next();
    }
    assert.equal(view.phase, PHASES.FINISHED, recipe.id);
    assert.ok(guard < 300, `${recipe.id} 没有陷入死循环`);
    for (const line of speechOf(recipe)) assert.ok(log.speak.includes(line), `${recipe.id} 缺朗读：${line}`);
    assert.equal(view.stepIndex, recipe.steps.length - 1);
    assert.equal(clock.pendingCount, 0, '出锅后不留句柄');
    const stats = loadStats(platform.storage);
    assert.equal(stats.history[0].recipeId, recipe.id);
    assert.equal(view.weekCount, 1);
  }
});

test('unload：停止播报、取消监听、清空句柄；重复 hide/unload 安全；迟到的到点不会说话', async () => {
  let release = null;
  const { controller, view, log, speakers, clock } = makeCook({ listen: () => new Promise((r) => { release = r; }) });
  controller.load('tomato-egg');
  controller.next();
  controller.voiceWakeup();
  controller.unload();
  assert.equal(clock.pendingCount, 0);
  assert.equal(speakers[0].stopped, true);
  release('下一步');
  await flush();
  await flush();
  assert.equal(view.stepIndex, 1);
  const n = log.speak.length;
  await clock.advance(10 * 60_000);
  assert.equal(log.speak.length, n, '卸载后不再有任何播报');
  controller.hide();
  controller.unload();
  assert.equal(clock.pendingCount, 0);
});

// ───────── 视觉（辅助，2027-01-01）：看一眼熟没熟 ─────────

test('看一眼：先应一声 → 拍照判熟没熟 → 念结论（只是建议，不自动推进）；计时照常；页面提示可以说「看一眼」', async () => {
  const calls = [];
  const ok = makeCook({ listen: () => '看一眼', look: async (c) => { calls.push(c); return { verdict: 'not_yet', text: '还差点，边缘还没凝固，再等半分钟。' }; } });
  ok.controller.load('tomato-egg');
  ok.controller.jump(1); // 第 2 步「热锅倒油，倒入蛋液」10 秒
  assert.ok(ok.view.hint.includes('看一眼'), ok.view.hint);
  const n = ok.log.speak.length;
  await ok.controller.voiceWakeup(); await flush();
  assert.deepEqual(ok.log.speak.slice(n), ['好，看一眼。', '还差点，边缘还没凝固，再等半分钟。']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].recipe.id, 'tomato-egg');
  assert.equal(calls[0].stepIndex, 1, '按当前步骤判');
  assert.equal(ok.view.stepIndex, 1, '结论只是建议，推进与否由用户决定');
  assert.equal(ok.view.looking, false);
  // 计时照常：第 2 步 10 秒到点自动进第 3 步
  await ok.clock.advance(10000);
  assert.equal(ok.view.stepIndex, 2);
  assert.equal(ok.log.look.length, 1);
});

test('看一眼的降级：没有 look / 环境看不了 → 「看不了」+ 要点；拍了没判出来 → 「没看清楚」+ 要点；没有要点 → 按时间来；出锅后 → 不用看了', async () => {
  const none = makeCook({ listen: () => '熟了没' });
  none.controller.load('tomato-egg');
  const n = none.log.speak.length;
  await none.controller.voiceWakeup(); await flush();
  assert.deepEqual(none.log.speak.slice(n), ['看不了，蛋液打匀起小泡更蓬松。']);

  const denied = makeCook({ listen: () => '看看', look: async () => { throw Object.assign(new Error('denied'), { code: 'CAMERA_DENIED', unavailable: true }); } });
  denied.controller.load('tomato-egg');
  const d = denied.log.speak.length;
  await denied.controller.voiceWakeup(); await flush();
  assert.deepEqual(denied.log.speak.slice(d), ['好，看一眼。', '看不了，蛋液打匀起小泡更蓬松。'], '权限 / 模型这类异步才知道的失败：先应了声再改口');

  // 环境明摆着看不了（没相机 / 预览沙箱）：不该先应一声
  const sandbox = makeCook({ listen: () => '看一眼', look: async () => ({ verdict: 'ok', text: 'x' }), lookAvailable: () => false });
  sandbox.controller.load('tomato-egg');
  const sb = sandbox.log.speak.length;
  await sandbox.controller.voiceWakeup(); await flush();
  assert.deepEqual(sandbox.log.speak.slice(sb), ['看不了，蛋液打匀起小泡更蓬松。']);
  assert.equal(sandbox.log.look.length, 0, '没开相机');
  assert.equal(sandbox.view.looking, false);

  const failed = makeCook({ listen: () => '好了没', look: async () => { throw Object.assign(new Error('model down'), { code: 'REQUEST_FAILED' }); } });
  failed.controller.load('tomato-egg');
  const f = failed.log.speak.length;
  await failed.controller.voiceWakeup(); await flush();
  assert.deepEqual(failed.log.speak.slice(f), ['好，看一眼。', '没看清楚，蛋液打匀起小泡更蓬松。']);
  assert.equal(failed.view.phase, PHASES.COOKING, '跟做不受影响');

  // 这一步没有要点 → 「按时间来」
  const plain = { id: 'p1', name: '白煮蛋', tags: ['早餐'], minutes: 5, ingredients: [{ name: '鸡蛋' }], steps: [{ action: '鸡蛋冷水下锅' }, { action: '煮八分钟捞出' }], qa: [] };
  const noTip = makeCook({ recipes: [plain], listen: () => '看一眼', look: async () => { throw Object.assign(new Error('x'), { code: 'REQUEST_FAILED' }); } });
  noTip.controller.load('p1');
  const t = noTip.log.speak.length;
  await noTip.controller.voiceWakeup(); await flush();
  assert.deepEqual(noTip.log.speak.slice(t), ['好，看一眼。', '没看清楚，按时间来。']);

  // 出锅后：不拍
  const done = makeCook({ listen: () => '看一眼', look: async () => ({ verdict: 'ok', text: '到位了。' }) });
  done.controller.load('tomato-egg');
  done.controller.jump(5);
  done.controller.next();
  assert.equal(done.view.phase, PHASES.FINISHED);
  const m = done.log.speak.length;
  await done.controller.voiceWakeup(); await flush();
  assert.equal(done.log.speak.slice(m)[0], '出锅啦，不用看了。');
  assert.equal(done.log.look.length, 0, '出锅后不拍');
});

test('看一眼挂着不回：20 秒后降级、不留句柄；看的期间再说不重复拍；看的几秒里用户翻了步骤 → 说清是哪一步的结论；主页意图在跟做页有提示', async () => {
  const slow = makeCook({ listen: () => '看一眼', look: () => new Promise(() => {}) });
  slow.controller.load('tomato-egg');
  const k = slow.log.speak.length;
  await slow.controller.voiceWakeup(); await flush();
  assert.deepEqual(slow.log.speak.slice(k), ['好，看一眼。']);
  assert.equal(slow.view.looking, true);
  assert.equal(slow.view.hint, '看一眼中 · 稍等');
  await slow.controller.voiceWakeup(); await flush();
  assert.equal(slow.log.speak.at(-1), '正在看，稍等。');
  assert.equal(slow.log.look.length, 1, '不重复拍');
  await slow.clock.advance(LOOK_TIMEOUT_MS);
  assert.equal(slow.log.speak.at(-1), '没看清楚，蛋液打匀起小泡更蓬松。');
  assert.equal(slow.view.looking, false);
  assert.equal(slow.clock.pendingCount, 0, '降级后不留句柄');

  let release = null;
  const moved = makeCook({ listen: () => '看一眼', look: () => new Promise((r) => { release = r; }) });
  moved.controller.load('tomato-egg');
  await moved.controller.voiceWakeup(); await flush();
  moved.controller.next(); // 用户点头到了第 2 步
  release({ verdict: 'ok', text: '到位了，可以下一步。' });
  await flush();
  assert.equal(moved.log.speak.at(-1), '第1步，到位了，可以下一步。');
  assert.equal(moved.view.stepIndex, 1, '结论不会把用户拉回去');

  const home = makeCook({ listen: () => '看看能做什么' });
  home.controller.load('tomato-egg');
  const h = home.log.speak.length;
  await home.controller.voiceWakeup(); await flush();
  assert.equal(home.log.speak.slice(h)[0], '看食材回主页再说，现在说「看一眼」我看锅里的。');
});

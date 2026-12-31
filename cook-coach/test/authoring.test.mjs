import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeRecipe, createAuthoring, AUTHORING } from '../lib/authoring.js';
import { validateRecipe } from '../lib/recipes.js';
import { matchCommand } from '../lib/commands.js';

const flush = () => new Promise((r) => setImmediate(r));

const STEPS = ['五花肉切块，冷水下锅焯水', '煸炒到微焦，加酱油和水', '小火炖一个小时', '大火收汁出锅'];

function goodRaw(name = '外公的红烧肉') {
  return {
    name, tags: ['家常'], minutes: 70,
    ingredients: [{ name: '五花肉', amount: '500 克' }, { name: '酱油', amount: '2 勺' }],
    steps: [
      { action: '五花肉切块，冷水下锅焯水', heat: '大火', seconds: 300, tip: '煮出浮沫就捞出来' },
      { action: '煸炒到微焦，加酱油和水', heat: '中火' },
      { action: '小火炖一个小时', heat: '小火', timers: [{ label: '炖好', seconds: 3600, remind: '该收汁了' }], tip: '汤剩三分之一' },
      { action: '大火收汁出锅', heat: '大火' },
    ],
    qa: [{ q: '要不要焯水', a: '焯一下去腥，汤更清。' }],
  };
}

function makeDeps(overrides = {}) {
  const calls = { generate: [], add: [] };
  const store = [];
  const deps = {
    generate: async (args) => { calls.generate.push(args); return goodRaw(args.name); },
    add: (recipe) => { calls.add.push(recipe); if (store.some((r) => r.name === recipe.name)) return { ok: false, reason: 'duplicate-name' }; store.push(recipe); return { ok: true, recipe }; },
    findByName: (name) => store.find((r) => r.name === name) || null,
    now: () => 7,
    ...overrides,
  };
  return { deps, calls, store };
}

// ───────── composeRecipe：整理 → 收拾 → 校验 → 重试 → 入库 ─────────

test('composeRecipe：模型一次整理好 → 入库，返回 mode=model；入库前过了 schema', async () => {
  const { deps, calls } = makeDeps();
  const result = await composeRecipe({ name: '外公的红烧肉', steps: STEPS, source: 'dictation' }, deps);
  assert.equal(result.mode, 'model');
  assert.equal(result.recipe.name, '外公的红烧肉');
  assert.equal(result.recipe.custom, true);
  assert.equal(result.recipe.source, 'dictation');
  assert.equal(validateRecipe(result.recipe), null);
  assert.equal(calls.generate.length, 1);
  assert.equal(calls.generate[0].feedback, undefined);
  assert.deepEqual(calls.generate[0].steps, STEPS);
  assert.equal(calls.add.length, 1);
});

test('composeRecipe：第一次整理得不合法 → 带着问题重试一次；两次都不行 → 按原话记成朴素菜谱', async () => {
  const outputs = [{ ...goodRaw(), steps: goodRaw().steps.slice(0, 1) }, goodRaw()];
  const { deps, calls, store } = makeDeps({ generate: async (args) => { calls.generate.push(args); return outputs[calls.generate.length - 1]; } });
  const result = await composeRecipe({ name: '外公的红烧肉', steps: STEPS, source: 'dictation' }, deps);
  assert.equal(result.mode, 'model');
  assert.equal(calls.generate.length, 2);
  assert.match(calls.generate[1].feedback.join('；'), /至少 2 步/);
  assert.equal(store.length, 1, '不合法的那次没有入库');

  // 两次都不行 → 朴素菜谱
  const bad = makeDeps({ generate: async () => ({ name: 'x' }) });
  const plain = await composeRecipe({ name: '外公的红烧肉', steps: STEPS, source: 'dictation' }, bad.deps);
  assert.equal(plain.mode, 'plain');
  assert.equal(plain.recipe.plain, true);
  assert.deepEqual(plain.recipe.steps.map((s) => s.action), STEPS);
  assert.equal(validateRecipe(plain.recipe), null);
  assert.ok(plain.reason, '带上失败原因');
});

test('composeRecipe：模型不可用 / 抛错 → 不无谓重试；有口述就兜底，没有口述（只报名字）就返回 null', async () => {
  let unavailableCalls = 0;
  const unavailable = makeDeps({ generate: async () => { unavailableCalls += 1; throw Object.assign(new Error('down'), { code: 'MODEL_UNAVAILABLE' }); } });
  const withSteps = await composeRecipe({ name: '外公的红烧肉', steps: STEPS }, unavailable.deps);
  assert.equal(withSteps.mode, 'plain');
  assert.equal(unavailableCalls, 1, '模型不可用不重试');

  const noSteps = await composeRecipe({ name: '梅菜扣肉', steps: [] }, unavailable.deps);
  assert.equal(noSteps.recipe, null);
  assert.equal(noSteps.reason, 'MODEL_UNAVAILABLE');

  // 输出不是 JSON：重试一次
  const flaky = makeDeps({ generate: async (args) => { flaky.calls.generate.push(args); return flaky.calls.generate.length === 1 ? '好的，这是菜谱' : goodRaw('梅菜扣肉'); } });
  const retry = await composeRecipe({ name: '梅菜扣肉', steps: [] }, flaky.deps);
  assert.equal(retry.mode, 'model');
  assert.equal(retry.recipe.name, '梅菜扣肉');
  assert.equal(flaky.calls.generate.length, 2);
});

test('composeRecipe：入库时的同名 / 满了 / 存储坏 → 原因带回；同名且库里已有这道 → 直接用已有的', async () => {
  const taken = makeDeps();
  taken.store.push({ ...goodRaw(), id: 'c-existing', custom: true });
  const reused = await composeRecipe({ name: '外公的红烧肉', steps: [] }, taken.deps);
  assert.equal(reused.recipe.id, 'c-existing');
  assert.equal(reused.reused, true);

  const full = makeDeps({ add: () => ({ ok: false, reason: 'full' }) });
  const r = await composeRecipe({ name: '梅菜扣肉', steps: [] }, full.deps);
  assert.equal(r.recipe, null);
  assert.equal(r.reason, 'full');
});

// ───────── createAuthoring：口述自创菜谱的引导式对话 ─────────

function makeAuthoring(overrides = {}) {
  const log = { say: [], compose: [] };
  const patches = [];
  const view = {};
  const deps = {
    setData: (patch) => { patches.push(patch); Object.assign(view, patch); },
    say: (text) => log.say.push(text),
    compose: async (args) => { log.compose.push(args); return { recipe: { ...goodRaw(args.name), id: 'c-1', custom: true }, mode: 'model' }; },
    exists: () => false,
    ...overrides,
  };
  const authoring = createAuthoring(deps);
  return { authoring, log, view, patches };
}

test('口述自创菜谱：菜名 → 逐步口述 → 「好了」→ 整理入库；每一步都有短应答，提示都以句号结尾', async () => {
  let release = null;
  const { authoring, log, view } = makeAuthoring({ compose: (args) => { log.compose.push(args); return new Promise((r) => { release = r; }); } });
  assert.equal(authoring.active, false);
  authoring.start();
  assert.equal(authoring.active, true);
  assert.equal(view.phase, AUTHORING.NAME);
  assert.deepEqual(log.say, ['新菜谱，先说菜名。']);
  authoring.feed('叫外公的红烧肉');
  assert.equal(view.name, '外公的红烧肉', '去掉「叫」');
  assert.equal(view.phase, AUTHORING.STEPS);
  assert.deepEqual(log.say.slice(-1), ['好，外公的红烧肉。说第一步，每说完一步我应一声，都说完了说「好了」。']);
  authoring.feed('五花肉切块，冷水下锅焯水。');
  authoring.feed('煸炒到微焦，加酱油和水');
  authoring.feed('小火炖一个小时，大火收汁出锅');
  assert.deepEqual(view.steps, ['五花肉切块，冷水下锅焯水', '煸炒到微焦，加酱油和水', '小火炖一个小时，大火收汁出锅']);
  assert.deepEqual(log.say.slice(-3), ['第 1 步。', '第 2 步。', '第 3 步。']);
  const dictated = [...view.steps];
  authoring.feed('好了');
  await flush();
  assert.equal(view.phase, AUTHORING.COMPOSING, '整理中（页面显示稍等）');
  assert.equal(view.busy, true);
  assert.equal(authoring.feed('再插一句'), false, '整理中不再接受输入');
  release({ recipe: { ...goodRaw('外公的红烧肉'), id: 'c-1', custom: true }, mode: 'model' });
  await flush(); await flush(); await flush();
  assert.equal(authoring.active, false);
  assert.equal(view.phase, AUTHORING.IDLE);
  assert.deepEqual(log.compose, [{ name: '外公的红烧肉', steps: dictated }]);
  assert.deepEqual(log.say.slice(-2), ['记下了 3 步，整理一下，稍等。', '整理好了，外公的红烧肉，4 步，大约 1 小时 10 分钟。说「跟做外公的红烧肉」开始。']);
  assert.ok(log.say.every((s) => /[。！？]$/.test(s)), '朗读文本都以句末标点结尾');
});

test('口述自创菜谱：模型不可用 → 按原话记下并说明不计时；彻底失败 → 提示稍后再试', async () => {
  const plain = makeAuthoring({ compose: async () => ({ recipe: { name: '妈妈的蒸蛋', steps: new Array(2).fill(0).map(() => ({})), plain: true }, mode: 'plain' }) });
  plain.authoring.start();
  plain.authoring.feed('妈妈的蒸蛋');
  plain.authoring.feed('两个蛋打散加温水');
  plain.authoring.feed('盖盘子上锅蒸十分钟');
  plain.authoring.feed('说完了');
  await flush(); await flush(); await flush(); await flush();
  assert.equal(plain.view.phase, AUTHORING.IDLE);
  assert.deepEqual(plain.log.say.slice(-1), ['妈妈的蒸蛋先按你说的原话记下了，2 步，不计时。说「跟做妈妈的蒸蛋」开始。']);

  const failed = makeAuthoring({ compose: async () => ({ recipe: null, reason: 'full' }) });
  failed.authoring.start();
  failed.authoring.feed('x 菜');
  failed.authoring.feed('步骤一');
  failed.authoring.feed('步骤二');
  failed.authoring.feed('结束');
  await flush(); await flush(); await flush(); await flush();
  assert.equal(failed.view.phase, AUTHORING.IDLE);
  assert.deepEqual(failed.log.say.slice(-1), ['没记下来，稍后再试。']);
});

test('口述自创菜谱：菜名已存在 → 换名字；不足两步说「好了」→ 让他接着说；取消 / 没听到；最多 20 步；整理超时', async () => {
  const taken = makeAuthoring({ exists: (name) => name === '番茄炒蛋' });
  taken.authoring.start();
  taken.authoring.feed('番茄炒蛋');
  assert.equal(taken.view.phase, AUTHORING.NAME, '留在「说菜名」');
  assert.deepEqual(taken.log.say.slice(-1), ['已经有这道菜了，换个名字。']);

  const a = makeAuthoring();
  a.authoring.start();
  a.authoring.feed('随便');
  a.authoring.feed('只有一步');
  a.authoring.feed('好了');
  assert.equal(a.view.phase, AUTHORING.STEPS);
  assert.deepEqual(a.log.say.slice(-1), ['至少说两步，接着说。']);
  // 没听到：提醒一次；连续两次没听到 → 取消
  a.authoring.feed(null);
  assert.deepEqual(a.log.say.slice(-1), ['没听到，再说一遍。']);
  a.authoring.feed('');
  assert.equal(a.authoring.active, false);
  assert.deepEqual(a.log.say.slice(-1), ['好，不记了。']);
  // 取消
  const b = makeAuthoring();
  b.authoring.start();
  b.authoring.feed('一道菜');
  b.authoring.feed('算了');
  assert.equal(b.authoring.active, false);
  assert.deepEqual(b.log.say.slice(-1), ['好，不记了。']);
  // 最多 20 步：第 20 步后自动进入整理
  const c = makeAuthoring();
  c.authoring.start();
  c.authoring.feed('长菜');
  for (let i = 0; i < 25; i += 1) c.authoring.feed(`第 ${i} 步做法`);
  assert.equal(c.view.steps.length, 20);
  await flush(); await flush(); await flush(); await flush();
  assert.equal(c.log.compose.length, 1);
  // 整理挂起：超时后提示稍后再试，不留句柄
  const pending = new Map();
  let seq = 0;
  const d = makeAuthoring({
    compose: () => new Promise(() => {}),
    setTimer: (fn, ms) => { seq += 1; pending.set(seq, { fn, at: ms }); return seq; },
    clearTimer: (id) => pending.delete(id),
  });
  d.authoring.start();
  d.authoring.feed('慢菜');
  d.authoring.feed('步骤一');
  d.authoring.feed('步骤二');
  d.authoring.feed('好了');
  await flush(); await flush();
  assert.equal(pending.size, 1);
  const guard = [...pending.values()][0];
  assert.ok(guard.at >= 30000, `整理的保护时限要盖住两次模型调用：${guard.at}`);
  guard.fn();
  await flush(); await flush();
  assert.deepEqual(d.log.say.slice(-1), ['没记下来，稍后再试。']);
  assert.equal(pending.size, 0);
  assert.equal(d.authoring.active, false);
  // feed 之外的输入都安全
  assert.doesNotThrow(() => { const e = makeAuthoring(); e.authoring.feed('好了'); e.authoring.cancel(); });
  assert.equal(matchCommand('好了').id, 'done');
});

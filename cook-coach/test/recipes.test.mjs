import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  validateRecipe, validateRecipeList, builtinRecipes, matchDish, formatStep, totalSeconds, timersOf, stepSpeech,
  lintRecipe, lintRecipeList, newIngredientsNext, suggestByIngredients, RECIPE_STORAGE_KEY,
} from '../lib/recipes.js';
import { RECIPES } from '../data/recipes/index.js';
import { CONFIG, fill } from '../data/config.js';

test('内置菜谱全部通过校验且 id 唯一', () => {
  assert.equal(validateRecipeList(builtinRecipes()), null);
  assert.ok(builtinRecipes().length >= 3);
  for (const recipe of builtinRecipes()) {
    assert.ok(recipe.steps.length >= 2);
    assert.ok(recipe.ingredients.length >= 1);
  }
});

test('validateRecipe：逐项拦截坏数据', () => {
  const ok = builtinRecipes()[0];
  assert.equal(validateRecipe(ok), null);
  assert.match(validateRecipe(null), /必须是对象/);
  assert.match(validateRecipe({ ...ok, id: 'Bad Id' }, { index: 2 }), /recipes\[2\]\.id/);
  assert.match(validateRecipe({ ...ok, minutes: 0 }), /minutes/);
  assert.match(validateRecipe({ ...ok, ingredients: [] }), /ingredients/);
  assert.match(validateRecipe({ ...ok, steps: [{ action: 'x' }] }), /至少 2 步/);
  assert.match(validateRecipe({ ...ok, steps: [{ action: 'x' }, { action: 'y', seconds: -5 }] }), /seconds/);
  assert.match(validateRecipe({ ...ok, steps: [{ action: 'x' }, { action: 'y', heat: '猛火' }] }), /heat/);
  assert.match(validateRecipe({ ...ok, qa: [{ q: '只问不答' }] }), /qa\[0\]/);
});

test('matchDish：全名优先，其次包含；不匹配返回 null', () => {
  const recipes = builtinRecipes();
  assert.equal(matchDish('跟做番茄炒蛋', recipes).id, 'tomato-egg');
  assert.equal(matchDish('番茄炒蛋', recipes).id, 'tomato-egg');
  assert.equal(matchDish('来一份紫菜蛋花汤', recipes).id, 'seaweed-egg-soup');
  assert.equal(matchDish('随便', recipes), null);
  assert.equal(matchDish('', recipes), null);
});

test('formatStep / totalSeconds：给跟做页的展示串与总时长', () => {
  const recipe = builtinRecipes()[0];
  assert.match(formatStep(recipe.steps[0], 0, recipe.steps.length), /^第 1 步 \/ 6 · 番茄切块/);
  assert.match(formatStep(recipe.steps[2], 2, 6), /大火$/);
  assert.equal(totalSeconds(recipe), recipe.steps.reduce((s, x) => s + (x.seconds || 0), 0));
  assert.equal(RECIPE_STORAGE_KEY, 'cc.recipes.v1');
});

// ───────── 多计时器 schema（第 1 周跟做引擎）─────────

test('timersOf：seconds 简写 = 单计时器 + 自动推进；显式 timers 默认只提醒', () => {
  // 简写：快炒步骤，到点自动进下一步
  assert.deepEqual(timersOf({ action: '炒蛋', seconds: 60, heat: '大火' }), [
    { label: '', seconds: 60, remind: '', advanceOnDone: true },
  ]);
  assert.deepEqual(timersOf({ action: '炒蛋', seconds: 60, remind: '该盛出来了' }), [
    { label: '', seconds: 60, remind: '该盛出来了', advanceOnDone: true },
  ]);
  // 没有计时
  assert.deepEqual(timersOf({ action: '切菜' }), []);
  // 显式 timers：完全按写的来，默认不推进
  const stew = { action: '炖', timers: [
    { label: '翻面', seconds: 120, advanceOnDone: true },
    { label: '炖好', seconds: 1200, remind: '该关火了' },
  ] };
  assert.deepEqual(timersOf(stew), [
    { label: '翻面', seconds: 120, remind: '', advanceOnDone: true },
    { label: '炖好', seconds: 1200, remind: '该关火了', advanceOnDone: false },
  ]);
});

test('validateRecipe：timers 每步 0–2 个、seconds 为正数、与 seconds 简写互斥、字段类型', () => {
  const ok = builtinRecipes()[0];
  const withStep = (step) => ({ ...ok, steps: [{ action: '切菜' }, step] });
  assert.equal(validateRecipe(withStep({ action: '炖', timers: [{ seconds: 600 }] })), null);
  assert.equal(validateRecipe(withStep({ action: '炖', timers: [] })), null);
  assert.match(validateRecipe(withStep({ action: '炖', timers: [{ seconds: 1 }, { seconds: 2 }, { seconds: 3 }] })), /steps\[1\]\.timers 最多 2 个/);
  assert.match(validateRecipe(withStep({ action: '炖', timers: [{ seconds: 0 }] })), /steps\[1\]\.timers\[0\]\.seconds/);
  assert.match(validateRecipe(withStep({ action: '炖', timers: [{ label: 'x' }] })), /steps\[1\]\.timers\[0\]\.seconds/);
  assert.match(validateRecipe(withStep({ action: '炖', seconds: 60, timers: [{ seconds: 60 }] })), /seconds 与 timers 只能二选一/);
  assert.match(validateRecipe(withStep({ action: '炖', timers: [{ seconds: 60, advanceOnDone: 'yes' }] })), /advanceOnDone/);
  assert.match(validateRecipe(withStep({ action: '炖', timers: [{ seconds: 60, label: 3 }] })), /label/);
  assert.match(validateRecipe(withStep({ action: '炖', seconds: 60, remind: 5 })), /remind/);
  assert.match(validateRecipe(withStep({ action: '炖', timers: 'nope' })), /timers 必须是数组/);
  // 旧写法完全不受影响
  assert.equal(validateRecipe(ok), null);
});

test('stepSpeech：朗读文本按句切（TTS 按句末标点出队），带步骤号/火候/要点', () => {
  const recipe = builtinRecipes()[0];
  assert.equal(stepSpeech(recipe.steps[0], 0, 6), '第 1 步，番茄切块，鸡蛋加少许盐打散。蛋液打匀起小泡更蓬松。');
  assert.equal(stepSpeech(recipe.steps[2], 2, 6), '第 3 步，炒鸡蛋至定型盛出，大火。八成熟就盛，回锅再熟不显瘦老。');
  assert.equal(stepSpeech({ action: '装盘' }, 5, 6), '第 6 步，装盘。');
});

// ───────── 数据层：配置驱动的默认值、按步覆盖、内容 lint ─────────

test('timersOf：到点推进的默认值来自 config，可按步覆盖；显式 timers[] 不受 config 影响', () => {
  assert.equal(CONFIG.step.advanceOnDone, true, '当前默认：简写步骤到点自动推进（手册「自动 next」）');
  assert.equal(timersOf({ action: '炒', seconds: 60 })[0].advanceOnDone, true);
  assert.equal(timersOf({ action: '炒', seconds: 60 }, { advanceOnDone: false })[0].advanceOnDone, false, '调用方可覆盖默认');
  assert.equal(timersOf({ action: '炖', seconds: 600, advanceOnDone: false })[0].advanceOnDone, false, '步骤级覆盖优先');
  assert.equal(timersOf({ action: '炖', seconds: 600, advanceOnDone: false }, { advanceOnDone: true })[0].advanceOnDone, false);
  assert.equal(timersOf({ action: '炖', timers: [{ seconds: 60 }] }, { advanceOnDone: true })[0].advanceOnDone, false, '显式 timers 永远按写的来');
  // schema：步骤级 advanceOnDone 必须是布尔，且不能与 timers[] 同用
  const ok = builtinRecipes()[0];
  const withStep = (step) => ({ ...ok, steps: [{ action: '切' }, step] });
  assert.match(validateRecipe(withStep({ action: '炖', seconds: 60, advanceOnDone: 'yes' })), /advanceOnDone/);
  assert.match(validateRecipe(withStep({ action: '炖', timers: [{ seconds: 60 }], advanceOnDone: true })), /写在每个计时器里/);
});

test('fill：占位符替换，缺失的键原样保留', () => {
  assert.equal(fill('第 {step} 步，{remind}', { step: 3, remind: '时间到' }), '第 3 步，时间到');
  assert.equal(fill('好，定时 {minutes} 分钟', { minutes: 2 }), '好，定时 2 分钟');
  assert.equal(fill('{missing} 保持', {}), '{missing} 保持');
});

// 一份「合格」的菜谱：所有 lint 规则都不该报
const CLEAN = {
  id: 'clean', name: '干净菜', tags: ['快手'], minutes: 10,
  ingredients: [{ name: '蛋', amount: '2 个' }, { name: '盐', amount: '少许' }],
  steps: [
    { action: '蛋打散加盐', tip: '打匀' },
    { action: '下锅炒', seconds: 60, heat: '大火', tip: '定型就盛' },
    { action: '出锅' },
  ],
  qa: [{ q: '老了怎么办', a: '早点盛。' }],
};

test('lintRecipe：合格菜谱零告警；每条内容规则各自触发', () => {
  assert.deepEqual(lintRecipe(CLEAN), { errors: [], warnings: [] });
  const w = (patch) => lintRecipe({ ...CLEAN, ...patch }).warnings.join(' | ');
  assert.match(w({ steps: [{ action: '蛋打散加盐', tip: '打匀' }, { action: '下锅炒', seconds: 60 }, { action: '出锅' }] }), /steps\[1\] 有计时但没有 tip/);
  assert.match(w({ steps: [{ action: 'x'.repeat(27), tip: '打匀' }, { action: '下锅炒', seconds: 60, heat: '大火', tip: '定型' }, { action: '出锅' }] }), /action 27 字/);
  assert.match(w({ steps: [{ action: '蛋打散加盐', tip: 't'.repeat(41) }, { action: '下锅炒', seconds: 60, heat: '大火', tip: '定型' }, { action: '出锅' }] }), /tip 41 字/);
  assert.match(w({ minutes: 0.5 }), /minutes=0.5 小于计时总和/);
  assert.match(w({ ingredients: [...CLEAN.ingredients, { name: '糖', amount: '1 勺' }] }), /食材「糖」没有出现在任何步骤/);
  assert.match(w({ tags: ['神秘标签'] }), /tags 不在词表里/);
  assert.match(w({ qa: [] }), /没有 qa/);
  assert.match(w({ steps: [{ action: '蛋打散加盐', tip: '打匀' }, { action: '炖', timers: [{ seconds: 60 }, { seconds: 120 }], tip: '别开盖' }, { action: '出锅' }] }), /每个都要有 label/);
  assert.match(w({ steps: [{ action: '蛋打散加盐', tip: '打匀' }, { action: '出锅' }] }), /步骤数 2/);
  // schema 错误 → 直接算 error，不再往下 lint
  assert.match(lintRecipe({ ...CLEAN, id: 'Bad Id' }).errors[0], /id/);
  assert.deepEqual(lintRecipe({ ...CLEAN, id: 'Bad Id' }).warnings, []);
});

// 「等状态」的步骤：到没到要看锅（水开了没、饺子浮起没、汁收浓没），时间只是参考——自动推进会让人在水没开时就下面条
test('lintRecipe：等状态的步骤（config.lint.waitStateWords）若到点自动推进 → 告警；只提醒 / advanceOnDone: false 不报', () => {
  const w = (step) => lintRecipe({ ...CLEAN, steps: [{ action: '蛋打散加盐', tip: '打匀' }, step, { action: '出锅' }] }).warnings.join(' | ');
  assert.match(w({ action: '两碗水烧开', seconds: 180, tip: '冒大泡' }), /steps\[1\]「两碗水烧开」是等状态的步骤.*advanceOnDone: false/);
  assert.deepEqual(lintRecipe({ ...CLEAN, steps: [{ action: '蛋打散加盐', tip: '打匀' }, { action: '两碗水烧开', seconds: 180, advanceOnDone: false, tip: '冒大泡' }, { action: '出锅' }] }).warnings, []);
  // 显式 timers[] 缺省只提醒 → 不报；作者硬写 advanceOnDone: true → 照样报；词出现在 label 里也算
  assert.deepEqual(lintRecipe({ ...CLEAN, steps: [{ action: '蛋打散加盐', tip: '打匀' }, { action: '加热', timers: [{ seconds: 180, label: '烧开' }], tip: '冒大泡' }, { action: '出锅' }] }).warnings, []);
  assert.match(w({ action: '加热', timers: [{ seconds: 180, label: '烧开', advanceOnDone: true }], tip: '冒大泡' }), /等状态/);
  // 固定时长的步骤（炒一分钟、腌十分钟）才是自动推进的用武之地
  assert.deepEqual(lintRecipe({ ...CLEAN, steps: [{ action: '蛋打散加盐', tip: '打匀' }, { action: '下锅炒一分钟', seconds: 60, tip: '定型就盛' }, { action: '出锅' }] }).warnings, []);
});

test('lintRecipeList：菜名重复算 error；告警带菜谱 id；内置菜谱全部干净', () => {
  const { errors, warnings } = lintRecipeList([{ ...CLEAN }, { ...CLEAN, id: 'clean-2' }, { ...CLEAN, id: 'no-qa', name: '另一道', qa: [] }]);
  assert.match(errors[0], /name 重复：干净菜/);
  assert.deepEqual(warnings.map((x) => x.id), ['no-qa']);
  assert.equal(errors.length, 1);
  assert.equal(warnings.length, 1);
  // 内置 3 道菜是数据层的样板，必须 0 error 0 warning
  assert.deepEqual(lintRecipeList(RECIPES), { errors: [], warnings: [] });
});

test('newIngredientsNext：下一步第一次用到、之前任何步骤都没出现过的主料（调料不提醒）；最后一步为空', () => {
  // 紫菜蛋花汤：鸡蛋第一次出现在第 4 步「淋入打散的鸡蛋液」→ 进入第 3 步时提醒先把蛋打散
  const soup = builtinRecipes().find((r) => r.id === 'seaweed-egg-soup');
  assert.deepEqual(newIngredientsNext(soup, 2), ['鸡蛋']);
  // 第 5 步用到的香油 / 盐是调料，不提醒
  assert.deepEqual(newIngredientsNext(soup, 3), []);
  assert.deepEqual(newIngredientsNext(soup, 4), [], '最后一步没有下一步');
  assert.deepEqual(newIngredientsNext(soup, 0), ['虾皮'], '虾皮第一次出现在第 2 步 → 进入第 1 步时提醒');
  // 多个新主料一起提醒，顺序按食材表
  const r = {
    ingredients: [{ name: '鸡蛋' }, { name: '番茄' }, { name: '葱花' }, { name: '盐' }],
    steps: [{ action: '烧水' }, { action: '下番茄和葱花，加盐' }, { action: '出锅' }],
  };
  assert.deepEqual(newIngredientsNext(r, 0), ['番茄', '葱花']);
  assert.deepEqual(newIngredientsNext(r, 9), []);
  assert.deepEqual(newIngredientsNext(null, 0), []);
});

test('totalSeconds：同一步里并行的多个计时器只取最长的（相加会把 minutes 的下限顶高）', () => {
  const recipe = { steps: [
    { action: '炖', timers: [{ label: '翻面', seconds: 120 }, { label: '炖好', seconds: 1800 }] },
    { action: '炒', seconds: 60 },
    { action: '切' },
  ] };
  assert.equal(totalSeconds(recipe), 1860);
});

test('data/recipes/：磁盘上的菜谱文件 = RECIPES 里的 id（文件名即 id，一个都不能漏登记 / 多登记）', () => {
  const dir = fileURLToPath(new URL('../data/recipes/', import.meta.url));
  const onDisk = readdirSync(dir)
    .filter((f) => f.endsWith('.js') && f !== 'index.js' && !f.startsWith('_'))
    .map((f) => f.replace(/\.js$/, ''))
    .sort();
  assert.deepEqual([...RECIPES].map((r) => r.id).sort(), onDisk);
});

// ───────── 视觉辅助（2027-01-01）：照片里认出的食材 → 库里能做的菜 ─────────

test('suggestByIngredients：按主料覆盖率找能做的菜（常备品不算、同义词归一、只认出一个不算、排序与上限）', () => {
  const list = [
    { id: 'a', name: '番茄炒蛋', minutes: 10, ingredients: [{ name: '番茄' }, { name: '鸡蛋' }, { name: '盐' }] },
    { id: 'b', name: '番茄鸡蛋汤', minutes: 10, ingredients: [{ name: '番茄' }, { name: '鸡蛋' }, { name: '盐' }, { name: '香油' }] },
    { id: 'c', name: '青椒炒肉丝', minutes: 15, ingredients: [{ name: '猪里脊' }, { name: '青椒' }, { name: '蒜' }, { name: '盐' }] },
    { id: 'd', name: '红烧肉', minutes: 90, ingredients: [{ name: '五花肉' }, { name: '冰糖' }, { name: '生抽' }] },
  ];
  const opts = { ignore: ['盐', '香油', '蒜', '冰糖', '生抽'], synonyms: { 西红柿: '番茄' } };
  const r = suggestByIngredients(list, ['西红柿', '鸡蛋'], opts);
  assert.deepEqual(r.map((x) => x.recipe.id), ['a', 'b'], '西红柿 → 番茄；两道都是 2/2 主料，用时相同按原顺序');
  assert.deepEqual(r[0].matched, ['番茄', '鸡蛋']);
  assert.equal(r[0].coverage, 1);
  // 只认出一半主料（1/2）不够；阈值调低才算
  assert.deepEqual(suggestByIngredients(list, ['鸡蛋'], opts), []);
  assert.deepEqual(suggestByIngredients(list, ['鸡蛋'], { ...opts, minCoverage: 0.5 }).map((x) => x.recipe.id), ['a', 'b']);
  // 只认出常备品 → 空；空白 / 空串 / 单字噪音不影响
  assert.deepEqual(suggestByIngredients(list, ['盐', '生抽'], opts), []);
  assert.deepEqual(suggestByIngredients(list, [' 西红柿 ', '鸡蛋', '蛋', ''], opts).map((x) => x.recipe.id), ['a', 'b']);
  // 「五花肉」能对上「五花肉」；「猪肉」对不上「猪里脊」「五花肉」（不包含）
  assert.deepEqual(suggestByIngredients(list, ['五花肉'], opts).map((x) => x.recipe.id), ['d']);
  assert.deepEqual(suggestByIngredients(list, ['猪肉'], opts), []);
  // 覆盖率高的在前，其次用时短的在前；max 截断
  const many = suggestByIngredients(list, ['西红柿', '鸡蛋', '五花肉', '猪里脊'], { ...opts, max: 3 });
  assert.deepEqual(many.map((x) => x.recipe.id), ['a', 'b', 'd'], 'a / b / d 都过了阈值（c 只有 1/2 不算），a / b 用到 2 种认出的食材排在 d 前面；max 截掉的是 c 之后的');
  assert.deepEqual(suggestByIngredients(list, ['西红柿', '鸡蛋', '五花肉', '猪里脊'], { ...opts, max: 4, minCoverage: 0.5 }).map((x) => x.recipe.id), ['a', 'b', 'd', 'c'], '阈值放宽后 c 进来，但覆盖率 0.5 排在三个 100% 后面');
});

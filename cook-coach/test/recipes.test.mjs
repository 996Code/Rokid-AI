import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateRecipe, validateRecipeList, builtinRecipes, matchDish, formatStep, totalSeconds, timersOf, stepSpeech, RECIPE_STORAGE_KEY,
} from '../lib/recipes.js';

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

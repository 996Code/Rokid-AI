import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateRecipe, validateRecipeList, builtinRecipes, matchDish, formatStep, totalSeconds, RECIPE_STORAGE_KEY,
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

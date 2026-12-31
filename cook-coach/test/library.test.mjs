import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RECIPE_STORAGE_KEY, MAX_CUSTOM, loadCustomRecipes, saveCustomRecipes, addCustomRecipe, removeCustomRecipe,
  allRecipes, sortForHome, byTag, categoryList, slugFor, plainRecipe, normalizeGenerated,
} from '../lib/library.js';
import { builtinRecipes, validateRecipe } from '../lib/recipes.js';
import { recordCompletion, annotateLast } from '../lib/stats.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); }, removeItem: (k) => { map.delete(k); } };
}

const CUSTOM = {
  id: 'c-123', name: '妈妈牌炖蛋', tags: ['家常'], minutes: 15,
  ingredients: [{ name: '鸡蛋', amount: '2 个' }, { name: '温水', amount: '1 碗' }],
  steps: [
    { action: '鸡蛋打散，加温水搅匀', tip: '水是蛋液的 1.5 倍' },
    { action: '盖上盘子，上锅蒸', heat: '中火', timers: [{ label: '蒸好', seconds: 720, remind: '该出锅了' }], tip: '表面凝固、晃中心不流动' },
    { action: '出锅淋酱油', heat: '关火' },
  ],
  qa: [{ q: '为什么有蜂窝', a: '用温水、盖盘子、中火蒸。' }],
};

test('loadCustomRecipes：空 / 损坏 / 无存储都安全；坏条目被丢弃并截断到上限', () => {
  assert.equal(RECIPE_STORAGE_KEY, 'cc.recipes.v1');
  assert.deepEqual(loadCustomRecipes(memoryStorage()), []);
  assert.deepEqual(loadCustomRecipes(memoryStorage({ [RECIPE_STORAGE_KEY]: 'not json' })), []);
  assert.deepEqual(loadCustomRecipes(null), []);
  const raw = JSON.stringify({ version: 1, recipes: [CUSTOM, { id: 'Bad Id', name: 'x' }, null, { ...CUSTOM, id: 'c-456', name: '另一道' }] });
  const list = loadCustomRecipes(memoryStorage({ [RECIPE_STORAGE_KEY]: raw }));
  assert.deepEqual(list.map((r) => r.id), ['c-123', 'c-456']);
  const many = { version: 1, recipes: Array.from({ length: MAX_CUSTOM + 5 }, (_, i) => ({ ...CUSTOM, id: `c-${i}`, name: `菜 ${i}` })) };
  assert.equal(loadCustomRecipes(memoryStorage({ [RECIPE_STORAGE_KEY]: JSON.stringify(many) })).length, MAX_CUSTOM);
});

test('addCustomRecipe：校验、查重、入库；同名 / 坏数据 / 满了都拒绝并给出原因', () => {
  const store = memoryStorage();
  const r1 = addCustomRecipe(CUSTOM, store);
  assert.equal(r1.ok, true);
  assert.equal(r1.recipe.custom, true);
  assert.match(r1.recipe.id, /^c-[a-z0-9]+$/, 'id 由菜名生成，不信任输入里的 id');
  assert.deepEqual(loadCustomRecipes(store).map((x) => x.id), [r1.recipe.id]);

  // 与内置同名：拒绝（语音「跟做番茄炒蛋」不能有歧义）
  const dup = addCustomRecipe({ ...CUSTOM, id: 'c-999', name: '番茄炒蛋' }, store);
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'duplicate-name');
  // 与已有自创同名：拒绝
  const dup2 = addCustomRecipe({ ...CUSTOM, id: 'c-998' }, store);
  assert.equal(dup2.reason, 'duplicate-name');
  // 坏数据：拒绝
  const bad = addCustomRecipe({ ...CUSTOM, id: 'c-997', name: '坏数据', steps: [{ action: '只有一步' }] }, store);
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'invalid');
  // id 撞车但名字不撞：自动换 id，照常入库
  const clash = addCustomRecipe({ ...CUSTOM, name: '换 id 的菜' }, store);
  assert.equal(clash.ok, true);
  assert.notEqual(clash.recipe.id, r1.recipe.id);
  assert.equal(loadCustomRecipes(store).length, 2);

  // 满了：拒绝
  const full = memoryStorage({ [RECIPE_STORAGE_KEY]: JSON.stringify({ version: 1, recipes: Array.from({ length: MAX_CUSTOM }, (_, i) => ({ ...CUSTOM, id: `c-${i}`, name: `菜 ${i}` })) }) });
  assert.equal(addCustomRecipe({ ...CUSTOM, name: '装不下了' }, full).reason, 'full');
});

test('removeCustomRecipe / allRecipes：删自创不影响内置；内置在前自创在后', () => {
  const store = memoryStorage();
  const { recipe } = addCustomRecipe(CUSTOM, store);
  assert.equal(allRecipes({ custom: loadCustomRecipes(store) }).length, builtinRecipes().length + 1);
  assert.equal(allRecipes({ custom: loadCustomRecipes(store) }).at(-1).name, '妈妈牌炖蛋');
  assert.equal(removeCustomRecipe(recipe.id, store), true);
  assert.equal(removeCustomRecipe(recipe.id, store), false);
  assert.equal(removeCustomRecipe('tomato-egg', store), false, '内置菜谱删不掉');
  assert.equal(allRecipes({ custom: loadCustomRecipes(store) }).length, builtinRecipes().length);
  // 无存储：保存失败但不出错
  assert.equal(saveCustomRecipes([CUSTOM], null), false);
  assert.deepEqual(loadCustomRecipes(memoryStorage()), []);
});

test('sortForHome：做过的排前面（次数多的在前，同次数最近做的在前），其余保持原顺序', () => {
  const recipes = [
    { id: 'a', name: 'A', tags: ['快手'] }, { id: 'b', name: 'B', tags: ['汤'] }, { id: 'c', name: 'C', tags: ['快手'] }, { id: 'd', name: 'D', tags: [] },
  ];
  let stats = recordCompletion({}, { recipeId: 'c', at: 1 });
  stats = recordCompletion(stats, { recipeId: 'a', at: 2 });
  stats = recordCompletion(stats, { recipeId: 'a', at: 3 });
  stats = recordCompletion(stats, { recipeId: 'b', at: 4 });
  assert.deepEqual(sortForHome(recipes, stats).map((r) => r.id), ['a', 'b', 'c', 'd'], 'a 做过 2 次最前；b、c 各 1 次，b 更近');
  assert.deepEqual(sortForHome(recipes, null).map((r) => r.id), ['a', 'b', 'c', 'd']);
});

test('byTag / categoryList：按词表顺序给出有菜的分类和数量', () => {
  const recipes = builtinRecipes();
  assert.ok(byTag(recipes, '汤').every((r) => r.tags.includes('汤')));
  assert.equal(byTag(recipes, ''), recipes);
  const cats = categoryList(recipes);
  assert.ok(cats.length > 0);
  assert.ok(cats.every((c) => c.count > 0));
  assert.deepEqual(cats.map((c) => c.tag), cats.map((c) => c.tag).filter((t, i, arr) => arr.indexOf(t) === i), '不重复');
});

test('slugFor：中文菜名 → c-xxxx 的合法 id；撞车自动加序号', () => {
  const taken = new Set();
  const a = slugFor('妈妈牌炖蛋', taken);
  assert.match(a, /^c-[a-z0-9]+$/);
  assert.equal(slugFor('妈妈牌炖蛋', taken), a, '同名同 id（确定性）');
  taken.add(a);
  const b = slugFor('妈妈牌炖蛋', taken);
  assert.notEqual(b, a);
  assert.match(b, /^c-[a-z0-9]+-\d+$/);
  assert.notEqual(slugFor('红烧肉', new Set()), a);
});

test('plainRecipe：口述的步骤原样落库（模型不可用时的兜底），不带计时和要点', () => {
  const r = plainRecipe({ name: '外公的红烧肉', steps: ['五花肉切块。', '热锅凉油，下冰糖炒糖色', '', '   ', '下五花肉煸到微焦，加酱油和水', '小火炖一个小时'], now: 123 });
  assert.equal(r.name, '外公的红烧肉');
  assert.equal(r.plain, true);
  assert.equal(r.custom, true);
  assert.equal(r.createdAt, 123);
  assert.deepEqual(r.steps.map((s) => s.action), ['五花肉切块', '热锅凉油，下冰糖炒糖色', '下五花肉煸到微焦，加酱油和水', '小火炖一个小时']);
  assert.ok(r.steps.every((s) => s.seconds === undefined && s.tip === undefined));
  // 食材：从步骤里认出常见的调料 / 主料
  assert.ok(r.ingredients.some((i) => i.name === '酱油'), JSON.stringify(r.ingredients));
  assert.ok(r.ingredients.every((i) => r.steps.some((s) => s.action.includes(i.name))), '列了的食材一定在步骤里出现过');
  // 不足两步：返回 null
  assert.equal(plainRecipe({ name: 'x', steps: ['只有一步'] }), null);
  assert.equal(plainRecipe({ name: '', steps: ['a', 'b'] }), null);
});

test('normalizeGenerated：把模型输出的 JSON 收拾成合法菜谱（字段白名单、火力同义词、数字、裁剪），收拾不了返回 null', () => {
  const ok = normalizeGenerated({
    id: 'ignore-me', name: '可乐鸡翅', tags: ['家常', '随便编的'], minutes: '25',
    ingredients: [{ name: '鸡翅', amount: '8 个' }, { name: '可乐', amount: '一听' }, { bad: 1 }],
    steps: [
      { action: '鸡翅两面划刀，冷水下锅焯水', heat: '大火', seconds: '180', tip: '煮出浮沫就捞出来' },
      { action: '锅中少油，煎鸡翅到两面金黄', heat: '中小火', seconds: 120, tip: '皮起泡、边缘焦黄' },
      { action: '倒入可乐和生抽，没过鸡翅', extra: 'junk' },
      { action: '大火烧开转小火焖', heat: '小火', timers: [{ label: '焖好', seconds: '900', remind: '该收汁了' }], tip: '汤剩三分之一' },
      { action: '' },
    ],
    qa: [{ q: '要焯水吗', a: '去腥，建议焯。' }, { q: 5 }],
  }, { source: 'generate' });
  assert.ok(ok);
  assert.equal(ok.name, '可乐鸡翅');
  assert.equal(ok.minutes, 25);
  assert.deepEqual(ok.tags, ['家常']);
  assert.equal(ok.steps.length, 4, '空步骤丢掉');
  assert.equal(ok.steps[0].seconds, 180);
  assert.equal(ok.steps[1].heat, '小火', '「中小火」归到小火');
  assert.equal(ok.steps[2].extra, undefined);
  assert.equal(ok.steps[3].timers[0].seconds, 900);
  assert.equal(ok.qa.length, 1);
  assert.equal(ok.source, 'generate');
  assert.equal(validateRecipe(ok), null, '收拾完必须过运行时 schema');
  // 不认识的火力 / 非法计时：那一步的字段被丢掉，而不是整道菜作废
  const fixed = normalizeGenerated({ name: 'x', ingredients: [{ name: '蛋' }], steps: [{ action: '打蛋', heat: '爆炒' }, { action: '下蛋', seconds: -5 }] });
  assert.equal(fixed.steps[0].heat, undefined);
  assert.equal(fixed.steps[1].seconds, undefined);
  assert.equal(validateRecipe(fixed), null);
  // 救不了：没有菜名 / 步骤不足 / 没有食材
  assert.equal(normalizeGenerated({ ingredients: [{ name: '蛋' }], steps: [{ action: 'a' }, { action: 'b' }] }), null);
  assert.equal(normalizeGenerated({ name: 'x', ingredients: [{ name: '蛋' }], steps: [{ action: 'a' }] }), null);
  assert.equal(normalizeGenerated({ name: 'x', ingredients: [], steps: [{ action: 'a' }, { action: 'b' }] }), null);
  assert.equal(normalizeGenerated(null), null);
  assert.equal(normalizeGenerated('菜谱：…'), null);
});

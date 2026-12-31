import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHome, browse, detailRequest, rowMeta, homeCategorySpeech } from '../lib/home.js';
import { builtinRecipes } from '../lib/recipes.js';
import { recordCompletion, annotateLast } from '../lib/stats.js';

const flush = () => new Promise((r) => setImmediate(r));

function makeHome(overrides = {}) {
  const log = { say: [], open: [], create: [] };
  let recipes = builtinRecipes();
  let stats = null;
  const deps = {
    recipes: () => recipes,
    stats: () => stats,
    say: (text) => log.say.push(text),
    open: (id) => log.open.push(id),
    createRecipe: null,
    exists: () => false,
    ...overrides,
  };
  const home = createHome(deps);
  return { home, log, setStats: (s) => { stats = s; }, setRecipes: (r) => { recipes = r; } };
}

test('browse：列表里上下移动；顶上再按上进入分类条；分类条左右换分类后回到列表；越界不乱跳', () => {
  const n = { rowCount: 10, categoryCount: 4 };
  let nav = { mode: 'list', category: 0, focus: -1 };
  nav = browse(nav, 'ArrowDown', n);
  assert.deepEqual(nav, { mode: 'list', category: 0, focus: 0 });
  nav = browse(nav, 'ArrowDown', n);
  assert.equal(nav.focus, 1);
  nav = { ...nav, focus: 9 };
  nav = browse(nav, 'ArrowDown', n);
  assert.equal(nav.focus, 9, '到底不循环');
  nav = { ...nav, focus: 0 };
  nav = browse(nav, 'ArrowUp', n);
  assert.deepEqual(nav, { mode: 'cats', category: 0, focus: 0 }, '列表第一项再往上 = 分类条');
  nav = browse(nav, 'ArrowDown', n);
  assert.deepEqual(nav, { mode: 'cats', category: 1, focus: 0 }, '分类条里「下」= 下一个分类');
  nav = browse(nav, 'ArrowUp', n);
  assert.equal(nav.category, 0);
  nav = browse(nav, 'ArrowUp', n);
  assert.equal(nav.category, 3, '分类条循环');
  nav = browse(nav, 'Enter', n);
  assert.deepEqual(nav, { mode: 'list', category: 3, focus: -1 }, '分类条确认 = 回到这个分类的列表（第一项）');
  assert.equal(browse(nav, 'Enter', n), null, '列表里确认不是导航，交给页面打开');
  assert.equal(browse(nav, 'Backspace', n), null, '列表里返回交给系统（退出）');
  assert.equal(browse(nav, 'GlobalHook', n), null);
  nav = browse(nav, 'ArrowUp', n);
  const back = browse(nav, 'Backspace', n);
  assert.deepEqual(back, { mode: 'list', category: 3, focus: -1 }, '分类条里返回 = 回列表');
  // 列表里选中某行时「返回」= 看详情；没选中时返回键照常退出
  const rows = [{ id: 'a' }, { id: 'b' }];
  assert.equal(detailRequest({ mode: 'list', category: 0, focus: 1 }, 'Backspace', rows), 'b');
  assert.equal(detailRequest({ mode: 'list', category: 0, focus: -1 }, 'Backspace', rows), null);
  assert.equal(detailRequest({ mode: 'cats', category: 0, focus: 1 }, 'Backspace', rows), null);
  assert.equal(detailRequest({ mode: 'list', category: 0, focus: 5 }, 'Backspace', rows), null, '越界');
  assert.equal(detailRequest({ mode: 'list', category: 0, focus: 0 }, 'Enter', rows), null);
});

test('homeCategorySpeech：分类名后缀、「等 N 道」、空的分类', () => {
  assert.equal(homeCategorySpeech('汤', ['紫菜蛋花汤', '番茄鸡蛋汤']), '汤有这些：紫菜蛋花汤、番茄鸡蛋汤。说菜名就开始');
  assert.equal(homeCategorySpeech('快手', ['a', 'b']), '快手菜有这些：a、b。说菜名就开始');
  assert.equal(homeCategorySpeech('', ['a', 'b']), '全部菜有这些：a、b。说菜名就开始');
  const many = Array.from({ length: 9 }, (_, i) => `菜${i + 1}`);
  assert.equal(homeCategorySpeech('家常', many), '家常菜有这些：菜1、菜2、菜3、菜4、菜5、菜6 等 9 道。说菜名就开始');
  assert.equal(homeCategorySpeech('甜品', []), '甜品暂时没有菜，说「有什么菜」看全部');
});

test('rowMeta：普通菜 / 口述的朴素菜 / 做过的（次数、平均分）', () => {
  const r = builtinRecipes()[0];
  assert.equal(rowMeta(r, null), '10 分钟 · 6 步 · 5 种食材');
  assert.equal(rowMeta(r, { count: 3, avgRating: 2.5, note: '' }), '10 分钟 · 6 步 · 5 种食材 · 做过 3 次 · 2.5 分');
  assert.equal(rowMeta({ plain: true, steps: [{ action: 'a' }, { action: 'b' }] }, { count: 1, avgRating: null, note: 'x' }), '口述 · 2 步 · 做过 1 次');
});

test('主页语音：说菜名 / 「跟做 X」直接进；「有什么汤」读出这一类的菜名（常做的在前）；听不懂就提示怎么说', async () => {
  const { home, log, setStats } = makeHome();
  assert.deepEqual(await home.handle('番茄炒蛋'), { type: 'open', id: 'tomato-egg' });
  assert.deepEqual(await home.handle('跟做紫菜蛋花汤'), { type: 'open', id: 'seaweed-egg-soup' });
  assert.deepEqual(log.open, ['tomato-egg', 'seaweed-egg-soup']);
  // 分类：读 6 个以内 + 「等 N 道」；常做的排前面
  let stats = recordCompletion({}, { recipeId: 'seaweed-egg-soup', at: 1 });
  setStats(stats);
  const soups = builtinRecipes().filter((r) => r.tags.includes('汤'));
  assert.equal((await home.handle('有什么汤')).type, 'category');
  assert.ok(log.say.at(-1).startsWith('汤有这些：紫菜蛋花汤、'), log.say.at(-1));
  assert.ok(log.say.at(-1).endsWith(`等 ${soups.length} 道。说菜名就开始。`), log.say.at(-1));
  assert.equal((await home.handle('推荐一道菜')).type, 'category');
  assert.ok(log.say.at(-1).startsWith('全部菜有这些：'));
  // 听不懂
  assert.deepEqual(await home.handle('今天天气怎么样'), { type: 'misheard' });
  assert.equal(log.say.at(-1), '没听清，说菜名，或者说「有什么汤」。');
  assert.deepEqual(await home.handle(''), { type: 'misheard' });
  assert.deepEqual(await home.handle(null), { type: 'misheard' });
  assert.deepEqual(await home.handle('下一步'), { type: 'misheard' }, '跟做指令在主页没意义，当没听清');
});

test('主页语音：库里没有的菜——有模型就整理好再进入；没有模型就提示没有这道菜；「自创菜谱」交给口述流程', async () => {
  let release = null;
  const calls = [];
  let library = builtinRecipes();
  const ok = makeHome({
    recipes: () => library,
    createRecipe: (name) => { calls.push(name); return new Promise((r) => { release = r; }); },
  });
  const pending = ok.home.handle('跟做梅菜扣肉');
  await flush();
  assert.deepEqual(calls, ['梅菜扣肉']);
  assert.equal(ok.log.say.at(-1), '菜谱库里没有梅菜扣肉，按家常做法整理一份，稍等。');
  assert.equal(ok.home.busy, true);
  assert.deepEqual(await ok.home.handle('跟做梅菜扣肉'), { type: 'busy' }, '整理中不重复整理');
  assert.equal(ok.log.say.at(-1), '正在整理，稍等。');
  library = [...builtinRecipes(), { id: 'c-mc', name: '梅菜扣肉', tags: [], minutes: 90, ingredients: [{ name: '五花肉' }], steps: [{ action: 'a' }, { action: 'b' }], qa: [] }];
  release(library.at(-1));
  assert.deepEqual(await pending, { type: 'open', id: 'c-mc', created: true }, 'handle 返回的 promise 在整理结束后才完成');
  assert.equal(ok.home.busy, false);
  assert.equal(ok.log.say.at(-1), '整理好了，梅菜扣肉，2 步，大约 1 小时 30 分钟。');
  assert.deepEqual(ok.log.open, ['c-mc']);

  // 没有模型：提示没有这道菜
  const none = makeHome();
  assert.deepEqual(await none.home.handle('红烧鱼'), { type: 'unknown', name: '红烧鱼' });
  assert.equal(none.log.say.at(-1), '菜谱库里没有红烧鱼。');
  // 整理失败
  const bad = makeHome({ createRecipe: async () => null });
  const result = await bad.home.handle('跟做红烧鱼');
  assert.deepEqual(result, { type: 'unknown', name: '红烧鱼' });
  assert.equal(bad.log.say.at(-1), '这道菜没整理出来，换个菜吧。');
  assert.equal(bad.home.busy, false);

  // 自创菜谱
  const started = [];
  const author = makeHome({ authoring: { start: () => { started.push(1); return true; } } });
  assert.deepEqual(await author.home.handle('自创菜谱'), { type: 'authoring' });
  assert.deepEqual(started, [1]);
});

test('主页数据：分类（有做过的菜时「常做」排最前）、按分类取行（常做优先）、菜谱库更新后立刻反映', () => {
  const { home, setStats } = makeHome();
  assert.deepEqual(home.categories().map((c) => c.tag), ['', '快手', '家常', '汤', '素菜', '荤菜', '主食', '早餐', '凉菜', '甜品'], '「全部」在第一个，其余按词表顺序；没做过任何菜时没有「常做」');
  assert.equal(home.categories()[0].count, builtinRecipes().length);
  setStats(recordCompletion({}, { recipeId: 'braised-pork', at: 1 }));
  assert.equal(home.categories()[1].tag, '常做', '做过菜后「常做」排在「全部」后面');
  assert.equal(home.categories()[1].count, 1);
  const rows = home.rows('荤菜');
  assert.equal(rows[0].id, 'braised-pork', '做过的排前面');
  assert.ok(rows.every((r) => r.tags.includes('荤菜')));
  assert.equal(home.rows('').length, builtinRecipes().length);
  const frequent = home.rows('常做');
  assert.deepEqual(frequent.map((r) => r.id), ['braised-pork']);
  // 行里带展示用的 meta
  const soup = home.rows('汤').find((r) => r.id === 'seaweed-egg-soup');
  assert.equal(soup.name, '紫菜蛋花汤');
  assert.equal(soup.meta, '8 分钟 · 5 步 · 5 种食材');
});

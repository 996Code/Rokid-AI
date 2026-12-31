// 菜谱库（纯逻辑）：内置结构化菜谱 + 校验 + 检索。无平台依赖。
// schema：{ id, name, tags[], minutes, ingredients:[{name, amount}], steps:[{action, heat?, tip?, seconds?, remind?, timers?}], qa:[{q,a}] }
// 步骤计时器两种写法（互斥）：seconds 简写 = 单计时器 + 到点自动推进（快炒类）；
// timers[] = 每步 0–2 个显式计时器 [{label?, seconds, remind?, advanceOnDone?}]，默认只提醒不推进（炖煮类长计时）。
// 跟做主链路只依赖这里的数据，不调用大模型。

export const RECIPE_STORAGE_KEY = 'cc.recipes.v1'; // 用户自创菜谱
export const STATS_STORAGE_KEY = 'cc.stats.v1';    // 跟做记录

const HEATS = ['大火', '中火', '小火', '关火'];
export const MAX_TIMERS_PER_STEP = 2;

function validateTimer(timer, where) {
  if (!timer || typeof timer !== 'object') return `${where} 必须是对象`;
  if (!Number.isFinite(timer.seconds) || timer.seconds <= 0) return `${where}.seconds 必须为正数`;
  if (timer.label !== undefined && typeof timer.label !== 'string') return `${where}.label 必须是字符串`;
  if (timer.remind !== undefined && typeof timer.remind !== 'string') return `${where}.remind 必须是字符串`;
  if (timer.advanceOnDone !== undefined && typeof timer.advanceOnDone !== 'boolean') return `${where}.advanceOnDone 必须是布尔值`;
  return null;
}

export function validateRecipe(recipe, { index = 0 } = {}) {
  const where = `recipes[${index}]`;
  if (!recipe || typeof recipe !== 'object') return `${where} 必须是对象`;
  if (!/^[a-z0-9-]+$/.test(String(recipe.id || ''))) return `${where}.id 必须是小写字母/数字/连字符`;
  if (!recipe.name || typeof recipe.name !== 'string') return `${where}.name 缺失`;
  if (!Number.isFinite(recipe.minutes) || recipe.minutes <= 0) return `${where}.minutes 必须是正数`;
  if (!Array.isArray(recipe.ingredients) || recipe.ingredients.length < 1) return `${where}.ingredients 至少 1 项`;
  for (const [i, ing] of recipe.ingredients.entries()) {
    if (!ing || !ing.name) return `${where}.ingredients[${i}] 缺 name`;
  }
  if (!Array.isArray(recipe.steps) || recipe.steps.length < 2) return `${where}.steps 至少 2 步`;
  for (const [i, s] of recipe.steps.entries()) {
    if (!s || !s.action) return `${where}.steps[${i}] 缺 action`;
    if (s.seconds !== undefined && (!Number.isFinite(s.seconds) || s.seconds <= 0)) return `${where}.steps[${i}].seconds 必须为正数`;
    if (s.remind !== undefined && typeof s.remind !== 'string') return `${where}.steps[${i}].remind 必须是字符串`;
    if (s.heat !== undefined && !HEATS.includes(s.heat)) return `${where}.steps[${i}].heat 只能是 大火/中火/小火`;
    if (s.tip !== undefined && typeof s.tip !== 'string') return `${where}.steps[${i}].tip 必须是字符串`;
    if (s.timers !== undefined) {
      if (!Array.isArray(s.timers)) return `${where}.steps[${i}].timers 必须是数组`;
      if (s.seconds !== undefined) return `${where}.steps[${i}] seconds 与 timers 只能二选一`;
      if (s.timers.length > MAX_TIMERS_PER_STEP) return `${where}.steps[${i}].timers 最多 ${MAX_TIMERS_PER_STEP} 个`;
      for (const [j, t] of s.timers.entries()) {
        const error = validateTimer(t, `${where}.steps[${i}].timers[${j}]`);
        if (error) return error;
      }
    }
  }
  if (recipe.qa !== undefined) {
    if (!Array.isArray(recipe.qa)) return `${where}.qa 必须是数组`;
    for (const [i, pair] of recipe.qa.entries()) {
      if (!pair || !pair.q || !pair.a) return `${where}.qa[${i}] 需要 q 和 a`;
    }
  }
  return null;
}

export function validateRecipeList(list) {
  const ids = new Set();
  for (const [i, r] of (list || []).entries()) {
    const error = validateRecipe(r, { index: i });
    if (error) return error;
    if (ids.has(r.id)) return `recipes[${i}].id 重复：${r.id}`;
    ids.add(r.id);
  }
  return null;
}

// ───────── 内置菜谱（首批示例；目标 50 道，见 AGENTS.md 开发计划） ─────────
export const BUILTIN_RECIPES = [
  {
    id: 'tomato-egg',
    name: '番茄炒蛋',
    tags: ['快手', '家常'],
    minutes: 10,
    ingredients: [
      { name: '番茄', amount: '2 个' },
      { name: '鸡蛋', amount: '3 个' },
      { name: '盐', amount: '少许' },
      { name: '糖', amount: '半勺' },
      { name: '葱花', amount: '可选' },
    ],
    steps: [
      { action: '番茄切块，鸡蛋加少许盐打散', tip: '蛋液打匀起小泡更蓬松' },
      { action: '热锅倒油，倒入蛋液', seconds: 10, heat: '大火' },
      { action: '炒鸡蛋至定型盛出', seconds: 60, heat: '大火', tip: '八成熟就盛，回锅再熟不显瘦老' },
      { action: '补少许油，下番茄炒出汁', seconds: 90, heat: '中火', tip: '用锅铲轻压番茄加速出汁' },
      { action: '倒回鸡蛋，加盐和糖翻炒均匀', seconds: 30, heat: '中火' },
      { action: '装盘，撒葱花', heat: '关火' },
    ],
    qa: [
      { q: '番茄太酸怎么办', a: '加半勺糖中和酸味，也可以选熟透的软番茄。' },
      { q: '鸡蛋炒老了', a: '下一轮在第 3 步提前 10 秒盛出，八成熟口感最嫩。' },
    ],
  },
  {
    id: 'seaweed-egg-soup',
    name: '紫菜蛋花汤',
    tags: ['快手', '汤'],
    minutes: 8,
    ingredients: [
      { name: '紫菜', amount: '1 小块' },
      { name: '鸡蛋', amount: '1 个' },
      { name: '虾皮', amount: '一小撮' },
      { name: '香油', amount: '几滴' },
      { name: '盐', amount: '少许' },
    ],
    steps: [
      { action: '紫菜撕小块，水冲一下沥干', tip: '去浮尘，汤更清' },
      { action: '锅中烧水，放虾皮', seconds: 120, heat: '大火' },
      { action: '水开后下紫菜', seconds: 30, heat: '大火' },
      { action: '转小火，淋入打散的蛋液', seconds: 20, heat: '小火', tip: '蛋液绕圈细线淋入，蛋花更漂亮' },
      { action: '加盐调味，关火淋香油', heat: '关火' },
    ],
    qa: [
      { q: '蛋花散不开成大块', a: '关小火再淋蛋液，淋完等 5 秒再推。' },
    ],
  },
  {
    id: 'stir-greens',
    name: '清炒时蔬',
    tags: ['快手', '素菜'],
    minutes: 6,
    ingredients: [
      { name: '应季绿叶菜', amount: '一把' },
      { name: '蒜', amount: '2 瓣' },
      { name: '盐', amount: '少许' },
    ],
    steps: [
      { action: '菜洗净沥干，蒜拍碎', tip: '叶子带水下锅会炸锅，一定沥干' },
      { action: '热锅凉油，下蒜爆香', seconds: 15, heat: '大火', tip: '蒜微黄即可，糊了发苦' },
      { action: '下菜大火快炒', seconds: 60, heat: '大火', tip: '全程大火，菜才脆' },
      { action: '加盐翻匀立即出锅', heat: '关火', tip: '盐晚放不出水' },
    ],
    qa: [
      { q: '菜炒蔫了', a: '锅要够热、火要够大、时间减半，分两次炒比一次炒一堆好。' },
    ],
  },
];

// ───────── 检索与匹配 ─────────
export function builtinRecipes() {
  const error = validateRecipeList(BUILTIN_RECIPES);
  if (error) throw new Error(`内置菜谱校验失败：${error}`);
  return BUILTIN_RECIPES;
}

/** 从用户输入里匹配菜名：完整名优先，其次包含关系 */
export function matchDish(text, recipes) {
  const t = String(text || '').trim();
  if (!t || !Array.isArray(recipes)) return null;
  let partial = null;
  for (const recipe of recipes) {
    if (t === recipe.name) return recipe;
    if (!partial && (t.includes(recipe.name) || recipe.name.includes(t) && t.length >= 2)) partial = recipe;
  }
  return partial;
}

/**
 * 把步骤的计时器写法归一化成控制器用的数组（每步 0–2 个）：
 * [{ label, seconds, remind, advanceOnDone }]
 * - seconds 简写 → 单计时器，到点自动推进（remind 取步骤级 remind）
 * - timers[]     → 按写的来，advanceOnDone 缺省为 false（只提醒）
 */
export function timersOf(step) {
  if (!step) return [];
  if (Array.isArray(step.timers)) {
    return step.timers.map((t) => ({
      label: t.label || '',
      seconds: t.seconds,
      remind: t.remind || '',
      advanceOnDone: t.advanceOnDone === true,
    }));
  }
  if (Number.isFinite(step.seconds) && step.seconds > 0) {
    return [{ label: '', seconds: step.seconds, remind: step.remind || '', advanceOnDone: true }];
  }
  return [];
}

export function formatStep(step, index, total) {
  const parts = [`第 ${index + 1} 步 / ${total}`, step.action];
  if (step.heat) parts.push(step.heat);
  return parts.join(' · ');
}

/** 朗读用文本：每段都以句号结尾，TTS 按句末标点出队（没有句末标点的残余会一直压在缓冲里） */
export function stepSpeech(step, index, total) {
  let text = `第 ${index + 1} 步，${step.action}`;
  if (step.heat) text += `，${step.heat}`;
  text += '。';
  if (step.tip) text += `${step.tip.replace(/[。！?]$/, '')}。`;
  return text;
}

export function totalSeconds(recipe) {
  return (recipe.steps || []).reduce((sum, s) => sum + timersOf(s).reduce((a, t) => a + t.seconds, 0), 0);
}

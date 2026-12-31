// 菜谱库（纯逻辑）：schema 校验 + 内容 lint + 归一化 + 检索。无平台依赖。菜谱内容在 data/recipes/，参数在 data/config.js。
// schema：{ id, name, tags[], minutes, ingredients:[{name, amount}], steps:[{action, heat?, tip?, seconds?, remind?, advanceOnDone?, timers?}], qa:[{q,a}] }
// 步骤计时器两种写法（互斥）：
//   seconds 简写 = 单计时器；到点是否自动推进取 config.step.advanceOnDone，可用步骤级 advanceOnDone 覆盖
//   timers[]     = 每步 0–2 个显式计时器 [{label?, seconds, remind?, advanceOnDone?}]，advanceOnDone 缺省 false（只提醒）
// 跟做主链路只依赖这里的数据，不调用大模型。
import { RECIPES } from '../data/recipes/index.js';
import { CONFIG } from '../data/config.js';

export const RECIPE_STORAGE_KEY = 'cc.recipes.v1'; // 用户自创菜谱
export const STATS_STORAGE_KEY = 'cc.stats.v1';    // 跟做记录

const HEATS = ['大火', '中火', '小火', '关火'];
export const MAX_TIMERS_PER_STEP = 2;

// ───────── schema 校验（运行时也跑；坏数据直接抛错，宁可起不来也不带病上线）─────────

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
  if (recipe.tags !== undefined && !Array.isArray(recipe.tags)) return `${where}.tags 必须是数组`;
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
    if (s.advanceOnDone !== undefined && typeof s.advanceOnDone !== 'boolean') return `${where}.steps[${i}].advanceOnDone 必须是布尔值`;
    if (s.timers !== undefined) {
      if (s.seconds !== undefined) return `${where}.steps[${i}] seconds 与 timers 只能二选一`;
      if (s.advanceOnDone !== undefined) return `${where}.steps[${i}] 用 timers[] 时 advanceOnDone 写在每个计时器里`;
      if (!Array.isArray(s.timers)) return `${where}.steps[${i}].timers 必须是数组`;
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

// ───────── 内容 lint（只给作者用：npm run data:check；运行时不跑）─────────
// 目标是让「估出来的数据」在进库前过一遍常识检查：有计时就得写怎么判断到位、食材列了就要有步骤用到、总时长要盖得住计时。

const chars = (s) => [...String(s)];

export function lintRecipe(recipe, { index = 0 } = {}) {
  const errors = [];
  const warnings = [];
  const schema = validateRecipe(recipe, { index });
  if (schema) {
    errors.push(schema);
    return { errors, warnings };
  }
  const L = CONFIG.limits;
  recipe.steps.forEach((s, i) => {
    const timers = timersOf(s);
    if (timers.length && !s.tip) warnings.push(`steps[${i}] 有计时但没有 tip：到点前怎么判断「到位」？`);
    if (chars(s.action).length > L.actionMaxChars) warnings.push(`steps[${i}].action ${chars(s.action).length} 字，单绿屏建议 ≤ ${L.actionMaxChars}`);
    if (s.tip && chars(s.tip).length > L.tipMaxChars) warnings.push(`steps[${i}].tip ${chars(s.tip).length} 字，要朗读，建议 ≤ ${L.tipMaxChars}`);
    timers.forEach((t, j) => {
      if (t.remind && chars(t.remind).length > L.remindMaxChars) warnings.push(`steps[${i}].timers[${j}].remind ${chars(t.remind).length} 字，建议 ≤ ${L.remindMaxChars}`);
      // 等状态的步骤不能自动推进：水还没开就跳到「下面条」，到点只提醒、让用户点头
      if (t.advanceOnDone && CONFIG.lint.waitStateWords.some((word) => `${s.action}${t.label}${t.remind || ''}`.includes(word))) {
        warnings.push(`steps[${i}]「${s.action}」是等状态的步骤，别自动推进：加 advanceOnDone: false（显式 timers 写在计时器里），到点只提醒`);
      }
    });
    if (timers.length > 1 && timers.some((t) => !t.label)) warnings.push(`steps[${i}] 有 ${timers.length} 个计时器，每个都要有 label 才分得清`);
  });
  if (recipe.steps.length < L.minSteps || recipe.steps.length > L.maxSteps) warnings.push(`步骤数 ${recipe.steps.length}，建议 ${L.minSteps}–${L.maxSteps}`);
  const timed = totalSeconds(recipe);
  if (recipe.minutes * 60 < timed) warnings.push(`minutes=${recipe.minutes} 小于计时总和 ${Math.ceil(timed / 60)} 分钟`);
  const text = recipe.steps.map((s) => s.action).join('');
  for (const ing of recipe.ingredients) {
    if (!text.includes(ing.name)) warnings.push(`食材「${ing.name}」没有出现在任何步骤里`);
  }
  const unknown = (recipe.tags || []).filter((t) => !CONFIG.recipeTags.includes(t));
  if (unknown.length) warnings.push(`tags 不在词表里：${unknown.join('、')}（词表见 data/config.js）`);
  if (!recipe.qa || recipe.qa.length === 0) warnings.push('没有 qa：「问一句」没有可参考的离线问答');
  return { errors, warnings };
}

export function lintRecipeList(list) {
  const errors = [];
  const warnings = [];
  const names = new Map();
  for (const [i, r] of (list || []).entries()) {
    const result = lintRecipe(r, { index: i });
    result.errors.forEach((m) => errors.push(m));
    result.warnings.forEach((m) => warnings.push({ id: r.id, message: m }));
    if (r && typeof r.name === 'string') {
      if (names.has(r.name)) errors.push(`recipes[${i}].name 重复：${r.name}（与 ${names.get(r.name)}）`);
      else names.set(r.name, r.id);
    }
  }
  return { errors, warnings };
}

// ───────── 检索与匹配 ─────────
export function builtinRecipes() {
  const error = validateRecipeList(RECIPES);
  if (error) throw new Error(`内置菜谱校验失败：${error}`);
  return RECIPES;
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
 * - seconds 简写 → 单计时器；advanceOnDone 取步骤级字段，没写就用 options.advanceOnDone（默认 config.step.advanceOnDone）
 * - timers[]     → 按写的来，advanceOnDone 缺省为 false（只提醒）
 */
export function timersOf(step, { advanceOnDone = CONFIG.step.advanceOnDone } = {}) {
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
    return [{
      label: '',
      seconds: step.seconds,
      remind: step.remind || '',
      advanceOnDone: typeof step.advanceOnDone === 'boolean' ? step.advanceOnDone : advanceOnDone,
    }];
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

// 一道菜的计时总长（秒）。同一步里的多个计时器是并行的，只取最长的那个——相加会把 minutes 的下限顶高
export function totalSeconds(recipe) {
  return (recipe.steps || []).reduce((sum, s) => sum + timersOf(s).reduce((longest, t) => Math.max(longest, t.seconds), 0), 0);
}

/** 下一步第一次用到、之前任何步骤都没出现过的食材（调料按 config.step.prepIgnore 排除）——用来提前提醒备料 */
export function newIngredientsNext(recipe, index) {
  if (!recipe || !Array.isArray(recipe.steps) || !Array.isArray(recipe.ingredients)) return [];
  const next = recipe.steps[index + 1];
  if (!next || !next.action) return [];
  const seen = recipe.steps.slice(0, index + 1).map((s) => s.action).join('');
  return recipe.ingredients
    .map((i) => i.name)
    .filter((name) => name && !CONFIG.step.prepIgnore.includes(name) && next.action.includes(name) && !seen.includes(name));
}

/**
 * 视觉辅助：照片里认出的食材 → 库里能做的菜。
 * 一道菜的主料（去掉常备品与葱姜蒜 ignore）有多少被认出来 = 覆盖率；≥ minCoverage 的才算「能做」，按覆盖率 → 用时短 → 原顺序排，取前 max 个。
 * 认出的词与菜谱食材名：完全相等，或互相包含（两边都 ≥ 2 字，防止单字乱匹配）；synonyms 把模型的叫法归一到菜谱的写法（西红柿 → 番茄）。
 * @returns {{ recipe: object, coverage: number, matched: string[] }[]}
 */
export function suggestByIngredients(recipes, seen, { ignore = CONFIG.vision.ignore, synonyms = CONFIG.vision.synonyms, minCoverage = CONFIG.vision.minCoverage, max = CONFIG.vision.maxSuggestions } = {}) {
  const canon = (name) => (synonyms && synonyms[name]) || name;
  const seenList = [...new Set((Array.isArray(seen) ? seen : []).map((s) => canon(String(s || '').trim())).filter(Boolean))];
  const out = [];
  (Array.isArray(recipes) ? recipes : []).forEach((recipe, index) => {
    const keys = (recipe.ingredients || []).map((i) => i.name).filter((n) => n && !ignore.includes(n));
    if (!keys.length) return;
    const matched = keys.filter((k) => seenList.some((s) => s === k || (s.length >= 2 && k.length >= 2 && (s.includes(k) || k.includes(s)))));
    const coverage = matched.length / keys.length;
    if (coverage >= minCoverage) out.push({ recipe, coverage, matched, index });
  });
  // 覆盖率高 → 用到的认出食材多（番茄炒蛋 2 种排在煎荷包蛋 1 种前面）→ 用时短 → 原顺序
  out.sort((a, b) => b.coverage - a.coverage || b.matched.length - a.matched.length || (a.recipe.minutes || 0) - (b.recipe.minutes || 0) || a.index - b.index);
  return out.slice(0, max);
}

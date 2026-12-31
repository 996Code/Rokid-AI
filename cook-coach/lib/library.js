// 菜谱库（纯逻辑）：内置菜谱 + 用户自创菜谱（localStorage cc.recipes.v1）的合并、排序、分类、入库整理。
// 自创菜谱入库后与内置菜谱完全等价——跟做主链路只认 validateRecipe 的 schema，不关心菜从哪来、也不再用模型。
// 存储为唯一真相源：主页、菜谱页、跟做页读同一份，页面之间不直接通信。
import { getStorage } from './env.js';
import { builtinRecipes, validateRecipe, RECIPE_STORAGE_KEY } from './recipes.js';
import { countsByRecipe, normalizeStats } from './stats.js';
import { CONFIG } from '../data/config.js';

export { RECIPE_STORAGE_KEY };
export const MAX_CUSTOM = CONFIG.library.maxCustom;

function getStore(storage) {
  return storage || getStorage();
}

// ───────── 存储 ─────────

export function loadCustomRecipes(storage) {
  const store = getStore(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(RECIPE_STORAGE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    const list = Array.isArray(data && data.recipes) ? data.recipes : Array.isArray(data) ? data : [];
    // 坏条目直接丢：一条坏数据不能让整个菜谱库打不开
    return list
      .filter((r) => {
        const error = validateRecipe(r);
        if (error) console.warn('[library] drop invalid custom recipe', error);
        return !error;
      })
      .slice(0, MAX_CUSTOM);
  } catch (error) {
    console.warn('[library] load failed, starting fresh', error);
    return [];
  }
}

export function saveCustomRecipes(list, storage) {
  const store = getStore(storage);
  if (!store) return false;
  try {
    store.setItem(RECIPE_STORAGE_KEY, JSON.stringify({ version: 1, recipes: list.slice(0, MAX_CUSTOM) }));
    return true;
  } catch (error) {
    console.warn('[library] save failed', error);
    return false;
  }
}

// ───────── 入库整理 ─────────

const HEAT_SYNONYMS = {
  大火: '大火', 猛火: '大火', 高火: '大火', 中火: '中火', 小火: '小火', 中小火: '小火', 微火: '小火', 文火: '小火', 关火: '关火', 熄火: '关火',
};

const str = (v, max) => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '').trim().slice(0, max);
const posInt = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

/**
 * 把模型输出（或口述转写）收拾成合法菜谱：字段白名单、火力同义词归一、字符串数字转数值、非法字段的逐步丢弃。
 * 返回 null = 救不了（没菜名 / 没食材 / 不足两步）。id 先按菜名生成一份，入库时 addCustomRecipe 会避开撞车重新分配。
 */
export function normalizeGenerated(raw, { source = 'generate' } = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const name = str(raw.name, 12);
  const ingredients = (Array.isArray(raw.ingredients) ? raw.ingredients : [])
    .map((i) => (i && typeof i === 'object' ? { name: str(i.name, 12), amount: str(i.amount, 12) } : null))
    .filter((i) => i && i.name);
  const steps = (Array.isArray(raw.steps) ? raw.steps : []).map((s) => {
    if (!s || typeof s !== 'object') return null;
    const action = str(s.action, 60).replace(/[。！!？?]$/, '');
    if (!action) return null;
    const step = { action };
    const heat = HEAT_SYNONYMS[str(s.heat, 6)];
    if (heat) step.heat = heat;
    const tip = str(s.tip, 60);
    if (tip) step.tip = tip;
    if (Array.isArray(s.timers)) {
      let timers = s.timers
        .map((t) => (t && typeof t === 'object' ? { label: str(t.label, 8), seconds: posInt(t.seconds), remind: str(t.remind, 12), advanceOnDone: t.advanceOnDone === true } : null))
        .filter((t) => t && t.seconds);
      if (timers.length > 1) timers = timers.filter((t) => t.label); // 多个计时器必须都有 label 才分得清
      if (timers.length) {
        step.timers = timers.slice(0, 2).map((t) => ({ label: t.label || '计时', seconds: t.seconds, ...(t.remind ? { remind: t.remind } : {}), advanceOnDone: t.advanceOnDone }));
      }
    } else {
      const seconds = posInt(s.seconds);
      if (seconds) {
        step.seconds = seconds;
        const remind = str(s.remind, 12);
        if (remind) step.remind = remind;
        if (typeof s.advanceOnDone === 'boolean') step.advanceOnDone = s.advanceOnDone;
      }
    }
    return step;
  }).filter(Boolean);
  if (!name || ingredients.length === 0 || steps.length < 2) return null;

  const timed = steps.reduce((sum, s) => sum + (Array.isArray(s.timers) ? s.timers : [{ seconds: s.seconds || 0 }]).reduce((a, t) => a + t.seconds, 0), 0);
  const tags = (Array.isArray(raw.tags) ? raw.tags : []).map((t) => str(t, 6)).filter((t) => CONFIG.recipeTags.includes(t));
  const qa = (Array.isArray(raw.qa) ? raw.qa : [])
    .map((p) => (p && typeof p === 'object' ? { q: str(p.q, 40), a: str(p.a, 120) } : null))
    .filter((p) => p && p.q && p.a);
  return {
    id: slugFor(name),
    name,
    tags: Array.from(new Set(tags)),
    minutes: posInt(raw.minutes) || Math.max(1, Math.ceil(timed / 60)),
    ingredients,
    steps,
    qa,
    custom: true,
    source,
  };
}

/** 中文菜名 → 合法 id（c-<哈希>）；与已有 id 撞车就加序号 */
export function slugFor(name, taken = new Set()) {
  let h = 5381;
  for (const ch of String(name)) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
  const base = `c-${h.toString(36)}`;
  if (!taken.has(base)) return base;
  for (let i = 2; ; i += 1) {
    if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  }
}

/**
 * 入库：schema 校验 → 菜名查重（内置 + 已有自创）→ 分配 id → 落盘。
 * @returns {{ ok: true, recipe } | { ok: false, reason: 'invalid'|'duplicate-name'|'full'|'storage', message }}
 */
export function addCustomRecipe(recipe, storage, { builtin = builtinRecipes(), now = Date.now() } = {}) {
  const error = validateRecipe(recipe);
  if (error) return { ok: false, reason: 'invalid', message: error };
  const list = loadCustomRecipes(storage);
  if (list.length >= MAX_CUSTOM) return { ok: false, reason: 'full', message: `自创菜谱最多 ${MAX_CUSTOM} 道` };
  const everyone = [...builtin, ...list];
  if (everyone.some((r) => r.name === recipe.name)) return { ok: false, reason: 'duplicate-name', message: `已经有叫「${recipe.name}」的菜了` };
  const clean = normalizeGenerated(recipe, { source: recipe.source || 'custom' });
  if (!clean) return { ok: false, reason: 'invalid', message: '菜谱不完整' };
  const stored = { ...clean, id: slugFor(recipe.name, new Set(everyone.map((r) => r.id))), plain: recipe.plain === true, createdAt: now };
  if (!saveCustomRecipes([...list, stored], storage)) return { ok: false, reason: 'storage', message: '存储不可用' };
  return { ok: true, recipe: stored };
}

/** 删一道自创菜谱；内置菜谱删不掉（返回 false） */
export function removeCustomRecipe(id, storage) {
  const list = loadCustomRecipes(storage);
  const kept = list.filter((r) => r.id !== id);
  if (kept.length === list.length) return false;
  return saveCustomRecipes(kept, storage);
}

// ───────── 合并 / 排序 / 分类 ─────────

export function allRecipes({ builtin = builtinRecipes(), custom = loadCustomRecipes() } = {}) {
  return [...builtin, ...custom];
}

/** 主页顺序：做过的排前面（次数多的在前，同次数最近做的在前），没做过的保持原顺序 */
export function sortForHome(recipes, stats) {
  const counts = countsByRecipe(stats);
  const recency = new Map();
  if (stats) normalizeStats(stats).history.forEach((h, i) => { if (!recency.has(h.recipeId)) recency.set(h.recipeId, i); });
  return recipes
    .map((r, i) => ({ r, i, c: counts.get(r.id) || 0 }))
    .sort((x, y) => {
      if (x.c !== y.c) return y.c - x.c;
      if (x.c) return (recency.get(x.r.id) ?? 0) - (recency.get(y.r.id) ?? 0);
      return x.i - y.i;
    })
    .map((x) => x.r);
}

export function byTag(recipes, tag) {
  const t = String(tag || '');
  return t ? recipes.filter((r) => Array.isArray(r.tags) && r.tags.includes(t)) : recipes;
}

/** 主页分类：有自创菜时「自创」排最前，其余按词表顺序；只列有菜的 */
export function categoryList(recipes) {
  const out = [];
  if (recipes.some((r) => r.custom)) out.push({ tag: '自创', count: recipes.filter((r) => r.custom).length });
  for (const tag of CONFIG.recipeTags) {
    const count = recipes.filter((r) => Array.isArray(r.tags) && r.tags.includes(tag)).length;
    if (count) out.push({ tag, count });
  }
  return out;
}

// ───────── 口述兜底：模型不可用时，把口述的步骤原样记下来 ─────────

// 长词在前，这样「食用油」不会被「油」重复命中
const PANTRY = ['食用油', '番茄酱', '豆瓣酱', '胡椒粉', '鸡精', '味精', '冰糖', '淀粉', '料酒', '蚝油', '香油', '酱油', '生抽', '老抽', '可乐', '花椒', '八角', '辣椒', '胡椒', '盐', '糖', '醋', '油', '水', '姜', '蒜', '葱', '鸡蛋'];

/**
 * 口述 → 朴素菜谱：步骤就是口述的原话（不计时、没要点），食材从步骤里认常见调料。
 * 入库后与内置菜谱等价可跟做；以后有模型了可以再说一遍让它整理。
 */
export function plainRecipe({ name, steps, now = Date.now() } = {}) {
  const actions = (Array.isArray(steps) ? steps : []).map((s) => (typeof s === 'string' ? s.trim().replace(/[。！!？?]$/, '').slice(0, 60) : '')).filter(Boolean);
  const nm = String(name || '').trim().slice(0, 12);
  if (!nm || actions.length < 2) return null;
  const text = actions.join('');
  const hit = PANTRY.filter((p) => text.includes(p));
  const ingredients = hit.filter((p) => !hit.some((q) => q !== p && q.includes(p))).map((p) => ({ name: p, amount: '适量' }));
  const recipe = normalizeGenerated({
    name: nm,
    ingredients: ingredients.length ? ingredients : [{ name: '食材', amount: '见步骤' }],
    steps: actions.map((action) => ({ action })),
    minutes: 1,
  }, { source: 'dictation' });
  return recipe ? { ...recipe, plain: true, createdAt: now } : null;
}

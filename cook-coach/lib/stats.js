// 跟做记录（纯逻辑）：完成一道菜就记一笔，主页 / Widget 读 weekCount 显示「本周 N 次」。
// 存储为唯一真相源（cc.stats.v1），页面与 Widget 之间不直接通信。存储通过参数注入，默认取运行时 localStorage。
import { getStorage } from './env.js';
import { STATS_STORAGE_KEY } from './recipes.js';
import { CONFIG } from '../data/config.js';

export { STATS_STORAGE_KEY };
export const MAX_HISTORY = CONFIG.stats.maxHistory;

function getStore(storage) {
  return storage || getStorage();
}

// 宽松取非负整数：数字字符串（Widget 也是 Number() 强转的）也认，其余一律 0
function nonNegInt(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

// 时间戳或 Date 都行；无效值取当前时间
function toTime(at) {
  const t = at instanceof Date ? at.getTime() : at;
  return Number.isFinite(t) ? t : Date.now();
}

function normalizeEntry(h) {
  if (!h || typeof h !== 'object' || typeof h.recipeId !== 'string') return null;
  const rating = Number.isFinite(h.rating) && h.rating >= 1 && h.rating <= 3 ? Math.floor(h.rating) : null;
  return {
    recipeId: h.recipeId,
    at: Number.isFinite(h.at) ? h.at : 0,
    rating,
    note: typeof h.note === 'string' ? h.note.slice(0, 100) : '',
  };
}

export function emptyStats() {
  return { weekKey: '', weekCount: 0, total: 0, history: [] };
}

/** ISO 8601 周键（周一起算；含当年第一个周四的那周是第 1 周），如 2027-W01。at 可传时间戳或 Date */
export function weekKey(at = Date.now()) {
  const d = new Date(toTime(at));
  const thursday = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  thursday.setDate(thursday.getDate() - ((thursday.getDay() + 6) % 7) + 3); // 本周周四
  const isoYear = thursday.getFullYear();
  // 1 月 4 日一定在第 1 周：倒推到它所在周的周一
  const week1Monday = new Date(isoYear, 0, 4);
  week1Monday.setDate(week1Monday.getDate() - ((week1Monday.getDay() + 6) % 7));
  const week = 1 + Math.round((thursday - week1Monday) / (7 * 86400000));
  return `${isoYear}-W${String(week).padStart(2, '0')}`;
}

export function normalizeStats(raw) {
  const history = Array.isArray(raw && raw.history) ? raw.history : [];
  return {
    weekKey: typeof (raw && raw.weekKey) === 'string' ? raw.weekKey : '',
    weekCount: nonNegInt(raw && raw.weekCount),
    total: nonNegInt(raw && raw.total),
    history: history.map(normalizeEntry).filter(Boolean).slice(0, MAX_HISTORY),
  };
}

export function loadStats(storage) {
  const store = getStore(storage);
  if (!store) return emptyStats();
  try {
    const raw = store.getItem(STATS_STORAGE_KEY);
    if (!raw) return emptyStats();
    return normalizeStats(JSON.parse(raw));
  } catch (error) {
    console.warn('[stats] load failed, starting fresh', error);
    return emptyStats();
  }
}

export function saveStats(stats, storage) {
  const store = getStore(storage);
  if (!store) return false;
  try {
    store.setItem(STATS_STORAGE_KEY, JSON.stringify(normalizeStats(stats)));
    return true;
  } catch (error) {
    console.warn('[stats] save failed', error);
    return false;
  }
}

/** 本周计数：weekKey 已过期则读到 0（不改动存储） */
export function weekCountOf(stats, at = Date.now()) {
  const s = normalizeStats(stats);
  return s.weekKey === weekKey(at) ? s.weekCount : 0;
}

/** 完成一道菜：同周累加、跨周从头、total 累加；history 新的在前，超过上限丢最旧的。纯函数，返回新对象 */
export function recordCompletion(stats, { recipeId, at, rating, note } = {}) {
  const base = normalizeStats(stats);
  const t = toTime(at);
  const key = weekKey(t);
  const entry = normalizeEntry({ recipeId, at: t, rating, note });
  return {
    weekKey: key,
    weekCount: base.weekKey === key ? base.weekCount + 1 : 1,
    total: base.total + 1,
    history: [entry, ...base.history].filter(Boolean).slice(0, MAX_HISTORY),
  };
}

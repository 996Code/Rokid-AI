// 名场面存储（纯逻辑）：收藏的解说片段，存储通过参数注入（默认取运行时的 localStorage）。
import { getStorage } from './env.js';
// 每条：{ id, style, title, script, lat, lng, rounds, createdAt }

export const STORAGE_KEY = 'lc.highlights.v1';
export const MAX_HIGHLIGHTS = 200;

function getStore(storage) {
  return storage || getStorage();
}

function coordOr(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : NaN;
}

function normalizeItem(h) {
  if (!h || typeof h !== 'object' || typeof h.id !== 'string') return null;
  const script = typeof h.script === 'string' ? h.script : '';
  const title = typeof h.title === 'string' && h.title.trim() ? h.title.trim().slice(0, 40) : '未命名场面';
  return {
    id: h.id,
    style: typeof h.style === 'string' ? h.style : 'football',
    title,
    script,
    lat: coordOr(h.lat),
    lng: coordOr(h.lng),
    rounds: Number.isFinite(h.rounds) ? Math.max(1, Math.floor(h.rounds)) : 1,
    createdAt: Number.isFinite(h.createdAt) ? h.createdAt : Date.now(),
  };
}

export function emptyHighlights() {
  return { version: 1, items: [] };
}

export function normalizeHighlights(raw) {
  const items = Array.isArray(raw && raw.items) ? raw.items : [];
  return { version: 1, items: items.map(normalizeItem).filter(Boolean).slice(0, MAX_HIGHLIGHTS) };
}

export function loadHighlights(storage) {
  const store = getStore(storage);
  if (!store) return emptyHighlights();
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return emptyHighlights();
    return normalizeHighlights(JSON.parse(raw));
  } catch (error) {
    console.warn('[highlights] load failed, starting fresh', error);
    return emptyHighlights();
  }
}

export function saveHighlights(list, storage) {
  const store = getStore(storage);
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(normalizeHighlights(list)));
    return true;
  } catch (error) {
    console.warn('[highlights] save failed', error);
    return false;
  }
}

export function clearHighlights(storage) {
  const store = getStore(storage);
  if (store) store.removeItem(STORAGE_KEY);
}

export function createHighlight(input, now = Date.now()) {
  return normalizeItem({
    id: `h_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    style: input.style,
    title: input.title,
    script: input.script || '',
    lat: input.lat,
    lng: input.lng,
    rounds: input.rounds,
    createdAt: now,
  });
}

// 新的放最前；超过上限时丢最旧的
export function addHighlight(list, input, now = Date.now()) {
  const item = createHighlight(input, now);
  const items = normalizeHighlights(list).items;
  items.unshift(item);
  return { list: { version: 1, items: items.slice(0, MAX_HIGHLIGHTS) }, item };
}

export function removeHighlight(list, id) {
  const items = normalizeHighlights(list).items;
  const next = items.filter((h) => h.id !== id);
  return { list: { version: 1, items: next }, removed: next.length !== items.length };
}

export function getHighlight(list, id) {
  return normalizeHighlights(list).items.find((h) => h.id === id) || null;
}

export function countHighlights(list) {
  return normalizeHighlights(list).items.length;
}

// 列表用的精简行
export function highlightRows(list, labels = {}) {
  return normalizeHighlights(list).items.map((h) => ({
    id: h.id,
    title: h.title,
    styleLabel: labels[h.style] || h.style,
    meta: `${h.rounds > 1 ? `直播 ${h.rounds} 回合 · ` : ''}${h.script.length} 字`,
    preview: h.script.slice(0, 40),
  }));
}

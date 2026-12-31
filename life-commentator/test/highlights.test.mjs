import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addHighlight, countHighlights, createHighlight, emptyHighlights, getHighlight, highlightRows,
  loadHighlights, normalizeHighlights, removeHighlight, saveHighlights, STORAGE_KEY, MAX_HIGHLIGHTS,
} from '../lib/highlights.js';

const NOW = 1_800_000_000_000;

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    _map: m,
  };
}

const sample = (over = {}) => ({ style: 'football', title: '公园里的两只柯基', script: '好球！', lat: 31.2, lng: 121.4, rounds: 1, ...over });

test('addHighlight：新条目放最前，字段完整；rounds 最小为 1', () => {
  const { list, item } = addHighlight(emptyHighlights(), sample(), NOW);
  assert.equal(list.items.length, 1);
  assert.equal(item.id.startsWith('h_'), true);
  assert.equal(item.style, 'football');
  assert.equal(item.title, '公园里的两只柯基');
  assert.equal(item.rounds, 1);
  assert.equal(item.createdAt, NOW);
  const second = addHighlight(list, sample({ title: '第二名', rounds: 3 }), NOW + 1).list;
  assert.deepEqual(second.items.map((h) => h.title), ['第二名', '公园里的两只柯基']);
  assert.equal(addHighlight(list, sample({ rounds: 0 })).item.rounds, 1);
  assert.equal(addHighlight(list, sample({ rounds: 2.7 })).item.rounds, 2);
});

test('save / load 往返一致；存储键名固定；无存储时 load 为空、save 返回 false', () => {
  const storage = memStorage();
  const { list } = addHighlight(addHighlight(emptyHighlights(), sample({ lat: NaN, lng: NaN }), NOW).list, sample({ title: 'B' }), NOW + 1);
  assert.equal(saveHighlights(list, storage), true);
  assert.equal(storage._map.has(STORAGE_KEY), true);
  const back = loadHighlights(storage);
  assert.equal(back.items.length, 2);
  assert.equal(back.items[1].title, '公园里的两只柯基');
  assert.ok(Number.isNaN(back.items[1].lat), '无定位的坐标往返后仍是 NaN');
  assert.equal(countHighlights(back), 2);
  assert.deepEqual(loadHighlights(memStorage()), emptyHighlights());
  assert.equal(saveHighlights(list, null), false);
  assert.deepEqual(loadHighlights(null), emptyHighlights());
});

test('坏数据回退为空；normalize 修复越界字段并丢弃无 id 的条目', () => {
  assert.deepEqual(loadHighlights({ getItem: () => '{broken' }), emptyHighlights());
  assert.deepEqual(loadHighlights({ getItem: () => 'not json' }), emptyHighlights());
  const n = normalizeHighlights({ items: [
    { id: 'a', style: 'nope', title: '   ', script: 42, rounds: -3, createdAt: 'x' },
    { title: '没有 id' }, null,
  ] });
  assert.equal(n.items.length, 1);
  assert.equal(n.items[0].title, '未命名场面');
  assert.equal(n.items[0].script, '');
  assert.equal(n.items[0].rounds, 1);
  assert.equal(typeof n.items[0].createdAt, 'number');
  assert.equal(n.items[0].style, 'nope', '风格原样保留，由 getStyle 回退');
});

test('超过上限时丢最旧的', () => {
  let list = emptyHighlights();
  for (let i = 0; i < MAX_HIGHLIGHTS + 5; i += 1) list = addHighlight(list, sample({ title: `第 ${i} 条` }), NOW + i).list;
  assert.equal(list.items.length, MAX_HIGHLIGHTS);
  assert.equal(list.items[0].title, `第 ${MAX_HIGHLIGHTS + 4} 条`, '最新在前');
  assert.equal(list.items.at(-1).title, '第 5 条');
});

test('remove / get / rows', () => {
  const a = addHighlight(emptyHighlights(), sample(), NOW);
  const b = addHighlight(a.list, sample({ title: 'B', style: 'animal', rounds: 2, script: 'x'.repeat(50) }), NOW + 1);
  const idA = a.item.id;
  assert.equal(getHighlight(b.list, idA).title, '公园里的两只柯基');
  assert.equal(getHighlight(b.list, 'nope'), null);
  const removed = removeHighlight(b.list, idA);
  assert.equal(removed.removed, true);
  assert.equal(removed.list.items.length, 1);
  assert.equal(removeHighlight(removed.list, idA).removed, false);
  const rows = highlightRows(b.list, { football: '足球解说', animal: '动物世界' });
  assert.deepEqual(rows[0], { id: b.item.id, title: 'B', styleLabel: '动物世界', meta: '直播 2 回合 · 50 字', preview: 'x'.repeat(40) });
  assert.deepEqual(rows[1].meta, '3 字');
  assert.equal(highlightRows(b.list)[0].styleLabel, 'animal', '无标签表时回退风格 id');
});

test('createHighlight 的 id 在同一毫秒内也不重复', () => {
  const ids = new Set();
  for (let i = 0; i < 200; i += 1) ids.add(createHighlight(sample(), NOW).id);
  assert.equal(ids.size, 200);
});

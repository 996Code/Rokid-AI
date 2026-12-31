import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  weekKey, emptyStats, loadStats, saveStats, recordCompletion, weekCountOf, MAX_HISTORY, STATS_STORAGE_KEY,
} from '../lib/stats.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); }, removeItem: (k) => { map.delete(k); } };
}

test('weekKey：ISO 周（周一起算），跨年归到包含周四的那一年', () => {
  assert.equal(weekKey(new Date(2026, 0, 1)), '2026-W01');   // 周四
  assert.equal(weekKey(new Date(2025, 11, 31)), '2026-W01'); // 周三，属于 2026 年第一周
  assert.equal(weekKey(new Date(2026, 11, 28)), '2026-W53'); // 周一
  assert.equal(weekKey(new Date(2027, 0, 1)), '2026-W53');   // 周五，仍属 2026-W53
  assert.equal(weekKey(new Date(2027, 0, 3)), '2026-W53');   // 周日
  assert.equal(weekKey(new Date(2027, 0, 4)), '2027-W01');   // 周一，新的一周
  assert.equal(STATS_STORAGE_KEY, 'cc.stats.v1');
});

test('loadStats：空 / 损坏 / 无存储 都安全；坏字段被归一化', () => {
  assert.deepEqual(loadStats(memoryStorage()), emptyStats());
  assert.deepEqual(loadStats(memoryStorage({ [STATS_STORAGE_KEY]: 'not json' })), emptyStats());
  assert.deepEqual(loadStats(null), emptyStats());
  const raw = JSON.stringify({ weekKey: '2027-W01', weekCount: '3', total: 9.7, history: [{ recipeId: 'a', at: 1 }, { junk: 1 }, null] });
  const stats = loadStats(memoryStorage({ [STATS_STORAGE_KEY]: raw }));
  assert.equal(stats.weekKey, '2027-W01');
  assert.equal(stats.weekCount, 3);
  assert.equal(stats.total, 9);
  assert.deepEqual(stats.history, [{ recipeId: 'a', at: 1, rating: null, note: '' }]);
});

test('recordCompletion：同周累加、跨周归零、total 累加、history 新的在前且上限 200', () => {
  const mon = new Date(2027, 0, 4).getTime();
  const sun = new Date(2027, 0, 10).getTime();
  const nextMon = new Date(2027, 0, 11).getTime();
  let s = emptyStats();
  s = recordCompletion(s, { recipeId: 'tomato-egg', at: mon });
  assert.equal(s.weekKey, '2027-W01');
  assert.equal(s.weekCount, 1);
  assert.equal(s.total, 1);
  s = recordCompletion(s, { recipeId: 'seaweed-egg-soup', at: sun, rating: 3, note: '淡了' });
  assert.equal(s.weekCount, 2);
  assert.equal(s.total, 2);
  assert.deepEqual(s.history[0], { recipeId: 'seaweed-egg-soup', at: sun, rating: 3, note: '淡了' });
  assert.deepEqual(s.history[1], { recipeId: 'tomato-egg', at: mon, rating: null, note: '' });
  s = recordCompletion(s, { recipeId: 'stir-greens', at: nextMon });
  assert.equal(s.weekKey, '2027-W02');
  assert.equal(s.weekCount, 1, '跨周归零');
  assert.equal(s.total, 3);

  let big = emptyStats();
  for (let i = 0; i < MAX_HISTORY + 25; i += 1) big = recordCompletion(big, { recipeId: `r${i}`, at: mon + i });
  assert.equal(big.history.length, MAX_HISTORY);
  assert.equal(big.history[0].recipeId, `r${MAX_HISTORY + 24}`, '丢最旧的');
  assert.equal(big.total, MAX_HISTORY + 25);

  // 纯函数：不改入参
  const before = JSON.stringify(s);
  recordCompletion(s, { recipeId: 'x', at: mon });
  assert.equal(JSON.stringify(s), before);
});

test('weekCountOf / saveStats+loadStats 往返', () => {
  const store = memoryStorage();
  const mon = new Date(2027, 0, 4).getTime();
  const stats = recordCompletion(emptyStats(), { recipeId: 'tomato-egg', at: mon });
  assert.equal(saveStats(stats, store), true);
  assert.deepEqual(loadStats(store), stats);
  assert.equal(weekCountOf(loadStats(store), mon), 1);
  assert.equal(weekCountOf(loadStats(store), new Date(2027, 0, 11).getTime()), 0, '换周后读到 0');
  assert.equal(saveStats(stats, null), false);
  assert.equal(weekCountOf(emptyStats(), mon), 0);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatClock, withTimeout } from '../lib/util.js';

test('formatClock：毫秒 → m:ss，满一小时 h:mm:ss，负数/非法按 0:00', () => {
  assert.equal(formatClock(0), '0:00');
  assert.equal(formatClock(999), '0:00');
  assert.equal(formatClock(1000), '0:01');
  assert.equal(formatClock(90_000), '1:30');
  assert.equal(formatClock(10 * 60_000), '10:00');
  assert.equal(formatClock(3_600_000), '1:00:00');
  assert.equal(formatClock(3_600_000 + 125_000), '1:02:05');
  assert.equal(formatClock(-5_000), '0:00');
  assert.equal(formatClock(NaN), '0:00');
  assert.equal(formatClock(null), '0:00');
});

test('withTimeout：按期 resolve / 超时 reject / 底层先 reject 原样透传', async () => {
  assert.equal(await withTimeout(Promise.resolve('ok'), 1000, () => new Error('timeout')), 'ok');
  await assert.rejects(withTimeout(new Promise(() => {}), 20, () => new Error('timeout')), /timeout/);
  await assert.rejects(withTimeout(Promise.reject(new Error('boom')), 1000, () => new Error('timeout')), /boom/);
});

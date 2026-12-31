import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatClock, withTimeout, speakDuration, speakMinutes } from '../lib/util.js';

test('speakDuration / speakMinutes：给 TTS 用的口语时长', () => {
  assert.equal(speakDuration(45_000), '45 秒');
  assert.equal(speakDuration(90_000), '1 分 30 秒');
  assert.equal(speakDuration(125_000), '2 分 5 秒');
  assert.equal(speakDuration(120_000), '2 分钟');
  assert.equal(speakDuration(300), '不到 1 秒');
  assert.equal(speakDuration(-5_000), '不到 1 秒');
  assert.equal(speakDuration(NaN), '不到 1 秒');
  assert.equal(speakMinutes(40), '40 分钟');
  assert.equal(speakMinutes(90), '1 小时 30 分钟');
  assert.equal(speakMinutes(120), '2 小时');
  assert.equal(speakMinutes(0), '1 分钟');
  assert.equal(speakMinutes(0.5), '1 分钟');
});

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

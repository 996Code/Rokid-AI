import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STYLES, STYLE_ORDER, DEFAULT_STYLE, getStyle, nextStyle,
  SCENE_SYSTEM, commentarySystemPrompt, commentaryInput,
} from '../lib/styles.js';
import { PLATFORM_VOICES, resolveVoice } from '../lib/tts.js';

test('六种风格字段齐全，音色都在平台支持列表里', () => {
  assert.equal(STYLE_ORDER.length, 6);
  assert.deepEqual([...STYLE_ORDER].sort(), Object.keys(STYLES).sort());
  for (const id of STYLE_ORDER) {
    const s = STYLES[id];
    assert.ok(s.label && s.tag && s.persona && s.length > 80, id);
    assert.ok(PLATFORM_VOICES.has(s.voice), `${id} 音色 ${s.voice} 应是平台支持的音色`);
    assert.equal(resolveVoice(s.voice), s.voice, `${id} 音色能原样传给 TTS`);
  }
  // 男声 / 女声 / 不同音色有区分度
  assert.equal(new Set(STYLE_ORDER.map((id) => STYLES[id].voice)).size >= 4, true);
});

test('getStyle / nextStyle：未知风格回退默认；循环切换', () => {
  assert.equal(DEFAULT_STYLE, 'football');
  assert.equal(getStyle('nope'), STYLES.football);
  assert.equal(getStyle('food'), STYLES.food);
  assert.equal(nextStyle('nope'), nextStyle('football'));
  let id = DEFAULT_STYLE;
  const seen = [id];
  for (let i = 0; i < STYLE_ORDER.length; i += 1) { id = nextStyle(id); seen.push(id); }
  assert.deepEqual(seen.slice(0, -1), STYLE_ORDER, '按顺序循环一圈');
  assert.equal(seen[STYLE_ORDER.length], DEFAULT_STYLE);
});

test('系统提示词：只输出正文、限制篇幅、有内容边界', () => {
  assert.match(SCENE_SYSTEM, /严格只返回一个 JSON/);
  assert.match(SCENE_SYSTEM, /"uncertain":true/);
  assert.match(SCENE_SYSTEM, /不猜测人名/);
  for (const id of STYLE_ORDER) {
    const p = commentarySystemPrompt(id);
    assert.ok(p.startsWith(STYLES[id].persona), id);
    assert.match(p, /只输出解说正文/);
    assert.match(p, new RegExp(`总长度 ${STYLES[id].length} 字左右`));
    assert.match(p, /不评价外貌、身材/);
    assert.match(p, /不要编造具体人名/);
  }
});

test('commentaryInput：画面信息 + 开场 / 续播 / 换风格 / 更夸张', () => {
  const scene = { subject: '公园里的两只柯基', action: '追逐一只鸽子', mood: '欢快', details: ['草地上', '傍晚', '一只鸽子'] };
  const opening = commentaryInput(scene);
  assert.match(opening, /^画面主体：公园里的两只柯基。正在发生：追逐一只鸽子。氛围：欢快。细节：草地上、傍晚、一只鸽子。/);
  assert.match(opening, /这是开场段/);
  assert.doesNotMatch(opening, /连续解说|换一种风格|更夸张/);
  assert.match(commentaryInput(scene, { continuation: true }), /连续解说的下一段/);
  assert.match(commentaryInput(scene, { restyle: true }), /换一种风格/);
  assert.match(commentaryInput(scene, { exaggerate: true }), /更夸张/);
  // 缺失字段不崩，空细节不输出
  const sparse = commentaryInput({ subject: 'x' });
  assert.match(sparse, /正在发生：未知/);
  assert.doesNotMatch(sparse, /细节：/);
  assert.equal(commentaryInput(null).includes('画面主体：未知'), true);
});

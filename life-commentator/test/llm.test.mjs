import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LlmError, modelAvailable, openSession, parseJsonObject, normalizeScene, identifyScene, streamText, cleanCommentary,
} from '../lib/llm.js';

const g = globalThis;

test('parseJsonObject：容忍代码块与前后杂文；坏输入返回 null', () => {
  const obj = { subject: 'A', details: ['x'] };
  assert.deepEqual(parseJsonObject('{"subject":"A","details":["x"]}'), obj);
  assert.deepEqual(parseJsonObject('```json\n{"subject":"A","details":["x"]}\n```'), obj);
  assert.deepEqual(parseJsonObject('结果：{"subject":"A","details":["x"]} 完'), obj);
  for (const bad of ['', null, 42, '没有对象', '{ broken', '} {']) assert.equal(parseJsonObject(bad), null, String(bad));
});

test('normalizeScene：裁剪字段、过滤细节；uncertain / 缺主体 / 非对象 → null', () => {
  const s = normalizeScene({ subject: '  公园里的两只柯基  ', action: ' 追鸽子 ', mood: ' 欢快 ', details: ['草地', '', 42, '一个很长很长很长很长很长很长的细节描述'] });
  assert.deepEqual(s, { subject: '公园里的两只柯基', action: '追鸽子', mood: '欢快', details: ['草地', '一个很长很长很长很长很长很长的细'] });
  assert.equal(normalizeScene({ uncertain: true }), null);
  assert.equal(normalizeScene({ action: 'x' }), null);
  assert.equal(normalizeScene({ subject: '   ' }), null);
  assert.equal(normalizeScene(null), null);
  assert.equal(normalizeScene('x'), null);
  assert.deepEqual(normalizeScene({ subject: 'x' }).details, []);
  assert.equal(normalizeScene({ subject: 'x'.repeat(40) }).subject.length, 24);
  assert.equal(normalizeScene({ subject: 'x', details: ['a', 'b', 'c', 'd'] }).details.length, 3);
});

test('modelAvailable / openSession：不可用与异常都转成 MODEL_UNAVAILABLE', async () => {
  delete g.__lmAvailabilityThrow;
  g.__lmAvailability = 'available';
  assert.equal(await modelAvailable(), true);
  const session = await openSession('sys');
  assert.deepEqual(g.__lmCreateOptions, { initialPrompts: [{ role: 'system', content: 'sys' }] });
  g.__lmAvailability = 'unavailable';
  await assert.rejects(openSession('sys'), (e) => e instanceof LlmError && e.code === 'MODEL_UNAVAILABLE');
  g.__lmAvailabilityThrow = true;
  assert.equal(await modelAvailable(), false);
  delete g.__lmAvailabilityThrow;
});

test('identifyScene：正常 JSON → 字段；坏输出 / uncertain → uncertain:true；空图像与抛错映射错误码', async () => {
  const calls = [];
  const ok = await identifyScene({ prompt: async (input) => { calls.push(input); return '```json\n{"subject":"柯基","action":"追鸽子","mood":"欢快","details":["草地"]}\n```'; } }, 'data:image/jpeg;base64,AAA');
  assert.equal(ok.uncertain, false);
  assert.equal(ok.subject, '柯基');
  assert.deepEqual(calls[0][0].content[1], { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA' } });
  assert.deepEqual(await identifyScene({ prompt: async () => '看不清' }, 'data:,'), { uncertain: true });
  assert.deepEqual(await identifyScene({ prompt: async () => '{"uncertain":true}' }, 'data:,'), { uncertain: true });
  await assert.rejects(identifyScene({}, ''), (e) => e.code === 'EMPTY_IMAGE');
  await assert.rejects(identifyScene({ prompt: async () => { throw new Error('net'); } }, 'data:,'), (e) => e.code === 'IDENTIFY_FAILED');
});

test('streamText：顺序产出、空轮询跳过、结束关闭流；取消与出错', async () => {
  const chunks = ['好球', undefined, '！', '进了。', undefined];
  let cancelled = 0;
  const session = { promptStreaming: () => ({ read: async () => (chunks.length ? { done: false, value: chunks.shift() } : { done: true }), cancel: () => { cancelled += 1; } }) };
  const out = [];
  for await (const piece of streamText(session, 'hi', { pollMs: 1 })) out.push(piece);
  assert.equal(out.join(''), '好球！进了。');
  assert.equal(cancelled, 1);

  const ac = new AbortController();
  let n = 0;
  const cancelling = { promptStreaming: () => ({ read: async () => { n += 1; if (n === 2) ac.abort(); return { done: false, value: `c${n}` }; }, cancel: () => { cancelled += 1; } }) };
  const got = [];
  for await (const piece of streamText(cancelling, 'hi', { signal: ac.signal, pollMs: 1 })) got.push(piece);
  assert.deepEqual(got, ['c1']);
  const failing = { promptStreaming: () => ({ read: async () => { throw new Error('sse'); }, cancel: () => {} }) };
  await assert.rejects(streamText(failing, 'hi').next(), (e) => e.code === 'STREAM_FAILED');
  await assert.rejects(streamText({ promptStreaming: () => { throw new Error('v'); } }, 'hi').next(), (e) => e.code === 'STREAM_FAILED');
});

test('cleanCommentary：去掉 Markdown、括号动作说明，合并空白', () => {
  assert.equal(cleanCommentary('```\n**好球！**（激动地）这脚射门(maybe)…\n```'), '好球！这脚射门…');
  assert.equal(cleanCommentary('  第一句。\n\n第二句。  '), '第一句。 第二句。');
  assert.equal(cleanCommentary(null), '');
});

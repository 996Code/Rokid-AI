import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchCommand, HOTWORDS } from '../lib/commands.js';

test('matchCommand：基础指令与同音/变体容错', () => {
  assert.equal(matchCommand('下一步').id, 'next');
  assert.equal(matchCommand('下1步').id, 'next');
  assert.equal(matchCommand('上一步').id, 'prev');
  assert.equal(matchCommand('退一步').id, 'prev');
  assert.equal(matchCommand('暂停一下').id, 'pause');
  assert.equal(matchCommand('继续做').id, 'resume');
  assert.equal(matchCommand('恢复').id, 'resume');
  assert.equal(matchCommand('再说一遍').id, 'repeat');
  assert.equal(matchCommand('再讲一遍这一步').id, 'repeat');
  // 「继续」优先于含「接着」的歧义表达
  assert.equal(matchCommand('继续').id, 'resume');
});

test('matchCommand：定时解析（数字/中文/半分钟），上限 120 分钟', () => {
  assert.deepEqual(matchCommand('定时3分钟'), { id: 'timer', minutes: 3, matched: true });
  assert.deepEqual(matchCommand('计时 10 分钟'), { id: 'timer', minutes: 10, matched: true });
  assert.deepEqual(matchCommand('定时两分钟'), { id: 'timer', minutes: 2, matched: true });
  assert.deepEqual(matchCommand('定时三分钟'), { id: 'timer', minutes: 3, matched: true });
  assert.deepEqual(matchCommand('计时二十分钟'), { id: 'timer', minutes: 20, matched: true });
  assert.deepEqual(matchCommand('定时半分钟'), { id: 'timer', minutes: 0.5, matched: true });
  assert.equal(matchCommand('定时两小时').matched, false);
  assert.equal(matchCommand('定时200分钟').matched, false);
});

test('matchCommand：问一句带上原文（去掉引导词）；未匹配返回 null', () => {
  const ask = matchCommand('问一句，生抽没有了怎么办');
  assert.equal(ask.id, 'ask');
  assert.equal(ask.text, '生抽没有了怎么办');
  assert.equal(matchCommand('没有生抽怎么办').id, 'ask');
  assert.deepEqual(matchCommand('今天天气怎么样'), { id: null, matched: false });
  assert.deepEqual(matchCommand(''), { id: null, matched: false });
  assert.deepEqual(matchCommand(null), { id: null, matched: false });
});

test('HOTWORDS 覆盖全部控制指令（菜名不进热词表）', () => {
  for (const word of ['下一步', '上一步', '暂停', '继续', '重复一遍', '问一句']) {
    assert.ok(HOTWORDS.includes(word), word);
  }
});

test('asr.js 的默认热词就是跟做指令（曾经残留姊妹工程的解说词）', async () => {
  const { HOTWORDS: asrWords } = await import('../lib/asr.js');
  assert.deepEqual(asrWords, HOTWORDS);
  assert.ok(!asrWords.includes('解说一下'));
});

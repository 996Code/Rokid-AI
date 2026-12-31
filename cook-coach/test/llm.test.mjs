import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LlmError, modelAvailable, parseJsonObject, clampSentences, answerQuestion, generateRecipe, summarize } from '../lib/llm.js';
import { builtinRecipes } from '../lib/recipes.js';

const g = globalThis;
function reset() {
  delete g.__lmAvailability;
  delete g.__lmAvailabilityThrow;
  delete g.__lmCreateThrow;
  delete g.__lmPrompt;
  g.__lmPrompts = [];
  g.__lmDestroyed = 0;
}

test('parseJsonObject：容忍代码块与前后杂文；坏输入返回 null', () => {
  const obj = { name: 'A', steps: [{ action: 'x' }] };
  assert.deepEqual(parseJsonObject('{"name":"A","steps":[{"action":"x"}]}'), obj);
  assert.deepEqual(parseJsonObject('```json\n{"name":"A","steps":[{"action":"x"}]}\n```'), obj);
  assert.deepEqual(parseJsonObject('好的，这是菜谱：{"name":"A","steps":[{"action":"x"}]} 请查收'), obj);
  for (const bad of ['', null, 42, '没有对象', '{ broken', '} {', '[1,2]']) assert.equal(parseJsonObject(bad), null, String(bad));
});

test('clampSentences：去掉 Markdown 与括号旁白，最多 N 句，补句号，超长截断', () => {
  assert.equal(clampSentences('**可以。**用老抽替代，少放一点。（颜色更深）\n\n颜色会更深哦。', 2), '可以。用老抽替代，少放一点。');
  assert.equal(clampSentences('先看颜色', 2), '先看颜色。');
  assert.equal(clampSentences('```好```', 1), '好。');
  assert.equal(clampSentences('', 2), '');
  assert.equal(clampSentences(null, 2), '');
  // 超长：在最后一个逗号处截断
  const long = `${'切得均匀一点'.repeat(4)}，${'再炒一会儿'.repeat(4)}。`;
  const cut = clampSentences(long, 2, 20);
  assert.ok([...cut].length <= 21, cut);
  assert.ok(cut.endsWith('。'));
  assert.ok(!cut.includes('再炒'));
});

test('modelAvailable：不可用与异常都返回 false', async () => {
  reset();
  g.__lmAvailability = 'available';
  assert.equal(await modelAvailable(), true);
  g.__lmAvailability = 'unavailable';
  assert.equal(await modelAvailable(), false);
  g.__lmAvailabilityThrow = true;
  assert.equal(await modelAvailable(), false);
});

test('answerQuestion：提示词带菜谱与当前步骤；回答收拾成最多两句；不可用 / 抛错 / 空回答映射错误码；会话用完即销毁', async () => {
  reset();
  const recipe = builtinRecipes()[0];
  g.__lmPrompt = '**可以。**用老抽替代，少放一点。（颜色更深）\n\n颜色会更深哦。';
  const answer = await answerQuestion('没有生抽怎么办', { recipe, stepIndex: 4 });
  assert.equal(answer, '可以。用老抽替代，少放一点。');
  const system = g.__lmCreateOptions.initialPrompts[0].content;
  assert.equal(g.__lmCreateOptions.initialPrompts[0].role, 'system');
  assert.ok(system.includes('番茄炒蛋'), '提示词里有菜谱');
  assert.ok(system.includes('第 5 步'), '提示词里有当前步骤号');
  assert.ok(system.includes('糖盐化开'), '提示词里有当前步骤的要点');
  assert.ok(system.includes('最多两句话'), '回答长度边界写进了提示词');
  assert.ok(system.includes('咨询专业人士'), '内容边界（策划案 4.3）写进了提示词');
  assert.equal(g.__lmPrompts[0], '没有生抽怎么办');
  assert.equal(g.__lmDestroyed, 1);

  g.__lmAvailability = 'unavailable';
  await assert.rejects(answerQuestion('q', { recipe, stepIndex: 0 }), (e) => e instanceof LlmError && e.code === 'MODEL_UNAVAILABLE');
  g.__lmAvailability = 'available';
  g.__lmPrompt = () => { throw new Error('network'); };
  await assert.rejects(answerQuestion('q', { recipe, stepIndex: 0 }), (e) => e.code === 'REQUEST_FAILED');
  assert.equal(g.__lmDestroyed, 2, '失败也要销毁会话');
  g.__lmPrompt = '   ';
  await assert.rejects(answerQuestion('q', { recipe, stepIndex: 0 }), (e) => e.code === 'EMPTY_ANSWER');
  g.__lmCreateThrow = true;
  await assert.rejects(answerQuestion('q', { recipe, stepIndex: 0 }), (e) => e.code === 'MODEL_UNAVAILABLE');
});

test('generateRecipe：输出去围栏后解析成对象；不是 JSON → BAD_OUTPUT；带 feedback 时在末尾追加修正要求；每轮销毁会话', async () => {
  reset();
  g.__lmPrompt = '```json\n{"name":"外公的红烧肉","minutes":60,"ingredients":[{"name":"五花肉"}],"steps":[{"action":"五花肉切块"},{"action":"小火炖一小时"}]}\n```';
  const obj = await generateRecipe({ name: '外公的红烧肉', steps: ['五花肉切块', '小火炖一小时'] });
  assert.equal(obj.name, '外公的红烧肉');
  assert.ok(g.__lmCreateOptions.initialPrompts[0].content.includes('只输出一个 JSON 对象'));
  const first = g.__lmPrompts[0];
  assert.ok(first.includes('外公的红烧肉') && first.includes('1. 五花肉切块') && first.includes('2. 小火炖一小时'), first);
  assert.ok(!first.includes('上一次的输出'), '没有 feedback 就不带修正要求');

  g.__lmPrompt = '好的，这是菜谱：';
  await assert.rejects(generateRecipe({ name: 'x', steps: ['a', 'b'] }), (e) => e.code === 'BAD_OUTPUT');
  g.__lmPrompt = () => '[1,2]';
  await assert.rejects(generateRecipe({ name: 'x', steps: ['a', 'b'] }), (e) => e.code === 'BAD_OUTPUT');

  g.__lmPrompt = () => '{"name":"y"}';
  await generateRecipe({ name: 'x', steps: ['a', 'b'], feedback: ['steps 至少 2 步', 'minutes 必须为正数'] });
  assert.ok(g.__lmPrompts.at(-1).includes('steps 至少 2 步；minutes 必须为正数'), g.__lmPrompts.at(-1));
  assert.equal(g.__lmDestroyed, 4);
});

test('summarize：一句话、补句号；用时 / 暂停 / 上次备注进提示词', async () => {
  reset();
  g.__lmPrompt = '蛋液嫩度刚好，下次番茄可以早点下锅。第二句不该有！';
  const line = await summarize({ name: '番茄炒蛋', minutes: 12, plannedMinutes: 3, pauses: 1, awayCount: 2, note: '少盐' });
  assert.equal(line, '蛋液嫩度刚好，下次番茄可以早点下锅。');
  const user = g.__lmPrompts[0];
  assert.ok(user.includes('番茄炒蛋') && user.includes('12 分钟') && user.includes('暂停了 1 次') && user.includes('2 个计时到点') && user.includes('少盐'), user);
  g.__lmPrompt = '';
  await assert.rejects(summarize({ name: 'x' }), (e) => e.code === 'EMPTY_ANSWER');
});

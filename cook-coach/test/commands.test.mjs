import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchCommand, HOTWORDS, looksLikeDishName } from '../lib/commands.js';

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

// ───────── 第 2 周：自然语言意图（菜名 / 分类 / 打分 / 备注 / 跳步 / 时间 / 自创菜谱）─────────

test('菜名意图：带引导词的说法抽出菜名；没有引导词的句子不当菜名', () => {
  assert.deepEqual(matchCommand('跟做番茄炒蛋'), { id: 'cook', name: '番茄炒蛋', matched: true });
  assert.equal(matchCommand('来一份红烧肉').name, '红烧肉');
  assert.equal(matchCommand('我想吃蛋炒饭').name, '蛋炒饭');
  assert.equal(matchCommand('开始做青椒炒肉丝。').name, '青椒炒肉丝');
  assert.equal(matchCommand('教我做一下可乐鸡翅').name, '可乐鸡翅');
  assert.equal(matchCommand('做个番茄蛋汤').name, '番茄蛋汤');
  assert.equal(matchCommand('想喝银耳莲子羹').name, '银耳莲子羹');
  // 问句、闲话、单字都不是菜名意图
  assert.equal(matchCommand('这个怎么做').id, null);
  assert.equal(matchCommand('做完了吗').id, null);
  assert.equal(matchCommand('做一个').id, null, '引导词后面没有菜名');
  assert.equal(matchCommand('番茄炒蛋').id, null, '光说菜名不带引导词不算意图（走 matchDish）');
});

test('分类意图：「有什么汤 / 来个快手菜 / 推荐个素菜」映射到标签词表；泛问给空标签', () => {
  assert.deepEqual(matchCommand('有什么汤'), { id: 'category', tag: '汤', matched: true });
  assert.deepEqual(matchCommand('有什么快手菜'), { id: 'category', tag: '快手', matched: true });
  assert.deepEqual(matchCommand('来个素菜'), { id: 'category', tag: '素菜', matched: true });
  assert.deepEqual(matchCommand('推荐个荤菜'), { id: 'category', tag: '荤菜', matched: true });
  assert.deepEqual(matchCommand('想喝汤'), { id: 'category', tag: '汤', matched: true });
  assert.deepEqual(matchCommand('来个主食'), { id: 'category', tag: '主食', matched: true });
  assert.deepEqual(matchCommand('有什么菜'), { id: 'category', tag: '', matched: true });
  assert.deepEqual(matchCommand('推荐一道菜'), { id: 'category', tag: '', matched: true });
  // 分类词在引导词后面才识别，别把「汤」当菜名
  assert.equal(matchCommand('来个番茄蛋汤').id, 'cook');
});

test('打分 / 备注：出锅后说「三分」「备注少放盐」；「三分钟」是定时不是打分', () => {
  assert.deepEqual(matchCommand('打三分'), { id: 'rate', score: 3, matched: true });
  assert.deepEqual(matchCommand('三分'), { id: 'rate', score: 3, matched: true });
  assert.deepEqual(matchCommand('3分'), { id: 'rate', score: 3, matched: true });
  assert.deepEqual(matchCommand('给两分吧'), { id: 'rate', score: 2, matched: true });
  assert.deepEqual(matchCommand('一分'), { id: 'rate', score: 1, matched: true });
  assert.equal(matchCommand('打5分').id, null, '只有 1–3 分');
  assert.equal(matchCommand('打四分').id, null);
  assert.equal(matchCommand('两分钟').id, null);
  assert.equal(matchCommand('定时三分钟').id, 'timer');
  assert.deepEqual(matchCommand('备注 下次少放盐'), { id: 'note', text: '少放盐', matched: true });
  assert.deepEqual(matchCommand('下次盐少放点'), { id: 'note', text: '盐少放点', matched: true });
  assert.deepEqual(matchCommand('记一下 蛋液要嫩一点'), { id: 'note', text: '蛋液要嫩一点', matched: true });
  assert.equal(matchCommand('备注好').id, null, '备注至少 2 个字');
});

test('跳步 / 时间 / 下一步预告：灶台前眼睛不离锅也能问', () => {
  assert.deepEqual(matchCommand('跳到第三步'), { id: 'jump', step: 3, matched: true });
  assert.deepEqual(matchCommand('回到第3步'), { id: 'jump', step: 3, matched: true });
  assert.deepEqual(matchCommand('去第五步'), { id: 'jump', step: 5, matched: true });
  assert.equal(matchCommand('第三步').id, null, '光说「第三步」不跳（可能是在回答别的问题）');
  for (const text of ['还剩多久', '还要多久', '还有多久', '剩多少时间']) assert.deepEqual(matchCommand(text), { id: 'remaining', matched: true }, text);
  for (const text of ['下一步是什么', '接下来做什么', '下一步干嘛']) assert.deepEqual(matchCommand(text), { id: 'preview', matched: true }, text);
});

test('自创菜谱 / 删除：长对话的进、完、取消；删除要二次确认', () => {
  for (const text of ['自创菜谱', '新建菜谱', '记一道菜', '创建菜谱']) assert.deepEqual(matchCommand(text), { id: 'create', matched: true }, text);
  for (const text of ['好了', '说完了', '结束']) assert.deepEqual(matchCommand(text), { id: 'done', matched: true }, text);
  for (const text of ['取消', '算了', '不记了']) assert.deepEqual(matchCommand(text), { id: 'cancel', matched: true }, text);
  assert.deepEqual(matchCommand('删除'), { id: 'delete', matched: true });
  assert.deepEqual(matchCommand('删除这道菜'), { id: 'delete', matched: true });
  assert.deepEqual(matchCommand('确认删除'), { id: 'confirmDelete', matched: true });
});

test('HOTWORDS 覆盖第 2 周的高频说法，且数量克制（热词太多会稀释加权）', () => {
  for (const word of ['下一步', '上一步', '暂停', '继续', '重复一遍', '问一句', '定时三分钟', '还剩多久', '下一步是什么', '三分', '备注', '自创菜谱', '好了']) {
    assert.ok(HOTWORDS.includes(word), word);
  }
  assert.ok(HOTWORDS.length <= 20, `当前 ${HOTWORDS.length} 个`);
});

test('looksLikeDishName：短的纯中文像菜名；带疑问词 / 太长 / 带标点的不像', () => {
  assert.equal(looksLikeDishName('红烧鱼'), true);
  assert.equal(looksLikeDishName('梅菜扣肉'), true);
  assert.equal(looksLikeDishName('番茄炒蛋怎么做'), false);
  assert.equal(looksLikeDishName('没有生抽'), false);
  assert.equal(looksLikeDishName('红烧鱼。'), false, '带标点的是一句话');
  assert.equal(looksLikeDishName('这是一个很长很长的菜名啊'), false);
  assert.equal(looksLikeDishName(''), false);
  assert.equal(looksLikeDishName(null), false);
});

// ───────── 视觉（辅助，2027-01-01）：看一眼熟没熟 / 看食材能做什么 ─────────

test('视觉意图：「看一眼 / 熟了没 / 好了没」= look（跟做页看锅）；「看看能做什么 / 看看这些」= scan（主页看食材）', () => {
  for (const t of ['看一眼', '看看', '看一下', '看下', '帮我看看', '看看熟了没', '熟了没', '熟没熟', '好了没', '好了没有', '看看怎么样', '看一眼。']) {
    assert.deepEqual(matchCommand(t), { id: 'look', matched: true }, t);
  }
  for (const t of ['看看能做什么', '看看这些能做什么', '看看冰箱里能做什么', '看一下手里能做点啥', '看看这些', '看看这个', '看看能做什么菜', '看看这些食材可以做什么']) {
    assert.deepEqual(matchCommand(t), { id: 'scan', matched: true }, t);
  }
  // 不撞车：带「看」的问法还是分类；问「怎么看」不是看锅，留给自由提问
  assert.equal(matchCommand('看看有什么汤').id, 'category');
  assert.equal(matchCommand('看看有什么菜').tag, '');
  assert.equal(matchCommand('怎么看火候').matched, false);
  assert.ok(HOTWORDS.includes('看一眼') && HOTWORDS.includes('能做什么'), '视觉说法进热词表');
});

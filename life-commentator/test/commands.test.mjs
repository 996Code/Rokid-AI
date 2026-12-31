import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchCommand, styleFromCommand, isStyleCommand, COMMANDS, COMMAND_EXAMPLES, HOTWORDS } from '../lib/commands.js';
import { STYLES } from '../lib/styles.js';

test('风格指令：每种风格都有说法能命中，包括同音误识别', () => {
  const cases = [
    ['动物世界', 'animal'], ['来段动物', 'animal'], ['足球解说', 'football'], ['球赛', 'football'],
    ['舌尖上的', 'food'], ['美食', 'food'], ['走近科学', 'mystery'], ['悬疑一点', 'mystery'],
    ['武侠', 'wuxia'], ['江湖', 'wuxia'], ['新闻联播', 'news'], ['播报', 'news'],
  ];
  for (const [t, style] of cases) {
    const c = matchCommand(t);
    assert.equal(c.id, `style:${style}`, t);
    assert.equal(c.style, style, t);
    assert.equal(c.matched, true, t);
  }
});

test('动作指令优先级正确，泛化说法回退 start', () => {
  assert.equal(matchCommand('再来一段').id, 'again');
  assert.equal(matchCommand('在来一段').id, 'again');
  assert.equal(matchCommand('继续直播').id, 'live');
  assert.equal(matchCommand('别停').id, 'live');
  assert.equal(matchCommand('更夸张点').id, 'exaggerate');
  assert.equal(matchCommand('搞笑点').id, 'exaggerate');
  assert.equal(matchCommand('名场面').id, 'highlights');
  assert.equal(matchCommand('看集锦').id, 'highlights');
  for (const t of ['解说一下', '来一段', '说说这个', '看看', '开始']) {
    const c = matchCommand(t);
    assert.equal(c.id, 'start', t);
    assert.equal(c.style, null, t);
    assert.equal(c.matched, true, t);
  }
  // 风格优先于动作：带风格的「再来一段」归风格，由控制器决定是换风格重讲还是开始
  assert.equal(matchCommand('再来一段足球').id, 'style:football');
  assert.equal(matchCommand('这个新闻继续播').id, 'style:news');
});

test('空文本 / 无关文本回退 start 且 matched=false', () => {
  assert.deepEqual(matchCommand(''), { id: 'start', style: null, text: '', matched: false });
  assert.deepEqual(matchCommand(null), { id: 'start', style: null, text: '', matched: false });
  assert.equal(matchCommand('今天天气不错啊').matched, false);
  assert.equal(matchCommand('今天天气不错啊').id, 'start');
  assert.equal(matchCommand(' 这是什么？ ').matched, true);
});

test('每个指令 id 唯一、正则非空；风格指令的 style 都在 STYLES 里', () => {
  const ids = COMMANDS.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const c of COMMANDS) assert.ok(c.test instanceof RegExp && c.test.source.length > 0, c.id);
  for (const c of COMMANDS) {
    if (isStyleCommand(c.id)) assert.ok(STYLES[styleFromCommand(c.id)], c.id);
    else assert.equal(styleFromCommand(c.id), null);
  }
  assert.equal(isStyleCommand('again'), false);
  assert.equal(styleFromCommand('live'), null);
});

test('示例文案与热词都能匹配到预期指令', () => {
  const expected = { 解说一下: 'start', 动物世界: 'style:animal', 再来一段: 'again', 继续直播: 'live', 名场面: 'highlights' };
  for (const ex of COMMAND_EXAMPLES) assert.equal(matchCommand(ex).id, expected[ex], ex);
  for (const h of HOTWORDS) assert.equal(matchCommand(h).matched, true, `热词「${h}」`);
  assert.equal(HOTWORDS.length, 7);
});

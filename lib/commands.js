// 免手语音指令与意图（纯逻辑）：听一句 → 判断用户想干什么。含同音容错；未匹配返回 { id: null }。
// 跟做页（灶台前，短指令）：下一步 / 上一步 / 暂停 / 继续 / 重复一遍 / 定时 N 分钟 / 问一句 / 跳到第 N 步 / 还剩多久 / 下一步是什么
// 出锅后：打分（1–3 分）/ 备注（「下次少放盐」）
// 不在灶台前的长对话：自创菜谱（create → 口述 → done / cancel）、删除自创菜谱（delete → confirmDelete）
// 视觉（辅助）：看一眼（look，跟做页看锅）/ 看看能做什么（scan，主页看食材）——只在用户开口时拍
// 菜名靠引导词识别（「跟做番茄炒蛋」），光说菜名不算意图——走 recipes.js 的 matchDish()。
import { CONFIG } from '../data/config.js';

export const COMMANDS = [
  { id: 'resume', label: '继续', test: /^继续|恢复|接着做/ },
  { id: 'pause', label: '暂停', test: /暂停|停一下|停一停|先停/ },
  { id: 'next', label: '下一步', test: /下一步|下1步|下步/ },
  { id: 'prev', label: '上一步', test: /上一步|上1步|退一步|前一步/ },
  { id: 'repeat', label: '重复一遍', test: /重复|再说一遍|再讲一遍|再说一次|再读一遍/ },
  { id: 'ask', label: '问一句', test: /问一句|问一下|怎么办|怎么判断|可以不放|能不能不放|换成什么/ },
];

// 定时单独解析（带参数）：定时/计时 3 分钟
const TIMER_RE = /(?:定时|计时|倒计时)\s*([0-9一二两三四五十半]+)(?!\s*小时)\s*分?钟?/;

const CN_NUM = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 半: 0.5 };

function parseMinutes(word) {
  if (/^[0-9.]+$/.test(word)) return Number(word);
  const half = word.includes('半');
  const core = word.replace('半', '');
  let n = 0;
  if (core.includes('十')) {
    const [tens, ones] = core.split('十');
    n = (tens ? CN_NUM[tens] || 1 : 1) * 10 + (ones ? CN_NUM[ones] || 0 : 0);
  } else if (core) {
    n = CN_NUM[core] || 0;
  }
  return n + (half ? 0.5 : 0);
}

// ───────── 第 2 周：带参数的自然语言意图 ─────────

// 打分 1–3 分；后面跟「钟」的是时间不是分
const RATE_RE = /(?:打|给|评)?\s*([0-9一二两三])\s*分(?!钟)/;
const RATE_WORDS = { 1: 1, 一: 1, 2: 2, 二: 2, 两: 2, 3: 3, 三: 3 };

// 备注：「备注 X」「记一下 X」「下次 X」「记住 X」
const NOTE_RE = /^(?:备注|记一下|记下|记住|下次)[，,：:\s]*(.+)$/;

// 跳步：「跳到第三步」「回到第3步」「去第五步」
const JUMP_RE = /(?:跳到|跳至|回到|去|到)\s*第\s*([0-9一二三四五六七八九十]+)\s*步/;

// 分类说法 → data/config.js recipeTags 里的词（主页按它筛选）；「有什么菜」泛问给空标签
const CATEGORY_RE = /^(?:有什么|有哪些|来个|来份|来一道|推荐个|推荐一道|推荐|想吃|想喝|做个|来点)\s*(快手菜?|汤|素菜|荤菜|肉菜|主食|早餐|早饭|凉菜|甜品|甜的|家常菜|菜|菜谱)?\s*[。！!]?$/;
const CATEGORY_TAGS = {
  快手菜: '快手', 快手: '快手', 汤: '汤', 素菜: '素菜', 荤菜: '荤菜', 肉菜: '荤菜', 主食: '主食',
  早餐: '早餐', 早饭: '早餐', 凉菜: '凉菜', 甜品: '甜品', 甜的: '甜品', 家常菜: '家常', 菜: '', 菜谱: '',
};

// 视觉（辅助，只在用户开口时拍）：「看看能做什么 / 看看这些」= 看食材推荐菜（主页 scan）；「看一眼 / 熟了没」= 看锅里的熟没熟（跟做页 look）
const SCAN_RE = /^(?:看看|看一下|看下|瞧瞧)s*(?:我|我这|冰箱里?|手里|手上|桌上|这些|这个)?s*(?:的)?s*(?:食材|材料|东西|菜)?s*(?:能|可以)?s*(?:做|煮)s*(?:点|些)?s*(?:什么|啥)s*(?:菜|好|呢)?[。！!？?]?$/;
const SCAN_POINT_RE = /^(?:看看|看一下|看下|瞧瞧)(?:这|那)(?:些|个|堆|盘|袋)?[。！!？?]?$/;
const LOOK_RE = /^(?:(?:帮我|给我|替我|帮忙)?(?:看看|看一下|看下|瞧瞧|看一眼|瞅瞅)(?:熟了没|熟没熟|熟了没有|熟不熟|好了没|好了没有|好没好|行不行|怎么样|到火候没|了没)?|熟了没|熟没熟|熟了没有|好了没|好了没有|好没好)[。！!？?]?$/;
// 「看看有什么汤」还是问分类，不是看食材：去掉开头的「看看」再按分类匹配
const LOOK_PREFIX_RE = /^(?:看看|看一下|看下|瞧瞧)/;
// 菜名意图：引导词 + 菜名（一串不带标点 / 空格的字）
const COOK_RE = /^(?:跟做|跟着做|开始做|教我做|做一下|做一道|做一份|做一个|做个|来一份|来一个|来个|我想吃|想吃|我想喝|想喝)(?:一下|一道|一份|一个)?\s*([^\s，,。！!？?]+)\s*[。！!？?]?$/;

function parseStepNumber(word) {
  if (/^[0-9]+$/.test(word)) return Number(word);
  if (!word.includes('十')) return CN_NUM[word] || 0;
  const [tens, ones] = word.split('十');
  return (tens ? CN_NUM[tens] || 1 : 1) * 10 + (ones ? CN_NUM[ones] || 0 : 0);
}

// 备注原文里的「下次」只是口头引导，不存进去（「备注 下次少放盐」→ 少放盐）
function parseNote(raw) {
  const full = raw.trim();
  const stripped = full.replace(/^下次/, '').trim();
  return (stripped.length >= 2 ? stripped : full).slice(0, CONFIG.limits.noteMaxChars);
}

/**
 * @returns {{ id: string, minutes?: number, text?: string, name?: string, tag?: string, score?: number, step?: number, matched: boolean }
 *           | { id: null, matched: false }}
 */
export function matchCommand(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return { id: null, matched: false };

  const timer = text.match(TIMER_RE);
  if (timer) {
    const minutes = parseMinutes(timer[1]);
    if (minutes > 0 && minutes <= 120) return { id: 'timer', minutes, matched: true };
  }

  // 带参数的意图先查（「三分钟」这种容易撞车的在定时之后立刻排除），再查固定指令
  const rate = text.match(RATE_RE);
  if (rate && RATE_WORDS[rate[1]]) return { id: 'rate', score: RATE_WORDS[rate[1]], matched: true };

  const note = text.match(NOTE_RE);
  if (note && note[1].trim().length >= 2) return { id: 'note', text: parseNote(note[1]), matched: true };

  const jump = text.match(JUMP_RE);
  if (jump) {
    const step = parseStepNumber(jump[1]);
    if (step >= 1) return { id: 'jump', step, matched: true };
  }

  if (/^确认删除$/.test(text)) return { id: 'confirmDelete', matched: true };
  if (/^(?:删除|删掉|删了)(?:这道菜|这个菜谱|菜谱|这道自创菜)?$/.test(text)) return { id: 'delete', matched: true };
  if (/^(?:自创菜谱|新建菜谱|记一道菜|创建菜谱|添加菜谱)$/.test(text)) return { id: 'create', matched: true };
  if (/^(?:好了|说完了|结束)$/.test(text)) return { id: 'done', matched: true };
  if (/^(?:取消|算了|不记了)$/.test(text)) return { id: 'cancel', matched: true };
  if (/^(?:还剩多久|还要多久|还有多久|剩多少时间|还要等多久)$/.test(text)) return { id: 'remaining', matched: true };
  if (/^(?:下一步是什么|接下来做什么|下一步干嘛|接下来是什么)$/.test(text)) return { id: 'preview', matched: true };

  if (SCAN_RE.test(text) || SCAN_POINT_RE.test(text)) return { id: 'scan', matched: true };
  if (LOOK_RE.test(text)) return { id: 'look', matched: true };

  const category = text.replace(LOOK_PREFIX_RE, '').match(CATEGORY_RE);
  if (category) return { id: 'category', tag: CATEGORY_TAGS[category[1]] ?? '', matched: true };

  const cook = text.match(COOK_RE);
  if (cook && cook[1].length >= 2) return { id: 'cook', name: cook[1], matched: true };

  for (const command of COMMANDS) {
    if (command.test.test(text)) {
      return command.id === 'ask'
        ? { id: 'ask', text: text.replace(/^(问一句|问一下)[，,：:]?/, ''), matched: true }
        : { id: command.id, matched: true };
    }
  }
  return { id: null, matched: false };
}

// ASR 热词路径的加权词（SpeechRecognitionSession.phrases）；菜名靠普通识别，不进热词表。
// 只放高频且容易听错的短说法，数量克制——热词太多会稀释加权
export const HOTWORDS = ['下一步', '上一步', '暂停', '继续', '重复一遍', '问一句', '定时三分钟', '还剩多久', '下一步是什么', '三分', '备注', '自创菜谱', '好了', '看一眼', '能做什么'];

export const COMMAND_EXAMPLES = ['跟做番茄炒蛋', '有什么汤', '看看能做什么'];

// 短的、纯中文、不带疑问词的说法才当成「想做一个库里没有的菜」；其余按问题 / 闲话处理
export function looksLikeDishName(text) {
  return /^[\u4e00-\u9fa5]{2,8}$/.test(String(text || '')) && !/吗|呢|怎么|什么|能不能|要不要|多少|几|为什么|如何|没有|不放|可以|不要|不用|帮|请/.test(text);
}

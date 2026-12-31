// 免手语音指令（纯逻辑）：听一句 → 匹配指令。含同音容错；未匹配返回 { id: null }。
// 跟做页的指令：下一步 / 上一步 / 暂停 / 继续 / 重复一遍 / 定时 N 分钟 / 问一句。
// 菜名匹配走 matchDish()（recipes.js），不在这里。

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

/** @returns {{ id: string, minutes?: number, text?: string, matched: boolean } | { id: null, matched: false }} */
export function matchCommand(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return { id: null, matched: false };

  const timer = text.match(TIMER_RE);
  if (timer) {
    const minutes = parseMinutes(timer[1]);
    if (minutes > 0 && minutes <= 120) return { id: 'timer', minutes, matched: true };
  }

  for (const command of COMMANDS) {
    if (command.test.test(text)) {
      return command.id === 'ask'
        ? { id: 'ask', text: text.replace(/^(问一句|问一下)[，,：:]?/, ''), matched: true }
        : { id: command.id, matched: true };
    }
  }
  return { id: null, matched: false };
}

// ASR 热词路径的加权词（SpeechRecognitionSession.phrases）；菜名靠普通识别，不进热词表
export const HOTWORDS = ['下一步', '上一步', '暂停', '继续', '重复一遍', '问一句', '定时三分钟'];

export const COMMAND_EXAMPLES = ['跟做番茄炒蛋', '下一步', '定时两分钟', '问一句'];

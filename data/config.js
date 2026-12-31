// 全部可调参数与播报文案（纯数据，无平台依赖）。真机调优只改这里。
// 各模块（controller / asr / tts / stats）从这里取值，逻辑里不再写魔法数字。

export const CONFIG = {
  // ───────── 步骤与计时 ─────────
  step: {
    // seconds 简写的步骤到点后是否自动进下一步。true = 整道菜从开火到出锅不用推进（手册「自动 next」的意图）；
    // false = 到点只提醒，点头 / 说「下一步」才推进。单个步骤可用 advanceOnDone 覆盖。
    advanceOnDone: true,
    tickMs: 1000, // 倒计时刷新间隔
  },
  timer: {
    maxFreeMinutes: 120, // 「定时 N 分钟」上限
  },

  // ───────── 手势 ─────────
  gesture: {
    debounceMs: 1000,     // 两次手势之间的最小间隔（一次点头可能被识别成多次）
    minConfidence: 0.5,   // 置信度阈值；切菜低头误触发多就调高
  },

  // ───────── 语音 ─────────
  voice: {
    listenTimeoutMs: 4000,     // 唤醒后听一句的窗口
    listenGuardMs: 6000,       // 超出窗口这么久 ASR 仍无响应 → 解除「在听」（要盖住 micTimeoutMs + 回退路径的 listenTimeoutMs）
    micTimeoutMs: 4000,        // getUserMedia 挂起的上限，超时熔断到回退路径
    capabilityTimeoutMs: 1500, // getCapabilities() 的上限
    resultGraceMs: 1500,       // 停止录音后给识别出结果留的时间
    hotwordBoost: 5,           // 热词加权（SpeechRecognitionSession.phrases）
    askTimeoutMs: 8000,        // 「问一句」超过这个时间就降级读要点
  },

  // ───────── 播报 ─────────
  tts: {
    voice: 'host', // lib/tts.js VOICES 的键
    rate: 1,       // 语速；油烟环境下听不清就降到 0.9
  },

  // ───────── 记录 ─────────
  stats: {
    maxHistory: 200,
  },

  // ───────── 菜谱内容 ─────────
  recipeTags: ['快手', '家常', '汤', '素菜', '荤菜', '主食', '早餐', '凉菜', '甜品'],
  limits: {
    actionMaxChars: 26, // 单绿屏 22px 大字一行约 20 字，超过会折行
    tipMaxChars: 40,    // 要点要朗读，别写长句
    remindMaxChars: 12, // 到点提醒语
    minSteps: 3,
    maxSteps: 12,
  },

  // ───────── 播报文案（{x} 为占位符，用本文件的 fill() 填）─────────
  copy: {
    finish: '出锅啦，装盘开吃',
    paused: '已暂停',
    resumed: '继续',
    timeUp: '时间到',
    stepTimeUp: '第 {step} 步，{remind}',   // 人已翻到别的步骤时，报是哪一步到点
    timerSet: '好，定时 {minutes} 分钟',
    timerSetHalf: '好，定时半分钟',
    timerTooLong: '最多定时 {hours} 小时',
    alreadyCooking: '正在做{name}',
    askFallback: '先看步骤要点',
  },
};

// 简单占位符替换：fill('第 {step} 步', { step: 3 }) → '第 3 步'
export function fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (m, key) => (vars && key in vars ? String(vars[key]) : m));
}

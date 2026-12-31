// 全部可调参数与播报文案（纯数据，无平台依赖）。真机调优只改这里。
// 各模块（controller / asr / tts / stats）从这里取值，逻辑里不再写魔法数字。

export const CONFIG = {
  // ───────── 步骤与计时 ─────────
  step: {
    // seconds 简写的步骤到点后是否自动进下一步。true = 整道菜从开火到出锅不用推进（手册「自动 next」的意图）；
    // false = 到点只提醒，点头 / 说「下一步」才推进。单个步骤可用 advanceOnDone 覆盖。
    advanceOnDone: true,
    tickMs: 1000, // 倒计时刷新间隔
    // 进入一步时顺带提醒「下一步第一次用到、之前没备过的食材」——灶台前手忙，提前一步知道要备什么。
    // 调料永远在手边，不提醒（prepIgnore）。真机上觉得啰嗦就把 announceNextIngredients 关掉。
    announceNextIngredients: true,
    prepIgnore: ['盐', '糖', '冰糖', '生抽', '老抽', '酱油', '醋', '料酒', '蚝油', '香油', '食用油', '油', '水', '淀粉', '鸡精', '味精', '胡椒粉', '胡椒', '花椒', '八角'],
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
    generateTimeoutMs: 20000,  // 库里没有的菜，用模型整理一份的上限；超时提示换菜
    summarizeTimeoutMs: 5000,  // 出锅一句话小结的上限；超时就不说，出锅不受影响
    dictationTimeoutMs: 12000, // 口述自创菜谱时，每一句（菜名 / 一步做法）的听写窗口——不在灶台前，可以说长句
    composeTimeoutMs: 40000,   // 口述整理成菜谱的上限（最多两次模型调用）；超时提示稍后再试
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
  library: {
    maxCustom: 100, // 用户自创菜谱上限（cc.recipes.v1）
  },

  // ───────── 菜谱内容 ─────────
  recipeTags: ['快手', '家常', '汤', '素菜', '荤菜', '主食', '早餐', '凉菜', '甜品'],
  limits: {
    actionMaxChars: 26, // 单绿屏 22px 大字一行约 20 字，超过会折行
    tipMaxChars: 40,    // 要点要朗读，别写长句
    remindMaxChars: 12, // 到点提醒语
    noteMaxChars: 30,   // 出锅后的语音备注
    minSteps: 3,
    maxSteps: 12,
  },
  lint: {
    // 「等状态」的步骤：到没到要看锅（水开了没、饺子浮起没、汁收浓没），时间只是参考。
    // 这些词出现在步骤 / 计时器 label 里、又设了到点自动推进 → data:check 告警。该加 advanceOnDone: false，到点只提醒、让用户点头
    waitStateWords: ['烧开', '煮开', '滚开', '浮起', '金黄', '出胶', '奶白', '收汁'],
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
    // ── 第 2 周：自然语言 / 复做记忆 / 备料提醒 / 自创菜谱 ──
    prepNext: '下一步用到{names}，先备好',
    remaining: '还有 {time}',
    remainingLabeled: '{label}还有 {time}',
    remainingNone: '这一步没有计时',
    previewNext: '下一步，{action}',
    previewLast: '这已经是最后一步',
    memo: '上次你备注：{note}',
    rated: '记下了，{score} 分',
    rateTooEarly: '出锅以后再打分',
    noted: '记下了',
    dishUnknown: '菜谱库里没有{name}',
    createStart: '菜谱库里没有{name}，按家常做法整理一份，稍等',
    createBusy: '正在整理，稍等',
    createDone: '整理好了，{name}，{steps} 步，大约 {minutes}',
    createFailed: '这道菜没整理出来，换个菜吧',
    createWhileCooking: '做完这道菜再记新菜谱',
    // ── 口述自创菜谱（不在灶台前的长对话）──
    authorName: '新菜谱，先说菜名',
    authorNameTaken: '已经有这道菜了，换个名字',
    authorStart: '好，{name}。说第一步，每说完一步我应一声，都说完了说「好了」',
    authorStepAck: '第 {n} 步',
    authorNeedMore: '至少说两步，接着说',
    authorMissed: '没听到，再说一遍',
    authorComposing: '记下了 {n} 步，整理一下，稍等',
    authorDone: '整理好了，{name}，{steps} 步，大约 {minutes}。说「跟做{name}」开始',
    authorPlain: '{name}先按你说的原话记下了，{steps} 步，不计时。说「跟做{name}」开始',
    authorFailed: '没记下来，稍后再试',
    authorCancelled: '好，不记了',
    // ── 主页 ──
    homeCategory: '{tag}有这些：{names}。说菜名就开始',
    homeCategoryEmpty: '{tag}暂时没有菜，说「有什么菜」看全部',
    homeMisheard: '没听清，说菜名，或者说「有什么汤」',
    homeDeleteAsk: '自创菜谱要说「确认删除」才会删',
    homeDeleted: '已删除{name}',
    homeNotCustom: '内置菜谱不能删',
  },
};

// 简单占位符替换：fill('第 {step} 步', { step: 3 }) → '第 3 步'
export function fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (m, key) => (vars && key in vars ? String(vars[key]) : m));
}

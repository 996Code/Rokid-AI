// 全部可调参数与播报文案（纯数据，无平台依赖）。真机调优只改这里。
// 各模块（controller / asr / tts / stats）从这里取值，逻辑里不再写魔法数字。

// 常备品：盐糖油酱醋等调料永远在手边，备料提醒不提它们
const PANTRY = ['盐', '糖', '冰糖', '生抽', '老抽', '酱油', '醋', '料酒', '蚝油', '香油', '食用油', '油', '水', '淀粉', '鸡精', '味精', '胡椒粉', '胡椒', '花椒', '八角'];
// 看食材推荐菜时，除了常备品，葱姜蒜和酱料也不算「主料」——不然一盘只有鸡蛋的菜会因为「蒜」被认出来而多算一分
const SEASONING = ['葱', '葱花', '小葱', '葱段', '蒜', '蒜末', '蒜片', '姜', '姜片', '姜丝', '干辣椒', '豆瓣酱', '甜面酱', '蒸鱼豉油', '番茄酱', '白芝麻', '花椒粉', '黑胡椒', '白胡椒粉'];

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
    prepIgnore: PANTRY,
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

  // ───────── 视觉（辅助功能，2027-01-01 作者拍板上）─────────
  // 只在用户开口时拍（跟做页「看一眼」看熟没熟 / 主页「看看能做什么」认食材推荐菜）；照片只在内存里走一圈就丢，不存图。
  // 主链路不依赖它：没相机 / 没模型 / 超时 / 看不清 → 降级读要点，跟做照常。真机调优时先试 photoMode。
  vision: {
    photoMode: 'default',  // ImageCapture.takePhoto 的 mode：default 通用 / wide 近距广角 / telephoto 远处文字
    maxDim: 1024,          // 送模型前把长边缩到这么多像素（请求体积与精度折中）
    lookTimeoutMs: 20000,  // 「看一眼」总上限（相机启动 + 拍照 + 模型），超时降级读要点
    scanTimeoutMs: 25000,  // 「看看能做什么」总上限
    maxIngredients: 12,    // 模型最多认出多少种食材
    minCoverage: 0.6,      // 一道菜的主料有多少被认出来才算「能做」
    maxSuggestions: 3,     // 最多念几道菜
    ignore: [...PANTRY, ...SEASONING], // 匹配菜谱时不算主料的食材
    // 模型的叫法 → 菜谱里的写法（lib/recipes.js suggestByIngredients）
    synonyms: { 西红柿: '番茄', 马铃薯: '土豆', 小葱: '葱', 香葱: '葱', 大葱: '葱', 蒜头: '蒜', 鸡卵: '鸡蛋' },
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
    // ── 视觉（辅助）：跟做页「看一眼」/ 主页「看看能做什么」──
    lookAck: '好，看一眼',              // 开拍时先应一声：相机 + 模型要几秒，灶台前得知道听到了
    lookBusy: '正在看，稍等',
    lookFallback: '没看清楚，',          // 拍了没判出来（超时 / 模型出错）→ 接本步要点
    lookNone: '看不了，',                // 没相机 / 没模型 / 没权限 → 接本步要点
    lookNoneNoTip: '看不了，按时间来',
    lookFallbackNoTip: '没看清楚，按时间来',
    lookDone: '出锅啦，不用看了',
    lookStepPrefix: '第{n}步，',         // 看的这几秒里用户已经翻到别的步骤了 → 说清是哪一步的结论
    scanAck: '好，看着食材，稍等',
    scanResult: '看到{names}。可以做{dishes}，说菜名就开始',
    scanNoMatch: '看到{names}，库里还没有能用它们做的菜，说菜名试试',
    scanNothing: '没认出食材，离近一点，对着食材再说一次',
    scanFailed: '看不了，说菜名，或者说「有什么汤」',
    scanBusy: '正在看，稍等',
    lookOnHome: '这里没有在做的菜。说「看看能做什么」我可以看食材',
    scanWhileCooking: '看食材回主页再说，现在说「看一眼」我看锅里的',
  },
};

// 简单占位符替换：fill('第 {step} 步', { step: 3 }) → '第 3 步'
export function fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (m, key) => (vars && key in vars ? String(vars[key]) : m));
}

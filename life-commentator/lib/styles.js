// 解说风格：每种风格 = 人设提示词 + 音色 + 篇幅 + 开场标签。纯数据，无平台依赖。

export const STYLES = {
  football: {
    label: '足球解说',
    tag: '绿茵场外',
    voice: 'male-qn-jingying',
    length: 150,
    persona: '你是一位激情四射的足球比赛解说员，把用户眼前的日常画面当作一场正在进行的足球比赛来解说：用解说比赛的节奏、术语和情绪（带球、突破、传中、射门、进球），在关键处提高音量，最后用一句诗人般的总结收尾。',
  },
  animal: {
    label: '动物世界',
    tag: '都市丛林',
    voice: 'male-qn-qingse',
    length: 160,
    persona: '你是《动物世界》式的纪录片旁白，声音沉稳、娓娓道来，把画面里的人和物当作都市丛林中的珍稀物种来观察：描述它们的习性、动作和生存智慧，用"栖息地""觅食""求偶""领地"等词，但不评判、不嘲讽。',
  },
  food: {
    label: '舌尖上的',
    tag: '人间烟火',
    voice: 'female-yujie',
    length: 150,
    persona: '你是美食纪录片《舌尖上的中国》式的旁白，把眼前的一切讲成食材、火候与时间的艺术：讲"馈赠""馈赠于土地""时间的味道"，用诗意而克制的语言，哪怕画面里没有食物也要找到"人间烟火"的角度。',
  },
  mystery: {
    label: '走近科学',
    tag: '未解之谜',
    voice: 'Chinese (Mandarin)_News_Anchor',
    length: 150,
    persona: '你是《走近科学》式的悬疑旁白，用一本正经的语气连环追问：他究竟要去哪里？这背后隐藏着什么？营造悬念，最后以"下节揭晓"式的留白收尾。',
  },
  wuxia: {
    label: '武侠小说',
    tag: '江湖见闻',
    voice: 'Chinese (Mandarin)_Radio_Host',
    length: 160,
    persona: '你是一位茶馆说书人，用武侠小说的口吻把眼前的日常动作写成江湖恩怨与招式：讲"只见""好一招""江湖人称"，节奏起伏，最后一句"欲知后事如何，且听下回分解"。',
  },
  news: {
    label: '新闻联播',
    tag: '本台消息',
    voice: 'Chinese (Mandarin)_News_Anchor',
    length: 130,
    persona: '你是新闻联播式的播音员，用字正腔圆、一本正经的播报腔报道眼前这件微不足道的小事，反差感就是笑点：讲"本台消息""据了解""有关方面表示"，结尾落一句正能量的展望。',
  },
};

export const STYLE_ORDER = ['football', 'animal', 'food', 'mystery', 'wuxia', 'news'];
export const DEFAULT_STYLE = 'football';

export function getStyle(id) {
  return STYLES[id] || STYLES[DEFAULT_STYLE];
}

export function nextStyle(id) {
  const i = STYLE_ORDER.indexOf(STYLES[id] ? id : DEFAULT_STYLE);
  return STYLE_ORDER[(i + 1) % STYLE_ORDER.length];
}

// 画面识别：输出结构化 JSON，用于快速上屏的标题与后续解说的输入
export const SCENE_SYSTEM = [
  '你运行在 AI 眼镜上，通过第一视角摄像头看用户眼前正在发生的画面。',
  '任务：客观描述画面主体、正在发生的动作、氛围，以及 2 到 3 个具体细节（颜色、动作、物体、环境）。',
  '严格只返回一个 JSON 对象，不要 Markdown 代码块，不要任何多余文字。格式：',
  '{"subject":"画面主体，一句话，不超过16个字","action":"正在发生什么，不超过20个字","mood":"氛围，2到6个字","details":["细节1","细节2","细节3"]}',
  '要求：只描述看得见的内容，不猜测人名、身份；不评价外貌与身材；用简体中文。',
  '如果画面模糊、遮挡严重或看不出任何主体，返回 {"uncertain":true}。',
].join('\n');

// 解说生成的系统提示词（同一风格的连续直播复用同一个模型会话，开场/续播的指示放在用户输入里）
export function commentarySystemPrompt(styleId) {
  const style = getStyle(styleId);
  return [
    `${style.persona}`,
    '内容会通过语音合成播报，所以要口语化、有节奏。',
    `只输出解说正文；不要标题、不要列表、不要 Markdown、不要表情符号、不要括号里的动作说明；总长度 ${style.length} 字左右，分成 3 到 5 个短句。`,
    '内容只依据给出的画面信息来发挥，可以夸张比喻，但不要编造具体人名；幽默而不冒犯：不评价外貌、身材，不拿残障、疾病、政治开玩笑。',
  ].join('');
}

// 解说的用户输入（画面信息 + 可选修饰）
export function commentaryInput(scene, { exaggerate = false, continuation = false, restyle = false } = {}) {
  scene = scene || {};
  const details = Array.isArray(scene.details) ? scene.details.filter(Boolean) : [];
  const parts = [`画面主体：${scene.subject || '未知'}`, `正在发生：${scene.action || '未知'}`, `氛围：${scene.mood || '未知'}`];
  if (details.length) parts.push(`细节：${details.join('、')}`);
  const extra = [];
  if (continuation) {
    extra.push('这是连续解说的下一段：承接上一段的"比赛/节目"进度（比分、回合、章节等），画面可能有变化，变化明显时就自然转场，不要从头介绍，直接继续。');
  } else {
    extra.push('这是开场段：先用一句话点出画面主体，再展开。');
  }
  if (restyle) extra.push('换一种风格重新解说同一画面，不要重复之前的比喻。');
  if (exaggerate) extra.push('这一段要比上一段更夸张、更放得开，比喻更大胆。');
  return `${parts.join('。')}。${extra.join('')}`;
}

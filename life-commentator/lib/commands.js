// 语音指令匹配（纯函数）。顺序即优先级：风格指令在前，动作指令在后，泛化的「解说」兜底。
// 正则里包含 ASR 常见的同音误识别，只收不会误伤其它指令的形式。
export const COMMANDS = [
  { id: 'style:football', label: '足球解说', test: /足球|球赛|绿茵|进球|球场|解说球/ },
  { id: 'style:animal', label: '动物世界', test: /动物世界|动物|丛林|野生动物|赵忠祥/ },
  { id: 'style:food', label: '舌尖上的', test: /舌尖|美食|吃货|做饭|厨房/ },
  { id: 'style:mystery', label: '走近科学', test: /走近科学|悬疑|科学|真相|谜/ },
  { id: 'style:wuxia', label: '武侠小说', test: /武侠|江湖|侠客|说书/ },
  { id: 'style:news', label: '新闻联播', test: /新闻联播|新闻|播报|联播|本台/ },
  { id: 'exaggerate', label: '更夸张点', test: /更夸张|夸张|更搞笑|搞笑|离谱|更猛|再猛|放得开|夸张点/ },
  { id: 'live', label: '继续直播', test: /继续|直播|接着|往下|连播|不要停|别停|不间断/ },
  { id: 'again', label: '再来一段', test: /再来一段|再讲|换一段|重新|讲一遍|将一段|在来一段|在讲|换一个|换角度/ },
  { id: 'highlights', label: '名场面', test: /集锦|名场面|收藏|列表|回放|看记录|记录一下/ },
  { id: 'start', label: '解说眼前', test: /解说|来一段|说一下|说说|讲讲|看看|开始|这个|眼前|播|什么/ },
];

export const COMMAND_EXAMPLES = ['解说一下', '动物世界', '再来一段', '继续直播', '名场面'];

// 与 commands.js 对应的 ASR 热词
export const HOTWORDS = ['解说一下', '动物世界', '足球解说', '再来一段', '继续直播', '更夸张点', '名场面'];

// 返回 { id, style, text, matched }；无文本或不匹配任何指令时回退为 start
export function matchCommand(text) {
  const t = String(text || '').trim();
  if (!t) return { id: 'start', style: null, text: '', matched: false };
  for (const c of COMMANDS) {
    if (c.test.test(t)) {
      return { id: c.id, style: c.id.startsWith('style:') ? c.id.slice(6) : null, text: t, matched: true };
    }
  }
  return { id: 'start', style: null, text: t, matched: false };
}

export function isStyleCommand(id) {
  return typeof id === 'string' && id.startsWith('style:');
}

export function styleFromCommand(id) {
  return isStyleCommand(id) ? id.slice(6) : null;
}

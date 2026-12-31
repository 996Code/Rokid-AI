// 大模型入口（AIUI 内置 LanguageModel）：问一句 / 自创菜谱整理 / 出锅一句话小结，以及视觉辅助的「看一眼」「看食材」。
// 入口都是「可降级的增强」：这里只负责调用与收拾输出，把一切失败映射成 LlmError(code)；
// 超时、降级话术、要不要重试由调用方（controller / authoring / home）决定——跟做主链路不经过这个文件。
// 提示词在 data/prompts.js。视觉两个入口只发一张用户主动要求拍的照片（锅中 / 食材），不存图（策划案 4.3，2027-01-01 修订）。
import { LanguageModel } from 'language-model';
import { fill } from '../data/config.js';
import { PROMPTS } from '../data/prompts.js';

export class LlmError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = 'LlmError';
    this.code = code;
  }
}

export async function modelAvailable() {
  try {
    return (await LanguageModel.availability()) === 'available';
  } catch (error) {
    console.warn('[llm] availability check failed', error);
    return false;
  }
}

// 从模型输出中提取第一个 JSON 对象，容忍代码块围栏与前后杂文
export function parseJsonObject(text) {
  if (!text || typeof text !== 'string') return null;
  let s = text.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const obj = JSON.parse(s.slice(start, end + 1));
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : null;
  } catch (error) {
    return null;
  }
}

/**
 * 把模型回答收拾成能直接朗读的文本：去 Markdown / 括号旁白，最多 max 句，超长在逗号处截断，以句号结尾。
 * 所有朗读文本都必须以句末标点结尾，否则 TTS 会把残余压在缓冲里不说。
 */
export function clampSentences(text, max, maxChars = 80) {
  const s = String(text || '')
    .replace(/```[a-z]*/gi, '')
    .replace(/[*_#>`]/g, '')
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, '')
    .trim();
  const parts = s.split(/[。！？!?]+/).map((p) => p.trim()).filter(Boolean).slice(0, max);
  if (!parts.length) return '';
  let out = parts.join('。');
  const chars = [...out];
  if (chars.length > maxChars) {
    const head = chars.slice(0, maxChars);
    let cut = -1;
    for (let i = head.length - 1; i > maxChars * 0.4; i -= 1) {
      if ('，、,；'.includes(head[i])) { cut = i; break; }
    }
    out = (cut > 0 ? head.slice(0, cut) : head).join('');
  }
  return `${out}。`;
}

// 一次调用一个会话：system 提示词放 initialPrompts，用完即销毁（不留活动请求）
async function withSession(systemPrompt, run, failCode) {
  if (!(await modelAvailable())) throw new LlmError('MODEL_UNAVAILABLE', '模型服务暂不可用');
  let session;
  try {
    session = await LanguageModel.create({ initialPrompts: [{ role: 'system', content: systemPrompt }] });
  } catch (error) {
    console.warn('[llm] create session failed', error);
    throw new LlmError('MODEL_UNAVAILABLE', '模型会话创建失败');
  }
  try {
    return await run(session);
  } catch (error) {
    if (error instanceof LlmError) throw error;
    console.warn('[llm] request failed', error);
    throw new LlmError(failCode || 'REQUEST_FAILED', '模型请求失败');
  } finally {
    try { session.destroy(); } catch (error) { /* 已销毁 */ }
  }
}

// 给模型的菜谱上下文：只留与回答问题有关的字段，压成一行
function recipeContext(recipe) {
  return JSON.stringify({
    name: recipe.name,
    ingredients: (recipe.ingredients || []).map((i) => `${i.name}${i.amount || ''}`),
    steps: (recipe.steps || []).map((s, i) => `${i + 1}. ${s.action}${s.heat ? `（${s.heat}）` : ''}${s.tip ? `｜${s.tip}` : ''}`),
    qa: (recipe.qa || []).map((p) => `${p.q}：${p.a}`),
  });
}

/** 问一句：带着当前菜谱与当前步骤回答，最多两句。失败抛 LlmError（MODEL_UNAVAILABLE / REQUEST_FAILED / EMPTY_ANSWER） */
export async function answerQuestion(question, { recipe, stepIndex = 0 } = {}) {
  const step = (recipe && recipe.steps && recipe.steps[stepIndex]) || null;
  const system = fill(PROMPTS.ask.system, {
    recipe: recipe ? recipeContext(recipe) : '（没有在跟做的菜）',
    step: stepIndex + 1,
    total: recipe && recipe.steps ? recipe.steps.length : 0,
    stepText: step ? step.action : '',
    tip: step && step.tip ? step.tip : '无',
    qa: recipe && recipe.qa && recipe.qa.length ? recipe.qa.map((p) => `${p.q}：${p.a}`).join(' ') : '无',
  });
  const user = String(question || '').trim();
  return withSession(system, async (session) => {
    const answer = clampSentences(await session.prompt(fill(PROMPTS.ask.user, { question: user })), 2, 60);
    if (!answer) throw new LlmError('EMPTY_ANSWER', '模型没有回答');
    return answer;
  });
}

/**
 * 自创菜谱：把口述步骤整理成菜谱 JSON（原始对象，入库前还要过 library.normalizeGenerated + validateRecipe）。
 * feedback = 上一轮校验出的问题，会作为修正要求追加；不是 JSON 的输出抛 BAD_OUTPUT。
 */
export async function generateRecipe({ name, steps = [], feedback } = {}) {
  let user = fill(PROMPTS.generate.user, {
    name: String(name || '').trim(),
    steps: (Array.isArray(steps) ? steps : []).map((s, i) => `${i + 1}. ${String(s).trim()}`).join('\n'),
  });
  if (feedback && (Array.isArray(feedback) ? feedback.length : String(feedback).trim())) {
    user += `\n\n${fill(PROMPTS.generate.retry, { errors: Array.isArray(feedback) ? feedback.join('；') : String(feedback) })}`;
  }
  return withSession(PROMPTS.generate.system, async (session) => {
    const raw = await session.prompt(user);
    const obj = parseJsonObject(raw);
    if (!obj) throw new LlmError('BAD_OUTPUT', '模型输出不是菜谱 JSON');
    return obj;
  }, 'BAD_OUTPUT');
}

/** 出锅一句话小结：最多一句、40 字以内 */
export async function summarize({ name, minutes, plannedMinutes, pauses = 0, awayCount = 0, note = '' } = {}) {
  const user = fill(PROMPTS.summarize.user, {
    name,
    minutes,
    planned: plannedMinutes,
    pauses: pauses ? `中途暂停了 ${pauses} 次。` : '',
    away: awayCount ? `有 ${awayCount} 个计时到点时人不在这一步。` : '',
    note: note || '无',
  });
  return withSession(PROMPTS.summarize.system, async (session) => {
    const line = clampSentences(await session.prompt(user), 1, 40);
    if (!line) throw new LlmError('EMPTY_ANSWER', '模型没有回答');
    return line;
  });
}

// ───────── 视觉（辅助）：图像消息 ─────────
// 图像只能放在 role: 'user' 的结构化消息里：content = [{ type: 'text' }, { type: 'image_url', image_url: { url: dataURL } }]

export function imageMessage(dataUrl, text) {
  return {
    role: 'user',
    content: [
      { type: 'text', text: String(text || '') },
      { type: 'image_url', image_url: { url: dataUrl } },
    ],
  };
}

const VERDICT_HEAD = {
  not_yet: /^(?:还没|还差|没有到|没到|没熟|再等|不够|不行|不可以)/,
  ok: /^(?:到位|好了|熟了|行了|可以了|可以下一步|可以进下一步|成了)/,
};

/** 模型被要求以「到位了 / 还差点 / 看不准」开头；没按规定开头的（比如描述了别的东西）一律当看不准 */
export function classifyVerdict(text) {
  const head = String(text || '').replace(/[*_#>`"“”「」]/g, '').replace(/\s+/g, '').trim();
  if (VERDICT_HEAD.not_yet.test(head)) return 'not_yet';
  if (VERDICT_HEAD.ok.test(head)) return 'ok';
  return 'unsure';
}

/**
 * 从模型输出里取出字符串清单：优先 JSON 数组；没有就按顿号 / 逗号切（但一句话——带句号 / 问号的——不算清单）。
 * 只认 1–8 个汉字的中文词，去重，限 max 条
 */
export function parseStringList(text, max = Infinity) {
  const raw = String(text || '').trim();
  if (!raw) return [];
  let items = null;
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(raw.slice(start, end + 1));
      if (Array.isArray(parsed)) items = parsed;
    } catch (error) { /* 不是 JSON，退到切分 */ }
  }
  if (!items) {
    const SEPARATORS = /[、，,;；\n/]/;
    if (/[。！？!?：:]/.test(raw) || !SEPARATORS.test(raw)) return []; // 「看不清，没有食材。」是在说话；光秃秃一个词也不算清单
    items = raw.replace(/```[a-z]*/gi, '').split(SEPARATORS);
  }
  const out = [];
  for (const item of items) {
    const name = String(item == null ? '' : item).trim();
    if (!/^[\u4e00-\u9fa5]{1,8}$/.test(name) || out.includes(name)) continue;
    out.push(name);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * 看一眼：把锅里的照片和当前步骤「怎么判断到位」的标准交给模型，得到 { verdict: 'ok' | 'not_yet' | 'unsure', text }。
 * text 最多两句 60 字、以句号结尾，可直接朗读。verdict 只用于显示，推进与否永远由用户决定（食品安全）。
 */
export async function lookAtStep({ photo, recipe, stepIndex = 0 }) {
  if (!photo || !photo.dataUrl) throw new LlmError('BAD_INPUT', '没有照片');
  const step = (recipe && recipe.steps && recipe.steps[stepIndex]) || null;
  const system = fill(PROMPTS.look.system, {
    name: recipe ? recipe.name : '（未知）',
    step: stepIndex + 1,
    total: recipe && recipe.steps ? recipe.steps.length : 0,
    action: step ? step.action : '',
    heatLine: step && step.heat ? `火候：${step.heat}。` : '',
    tip: step && step.tip ? step.tip : '（这一步没有写标准，按常识判断）',
  });
  return withSession(system, async (session) => {
    const raw = await session.prompt(imageMessage(photo.dataUrl, PROMPTS.look.user));
    const text = clampSentences(raw, 2, 60);
    if (!text) throw new LlmError('EMPTY_ANSWER', '模型没有回答');
    return { verdict: classifyVerdict(raw), text };
  });
}

/** 看食材：照片里有哪些食材 → 中文清单（最多 max 个）。一个都认不出抛 BAD_OUTPUT */
export async function listIngredients({ photo, max = 12 } = {}) {
  if (!photo || !photo.dataUrl) throw new LlmError('BAD_INPUT', '没有照片');
  const system = fill(PROMPTS.scan.system, { max });
  return withSession(system, async (session) => {
    const raw = await session.prompt(imageMessage(photo.dataUrl, PROMPTS.scan.user));
    const names = parseStringList(raw, max);
    if (!names.length) throw new LlmError('BAD_OUTPUT', '没有认出食材');
    return names;
  }, 'BAD_OUTPUT');
}

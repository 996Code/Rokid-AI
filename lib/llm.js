// 大模型入口（AIUI 内置 LanguageModel，纯文本）：问一句 / 自创菜谱整理 / 出锅一句话小结。
// 三个入口都是「可降级的增强」：这里只负责调用与收拾输出，把一切失败映射成 LlmError(code)；
// 超时、降级话术、要不要重试由调用方（controller / authoring）决定——跟做主链路不经过这个文件。
// 提示词在 data/prompts.js。只发送与做菜相关的文本，不发送图像（策划案 4.3）。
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

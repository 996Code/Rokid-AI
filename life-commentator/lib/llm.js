// 多模态语言模型：识别画面（结构化 JSON）与流式生成解说。
// 使用 AIUI 内置 LanguageModel 能力；图片以 image_url（data URL）传入。

import { sleep } from './timers.js';
import { LanguageModel } from 'language-model';
import { SCENE_SYSTEM } from './styles.js';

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

export async function openSession(systemPrompt, options = {}) {
  if (!(await modelAvailable())) {
    throw new LlmError('MODEL_UNAVAILABLE', '模型服务暂不可用，请稍后再试');
  }
  const opts = { initialPrompts: [{ role: 'system', content: systemPrompt }] };
  if (options.model) opts.model = options.model;
  try {
    return await LanguageModel.create(opts);
  } catch (error) {
    console.warn('[llm] create session failed', error);
    throw new LlmError('MODEL_UNAVAILABLE', '模型会话创建失败');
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
    return JSON.parse(s.slice(start, end + 1));
  } catch (error) {
    return null;
  }
}

export function normalizeScene(obj) {
  if (!obj || typeof obj !== 'object' || obj.uncertain === true) return null;
  const subject = typeof obj.subject === 'string' ? obj.subject.trim() : '';
  if (!subject) return null;
  const details = Array.isArray(obj.details)
    ? obj.details.filter((d) => typeof d === 'string' && d.trim()).map((d) => d.trim().slice(0, 16)).slice(0, 3)
    : [];
  return {
    subject: subject.slice(0, 24),
    action: typeof obj.action === 'string' ? obj.action.trim().slice(0, 30) : '',
    mood: typeof obj.mood === 'string' ? obj.mood.trim().slice(0, 8) : '',
    details,
  };
}

export async function identifyScene(session, imageDataUrl) {
  if (!imageDataUrl) throw new LlmError('EMPTY_IMAGE', '没有可识别的图像');
  let text;
  try {
    text = await session.prompt([{
      role: 'user',
      content: [
        { type: 'text', text: '请描述这张第一视角照片里正在发生的画面。' },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ],
    }]);
  } catch (error) {
    console.warn('[llm] identify failed', error);
    throw new LlmError('IDENTIFY_FAILED', '看不清眼前的一切，请重试');
  }
  const scene = normalizeScene(parseJsonObject(text));
  if (!scene) return { uncertain: true };
  return { uncertain: false, ...scene };
}


// 轮询式读取流式输出；通过 signal 取消时关闭底层流
export async function* streamText(session, input, { signal, pollMs = 50 } = {}) {
  let stream;
  try {
    stream = session.promptStreaming(input);
  } catch (error) {
    throw new LlmError('STREAM_FAILED', '解说生成失败');
  }
  try {
    for (;;) {
      if (signal && signal.aborted) return;
      let chunk;
      try {
        chunk = await stream.read();
      } catch (error) {
        throw new LlmError('STREAM_FAILED', '解说生成中断');
      }
      if (signal && signal.aborted) return;
      if (chunk.done) return;
      if (chunk.value) yield chunk.value;
      else await sleep(pollMs);
    }
  } finally {
    try { stream.cancel(); } catch (error) { /* 已关闭 */ }
  }
}

// 去掉模型可能夹带的 Markdown 痕迹与括号里的动作说明
export function cleanCommentary(text) {
  return String(text || '')
    .replace(/```[a-z]*/g, '')
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/[*_#>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// 语音播报：流式文本 → 逐句合成 → 顺序播放，并通过字幕 cue 回调驱动逐词高亮。
// 使用 speechSynthesis.synthesize（可拿到逐词 cue）与 SpeechAudioPlayer。

import { sleep } from './timers.js';
import { constructorOf, getSpeechSynthesis } from './env.js';
import { CONFIG } from '../data/config.js';

export const VOICES = {
  host: 'Chinese (Mandarin)_Radio_Host',
  anchor: 'Chinese (Mandarin)_News_Anchor',
  warm: 'female-yujie',
  male: 'male-qn-qingse',
  kid: 'lovely_girl',
  boy: 'clever_boy',
};

// 默认音色与语速来自 data/config.js（真机调优项）；voice 既可以是 VOICES 的键，也可以是其中的 ID；其它一律回退默认音色
const DEFAULT_VOICE = VOICES[CONFIG.tts.voice] || VOICES.host;
const DEFAULT_RATE = CONFIG.tts.rate;
export const PLATFORM_VOICES = new Set([
  'female-tianmei', 'English_radiant_girl', 'English_expressive_narrator', 'male-qn-qingse', 'male-qn-jingying',
  'female-yujie', 'Chinese (Mandarin)_News_Anchor', 'Chinese (Mandarin)_Radio_Host', 'clever_boy', 'lovely_girl',
  'English_Trustworthy_Man',
]);

export function resolveVoice(voice) {
  return VOICES[voice] || (typeof voice === 'string' && PLATFORM_VOICES.has(voice) ? voice : DEFAULT_VOICE);
}

// 句末标点。省略号表示停顿而非句末，不切。
const SENTENCE_END = '。！？；!?;\n';
// 只含标点 / 空白的片段（如连续的「！！」、孤立的「…」）不应送去合成
const PUNCT_ONLY = /^[\s。，、！？；：""''（）()…—·\-,.!?;:'"()[\]{}【】《》<>「」『』~～*#@|/\\]+$/;

function isSpeech(text) {
  return !!text && !PUNCT_ONLY.test(text);
}

// 按中英文句末标点切句，保留标点。返回完整句与未完成的残余，供流式推送时缓冲。
export function extractSentences(text) {
  const complete = [];
  let buf = '';
  for (const ch of String(text || '')) {
    buf += ch;
    if (SENTENCE_END.includes(ch)) {
      const s = buf.trim();
      if (isSpeech(s)) complete.push(s);
      buf = '';
    }
  }
  return { complete, rest: buf };
}

export function splitSentences(text) {
  const { complete, rest } = extractSentences(text);
  const tail = rest.trim();
  return isSpeech(tail) ? [...complete, tail] : complete;
}

// 事件绑定：优先 addEventListener；对象只暴露 on* 属性时回退
function onEvent(target, type, handler) {
  if (!target) return;
  if (typeof target.addEventListener === 'function') {
    target.addEventListener(type, handler);
    return;
  }
  try { target[`on${type}`] = handler; } catch (error) { /* 只读属性，忽略 */ }
}

export function createSpeaker({ voice = DEFAULT_VOICE, onCue, onSentenceStart, onSentenceEnd, onEnd, onError } = {}) {
  const queue = [];
  let buffer = '';
  let inputEnded = false;
  let running = false;
  let cancelled = false;
  let current = null; // { task, player, track, listener }
  let aborted = false;
  let runPromise = null;
  let idle = false; // 队列空且还没 endInput：空闲中（长驻用法下不算忙）
  // 长驻用法（跟做引擎：speaker 跟页面同生命周期、随时 push 新句子）下，空闲超过这么久就让循环退出，
  // 不再每 60ms 空轮询；下次 push 会自动恢复。流式用法（push… → endInput → start）不受影响
  const IDLE_EXIT_MS = 400;

  function kick() {
    if (!running && !cancelled && !runPromise) runPromise = run();
  }

  // 当前句的字幕回调：优先用 cue 自带的 charIndex/charLength，缺失时回退为文本定位
  function currentSentenceCue(sentence) {
    let cursor = 0;
    return () => {
      const track = current && current.track;
      if (!track || !track.activeCues) return;
      let cue = null;
      try { cue = track.activeCues.item(0); } catch (error) { cue = null; }
      if (!cue) return;
      let start = -1;
      let length = 0;
      if (typeof cue.charIndex === 'number' && typeof cue.charLength === 'number') {
        start = cue.charIndex;
        length = cue.charLength;
      } else {
        const text = String(cue.text || '');
        start = text ? sentence.indexOf(text, cursor) : -1;
        if (start < 0) start = cursor;
        length = text.length;
      }
      cursor = start + length;
      if (onCue) onCue(sentence, start, length);
    };
  }

  async function speakSentence(sentence) {
    const synthesis = getSpeechSynthesis();
    const Utterance = constructorOf('SpeechSynthesisUtterance');
    const Player = constructorOf('SpeechAudioPlayer');
    if (!synthesis || !Utterance || !Player) {
      throw new Error('TTS_UNAVAILABLE');
    }
    const utterance = new Utterance(sentence);
    utterance.voice = resolveVoice(voice);
    utterance.rate = DEFAULT_RATE;
    const task = await synthesis.synthesize(utterance, { subtitles: 'word' });
    const player = new Player(task, { trackMode: 'hidden' });
    const listener = currentSentenceCue(sentence);
    const track = player.textTrack || null;
    current = { task, player, track, listener };
    if (track) onEvent(track, 'cuechange', listener);
    const errored = new Promise((_, reject) => {
      onEvent(task, 'error', (event) => reject((event && event.error) || new Error('TTS_ERROR')));
      onEvent(task, 'abort', () => reject(Object.assign(new Error('TTS_ABORTED'), { aborted: true })));
    });
    try {
      if (onSentenceStart) onSentenceStart(sentence);
      // play() 可能同步返回，也可能返回 Promise；返回 Promise 时其拒绝视为本句失败
      let played = player.play();
      if (played && typeof played.then !== 'function') played = null;
      const settled = await Promise.race([task.finished, errored, played || new Promise(() => {})]);
      const duration = (settled && settled.duration) || 0;
      // finished 可能在合成完成而非播放完成时 resolve：等待播放游标到达末尾
      await waitPlaybackEnd(player, duration);
    } finally {
      if (track && typeof track.removeEventListener === 'function') {
        track.removeEventListener('cuechange', listener);
      }
      try { player.destroy(); } catch (error) { /* ignore */ }
      current = null;
    }
  }

  async function waitPlaybackEnd(player, duration) {
    const total = Number.isFinite(duration) && duration > 0 ? duration : 0;
    const deadline = Date.now() + total * 1000 + 8000;
    while (!cancelled && !aborted && Date.now() < deadline) {
      const t = Number(player.currentTime) || 0;
      const d = Number(player.duration) || total;
      if (d > 0 && t >= d - 0.08) return;
      if (player.paused && t > 0 && t >= d - 0.3) return;
      await sleep(100);
    }
  }

  async function run() {
    running = true;
    aborted = false;
    let idleSince = 0;
    try {
      while (!cancelled) {
        if (queue.length) {
          idleSince = 0;
          const sentence = queue.shift();
          try {
            await speakSentence(sentence);
          } catch (error) {
            if (cancelled) return;
            console.warn('[tts] sentence failed', error);
            if (onError) onError(error);
            // 单句失败不中断整体，继续下一句
          }
          if (onSentenceEnd) onSentenceEnd(sentence);
        } else if (inputEnded) {
          break;
        } else {
          if (!idleSince) {
            idleSince = Date.now();
            idle = true;
          } else if (Date.now() - idleSince >= IDLE_EXIT_MS) {
            break; // 空闲太久：退出循环，等下次 push 再启动
          }
          await sleep(60);
        }
      }
    } finally {
      running = false;
      runPromise = null;
      if (!cancelled && onEnd) onEnd();
    }
  }

  return {
    get busy() { return running || queue.length > 0 || (!inputEnded && !idle); },
    // 流式推送：只放出已完整的句子，残余留在缓冲区；没在跑就自动启动
    push(text) {
      if (cancelled) return;
      idle = false;
      buffer += String(text || '');
      const { complete, rest } = extractSentences(buffer);
      complete.forEach((s) => queue.push(s));
      buffer = rest;
      kick();
    },
    // 输入结束：冲掉缓冲区残余
    endInput() {
      inputEnded = true;
      idle = false;
      const tail = buffer.trim();
      buffer = '';
      if (isSpeech(tail)) queue.push(tail);
    },
    // 开始播报；返回整体完成的 Promise（长驻用法下：本次空闲时 resolve，之后 push 会再次启动）
    start() {
      kick();
      return runPromise || Promise.resolve();
    },
    stop() {
      cancelled = true;
      queue.length = 0;
      inputEnded = true;
      if (current) {
        aborted = true;
        try { current.player.stop(); } catch (error) { /* ignore */ }
        try { current.task.abort(); } catch (error) { /* ignore */ }
      }
    },
  };
}

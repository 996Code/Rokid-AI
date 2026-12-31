// 语音指令识别：语音唤醒后短时监听一句话，返回文本；不可用 / 超时 / 失败一律返回 null。
// 两条路径，按可靠性排序：
//   1) 热词路径：SpeechRecognitionSession + MediaRecorder，支持 phrases 热词加权，仅在能力集声明支持时启用
//   2) 简单路径：SpeechRecognition（平台自己开麦），热词路径不可用或出问题时回退到这里
// 两条路径都需要在 app.json 声明 RECORD_AUDIO，并从用户交互（语音唤醒、按键）中调用。

import { setTimer, clearTimer } from './timers.js';
import { withTimeout } from './util.js';
import { constructorOf, getNavigator } from './env.js';
import { HOTWORDS } from './commands.js';
import { CONFIG } from '../data/config.js';

// 可调参数统一在 data/config.js
const DEFAULT_TIMEOUT_MS = CONFIG.voice.listenTimeoutMs;
const CAPABILITY_TIMEOUT_MS = CONFIG.voice.capabilityTimeoutMs;
const MIC_TIMEOUT_MS = CONFIG.voice.micTimeoutMs; // getUserMedia 挂起（预览沙箱永不 resolve、权限框被关掉）时的上限，超时就回退
const RESULT_GRACE_MS = CONFIG.voice.resultGraceMs; // 关闭音频写入后，给识别出结果留的时间
const HOTWORD_BOOST = CONFIG.voice.hotwordBoost;

// 默认热词 = 跟做指令（commands.js）；调用方也可显式传入
export { HOTWORDS };

// 热词路径在一次运行内失败过（写入了音频却拿不到结果）就不再尝试，避免每次唤醒都白等
let sessionPathBroken = false;

function sessionApi() {
  return constructorOf('SpeechRecognitionSession');
}

function mediaDevices() {
  const nav = getNavigator();
  return (nav && nav.mediaDevices) || null;
}

function micAvailable() {
  const media = mediaDevices();
  return !!(media && typeof media.getUserMedia === 'function' && constructorOf('MediaRecorder'));
}

export function asrAvailable() {
  return !!constructorOf('SpeechRecognition') || (!!sessionApi() && micAvailable());
}

// 供测试重置模块状态
export function resetAsrState() {
  sessionPathBroken = false;
}

export async function listenOnce({ lang = 'zh-CN', timeoutMs = DEFAULT_TIMEOUT_MS, hotwords = HOTWORDS, graceMs = RESULT_GRACE_MS, micTimeoutMs = MIC_TIMEOUT_MS } = {}) {
  // 路径与结果都记日志：真机调优要靠它判断热词路径 / 回退路径哪条真的出结果（见 docs/platform-notes.md 坑 4）
  const useSession = !sessionPathBroken && !!hotwords && hotwords.length > 0 && !!sessionApi() && micAvailable();
  console.log('[asr] listenOnce via', useSession ? 'session(hotwords)' : 'simple', 'sessionPathBroken =', sessionPathBroken);
  if (useSession) {
    try {
      const text = await listenWithSession({ lang, timeoutMs, hotwords, graceMs, micTimeoutMs });
      console.log('[asr] session result', JSON.stringify(text || null), 'sessionPathBroken =', sessionPathBroken);
      if (text) return text;
      // 热词路径什么都没听到：可能是 silence，也可能这台设备的流式接口不工作
      if (sessionPathBroken) return listenSimple({ lang, timeoutMs });
      return null;
    } catch (error) {
      console.warn('[asr] session path failed, falling back', error);
      sessionPathBroken = true;
    }
  }
  return listenSimple({ lang, timeoutMs });
}

// 热词路径：自己开麦录音，把音频块写入识别会话
async function listenWithSession({ lang, timeoutMs, hotwords, graceMs, micTimeoutMs }) {
  const Session = sessionApi();
  const caps = await withTimeout(
    Promise.resolve(Session.getCapabilities()),
    CAPABILITY_TIMEOUT_MS,
    () => new Error('capabilities timeout'),
  );
  if (!caps || !caps.phrases) throw new Error('hotwords unsupported');

  const media = mediaDevices();
  if (!media) throw new Error('mediaDevices unavailable');
  const Recorder = constructorOf('MediaRecorder');
  if (!Recorder) throw new Error('MediaRecorder unavailable');
  // 开麦可能永远不返回（预览沙箱）或权限框被关掉：限时，超时抛错回退到简单路径；迟到的流立刻释放
  const stream = await withTimeout(
    media.getUserMedia({ audio: true }),
    micTimeoutMs,
    () => new Error('getUserMedia timeout'),
    (late) => { try { late.getTracks().forEach((track) => track.stop()); } catch (error) { /* ignore */ } },
  );
  let recorder = null;
  try {
    recorder = new Recorder(stream);
    const options = {
      lang,
      interimResults: false,
      maxAlternatives: 1,
      phrases: hotwords.map((phrase) => ({ phrase, boost: HOTWORD_BOOST })),
    };
    const modes = caps.segmentationModes;
    if (Array.isArray(modes) && modes.indexOf('vad') >= 0) options.segmentation = 'vad';
    if (recorder.mimeType) options.audio = { mimeType: recorder.mimeType };

    const session = new Session(options);
    const writer = session.audio.getWriter();
    let written = 0;
    // dataavailable 的写入必须串行化
    let writes = Promise.resolve();
    recorder.ondataavailable = (event) => {
      const blob = event && event.data;
      if (!blob || !blob.size) return;
      written += blob.size;
      writes = writes.then(() => writer.write(blob)).catch((error) => { console.warn('[asr] audio write failed', error); });
    };

    // 结束录音：停 recorder，等所有音频写完后关闭写入端（幂等）
    let closedUp = false;
    const closeUp = () => {
      if (closedUp) return;
      closedUp = true;
      stopRecorder(recorder);
      writes.catch(() => {}).then(() => writer.close()).catch(() => {});
    };

    const heard = new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        closeUp();
        resolve(value);
      };
      session.onresult = (event) => {
        const results = event && event.results;
        const index = (event && event.resultIndex) || 0;
        const result = results && results[index];
        const alt = result && result[0];
        finish(alt ? String(alt.transcript || '').trim() || null : null);
      };
      session.onerror = (event) => {
        console.warn('[asr] session error', event && event.error);
        finish(null);
      };
      session.onend = () => finish(null);
      // 录音窗口到时：结束录音，再给识别留一点收尾时间
      setTimer(() => {
        closeUp();
        setTimer(() => finish(null), graceMs);
      }, timeoutMs);
    });

    recorder.start(250);
    const text = await heard;
    if (!text && written > 0) {
      // 有音频却没有结果：流式接口在这台设备上不可靠，本次运行内不再走热词路径
      sessionPathBroken = true;
    }
    return text;
  } finally {
    stopRecorder(recorder);
    try { stream.getTracks().forEach((track) => track.stop()); } catch (error) { /* 已停止 */ }
  }
}

function stopRecorder(recorder) {
  if (!recorder) return;
  try { if (recorder.state !== 'inactive') recorder.stop(); } catch (error) { /* ignore */ }
}

// 简单路径：平台自己开麦，听一句话
function listenSimple({ lang, timeoutMs }) {
  return new Promise((resolve) => {
    const Recognition = constructorOf('SpeechRecognition');
    if (!Recognition) {
      resolve(null);
      return;
    }
    let recognizer;
    try {
      recognizer = new Recognition();
    } catch (error) {
      console.warn('[asr] construct failed', error);
      resolve(null);
      return;
    }
    let settled = false;
    let timer = null;
    const finish = (text) => {
      if (settled) return;
      settled = true;
      console.log('[asr] simple result', JSON.stringify(text || null));
      if (timer) clearTimer(timer);
      try { recognizer.abort(); } catch (error) { /* 已结束 */ }
      resolve(text);
    };
    timer = setTimer(() => finish(null), timeoutMs);
    recognizer.lang = lang;
    recognizer.continuous = false;
    recognizer.interimResults = false;
    recognizer.maxAlternatives = 1;
    recognizer.onresult = (event) => {
      const index = event && event.resultIndex || 0;
      const result = event && event.results && event.results[index];
      const alt = result && result[0];
      finish(alt ? String(alt.transcript || '').trim() || null : null);
    };
    recognizer.onerror = (event) => {
      console.warn('[asr] error', event && event.error);
      finish(null);
    };
    // 无结果自然结束（例如没 detect 到语音）
    recognizer.onend = () => finish(null);
    try {
      recognizer.start();
    } catch (error) {
      // InkView 非交互态会立即抛 InvalidStateError
      console.warn('[asr] start failed', error);
      finish(null);
    }
  });
}

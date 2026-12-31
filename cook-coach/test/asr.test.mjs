import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listenOnce, asrAvailable, resetAsrState } from '../lib/asr.js';

// Node 里裸标识符会解析到 globalThis 上的同名属性，所以直接往 globalThis 挂假的平台构造器 / navigator
const g = globalThis;
async function withFakes(fakes, fn) {
  const descs = Object.keys(fakes).map((k) => [k, Object.getOwnPropertyDescriptor(g, k)]);
  for (const [k, v] of Object.entries(fakes)) Object.defineProperty(g, k, { value: v, configurable: true, writable: true });
  try { return await fn(); } finally { for (const [k, d] of descs) { if (d) Object.defineProperty(g, k, d); else delete g[k]; } }
}

function fakes({ getUserMedia, transcript = '下一步' }) {
  const log = { getUserMedia: 0, sessions: 0, recognitions: 0, tracksStopped: 0 };
  class FakeSession {
    constructor() { log.sessions += 1; this.audio = { getWriter: () => ({ write: async () => {}, close: async () => {} }) }; }
    static getCapabilities() { return Promise.resolve({ phrases: true }); }
  }
  class FakeRecorder { constructor() { this.state = 'inactive'; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; } }
  class FakeRecognition {
    constructor() { log.recognitions += 1; this.lang = ''; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; }
    start() { setImmediate(() => { if (this.onresult) this.onresult({ resultIndex: 0, results: [{ 0: { transcript } }] }); }); }
    abort() {}
  }
  const mediaDevices = { getUserMedia: () => { log.getUserMedia += 1; return getUserMedia(); } };
  return { fakes: { SpeechRecognitionSession: FakeSession, MediaRecorder: FakeRecorder, SpeechRecognition: FakeRecognition, navigator: { mediaDevices } }, log };
}

test('asrAvailable：有 SpeechRecognition 或（会话 + 麦克风）即为可用', async () => {
  const { fakes: f } = fakes({ getUserMedia: () => new Promise(() => {}) });
  await withFakes({ SpeechRecognition: f.SpeechRecognition }, () => assert.equal(asrAvailable(), true));
  await withFakes({ SpeechRecognitionSession: f.SpeechRecognitionSession, MediaRecorder: f.MediaRecorder, navigator: f.navigator }, () => assert.equal(asrAvailable(), true));
  assert.equal(asrAvailable(), false);
});

test('listenOnce：getUserMedia 挂起不响应 → 会话路径限时失败、熔断并回退到简单路径拿到结果；迟到的流被释放', async () => {
  // Studio 模拟器实测：getUserMedia 永不 resolve，曾让第一次唤醒后语音永久失效
  resetAsrState();
  let releaseStream = null;
  const { fakes: f, log } = fakes({ getUserMedia: () => new Promise((r) => { releaseStream = r; }) });
  const text = await withFakes(f, () => listenOnce({ micTimeoutMs: 40 }));
  assert.equal(text, '下一步');
  assert.equal(log.getUserMedia, 1, '只开一次麦');
  assert.equal(log.sessions, 0, '没拿到流就不该建会话');
  assert.equal(log.recognitions, 1, '回退到简单路径');
  // 迟到的麦克风流：必须释放，不然麦克风一直占着
  releaseStream({ getTracks: () => [{ stop: () => { log.tracksStopped += 1; } }] });
  await new Promise((r) => setImmediate(r));
  assert.equal(log.tracksStopped, 1);
  // 本次运行内不再走会话路径
  const again = await withFakes(f, () => listenOnce({ micTimeoutMs: 40 }));
  assert.equal(again, '下一步');
  assert.equal(log.getUserMedia, 1, '熔断后直接走简单路径');
  resetAsrState();
});

test('listenOnce：会话路径拿到结果就直接用，不回退', async () => {
  resetAsrState();
  const { fakes: f, log } = fakes({ getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop: () => {} }] }) });
  // 让会话在 onresult 绑定后立刻出结果
  const Original = f.SpeechRecognitionSession;
  f.SpeechRecognitionSession = class extends Original {
    constructor() { super(); this.audio = { getWriter: () => ({ write: async () => {}, close: async () => {} }) }; }
    set onresult(h) { this._r = h; setImmediate(() => h({ results: [{ 0: { transcript: '定时三分钟' } }], resultIndex: 0 })); }
    get onresult() { return this._r; }
  };
  const text = await withFakes(f, () => listenOnce({ micTimeoutMs: 200 }));
  assert.equal(text, '定时三分钟');
  assert.equal(log.recognitions, 0, '没走简单路径');
  resetAsrState();
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractSentences, splitSentences, createSpeaker, VOICES } from '../lib/tts.js';

const g = globalThis;

test('extractSentences：按句末标点切句并保留标点，残余放进 rest', () => {
  assert.deepEqual(extractSentences('建于 1924 年。船型！由邬达克设计'), { complete: ['建于 1924 年。', '船型！'], rest: '由邬达克设计' });
  assert.deepEqual(extractSentences('A; B? C!'), { complete: ['A;', 'B?', 'C!'], rest: '' });
  assert.deepEqual(extractSentences(''), { complete: [], rest: '' });
  assert.deepEqual(extractSentences(null), { complete: [], rest: '' });
});

test('extractSentences：省略号是停顿不是句末，「……」不会产生孤立句子', () => {
  assert.deepEqual(extractSentences('好……吧。'), { complete: ['好……吧。'], rest: '' });
  assert.deepEqual(extractSentences('据说……是这样'), { complete: [], rest: '据说……是这样' });
});

test('extractSentences：只含标点的片段不入队', () => {
  assert.deepEqual(extractSentences('第一句。！！第二句。').complete, ['第一句。', '第二句。']);
  assert.deepEqual(extractSentences('……。').complete, []);
  assert.deepEqual(extractSentences('第一句。\n\n').complete, ['第一句。']);
});

test('splitSentences：整段文本包含末尾残余，且不产生空句', () => {
  assert.deepEqual(splitSentences('一。二。三'), ['一。', '二。', '三']);
  assert.deepEqual(splitSentences('一。二。'), ['一。', '二。']);
  assert.deepEqual(splitSentences('……'), []);
  assert.deepEqual(splitSentences(''), []);
});

// ───────── 假的 speechSynthesis / SpeechAudioPlayer：可手动推进、可发 cue ─────────
function installFakeSpeech({ synthDelayMs = 5, taskEventListener = true } = {}) {
  const log = [];
  const players = [];

  class FakeTrack {
    constructor() { this.handlers = new Map(); this.currentCue = null; this.removed = 0; this.activeCues = { item: () => this.currentCue || null }; }
    addEventListener(type, handler) { this.handlers.set(type, handler); }
    removeEventListener(type) { this.removed += 1; this.handlers.delete(type); }
    emitCue(cue) { this.currentCue = cue; const h = this.handlers.get('cuechange'); if (h) h(); }
  }

  class FakeTask {
    constructor(text) {
      this.text = text;
      this.handlers = {};
      this.aborted = false;
      this.finished = new Promise((resolve) => { this.resolveFinished = resolve; });
      // taskEventListener=false 时模拟只暴露 on* 属性的任务
      if (taskEventListener) this.addEventListener = (type, handler) => { this.handlers[type] = handler; };
    }
    abort() {
      this.aborted = true;
      const h = this.handlers.abort || this.onabort;
      if (h) h({ type: 'abort' });
    }
    emitError() { const h = this.handlers.error || this.onerror; if (h) h({ type: 'error', error: new Error('engine') }); }
  }

  class FakePlayer {
    constructor(task, options) {
      this.task = task;
      this.options = options;
      this.currentTime = 0;
      this.duration = 0;
      this.paused = true;
      this.stopped = false;
      this.destroyed = false;
      this.playCalls = 0;
      this.textTrack = new FakeTrack();
      players.push(this);
    }
    // 合成在 synthDelayMs 后完成，随后「播放」以每 5ms 推进 0.05s
    play() {
      this.playCalls += 1;
      this.paused = false;
      setTimeout(() => {
        if (this.stopped) return;
        this.duration = Math.max(0.2, this.task.text.length * 0.05);
        this.task.resolveFinished({ duration: this.duration });
        const step = () => {
          if (this.stopped) return;
          this.currentTime = Math.min(this.duration, this.currentTime + 0.05);
          if (this.currentTime >= this.duration) { this.paused = true; return; }
          setTimeout(step, 5);
        };
        step();
      }, synthDelayMs);
    }
    stop() { this.stopped = true; this.paused = true; }
    destroy() { this.destroyed = true; }
  }

  class FakeUtterance { constructor(text) { this.text = text; } }

  g.SpeechSynthesisUtterance = FakeUtterance;
  g.SpeechAudioPlayer = FakePlayer;
  g.speechSynthesis = {
    synthesize: async (utterance, options) => {
      if (g.__ttsFailText && utterance.text.includes(g.__ttsFailText)) throw new Error('synth rejected');
      log.push({ text: utterance.text, voice: utterance.voice, options });
      return new FakeTask(utterance.text);
    },
  };
  return { log, players, FakeTask };
}

function uninstallFakeSpeech() {
  delete g.SpeechSynthesisUtterance;
  delete g.SpeechAudioPlayer;
  delete g.speechSynthesis;
  delete g.__ttsFailText;
}

const until = (predicate, timeoutMs = 3000) => new Promise((resolve, reject) => {
  const started = Date.now();
  const tick = () => {
    if (predicate()) return resolve();
    if (Date.now() - started > timeoutMs) return reject(new Error('until() timed out'));
    setTimeout(tick, 5);
  };
  tick();
});

test('createSpeaker：流式推送只放出完整句，按顺序合成播放，结束时回调 onEnd', async () => {
  const { log, players } = installFakeSpeech();
  try {
    const starts = [];
    const ends = [];
    let ended = 0;
    const speaker = createSpeaker({ voice: 'kid', onSentenceStart: (s) => starts.push(s), onSentenceEnd: (s) => ends.push(s), onEnd: () => { ended += 1; } });
    assert.equal(speaker.busy, true);
    speaker.push('这座建于');
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(log.length, 0, '半句不应送去合成');
    speaker.push('1924 年。船型。');
    const done = speaker.start();
    speaker.push('由邬达克设计。');
    speaker.endInput();
    await done;
    assert.deepEqual(log.map((l) => l.text), ['这座建于1924 年。', '船型。', '由邬达克设计。']);
    assert.deepEqual(starts, ['这座建于1924 年。', '船型。', '由邬达克设计。']);
    assert.deepEqual(ends, starts);
    assert.equal(ended, 1);
    assert.equal(speaker.busy, false);
    assert.ok(log.every((l) => l.voice === VOICES.kid), 'kid 音色');
    assert.ok(log.every((l) => l.options.subtitles === 'word'), '逐词字幕');
    assert.ok(players.every((p) => p.options.trackMode === 'hidden' && p.destroyed), '隐藏轨道且播放后销毁');
    assert.ok(players.every((p) => p.textTrack.removed === 1), '每句结束都解绑 cuechange');
  } finally {
    uninstallFakeSpeech();
  }
});

test('createSpeaker：endInput 冲掉缓冲区残余；残余只有标点时不合成', async () => {
  const { log } = installFakeSpeech();
  try {
    const speaker = createSpeaker({});
    speaker.push('第一句。还有半句');
    const done = speaker.start();
    await until(() => log.length === 1);
    speaker.endInput();
    await done;
    assert.deepEqual(log.map((l) => l.text), ['第一句。', '还有半句']);

    delete g.speechSynthesis;
    installFakeSpeech();
    const second = createSpeaker({});
    second.push('……。');
    second.endInput();
    await second.start();
    assert.equal(log.length, 2, '纯标点不入队');
  } finally {
    uninstallFakeSpeech();
  }
});

test('createSpeaker：cue 的 charIndex/charLength 驱动 onCue；缺失时按文本定位', async () => {
  const { players } = installFakeSpeech();
  try {
    const cues = [];
    const speaker = createSpeaker({ onCue: (sentence, start, length) => cues.push([sentence, start, length]) });
    speaker.push('武康大楼建于1924 年。');
    speaker.endInput();
    const done = speaker.start();
    await until(() => players.length === 1 && players[0].playCalls === 1);
    const track = players[0].textTrack;
    track.emitCue({ charIndex: 0, charLength: 4, text: '武康大楼' });
    track.emitCue({ charIndex: 4, charLength: 2, text: '建于' });
    track.emitCue({ text: '1924' }); // 无 charIndex：回退为在句内查找
    track.emitCue({ text: '不存在的词' }); // 查不到：从游标处继续
    await done;
    assert.deepEqual(cues, [
      ['武康大楼建于1924 年。', 0, 4],
      ['武康大楼建于1924 年。', 4, 2],
      ['武康大楼建于1924 年。', 6, 4],
      ['武康大楼建于1924 年。', 10, 5],
    ]);
  } finally {
    uninstallFakeSpeech();
  }
});

test('createSpeaker：stop() 立即停止，停止播放、中止任务，且不再回调 onEnd / onSentenceEnd', async () => {
  const { log, players } = installFakeSpeech();
  try {
    const starts = [];
    const ends = [];
    let ended = 0;
    const speaker = createSpeaker({ onSentenceStart: (s) => starts.push(s), onSentenceEnd: (s) => ends.push(s), onEnd: () => { ended += 1; } });
    speaker.push('第一句。第二句。第三句。');
    speaker.endInput();
    const done = speaker.start();
    await until(() => starts.length === 1);
    speaker.stop();
    await done;
    assert.equal(starts.length, 1);
    assert.equal(log.length, 1, '后续句子不再合成');
    assert.equal(ends.length, 0);
    assert.equal(ended, 0);
    assert.equal(players[0].stopped, true);
    assert.equal(players[0].task.aborted, true);
    assert.equal(speaker.busy, false);
    speaker.push('第四句。'); // 已停止的 speaker 忽略后续输入
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(log.length, 1);
  } finally {
    uninstallFakeSpeech();
  }
});

test('createSpeaker：任务只有 on* 属性（无 addEventListener）时，中止仍能生效', async () => {
  const { players } = installFakeSpeech({ taskEventListener: false });
  try {
    let ended = 0;
    const speaker = createSpeaker({ onEnd: () => { ended += 1; } });
    speaker.push('第一句。第二句。');
    speaker.endInput();
    const done = speaker.start();
    await until(() => players.length === 1);
    speaker.stop();
    await done;
    assert.equal(ended, 0);
    assert.equal(players[0].task.aborted, true);
  } finally {
    uninstallFakeSpeech();
  }
});

test('createSpeaker：单句合成失败不中断队列，onError 上报，最后仍 onEnd', async () => {
  const { log } = installFakeSpeech();
  try {
    const errors = [];
    const ends = [];
    let ended = 0;
    g.__ttsFailText = '坏句';
    const speaker = createSpeaker({ onError: (e) => errors.push(String(e && e.message)), onSentenceEnd: (s) => ends.push(s), onEnd: () => { ended += 1; } });
    speaker.push('好句一。坏句。好句二。');
    speaker.endInput();
    await speaker.start();
    assert.deepEqual(log.map((l) => l.text), ['好句一。', '好句二。']);
    assert.deepEqual(errors, ['synth rejected']);
    // 失败的句子同样走 onSentenceEnd：页面据此累积完整讲稿入库
    assert.deepEqual(ends, ['好句一。', '坏句。', '好句二。']);
    assert.equal(ended, 1);
  } finally {
    uninstallFakeSpeech();
  }
});

test('createSpeaker：任务在播放中出错 → onError 并继续下一句', async () => {
  const { log, players } = installFakeSpeech();
  try {
    const errors = [];
    let ended = 0;
    const speaker = createSpeaker({ onError: (e) => errors.push(e.message), onEnd: () => { ended += 1; } });
    speaker.push('第一句。第二句。');
    speaker.endInput();
    const done = speaker.start();
    await until(() => players.length === 1 && players[0].playCalls === 1);
    players[0].task.emitError();
    await done;
    assert.deepEqual(log.map((l) => l.text), ['第一句。', '第二句。']);
    assert.deepEqual(errors, ['engine']);
    assert.equal(ended, 1);
  } finally {
    uninstallFakeSpeech();
  }
});

test('createSpeaker：没有 speechSynthesis 时上报 TTS_UNAVAILABLE 而不是抛出', async () => {
  delete g.speechSynthesis;
  delete g.SpeechAudioPlayer;
  delete g.SpeechSynthesisUtterance;
  const errors = [];
  let ended = 0;
  const speaker = createSpeaker({ onError: (e) => errors.push(e.message), onEnd: () => { ended += 1; } });
  speaker.push('一句话。');
  speaker.endInput();
  await speaker.start();
  assert.deepEqual(errors, ['TTS_UNAVAILABLE']);
  assert.equal(ended, 1);
});

test('createSpeaker：未知音色键回退默认 host', async () => {
  const { log } = installFakeSpeech();
  try {
    const speaker = createSpeaker({ voice: 'no-such-voice' });
    speaker.push('一。');
    speaker.endInput();
    await speaker.start();
    assert.equal(log[0].voice, VOICES.host);
  } finally {
    uninstallFakeSpeech();
  }
});

test('createSpeaker：voice 也可以直接传平台音色 ID（不被静默替换）', async () => {
  const { log } = installFakeSpeech();
  try {
    const speaker = createSpeaker({ voice: 'male-qn-jingying' });
    speaker.push('一。');
    speaker.endInput();
    await speaker.start();
    assert.equal(log[0].voice, 'male-qn-jingying');
  } finally {
    uninstallFakeSpeech();
  }
});

test('createSpeaker：长驻用法（不 endInput）——空闲一段时间后循环自行退出不再轮询；之后 push 自动恢复播放', async () => {
  // 跟做引擎的 speaker 跟页面同生命周期，随时 push 新句子；曾经每 60ms 空轮询直到页面隐藏
  const { log } = installFakeSpeech();
  try {
    const speaker = createSpeaker();
    speaker.push('第一句。');
    const first = speaker.start();
    // 不调 endInput：播完后空闲 → 循环应自行结束，start() 的 promise 随之 resolve
    await Promise.race([first, new Promise((_, reject) => setTimeout(() => reject(new Error('循环没有退出，仍在轮询')), 2500))]);
    assert.deepEqual(log.map((l) => l.text), ['第一句。']);
    assert.equal(speaker.busy, false, '空闲且没有待播内容时不该再算忙');
    // 再 push 一句：自动恢复
    speaker.push('第二句。');
    await until(() => log.length === 2);
    await until(() => speaker.busy === false);
    assert.deepEqual(log.map((l) => l.text), ['第一句。', '第二句。']);
  } finally {
    uninstallFakeSpeech();
  }
});

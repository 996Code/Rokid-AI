import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { capturePhoto, encodeForModel, mapCameraError, captureUnavailable, CaptureError } from '../lib/capture.js';

// capture.js 经 lib/env.js 取平台全局（navigator / ImageCapture / createImageBitmap / createImageBlob）。
// Node 22 的 navigator 是全局 getter，只能 defineProperty 换掉；每个测试结束都恢复，避免污染别的测试。
const g = globalThis;
const originals = {};
function inject(name, value) {
  if (!(name in originals)) originals[name] = Object.getOwnPropertyDescriptor(g, name);
  Object.defineProperty(g, name, { value, configurable: true, writable: true });
}
afterEach(() => {
  for (const [name, desc] of Object.entries(originals)) {
    if (desc) Object.defineProperty(g, name, desc);
    else delete g[name];
  }
  for (const k of Object.keys(g)) if (k.startsWith('__cap')) delete g[k];
});

function fakeStream() {
  const stopped = [];
  const track = { stop: () => stopped.push(1) };
  return { stream: { getTracks: () => [track], getVideoTracks: () => [track] }, track, stopped };
}

function setup({ getUserMedia, takePhoto, bitmap } = {}) {
  const s = fakeStream();
  inject('navigator', { mediaDevices: { getUserMedia: getUserMedia || (() => Promise.resolve(s.stream)) } });
  inject('ImageCapture', class {
    constructor(track) { this.track = track; }
    takePhoto(options) { g.__capTakePhoto = options; return takePhoto ? takePhoto(options) : Promise.resolve(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' })); }
  });
  if (bitmap) {
    inject('createImageBitmap', bitmap.decode);
    inject('createImageBlob', bitmap.encode);
  } else {
    inject('createImageBitmap', undefined);
    inject('createImageBlob', undefined);
  }
  return s;
}

test('mapCameraError：平台错误名 → code；captureUnavailable 只认「环境看不了」的四种', () => {
  const err = (name) => Object.assign(new Error(name), { name });
  assert.equal(mapCameraError(err('NotAllowedError')).code, 'CAMERA_DENIED');
  assert.equal(mapCameraError(err('NotFoundError')).code, 'NO_CAMERA');
  assert.equal(mapCameraError(err('NotReadableError')).code, 'CAMERA_BUSY');
  assert.equal(mapCameraError(err('OverconstrainedError')).code, 'CAMERA_CONSTRAINT');
  assert.equal(mapCameraError(err('TypeError')).code, 'CAMERA_UNSUPPORTED');
  assert.equal(mapCameraError(err('WhateverError')).code, 'CAMERA_FAILED');
  assert.equal(mapCameraError(new CaptureError('X')).code, 'X', '已经是 CaptureError 就原样返回');
  for (const code of ['NO_MEDIA', 'NO_CAMERA', 'CAMERA_UNSUPPORTED', 'CAMERA_DENIED']) assert.equal(captureUnavailable({ code }), true, code);
  for (const code of ['CAMERA_TIMEOUT', 'CAPTURE_FAILED', 'CAMERA_BUSY', undefined]) assert.equal(captureUnavailable({ code }), false, code);
});

test('capturePhoto：开相机 → takePhoto → base64 data URL；拍完立刻关掉相机流；没有 bitmap API 就发原图', async () => {
  const s = setup();
  const photo = await capturePhoto({ mode: 'wide', maxDim: 512 });
  assert.equal(photo.dataUrl, `data:image/jpeg;base64,${Buffer.from([1, 2, 3]).toString('base64')}`);
  assert.equal(photo.mime, 'image/jpeg');
  assert.equal(photo.bytes, 3);
  assert.deepEqual(g.__capTakePhoto, { mode: 'wide', quality: 0.6 });
  assert.equal(s.stopped.length, 1, '相机流在 finally 里关掉');
});

test('encodeForModel：长边超过 maxDim 就等比缩放再编码；小图不动；bitmap 用完关闭', async () => {
  const calls = [];
  const big = { width: 4032, height: 3024, close: () => calls.push('close:big') };
  const small = { width: 1024, height: 768, close: () => calls.push('close:small') };
  const decode = async (_blob, opts) => { calls.push(opts || 'decode'); return opts ? small : big; };
  const encode = async (bmp, opts) => { calls.push(['encode', bmp.width, opts.type, opts.quality]); return new Blob([new Uint8Array([9])], { type: 'image/jpeg' }); };
  setup({ bitmap: { decode, encode } });
  const out = await encodeForModel(new Blob([new Uint8Array([1, 2, 3, 4])]), 1024);
  assert.deepEqual(calls, ['decode', { resizeQuality: 'medium', resizeWidth: 1024 }, 'close:big', ['encode', 1024, 'image/jpeg', 0.72], 'close:small']);
  assert.equal(out.width, 1024);
  assert.equal(out.height, 768);
  assert.equal(out.bytes, 1, '发的是缩放后重新编码的那张');
  // 竖图按高度缩；不超过 maxDim 的不缩也不重新编码
  calls.length = 0;
  const tall = { width: 800, height: 1600, close: () => calls.push('close:tall') };
  const tallSmall = { width: 512, height: 1024, close: () => calls.push('close:ts') };
  const decode2 = async (_b, opts) => { if (opts) calls.push(opts); return opts ? tallSmall : tall; };
  setup({ bitmap: { decode: decode2, encode } });
  await encodeForModel(new Blob([new Uint8Array([1])]), 1024);
  assert.ok(calls[0].resizeHeight === 1024 && calls[0].resizeWidth === undefined, JSON.stringify(calls[0]));
  calls.length = 0;
  const decode3 = async () => ({ width: 300, height: 200, close: () => calls.push('close:small-img') });
  setup({ bitmap: { decode: decode3, encode } });
  const keep = await encodeForModel(new Blob([new Uint8Array([7, 7])]), 1024);
  assert.equal(keep.bytes, 2, '小图发原图');
  assert.deepEqual(calls, ['close:small-img']);
});

test('capturePhoto 的失败路径：没媒体设备 / 没权限 / 相机挂起超时（迟到的流要释放）/ 拍照失败也关流 / 约束被拒逐级降级', async () => {
  inject('navigator', {});
  inject('ImageCapture', undefined);
  inject('createImageBitmap', undefined);
  inject('createImageBlob', undefined);
  await assert.rejects(capturePhoto(), (e) => e.code === 'NO_MEDIA');

  setup({ getUserMedia: () => Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' })) });
  await assert.rejects(capturePhoto(), (e) => e.code === 'CAMERA_DENIED');

  // 相机挂起：超时 → CAMERA_TIMEOUT；之后迟到的流必须被关掉（不然相机一直被占着）
  const s = fakeStream();
  let late = null;
  setup({ getUserMedia: () => new Promise((resolve) => { late = resolve; }) });
  await assert.rejects(capturePhoto({ startTimeoutMs: 15 }), (e) => e.code === 'CAMERA_TIMEOUT');
  late(s.stream);
  await new Promise((r) => setImmediate(r));
  assert.equal(s.stopped.length, 1, '迟到的相机流被释放');

  setup({ takePhoto: () => Promise.reject(new Error('boom')) });
  await assert.rejects(capturePhoto({ photoTimeoutMs: 200 }), (e) => e.code === 'CAPTURE_FAILED');

  // 第一级约束被拒（OverconstrainedError）→ 退到第二级
  const attempts = [];
  const s2 = fakeStream();
  setup({ getUserMedia: (c) => { attempts.push(c); return attempts.length === 1 ? Promise.reject(Object.assign(new Error(), { name: 'OverconstrainedError' })) : Promise.resolve(s2.stream); } });
  const photo = await capturePhoto();
  assert.ok(photo.dataUrl.startsWith('data:image/jpeg;base64,'));
  assert.equal(attempts.length, 2);
  assert.equal(attempts[1].video.facingMode, 'environment');
  assert.equal(s2.stopped.length, 1);
});

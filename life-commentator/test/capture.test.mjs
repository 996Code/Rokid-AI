import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capturePhoto, encodeForModel, withTimeout, CaptureError } from '../lib/capture.js';

const g = globalThis;

// 保存并在每个用例后恢复我们改动的全局对象
const ORIGINALS = {};
function stub(name, value) {
  if (!(name in ORIGINALS)) ORIGINALS[name] = Object.getOwnPropertyDescriptor(g, name);
  Object.defineProperty(g, name, { value, configurable: true, writable: true });
}
function restore() {
  for (const [name, desc] of Object.entries(ORIGINALS)) {
    if (desc) Object.defineProperty(g, name, desc);
    else delete g[name];
  }
  for (const k of Object.keys(g)) if (k.startsWith('__cam')) delete g[k];
}
test.afterEach(restore);

const domError = (name) => new DOMException(name, name);

function makeBitmap(width, height) {
  const b = { width, height, closed: false, close() { this.closed = true; } };
  g.__camBitmaps.push(b);
  return b;
}

// 安装假的相机、位图与编码器；getUserMedia 的行为由 g.__camBehavior 决定（数组表示逐次调用的行为）
function installCamera({ photoType = 'image/jpeg', bitmapSize = [3024, 4032] } = {}) {
  const calls = { getUserMedia: [], takePhoto: [], resize: [], encode: null };
  g.__camBitmaps = [];
  const track = { kind: 'video', stopped: false, stop() { this.stopped = true; } };
  const stream = { tracks: [track], getTracks: () => [track], getVideoTracks: () => [track] };
  stub('navigator', { mediaDevices: { getUserMedia: async (constraints) => {
    calls.getUserMedia.push(constraints);
    const behavior = Array.isArray(g.__camBehavior) ? g.__camBehavior.shift() : g.__camBehavior;
    if (behavior === 'reject-overconstrained') throw domError('OverconstrainedError');
    if (behavior === 'reject-notallowed') throw domError('NotAllowedError');
    if (behavior === 'reject-notfound') throw domError('NotFoundError');
    if (behavior === 'reject-typeerror') throw new TypeError('bad constraints');
    return stream;
  } } });
  stub('ImageCapture', class { constructor(t) { this.track = t; } async takePhoto(options) { calls.takePhoto.push(options); return new Blob([new Uint8Array(8)], { type: photoType }); } });
  stub('createImageBitmap', async (source, options) => {
    if (options) {
      calls.resize.push(options);
      // 等比缩放的结果尺寸
      const [w, h] = bitmapSize;
      const longest = Math.max(w, h);
      const ratio = (options.resizeWidth || options.resizeHeight) / longest;
      const small = makeBitmap(options.resizeWidth || Math.round(w * ratio), options.resizeHeight || Math.round(h * ratio));
      return small;
    }
    return makeBitmap(...bitmapSize);
  });
  stub('createImageBlob', async (bitmap, options) => { calls.encode = options; return new Blob([new Uint8Array(6)], { type: options.type }); });
  return { calls, track, stream };
}

test('withTimeout：正常完成保留结果；超时抛出 code/message；迟到的值交给 onLate', async () => {
  assert.equal(await withTimeout(Promise.resolve(7), 1000, 'X', 'x'), 7);
  await assert.rejects(withTimeout(new Promise(() => {}), 10, 'CAMERA_TIMEOUT', '超时'), (e) => e instanceof CaptureError && e.code === 'CAMERA_TIMEOUT' && e.message === '超时');
  await assert.rejects(withTimeout(Promise.reject(new Error('boom')), 1000, 'X', 'x'), /boom/);

  let late = null;
  const lateResolve = [];
  await assert.rejects(withTimeout(new Promise((r) => lateResolve.push(r)), 5, 'X', 'x', (v) => { late = v; }), (e) => e.code === 'X');
  lateResolve[0]('stream');
  await new Promise((r) => setTimeout(r, 1));
  assert.equal(late, 'stream', '超时后才到达的值应立即交给 onLate 释放');
});

test('capturePhoto：完整链路——降级约束、拍照、缩放、JPEG data URL，并始终释放相机', async () => {
  g.__camBehavior = ['reject-overconstrained', 'ok'];
  const { calls, track } = installCamera();
  const out = await capturePhoto({ mode: 'default' });
  assert.equal(calls.getUserMedia.length, 2, '第一次被拒后降级一次');
  assert.equal(calls.getUserMedia[0].video.width.ideal, 2016);
  assert.deepEqual(calls.getUserMedia[1], { video: { facingMode: 'environment' } });
  assert.deepEqual(calls.takePhoto, [{ mode: 'default', quality: 0.6 }]);
  assert.deepEqual(calls.resize, [{ resizeQuality: 'medium', resizeHeight: 1024 }], '竖图按高度缩放到长边 1024');
  assert.deepEqual(calls.encode, { type: 'image/jpeg', quality: 0.72 });
  assert.match(out.dataUrl, /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/);
  assert.equal(out.mime, 'image/jpeg');
  assert.equal(out.bytes, 6, 'bytes 取实际字节数');
  assert.deepEqual([out.width, out.height], [768, 1024]);
  assert.equal(track.stopped, true, 'finally 中停掉 video track');
  assert.equal(g.__camBitmaps.length, 2, '原图 + 缩放图');
  assert.ok(g.__camBitmaps.every((b) => b.closed), '位图用完即 close');
  assert.equal(g.atob(out.dataUrl.split(',')[1]).length, 6);
});

test('capturePhoto：横图按宽度缩放；小图不缩放直接编码原图', async () => {
  installCamera({ bitmapSize: [4032, 3024] });
  const out = await capturePhoto({ mode: 'wide' });
  assert.deepEqual([out.width, out.height], [1024, 768]);

  const cam = installCamera({ bitmapSize: [800, 600] });
  const small = await capturePhoto();
  assert.equal(cam.calls.resize.length, 0);
  assert.deepEqual([small.width, small.height], [800, 600]);
});

test('capturePhoto：缩放不可用时回退为原图，仍然成功', async () => {
  installCamera();
  stub('createImageBitmap', async () => { throw new Error('decode failed'); });
  const out = await capturePhoto();
  assert.match(out.dataUrl, /^data:image\/jpeg;base64,/);
  assert.equal(out.bytes, 8, '回退为原始 8 字节文件');
});

test('capturePhoto：相机错误映射为用户可读的 CaptureError，且不盲目重试', async () => {
  const cases = [
    ['reject-notallowed', 'CAMERA_DENIED'], ['reject-notfound', 'NO_CAMERA'],
  ];
  for (const [behavior, code] of cases) {
    g.__camBehavior = behavior;
    const cam = installCamera();
    await assert.rejects(capturePhoto(), (e) => e instanceof CaptureError && e.code === code);
    assert.equal(cam.calls.getUserMedia.length, 1, `${code} 不应重试`);
  }
  g.__camBehavior = 'reject-typeerror';
  const cam = installCamera();
  await assert.rejects(capturePhoto(), (e) => e.code === 'CAMERA_UNSUPPORTED' && e.cause === 'TypeError');
  assert.equal(cam.calls.getUserMedia.length, 3, 'TypeError 逐级降级三次');
  g.__camBehavior = 'reject-notfound';
  await assert.rejects(capturePhoto(), (e) => e.code === 'NO_CAMERA');
});

test('capturePhoto：没有 mediaDevices → NO_MEDIA；缺 getUserMedia → CAMERA_UNSUPPORTED；没有视频轨 → NO_CAMERA 且释放流', async () => {
  stub('navigator', {});
  await assert.rejects(capturePhoto(), (e) => e.code === 'NO_MEDIA');
  stub('navigator', { mediaDevices: {} });
  await assert.rejects(capturePhoto(), (e) => e.code === 'CAMERA_UNSUPPORTED' && e.cause === 'TypeError');

  stub('navigator', { mediaDevices: { getUserMedia: async () => stream } });
  const track = { stop() { this.stopped = true; } };
  const stream = { getTracks: () => [track], getVideoTracks: () => [] };
  await assert.rejects(capturePhoto(), (e) => e.code === 'NO_CAMERA');
  assert.equal(track.stopped, true);
});

test('capturePhoto：拍照失败 → CAPTURE_FAILED，并释放相机', async () => {
  installCamera();
  stub('ImageCapture', class { async takePhoto() { throw new Error('hw'); } });
  await assert.rejects(capturePhoto(), (e) => e.code === 'CAPTURE_FAILED');
});

test('encodeForModel：bytes 估算与 MIME 取自实际输出', async () => {
  stub('createImageBitmap', async () => { throw new Error('no bitmap'); });
  const blob = new Blob([new Uint8Array(3)], { type: 'image/png' });
  const out = await encodeForModel(blob);
  assert.equal(out.mime, 'image/png');
  assert.match(out.dataUrl, /^data:image\/png;base64,AAAA$/);
  assert.equal(out.bytes, 3);
});

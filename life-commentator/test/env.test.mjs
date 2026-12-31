import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pick, getNavigator, getStorage, getSpeechSynthesis, constructorOf, encodeBase64, imageBlobEncoder } from '../lib/env.js';

const g = globalThis;
const has = (k) => Object.getOwnPropertyDescriptor(g, k);
const set = (k, v) => Object.defineProperty(g, k, { value: v, configurable: true, writable: true });
const restore = (k, desc) => { if (desc) Object.defineProperty(g, k, desc); else delete g[k]; };
const withFake = (k, v, fn) => {
  const desc = has(k);
  set(k, v);
  try { return fn(); } finally { restore(k, desc); }
};

test('pick：裸名取到的值优先；裸名没有时退回 globalThis 上的同名属性；都没有返回 undefined', () => {
  withFake('__envPickProbe', 'from-global', () => {
    assert.equal(pick('bare', '__envPickProbe'), 'bare');
    assert.equal(pick(undefined, '__envPickProbe'), 'from-global');
    assert.equal(pick(null, '__envPickProbe'), 'from-global');
  });
  assert.equal(pick(undefined, '__envMissing'), undefined);
});

test('getNavigator / getStorage / getSpeechSynthesis：取裸名，没有时为 null', () => {
  const nav = { geolocation: {} }, ls = { getItem: () => null }, synth = { synthesize: () => 1 };
  withFake('navigator', nav, () => assert.equal(getNavigator(), nav));
  withFake('localStorage', ls, () => assert.equal(getStorage(), ls));
  withFake('speechSynthesis', synth, () => assert.equal(getSpeechSynthesis(), synth));
  withFake('localStorage', undefined, () => assert.equal(getStorage(), null));
  withFake('speechSynthesis', undefined, () => assert.equal(getSpeechSynthesis(), null));
});

test('constructorOf：平台构造器按名字解析；不存在时为 null；未知名字为 null', () => {
  class FakeRecorder { constructor(stream) { this.stream = stream; } }
  withFake('MediaRecorder', FakeRecorder, () => {
    const C = constructorOf('MediaRecorder');
    assert.equal(new C('s').stream, 's');
  });
  withFake('MediaRecorder', undefined, () => assert.equal(constructorOf('MediaRecorder'), null));
  assert.equal(constructorOf('NoSuchConstructor'), null);
});

test('encodeBase64 / imageBlobEncoder：btoa 可用时编码；没有时抛错 / 返回 null', async () => {
  assert.equal(encodeBase64('abc'), 'YWJj');
  const btoa = has('btoa');
  delete g.btoa;
  try {
    assert.throws(() => encodeBase64('abc'), /btoa unavailable/);
    assert.equal(imageBlobEncoder(), null);
    set('createImageBlob', async () => 'blob');
    assert.equal(await imageBlobEncoder()({}), 'blob');
  } finally {
    restore('btoa', btoa);
    delete g.createImageBlob;
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getLocation, geolocationAvailable } from '../lib/geo.js';

const g = globalThis;
const originalNavigator = Object.getOwnPropertyDescriptor(g, 'navigator');
function setGeolocation(impl) {
  Object.defineProperty(g, 'navigator', { value: { geolocation: impl }, configurable: true, writable: true });
}
test.afterEach(() => {
  if (originalNavigator) Object.defineProperty(g, 'navigator', originalNavigator);
  else delete g.navigator;
});

test('没有 geolocation → 不可用，返回无效坐标', async () => {
  setGeolocation(undefined);
  assert.equal(geolocationAvailable(), false);
  assert.deepEqual(await getLocation(), { lat: NaN, lng: NaN, accuracy: undefined });
  setGeolocation({});
  assert.equal(geolocationAvailable(), false);
});

test('成功 → 经纬度与精度，使用高精度选项', async () => {
  let opts = null;
  setGeolocation({ getCurrentPosition(ok) { opts = arguments[2]; ok({ coords: { latitude: '31.2', longitude: 121.4, accuracy: 12 } }); } });
  assert.equal(geolocationAvailable(), true);
  const here = await getLocation();
  assert.deepEqual(here, { lat: 31.2, lng: 121.4, accuracy: 12 });
  assert.equal(opts.enableHighAccuracy, true);
  assert.equal(opts.timeout, 6000);
  assert.equal(opts.maximumAge, 30000);
});

test('失败 / 超时 / 抛错 → 无效坐标，不抛出', async () => {
  setGeolocation({ getCurrentPosition(ok, fail) { fail({ code: 1 }); } });
  assert.ok(Number.isNaN((await getLocation()).lat));
  let called = null;
  setGeolocation({ getCurrentPosition(ok) { called = ok; } });
  assert.ok(Number.isNaN((await getLocation({ timeoutMs: 15 })).lat));
  assert.equal(typeof called, 'function', '平台回调被挂起也不影响流程');
  setGeolocation({ getCurrentPosition() { throw new Error('boom'); } });
  assert.ok(Number.isNaN((await getLocation()).lng));
});

test('超时后迟到的定位结果不会二次 resolve', async () => {
  let ok = null;
  setGeolocation({ getCurrentPosition(success) { ok = success; } });
  const p = getLocation({ timeoutMs: 10 });
  const first = await p;
  assert.ok(Number.isNaN(first.lat));
  ok({ coords: { latitude: 1, longitude: 2 } });
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(Number.isNaN(first.lat));
  assert.equal(await p, first);
});

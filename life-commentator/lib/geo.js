// 定位：带超时的单次取位。失败不阻断流程，返回 NaN 坐标表示「位置无效」。
// 需在 app.json 声明 GEOLOCATION。

import { setTimer, clearTimer } from './timers.js';
import { getNavigator } from './env.js';

const DEFAULT_TIMEOUT_MS = 6000;
const INVALID = { lat: NaN, lng: NaN, accuracy: undefined };

function geolocation() {
  const nav = getNavigator();
  return (nav && nav.geolocation) || null;
}

export function geolocationAvailable() {
  const geo = geolocation();
  return !!(geo && typeof geo.getCurrentPosition === 'function');
}

export function getLocation({ timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    if (!geolocationAvailable()) {
      resolve({ ...INVALID });
      return;
    }
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimer(timer);
      resolve(value);
    };
    const timer = setTimer(() => finish({ ...INVALID }), timeoutMs);
    try {
      geolocation().getCurrentPosition(
        (position) => {
          const c = (position && position.coords) || {};
          finish({ lat: Number(c.latitude), lng: Number(c.longitude), accuracy: c.accuracy });
        },
        (error) => {
          console.warn('[geo] location failed', error && error.code);
          finish({ ...INVALID });
        },
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30000 },
      );
    } catch (error) {
      console.warn('[geo] location threw', error);
      finish({ ...INVALID });
    }
  });
}

// 通用小工具（无平台依赖）

import { setTimer, clearTimer } from './timers.js';

// 倒计时显示：m:ss；满一小时 h:mm:ss。非法 / 负数按 0:00
export function formatClock(ms) {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

// 给 Promise 加超时；超时时用 makeError() 构造拒绝原因。
// 若底层稍后仍返回值，立即交给 onLate 处理（例如释放迟到的相机流）。
export function withTimeout(promise, ms, makeError, onLate) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimer(() => {
      if (settled) return;
      settled = true;
      reject(makeError());
    }, ms);
    promise.then(
      (value) => {
        if (settled) { if (onLate) onLate(value); return; }
        settled = true;
        clearTimer(timer);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        clearTimer(timer);
        reject(error);
      },
    );
  });
}

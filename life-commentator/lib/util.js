// 通用小工具（无平台依赖）

import { setTimer, clearTimer } from './timers.js';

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

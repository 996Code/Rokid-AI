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

// 朗读用的时长：45 秒 → '45 秒'；90 秒 → '1 分 30 秒'；125 秒 → '2 分 5 秒'；不足 1 秒 → '不到 1 秒'
export function speakDuration(ms) {
  const total = Number.isFinite(ms) ? Math.max(0, Math.round(ms / 1000)) : 0;
  if (total === 0) return '不到 1 秒';
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m === 0) return `${s} 秒`;
  return s ? `${m} 分 ${s} 秒` : `${m} 分钟`;
}

// 朗读用的总时长（分钟）：40 → '40 分钟'；90 → '1 小时 30 分钟'；不足 1 分钟按 1 分钟
export function speakMinutes(minutes) {
  const total = Math.max(1, Math.round(Number(minutes) || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} 分钟`;
  return m ? `${h} 小时 ${m} 分钟` : `${h} 小时`;
}

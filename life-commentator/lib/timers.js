// 定时器：Ink 运行时的 setTimeout / clearTimeout 是全局绑定，但不在 globalThis 上；
// 浏览器与 Node 两者都有。统一从这里拿，避免 globalThis.setTimeout 在眼镜上报 not a function。
export const setTimer = typeof setTimeout === 'function' ? setTimeout : globalThis.setTimeout;
export const clearTimer = typeof clearTimeout === 'function' ? clearTimeout : globalThis.clearTimeout;

export const sleep = (ms) => new Promise((resolve) => setTimer(resolve, ms));

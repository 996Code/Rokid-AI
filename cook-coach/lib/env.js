// 平台全局的统一取法。Ink 页面 / 模块里裸标识符（navigator、localStorage、setTimeout…）始终可用，
// 但 globalThis 是运行时逐步挂载属性的沙箱对象：冷启动时 globalThis.navigator / globalThis.localStorage
// 还是 undefined（aix preview 的 Ink 运行时实测），globalThis.console / JSON / setTimeout 则一直没有。
// 所以一律先取裸名，取不到再退回 window / globalThis——Ink 页面、Agent Worker、Node 测试三种环境都成立。
// 绝不在业务代码里直接写 globalThis.xxx（见 AGENTS.md 开发约定「绝不直接写 globalThis.xxx」）。

function fallback(name) {
  if (typeof window !== 'undefined' && window && window[name] != null) return window[name];
  if (typeof globalThis !== 'undefined' && globalThis && globalThis[name] != null) return globalThis[name];
  return undefined;
}

// value 传裸标识符的值（用 typeof 守护，未声明时也不会抛错）
export function pick(value, name) {
  return value != null ? value : fallback(name);
}

export function getNavigator() {
  return pick(typeof navigator !== 'undefined' ? navigator : undefined, 'navigator') || null;
}

// 没有可用存储时返回 null（atlas / highlights 据此降级为不持久化）
export function getStorage() {
  return pick(typeof localStorage !== 'undefined' ? localStorage : undefined, 'localStorage') || null;
}

export function getSpeechSynthesis() {
  return pick(typeof speechSynthesis !== 'undefined' ? speechSynthesis : undefined, 'speechSynthesis') || null;
}

// 平台构造器：只能逐个写出裸名，无法按字符串动态解析
const CONSTRUCTORS = {
  MediaRecorder: () => (typeof MediaRecorder === 'function' ? MediaRecorder : undefined),
  ImageCapture: () => (typeof ImageCapture === 'function' ? ImageCapture : undefined),
  SpeechRecognition: () => (typeof SpeechRecognition === 'function' ? SpeechRecognition : undefined),
  SpeechRecognitionSession: () => (typeof SpeechRecognitionSession === 'function' ? SpeechRecognitionSession : undefined),
  SpeechSynthesisUtterance: () => (typeof SpeechSynthesisUtterance === 'function' ? SpeechSynthesisUtterance : undefined),
  SpeechAudioPlayer: () => (typeof SpeechAudioPlayer === 'function' ? SpeechAudioPlayer : undefined),
};

/** @returns {Function | null} */
export function constructorOf(name) {
  const bare = CONSTRUCTORS[name] ? CONSTRUCTORS[name]() : undefined;
  return pick(bare, name) || null;
}

export function encodeBase64(binary) {
  const fn = pick(typeof btoa === 'function' ? btoa : undefined, 'btoa');
  if (!fn) throw new Error('btoa unavailable');
  return fn(binary);
}

/** createImageBlob：把 ImageBitmap 编码成 Blob 的平台全局函数，没有时返回 null */
export function imageBlobEncoder() {
  return pick(typeof createImageBlob === 'function' ? createImageBlob : undefined, 'createImageBlob') || null;
}

/** createImageBitmap：把 Blob 解码成 ImageBitmap（照片缩放用），没有时返回 null */
export function imageBitmapDecoder() {
  return pick(typeof createImageBitmap === 'function' ? createImageBitmap : undefined, 'createImageBitmap') || null;
}

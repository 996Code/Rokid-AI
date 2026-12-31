// 生产环境依赖：把 AIUI 平台能力接到控制器上。测试里用假实现替换整个对象。
// 这里是唯一允许碰平台模块的装配层：播报走 tts.js、识别走 asr.js、存储走 env.js、定时器走 timers.js。
import { createSpeaker } from './tts.js';
import { listenOnce, asrAvailable } from './asr.js';
import { HOTWORDS } from './commands.js';
import { getStorage } from './env.js';
import { setTimer, clearTimer } from './timers.js';
import { backOrHome } from './nav.js';

export function platformDeps() {
  return {
    speaker: (hooks) => createSpeaker(hooks),
    listen: (options) => listenOnce({ ...options, hotwords: (options && options.hotwords) || HOTWORDS }),
    asrAvailable,
    storage: getStorage(),
    setTimer,
    clearTimer,
    navigate: { home: backOrHome },
  };
}

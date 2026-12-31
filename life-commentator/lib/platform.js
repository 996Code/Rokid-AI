// 生产环境依赖：把 AIUI 平台能力接到控制器上。测试里用假实现替换整个对象。
import { capturePhoto } from './capture.js';
import { openSession, identifyScene, streamText, cleanCommentary } from './llm.js';
import { createSpeaker } from './tts.js';
import { listenOnce, asrAvailable } from './asr.js';
import { HOTWORDS } from './commands.js';
import { getLocation } from './geo.js';
import { getStorage } from './env.js';
import { openHighlights, navigateBack } from './nav.js';
import { SCENE_SYSTEM, commentarySystemPrompt, commentaryInput } from './styles.js';

export function platformDeps() {
  return {
    capture: () => capturePhoto(),
    openModel: (system) => openSession(system),
    identify: (session, dataUrl) => identifyScene(session, dataUrl),
    stream: (session, input) => streamText(session, input),
    clean: cleanCommentary,
    sceneSystem: SCENE_SYSTEM,
    commentarySystem: commentarySystemPrompt,
    commentaryInput,
    speaker: (hooks) => createSpeaker(hooks),
    location: () => getLocation(),
    listen: (options) => listenOnce({ ...options, hotwords: HOTWORDS }),
    asrAvailable,
    navigate: { highlights: openHighlights },
    storage: getStorage(),
  };
}

// 名场面详情页依赖：存储 / 播报 / 返回导航
export function detailDeps() {
  return {
    speaker: (hooks) => createSpeaker(hooks),
    navigateBack,
    storage: getStorage(),
  };
}

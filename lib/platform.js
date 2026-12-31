// 生产环境依赖：把 AIUI 平台能力接到控制器上。测试里用假实现替换整个对象。
// 这里是唯一允许碰平台模块的装配层：播报走 tts.js、识别走 asr.js、存储走 env.js、定时器走 timers.js、
// 模型走 llm.js、菜谱库走 library.js、拍照走 capture.js。模型入口都在这里接上，并且都经过各自的可降级封装。
import { createSpeaker } from './tts.js';
import { listenOnce, asrAvailable } from './asr.js';
import { HOTWORDS } from './commands.js';
import { getStorage, getNavigator, constructorOf } from './env.js';
import { setTimer, clearTimer } from './timers.js';
import { backOrHome } from './nav.js';
import { loadStats } from './stats.js';
import { allRecipes, addCustomRecipe } from './library.js';
import { answerQuestion, generateRecipe, summarize, lookAtStep, listIngredients, modelAvailable } from './llm.js';
import { composeRecipe } from './authoring.js';
import { capturePhoto, captureUnavailable } from './capture.js';
import { CONFIG } from '../data/config.js';

// 自创菜谱：模型整理 → 收拾 → 校验 → 入库（lib/authoring.js composeRecipe）；入库后与内置菜谱等价
function compose(input) {
  const storage = getStorage();
  return composeRecipe(input, {
    generate: (args) => generateRecipe(args),
    add: (recipe) => addCustomRecipe(recipe, storage),
    findByName: (name) => allRecipes().find((r) => r.name === name) || null,
  });
}

const createRecipe = async (name) => (await compose({ name, steps: [] })).recipe;

// 视觉（辅助）：先确认模型可用再开相机——照片只用来问模型，模型不在就不白拍（隐私上也少开一次相机）。
// 抛出的 Error 带 unavailable = true 表示「这个环境看不了」（没相机 / 没权限 / 没模型），调用方据此换话术；其余是「这次没拍成」
async function withPhoto(run) {
  if (!(await modelAvailable())) {
    throw Object.assign(new Error('model unavailable'), { code: 'MODEL_UNAVAILABLE', unavailable: true });
  }
  let photo;
  try {
    photo = await capturePhoto({ mode: CONFIG.vision.photoMode, maxDim: CONFIG.vision.maxDim });
  } catch (error) {
    console.warn('[cc] capture failed', error && error.code, error && error.message);
    throw Object.assign(error, { unavailable: captureUnavailable(error) });
  }
  return run(photo);
}

// 跟做页「看一眼」：照片 + 当前步骤 → { verdict, text }
const look = (ctx) => withPhoto((photo) => lookAtStep({ photo, ...ctx }));
// 主页「看看能做什么」：照片 → 食材名清单
const scan = () => withPhoto((photo) => listIngredients({ photo, max: CONFIG.vision.maxIngredients }));
// 同步可知的「明摆着看不了」（预览沙箱没有 mediaDevices / ImageCapture）：控制器据此不先应一声
const lookAvailable = () => Boolean(getNavigator() && getNavigator().mediaDevices) && Boolean(constructorOf('ImageCapture'));

function voice() {
  return {
    speaker: (hooks) => createSpeaker(hooks),
    listen: (options) => listenOnce({ ...options, hotwords: (options && options.hotwords) || HOTWORDS }),
    asrAvailable,
    storage: getStorage(),
    setTimer,
    clearTimer,
  };
}

// 跟做页
export function platformDeps() {
  return {
    ...voice(),
    recipes: allRecipes, // 函数：自创菜谱入库后立刻可见
    ask: (question, ctx) => answerQuestion(question, ctx),
    createRecipe,
    summarize: (ctx) => summarize(ctx),
    look,
    lookAvailable,
    navigate: { home: backOrHome },
  };
}

// 主页 / 菜谱页：没有跟做流程，只要菜谱库、听、说（主页多了「看看能做什么」）
export function homeDeps() {
  return {
    ...voice(),
    recipes: allRecipes,
    stats: () => loadStats(getStorage()),
    compose,
    createRecipe,
    exists: (name) => allRecipes().some((r) => r.name === name),
    scan,
  };
}

// 非跟做页的说话器：按需创建、长驻、页面隐藏时停掉（跟做页的说话器由控制器自己管）
export function createTalker({ onSentenceStart } = {}) {
  let speaker = null;
  return {
    say(text) {
      const t = String(text || '');
      if (!t) return;
      if (!speaker) {
        speaker = createSpeaker({ onSentenceStart, onError: (error) => console.warn('[cc] tts sentence failed', error) });
        speaker.start();
      }
      speaker.push(/[。！？!?]$/.test(t) ? t : `${t}。`);
    },
    stop() {
      if (speaker) {
        speaker.stop();
        speaker = null;
      }
    },
  };
}

// 自创菜谱（纯逻辑，依赖注入）：
//   composeRecipe   把「菜名 + 口述步骤」（或只有菜名）变成一道入库的菜谱：模型整理 → 收拾 → 校验 → 带问题重试一次 → 入库；不行就按原话记朴素菜谱
//   createAuthoring 口述的引导式对话状态机：说菜名 → 一步步说做法 → 「好了」→ 整理入库
// 场景：这是「不在灶台前」的长对话（饭后坐着，听长辈说拿手菜），所以每句的听写窗口比跟做指令长，提示语也允许更长。
// 入库之后这道菜和内置菜谱完全等价——跟做时不再需要模型。
import { validateRecipe } from './recipes.js';
import { normalizeGenerated, plainRecipe } from './library.js';
import { matchCommand } from './commands.js';
import { speakMinutes } from './util.js';
import { setTimer as platformSetTimer, clearTimer as platformClearTimer } from './timers.js';
import { CONFIG, fill } from '../data/config.js';

export const COMPOSE_TIMEOUT_MS = CONFIG.voice.composeTimeoutMs;
export const MAX_DICTATION_STEPS = 20;
export const AUTHORING = { IDLE: 'idle', NAME: 'name', STEPS: 'steps', COMPOSING: 'composing' };
// 口述时只需要听清这几个「控制词」，步骤本身靠普通识别
export const AUTHORING_HOTWORDS = ['好了', '取消', '再说一遍'];

/**
 * @param {{ name: string, steps?: string[], source?: 'dictation'|'generate' }} input
 * @param {{ generate: Function, add: Function, findByName?: Function, now?: Function }} deps
 * @returns {Promise<{ recipe: object|null, mode?: 'model'|'plain', reused?: boolean, reason?: string }>}
 */
export async function composeRecipe({ name, steps = [], source = 'generate' }, deps) {
  const dictation = (Array.isArray(steps) ? steps : []).map((s) => String(s).trim()).filter(Boolean);
  let feedback = null;
  let reason = '';
  const reuseExisting = async (dishName) => {
    const existing = typeof deps.findByName === 'function' ? deps.findByName(dishName) : null;
    return existing ? { recipe: existing, mode: 'model', reused: true } : { recipe: null, reason: 'duplicate-name' };
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    let raw;
    try {
      raw = await deps.generate(feedback ? { name, steps: dictation, feedback } : { name, steps: dictation });
    } catch (error) {
      reason = (error && error.code) || (error && error.message) || 'generate-failed';
      if (reason === 'MODEL_UNAVAILABLE') break; // 模型根本不在，重试没有意义
      feedback = feedback || ['上一次没有拿到有效的 JSON，请只输出一个 JSON 对象'];
      continue;
    }
    const candidate = normalizeGenerated(raw, { source });
    const error = candidate ? validateRecipe(candidate) : 'steps 至少 2 步，口述的每一步都要保留';
    if (error) {
      reason = error;
      feedback = [error];
      continue;
    }
    const saved = await deps.add(candidate);
    if (saved.ok) return { recipe: saved.recipe, mode: 'model' };
    reason = saved.reason;
    if (reason === 'duplicate-name') return reuseExisting(candidate.name);
    break; // 满了 / 存储不可用：再整理也存不下
  }

  // 兜底：有口述就按原话记下（不计时、没要点），以后照样能跟做
  if (dictation.length >= 2) {
    const plain = plainRecipe({ name, steps: dictation, now: deps.now ? deps.now() : Date.now() });
    const saved = plain ? await deps.add(plain) : { ok: false, reason: 'invalid' };
    if (saved.ok) return { recipe: saved.recipe, mode: 'plain', reason };
    if (saved.reason === 'duplicate-name') return reuseExisting(plain && plain.name);
    return { recipe: null, reason: saved.reason || reason };
  }
  return { recipe: null, reason: reason || 'generate-failed' };
}

/**
 * 口述自创菜谱的对话状态机。页面负责听（onVoiceWakeup → listenOnce），把听到的文字交给 feed()；
 * 这里只管「现在该说什么、记到哪了」。
 * @param {{ setData: Function, say: Function, compose: Function, exists?: Function, setTimer?: Function, clearTimer?: Function }} deps
 */
export function createAuthoring(deps) {
  const d = deps;
  const setTimer = d.setTimer || platformSetTimer;
  const clearTimer = d.clearTimer || platformClearTimer;
  const state = { phase: AUTHORING.IDLE, name: '', steps: [], listening: false, heard: '', busy: false };
  let misses = 0;

  function set(patch) {
    Object.assign(state, patch);
    d.setData(patch);
  }

  // 所有朗读文本都以句末标点结尾：TTS 只放出完整的句子，没有句末标点的残余会一直压在缓冲里
  function say(text) {
    const t = String(text || '');
    if (t) d.say(/[。！？!?]$/.test(t) ? t : `${t}。`);
  }

  function reset() {
    misses = 0;
    set({ phase: AUTHORING.IDLE, name: '', steps: [], heard: '', busy: false });
  }

  function start() {
    if (state.phase !== AUTHORING.IDLE) return false;
    misses = 0;
    set({ phase: AUTHORING.NAME, name: '', steps: [], heard: '', busy: false });
    say(CONFIG.copy.authorName);
    return true;
  }

  function cancel() {
    if (state.phase === AUTHORING.IDLE) return false;
    reset();
    say(CONFIG.copy.authorCancelled);
    return true;
  }

  // 没听到：提醒一次；连续两次就取消，别让用户对着不存在的对话一直说
  function miss() {
    misses += 1;
    if (misses >= 2) cancel();
    else say(CONFIG.copy.authorMissed);
  }

  async function compose() {
    set({ phase: AUTHORING.COMPOSING, busy: true });
    say(fill(CONFIG.copy.authorComposing, { n: state.steps.length }));
    let handle = null;
    try {
      // 最多两次模型调用，给一个总时限；用注入的定时器，测试里可空转
      const result = await new Promise((resolve, reject) => {
        let settled = false;
        const settle = (fn, value) => {
          if (settled) return;
          settled = true;
          clearTimer(handle);
          fn(value);
        };
        handle = setTimer(() => settle(reject, new Error('compose timeout')), COMPOSE_TIMEOUT_MS);
        Promise.resolve()
          .then(() => d.compose({ name: state.name, steps: state.steps.slice() }))
          .then((value) => settle(resolve, value), (error) => settle(reject, error));
      });
      reset();
      const recipe = result && result.recipe;
      if (recipe && result.mode === 'plain') {
        say(fill(CONFIG.copy.authorPlain, { name: recipe.name, steps: recipe.steps.length }));
      } else if (recipe) {
        say(fill(CONFIG.copy.authorDone, { name: recipe.name, steps: recipe.steps.length, minutes: speakMinutes(recipe.minutes) }));
      } else {
        say(CONFIG.copy.authorFailed);
      }
    } catch (error) {
      console.warn('[authoring] compose failed', error);
      reset();
      say(CONFIG.copy.authorFailed);
    }
  }

  /** 页面每听到一句就交进来。返回 true 表示这次输入被对话消费了 */
  function feed(text) {
    if (state.phase === AUTHORING.IDLE || state.phase === AUTHORING.COMPOSING) return false;
    const heard = String(text || '').trim();
    set({ heard });

    if (state.phase === AUTHORING.NAME) {
      if (!heard) { miss(); return true; }
      const name = heard.replace(/^(?:叫|是|叫做|名字叫|叫作)[，,：:\s]*/, '').replace(/[。！!？?]$/, '').slice(0, 12);
      if (name.length < 2) { miss(); return true; }
      if (typeof d.exists === 'function' && d.exists(name)) {
        say(CONFIG.copy.authorNameTaken);
        return true;
      }
      misses = 0;
      set({ phase: AUTHORING.STEPS, name, steps: [] });
      say(fill(CONFIG.copy.authorStart, { name }));
      return true;
    }

    // STEPS：只有「好了 / 取消 / 重复」是控制词，其余一律当一步做法
    const command = matchCommand(heard);
    if (command.id === 'cancel') { cancel(); return true; }
    if (command.id === 'done') {
      if (state.steps.length < 2) say(CONFIG.copy.authorNeedMore);
      else compose();
      return true;
    }
    if (!heard) { miss(); return true; }
    if (command.id === 'repeat') {
      say(fill(CONFIG.copy.authorStart, { name: state.name }));
      return true;
    }
    misses = 0;
    const steps = [...state.steps, heard.replace(/[。！!？?]$/, '').slice(0, 60)].slice(0, MAX_DICTATION_STEPS);
    set({ steps });
    if (steps.length >= MAX_DICTATION_STEPS) compose();
    else say(fill(CONFIG.copy.authorStepAck, { n: steps.length }));
    return true;
  }

  return {
    state,
    start,
    feed,
    cancel,
    get active() { return state.phase !== AUTHORING.IDLE; },
  };
}

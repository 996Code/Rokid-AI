// 主页（菜谱库）的逻辑（纯逻辑，依赖注入）：
//   按键浏览：列表里上下移动，列表顶上再往上进入分类条；分类条确认回到该分类的列表
//   语音入口：说菜名 / 「跟做 X」直接进；「有什么汤」读出这一类的菜名；「自创菜谱」交给口述流程；库里没有的菜用模型整理一份
//   视觉辅助：「看看能做什么」拍一张食材 → 模型认食材 → 用菜谱库匹配 → 念出能做的菜（「看到」分类列出它们）
// 主页不在灶台前，所以这里的提示可以比跟做页长一点。
import { matchDish, suggestByIngredients } from './recipes.js';
import { matchCommand, looksLikeDishName } from './commands.js';
import { sortForHome, byTag, categoryList } from './library.js';
import { countsByRecipe, recipeMemo } from './stats.js';
import { speakMinutes } from './util.js';
import { setTimer as platformSetTimer, clearTimer as platformClearTimer } from './timers.js';
import { CONFIG, fill } from '../data/config.js';

export const FREQUENT = '常做';
// 看食材推荐出来的菜临时成一个分类，排在「全部」后面，列表直接就是这几道
export const SCANNED = '看到';
// 分类条里「汤 / 主食 / 早餐 / 凉菜 / 甜品」本身是类目名，其余要补一个「菜」字才顺口
const BARE_CATEGORY = new Set(['汤', '主食', '早餐', '凉菜', '甜品']);
const CATEGORY_SPEECH_MAX = 6;
const SCAN_SPEECH_MAX = 6;

/**
 * 按键导航。返回新的 nav 或 null（这个键不是导航键，交给页面 / 系统）。
 * nav = { mode: 'list' | 'cats', category: 分类下标, focus: 行下标（-1 = 没有聚焦，确认时打开第一行） }
 */
export function browse(nav, code, { rowCount, categoryCount }) {
  const next = { ...nav };
  const n = Math.max(1, categoryCount);
  if (next.mode === 'cats') {
    if (code === 'ArrowDown') { next.category = (next.category + 1) % n; return next; }
    if (code === 'ArrowUp') { next.category = (next.category - 1 + n) % n; return next; }
    if (code === 'Enter' || code === 'Backspace') { next.mode = 'list'; next.focus = -1; return next; }
    return null;
  }
  if (code === 'ArrowDown') { next.focus = Math.min(next.focus + 1, rowCount - 1); return next; }
  if (code === 'ArrowUp') {
    if (next.focus <= 0) next.mode = 'cats';
    else next.focus -= 1;
    return next;
  }
  return null;
}

/** 列表里选中了某一行时按「返回」= 看这道菜的详情（食材 / 全部步骤 / 删自创菜）；没选中时返回键照常退出 */
export function detailRequest(nav, code, rows) {
  if (code !== 'Backspace' || nav.mode !== 'list' || nav.focus < 0) return null;
  const row = (rows || [])[nav.focus];
  return row ? row.id : null;
}

function categoryLabel(tag) {
  if (!tag) return '全部菜';
  if (tag === FREQUENT) return '常做的菜';
  return BARE_CATEGORY.has(tag) ? tag : `${tag}菜`;
}

/** 「有什么汤」要读的那一句：最多读 6 个，多的说「等 N 道」 */
export function homeCategorySpeech(tag, names) {
  const list = (Array.isArray(names) ? names : []).filter(Boolean);
  if (!list.length) return fill(CONFIG.copy.homeCategoryEmpty, { tag: categoryLabel(tag) });
  const shown = list.slice(0, CATEGORY_SPEECH_MAX);
  const tail = list.length > CATEGORY_SPEECH_MAX ? ` 等 ${list.length} 道` : '';
  return fill(CONFIG.copy.homeCategory, { tag: categoryLabel(tag), names: shown.join('、') + tail });
}

/** 列表行右侧的小字 */
export function rowMeta(recipe, memo) {
  const base = recipe.plain
    ? `口述 · ${recipe.steps.length} 步`
    : `${recipe.minutes} 分钟 · ${recipe.steps.length} 步 · ${recipe.ingredients.length} 种食材`;
  if (!memo || !memo.count) return base;
  return `${base} · 做过 ${memo.count} 次${memo.avgRating ? ` · ${memo.avgRating} 分` : ''}`;
}

/**
 * @param {{ recipes: () => object[], stats?: () => object, say: Function, open: Function,
 *           createRecipe?: Function, authoring?: { start: Function }, scan?: Function,
 *           setTimer?: Function, clearTimer?: Function }} deps
 */
export function createHome(deps) {
  const d = deps;
  const setTimer = d.setTimer || platformSetTimer;
  const clearTimer = d.clearTimer || platformClearTimer;
  const recipes = () => d.recipes() || [];
  const stats = () => (typeof d.stats === 'function' ? d.stats() : null);
  const memoOf = (id) => recipeMemo(stats(), id);
  let busy = false;
  // 「看看能做什么」推荐出来的菜（「看到」分类的行）
  let scanned = [];

  // 模型调用带总时限（用注入的定时器，测试里由假时钟驱动）；超时后迟到的结果直接丢弃
  function withDeadline(promise, ms, message) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let handle = null;
      const settle = (fn, value) => {
        if (settled) return;
        settled = true;
        clearTimer(handle);
        fn(value);
      };
      handle = setTimer(() => settle(reject, new Error(message)), ms);
      Promise.resolve().then(() => promise).then((v) => settle(resolve, v), (e) => settle(reject, e));
    });
  }

  // 所有朗读文本都以句末标点结尾：TTS 只放出完整的句子
  function say(text) {
    const t = String(text || '');
    if (t) d.say(/[。！？!?]$/.test(t) ? t : `${t}。`);
  }

  function misheard() {
    say(CONFIG.copy.homeMisheard);
    return { type: 'misheard' };
  }

  // 分类条：「全部」永远在第一个；看过食材的话「看到」紧随其后；做过菜的话「常做」再往后；其余按词表顺序
  function categories() {
    const all = recipes();
    const counts = countsByRecipe(stats());
    const out = [{ tag: '', label: '全部', count: all.length }];
    if (scanned.length) out.push({ tag: SCANNED, label: SCANNED, count: scanned.length });
    if (counts.size) out.push({ tag: FREQUENT, label: FREQUENT, count: counts.size });
    for (const c of categoryList(all)) out.push({ ...c, label: c.tag });
    return out;
  }

  function rows(tag) {
    if (tag === SCANNED) return scanned;
    const all = recipes();
    const list = tag === FREQUENT
      ? sortForHome(all, stats()).filter((r) => (countsByRecipe(stats()).get(r.id) || 0) > 0)
      : sortForHome(byTag(all, tag), stats());
    return list.map((r) => ({ id: r.id, name: r.name, tags: r.tags || [], memo: memoOf(r.id), meta: rowMeta(r, memoOf(r.id)) }));
  }

  // 库里没有的菜：有模型就整理一份再进入（带总时限）；没有模型就提示没有这道菜
  async function createDish(name) {
    if (typeof d.createRecipe !== 'function') {
      say(fill(CONFIG.copy.dishUnknown, { name }));
      return { type: 'unknown', name };
    }
    if (busy) {
      say(CONFIG.copy.createBusy);
      return { type: 'busy' };
    }
    busy = true;
    say(fill(CONFIG.copy.createStart, { name }));
    try {
      const created = await withDeadline(d.createRecipe(name), CONFIG.voice.composeTimeoutMs, 'create timeout');
      if (!created) throw new Error('no recipe');
      say(fill(CONFIG.copy.createDone, { name: created.name, steps: created.steps.length, minutes: speakMinutes(created.minutes) }));
      d.open(created.id);
      return { type: 'open', id: created.id, created: true };
    } catch (error) {
      console.warn('[home] create recipe failed', error);
      say(CONFIG.copy.createFailed);
      return { type: 'unknown', name };
    } finally {
      busy = false;
    }
  }

  // 「看看能做什么」（视觉辅助）：拍一张食材 → 模型认食材（只认名）→ 用菜谱库匹配 → 念出能做的菜。
  // 只在用户开口时拍；没相机 / 没模型 / 超时 → 提示换说法，主页其余功能照常
  async function scan() {
    if (typeof d.scan !== 'function') {
      say(CONFIG.copy.scanFailed);
      return { type: 'failed' };
    }
    if (busy) {
      say(CONFIG.copy.scanBusy);
      return { type: 'busy' };
    }
    busy = true;
    say(CONFIG.copy.scanAck);
    try {
      const raw = await withDeadline(d.scan(), CONFIG.vision.scanTimeoutMs, 'scan timeout');
      const seen = [...new Set((Array.isArray(raw) ? raw : []).map((s) => String(s || '').trim()).filter(Boolean))];
      if (!seen.length) {
        say(CONFIG.copy.scanNothing);
        return { type: 'scan', names: [], dishes: [] };
      }
      // 念的时候去掉盐 / 油 / 酱油这类常备品，最多念 6 个
      const shown = seen.filter((n) => !CONFIG.vision.ignore.includes(n)).slice(0, SCAN_SPEECH_MAX).join('、');
      const found = suggestByIngredients(recipes(), seen);
      if (!found.length) {
        say(fill(CONFIG.copy.scanNoMatch, { names: shown || seen.slice(0, SCAN_SPEECH_MAX).join('、') }));
        scanned = [];
        return { type: 'scan', names: seen, dishes: [] };
      }
      const dishes = found.slice(0, CONFIG.vision.maxSuggestions);
      say(fill(CONFIG.copy.scanResult, { names: shown, dishes: dishes.map((f) => f.recipe.name).join('、') }));
      scanned = dishes.map((f) => {
        const memo = memoOf(f.recipe.id);
        return { id: f.recipe.id, name: f.recipe.name, tags: f.recipe.tags || [], memo, meta: rowMeta(f.recipe, memo) };
      });
      return { type: 'scan', names: seen, dishes: dishes.map((f) => ({ id: f.recipe.id, name: f.recipe.name, coverage: f.coverage, matched: f.matched })) };
    } catch (error) {
      console.warn('[home] scan failed', error);
      say(CONFIG.copy.scanFailed);
      return { type: 'failed' };
    } finally {
      busy = false;
    }
  }

  /** 听到一句就交进来；返回结果描述（open 的 id、读了哪个分类……） */
  async function handle(text) {
    const heard = String(text || '').trim();
    if (!heard) return misheard();
    const command = matchCommand(heard);
    if (command.id === 'category') {
      const names = sortForHome(byTag(recipes(), command.tag), stats()).map((r) => r.name);
      say(homeCategorySpeech(command.tag, names));
      return { type: 'category', tag: command.tag, count: names.length };
    }
    if (command.id === 'scan') return scan();
    if (command.id === 'look') {
      say(CONFIG.copy.lookOnHome);
      return { type: 'misheard' };
    }
    if (command.id === 'create') {
      if (d.authoring && d.authoring.start()) return { type: 'authoring' };
      return { type: 'busy' };
    }
    if (command.id === 'cook' || command.id === null) {
      const name = command.id === 'cook' ? command.name : heard;
      const dish = matchDish(name, recipes());
      if (dish) {
        d.open(dish.id);
        return { type: 'open', id: dish.id };
      }
      if (command.id === 'cook' || looksLikeDishName(heard)) return createDish(name);
    }
    return misheard(); // 跟做指令（下一步 / 暂停……）在主页没有意义，当没听清
  }

  return { categories, rows, handle, get busy() { return busy; } };
}

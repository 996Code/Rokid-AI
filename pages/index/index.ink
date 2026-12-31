<script def>
{
  "navigationBarTitleText": "跟做教练",
  "description": "跟做教练主页：说菜名或按分类选择一道菜，眼镜逐步引导、自动计时，全程免手跟做到出锅；说「看看能做什么」拍一张食材推荐菜，也可以口述自创菜谱。"
}
</script>

<script setup>
import { createHome, browse, detailRequest, SCANNED } from '../../lib/home.js';
import { createAuthoring, AUTHORING, AUTHORING_HOTWORDS } from '../../lib/authoring.js';
import { homeDeps, createTalker } from '../../lib/platform.js';
import { weekCountOf } from '../../lib/stats.js';
import { HOTWORDS, COMMAND_EXAMPLES } from '../../lib/commands.js';
import { withTimeout } from '../../lib/util.js';
import { openCook, openRecipe } from '../../lib/nav.js';
import { CONFIG } from '../../data/config.js';

// 主页 = 菜谱库。页面只做三件事：渲染 lib/home.js 给出的分类与行、转发按键、把听到的句子交给 home / authoring。
// 数据来自同一份存储：跟做记录（常做优先排序、本周次数）、自创菜谱（cc.recipes.v1）。
export default {
  data: {
    categories: [],
    category: 0,
    mode: 'list',
    focus: -1,
    rows: [],
    count: 0,
    examples: COMMAND_EXAMPLES.join(' · '),
    listening: false,
    subtitle: '',
    // 口述自创菜谱
    authoring: false,
    authorLine: '',
  },

  home: null,
  authoringCtrl: null,
  talker: null,
  deps: null,
  // 选中的分类按 tag 记，不按下标：做完一道菜后「常做」会插进分类条，下标会整体后移
  selectedTag: '',

  onLoad() {
    const deps = homeDeps();
    this.deps = deps;
    this.talker = createTalker({ onSentenceStart: (sentence) => this.setData({ subtitle: sentence }) });
    this.authoringCtrl = createAuthoring({
      setData: (patch) => this.setData({
        authoring: patch.phase !== AUTHORING.IDLE,
        authorLine: this.authorLine(patch),
      }),
      say: (text) => this.talker.say(text),
      compose: deps.compose,
      exists: deps.exists,
    });
    this.home = createHome({
      ...deps,
      say: (text) => this.talker.say(text),
      open: (id) => this.open(id),
      authoring: { start: () => this.authoringCtrl.start() },
    });
    this.refresh();
  },

  onShow() {
    if (this.home) this.refresh();
  },

  onHide() {
    if (this.talker) this.talker.stop();
  },

  onUnload() {
    if (this.talker) this.talker.stop();
  },

  refresh() {
    try {
      const categories = this.home.categories();
      const category = Math.max(0, categories.findIndex((c) => c.tag === this.selectedTag));
      this.selectedTag = categories[category] ? categories[category].tag : '';
      this.setData({
        categories,
        category,
        count: weekCountOf(this.deps.stats()),
        rows: this.home.rows(this.selectedTag),
      });
    } catch (error) {
      console.warn('[home] refresh failed', error);
    }
  },

  authorLine(patch) {
    if (patch.phase === AUTHORING.NAME) return '新菜谱 · 先说菜名';
    if (patch.phase === AUTHORING.COMPOSING) return '整理菜谱中，稍等';
    const steps = patch.steps || (this.authoringCtrl && this.authoringCtrl.state.steps) || [];
    return `记「${patch.name || ''}」· 已记 ${steps.length} 步 · 说完说「好了」`;
  },

  onKeyUp(event) {
    const code = event && event.code;
    console.log('[cc] home keyUp', code);
    if (code !== 'ArrowDown' && code !== 'ArrowUp' && code !== 'Enter' && code !== 'Backspace') return;
    const nav = { mode: this.data.mode, category: this.data.category, focus: this.data.focus };
    // 选中某一行时「返回」= 看这道菜的详情；没选中时返回键交还系统（退出）
    const detail = detailRequest(nav, code, this.data.rows);
    if (detail) {
      if (this.talker) this.talker.stop();
      openRecipe(detail).catch((error) => console.warn('[home] nav failed', error));
      event.preventDefault();
      return;
    }
    const next = browse(nav, code, {
      rowCount: this.data.rows.length,
      categoryCount: this.data.categories.length,
    });
    if (next) {
      this.selectedTag = this.data.categories[next.category] ? this.data.categories[next.category].tag : '';
      const rows = next.category !== this.data.category ? this.home.rows(this.selectedTag) : this.data.rows;
      this.setData({ mode: next.mode, category: next.category, focus: next.focus, rows });
      event.preventDefault();
      return;
    }
    // GlobalHook 是每种镜腿操作都会附带的原始信号（单击 = GlobalHook + Enter），只认 Enter，否则会触发两次
    if (code === 'Enter') {
      const target = this.data.focus >= 0 ? this.data.rows[this.data.focus] : this.data.rows[0];
      if (target) this.open(target.id);
      event.preventDefault();
    }
  },

  onTapRow(event) {
    const id = event && event.currentTarget && event.currentTarget.dataset.id;
    if (id) this.open(id);
  },

  open(id) {
    if (this.talker) this.talker.stop();
    openCook(id).catch((error) => console.warn('[home] nav failed', error));
  },

  // 语音唤醒：不在灶台前，提示可以长一点。口述自创菜谱时每句的听写窗口更长（AUTHORING_HOTWORDS 只加权控制词）
  async onVoiceWakeup(event) {
    if (!this.deps || !this.deps.asrAvailable()) return;
    event.preventDefault();
    const dictating = this.authoringCtrl.active;
    this.setData({ listening: true });
    let text = null;
    try {
      // ASR 可能挂起不返回：超出保护时限就当作没听到，不然「在听」会卡死
      text = await withTimeout(
        this.deps.listen(dictating ? { timeoutMs: CONFIG.voice.dictationTimeoutMs, hotwords: AUTHORING_HOTWORDS } : { hotwords: HOTWORDS }),
        CONFIG.voice.listenTimeoutMs + CONFIG.voice.listenGuardMs,
        () => new Error('listen timeout'),
      );
    } catch (error) {
      console.warn('[home] listen failed', error);
    } finally {
      this.setData({ listening: false });
    }
    if (this.authoringCtrl.active) {
      this.authoringCtrl.feed(text);
      return;
    }
    this.home.handle(text)
      .then((result) => {
        // 「看看能做什么」推荐出来的菜：分类条切到「看到」，列表直接就是它们（说菜名或按确认都能进）
        if (result && result.type === 'scan' && result.dishes.length) {
          this.selectedTag = SCANNED;
          this.refresh();
        }
      })
      .catch((error) => console.warn('[home] voice failed', error));
  },
};
</script>

<page>
  <view class="page">
    <view class="header">
      <text class="brand">跟做教练</text>
      <text class="meta">本周 {{count}} 次</text>
    </view>
    <view class="divider"></view>

    <scroll-view class="cats" scroll-x="true" scroll-into-view="cat-{{category}}">
      <view class="cats-row">
        <view
          id="cat-{{index}}"
          class="cat {{index == category ? (mode == 'cats' ? 'is-cats-focus' : 'is-cat-on') : (mode == 'cats' ? 'is-dim' : '')}}"
          ink:for="{{categories}}"
        >
          <text class="cat-text">{{item.label}} {{item.count}}</text>
        </view>
      </view>
    </scroll-view>

    <scroll-view class="list" scroll-y="true" scroll-into-view="{{focus >= 0 ? 'row-' + focus : ''}}">
      <view
        id="row-{{index}}"
        class="row {{index == focus && mode == 'list' ? 'is-focus' : ''}}"
        ink:for="{{rows}}"
        data-id="{{item.id}}"
        bindtap="onTapRow"
      >
        <text class="row-name">{{item.name}}</text>
        <text class="row-meta">{{item.meta}}</text>
      </view>
      <text class="caption empty" ink:if="{{rows.length == 0}}">这一类还没有菜 · 说「自创菜谱」记一道</text>
    </scroll-view>

    <view class="footer">
      <view class="authoring" ink:if="{{authoring}}">
        <text class="label">{{authorLine}}</text>
      </view>
      <view class="listen" ink:if="{{listening}}">
        <view class="listen-meter">
          <view class="listen-dot"></view>
          <view class="listen-dot"></view>
          <view class="listen-dot"></view>
        </view>
        <text class="caption">在听 · {{authoring ? '慢慢说' : '说菜名'}}</text>
      </view>
      <text class="caption subtitle" ink:if="{{!listening && subtitle}}">{{subtitle}}</text>
      <text class="caption examples" ink:if="{{!listening && !subtitle && !authoring}}">{{examples}} · 分类条：列表顶上按「上」 · 详情：选中后按「返回」</text>
    </view>
  </view>
</page>

<style>
.page { background-color: #000000; padding: 12px 16px; height: 100vh; box-sizing: border-box; display: flex; flex-direction: column; }
.header { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; flex-shrink: 0; }
.brand { font-size: 11px; font-weight: 500; letter-spacing: 0.08em; color: rgba(64, 255, 94, 0.48); }
.meta { font-size: 10px; letter-spacing: 0.05em; color: rgba(64, 255, 94, 0.48); }
.divider { height: 1px; background-color: rgba(64, 255, 94, 0.24); margin: 8px 0 8px; flex-shrink: 0; }
.caption { font-size: 12px; color: rgba(64, 255, 94, 0.48); }

.cats { height: 30px; width: 100%; flex-shrink: 0; margin-bottom: 6px; }
.cats-row { display: flex; flex-direction: row; align-items: center; height: 30px; }
.cat { display: flex; flex-direction: row; align-items: center; height: 24px; padding: 0 8px; margin-right: 6px; border: 1px solid rgba(64, 255, 94, 0.24); flex-shrink: 0; }
.cat-text { font-size: 11px; color: rgba(64, 255, 94, 0.72); white-space: nowrap; }
.cat.is-cat-on { border-color: rgba(64, 255, 94, 0.6); }
.cat.is-cats-focus { border-color: #40FF5E; background-color: rgba(64, 255, 94, 0.12); }
.cat.is-cats-focus .cat-text { color: #40FF5E; }
.cat.is-dim { opacity: 0.5; }

.list { flex-grow: 1; min-height: 0; width: 100%; }
.row { display: flex; flex-direction: row; align-items: baseline; padding: 8px 6px; border: 1px solid rgba(64, 255, 94, 0.24); margin-bottom: 6px; }
.row.is-focus { border-color: #40FF5E; background-color: rgba(64, 255, 94, 0.12); }
.row-name { font-size: 16px; font-weight: 500; color: rgba(64, 255, 94, 0.72); }
.row.is-focus .row-name { color: #40FF5E; }
.row-meta { font-size: 12px; color: rgba(64, 255, 94, 0.48); margin-left: 8px; }
.empty { display: block; padding: 10px 0; }

.footer { display: flex; flex-direction: column; align-items: center; gap: 6px; padding-top: 8px; flex-shrink: 0; min-height: 36px; }
.authoring { display: flex; flex-direction: row; align-items: center; padding: 2px 10px; border: 1px dashed rgba(64, 255, 94, 0.72); }
.label { font-size: 11px; font-weight: 500; letter-spacing: 0.06em; color: rgba(64, 255, 94, 0.72); }
.subtitle { text-align: center; }
.examples { text-align: center; font-size: 10px; }
.listen { display: flex; flex-direction: row; align-items: center; gap: 10px; }
.listen-meter { display: flex; flex-direction: row; gap: 6px; align-items: center; }
.listen-dot { width: 6px; height: 6px; border-radius: 9999px; background-color: #40FF5E; opacity: 0.3; animation: home-pulse 1200ms ease-in-out infinite; }
.listen-dot:nth-child(2) { animation-delay: 200ms; }
.listen-dot:nth-child(3) { animation-delay: 400ms; }
@keyframes home-pulse {
  0% { opacity: 0.3; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.4); }
  100% { opacity: 0.3; transform: scale(1); }
}
</style>

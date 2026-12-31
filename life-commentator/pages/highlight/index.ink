<script def>
{
  "navigationBarTitleText": "名场面详情",
  "description": "名场面详情：回听这段解说，或删除。"
}
</script>

<script setup>
import { loadHighlights, saveHighlights, getHighlight, removeHighlight } from '../../lib/highlights.js';
import { getStyle } from '../../lib/styles.js';
import { splitSentences, createSpeaker } from '../../lib/tts.js';
import { navigateBack } from '../../lib/nav.js';

const BUTTONS = ['again', 'delete'];
const DAY = 24 * 60 * 60 * 1000;

function formatRelative(ms) {
  const diff = Date.now() - ms;
  if (diff < 60 * 1000) return '刚刚';
  if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < DAY) return `${Math.floor(diff / 3600000)} 小时前`;
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} 天前`;
  const d = new Date(ms);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

export default {
  data: {
    found: true,
    title: '',
    styleLabel: '',
    script: '',
    meta: '',
    speaking: false,
    sentence: '',
    cueStart: 0,
    cueLen: 0,
    focus: -1,
    confirmDelete: false,
    notice: '',
  },

  highlightId: null,
  speaker: null,

  onLoad(query) {
    this.highlightId = (query && query.id) || '';
    this.refresh();
  },

  onShow() {
    this.refresh();
  },

  onHide() {
    this.stopSpeaking();
  },

  onUnload() {
    this.stopSpeaking();
  },

  refresh() {
    const item = getHighlight(loadHighlights(), this.highlightId);
    if (!item) {
      this.setData({ found: false });
      return;
    }
    const meta = `${item.rounds > 1 ? `直播 ${item.rounds} 回合 · ` : ''}${item.script.length} 字 · ${formatRelative(item.createdAt)}`;
    this.setData({ found: true, title: item.title, styleLabel: getStyle(item.style).label, script: item.script || '（当时没有保存解说全文）', meta });
  },

  stopSpeaking() {
    if (this.speaker) {
      this.speaker.stop();
      this.speaker = null;
    }
    if (this.data.speaking) this.setData({ speaking: false });
  },

  // ───────── 按键 ─────────

  onKeyUp(event) {
    const code = event.code;
    if (this.data.confirmDelete) {
      if (code === 'Backspace') {
        this.setData({ confirmDelete: false });
        event.preventDefault();
      }
      return;
    }
    if (code === 'Enter' || code === 'GlobalHook') {
      if (!this.data.found) navigateBack().catch(() => {});
      else if (this.data.focus < 0) this.setData({ focus: 0 });
      else this.activate(BUTTONS[this.data.focus]);
      event.preventDefault();
      return;
    }
    if (code === 'ArrowDown' || code === 'ArrowUp') {
      if (this.data.found) {
        const n = BUTTONS.length;
        const cur = this.data.focus;
        this.setData({ focus: (code === 'ArrowDown' ? (cur + 1) : (cur - 1 + n)) % n });
      }
      event.preventDefault();
      return;
    }
    if (code === 'Backspace' && this.data.focus >= 0) {
      this.setData({ focus: -1 });
      event.preventDefault();
    }
  },

  onTapButton(event) {
    const ds = event.currentTarget && event.currentTarget.dataset;
    const idx = ds ? Number(ds.index) : -1;
    if (idx >= 0 && idx < BUTTONS.length) this.activate(BUTTONS[idx]);
  },

  activate(id) {
    switch (id) {
      case 'again': this.speakAgain(); break;
      case 'delete': this.setData({ confirmDelete: true }); break;
      default: break;
    }
  },

  // ───────── 动作 ─────────

  // 回听：按保存时的风格音色朗读全文
  speakAgain() {
    if (this.data.speaking) {
      this.stopSpeaking();
      return;
    }
    const item = getHighlight(loadHighlights(), this.highlightId);
    if (!item || !item.script) return;
    const speaker = createSpeaker({
      voice: getStyle(item.style).voice,
      onSentenceStart: (sentence) => this.setData({ sentence, cueStart: 0, cueLen: 0 }),
      onCue: (sentence, start, length) => this.setData({ sentence, cueStart: start, cueLen: length }),
      onEnd: () => this.setData({ speaking: false }),
      onError: () => this.setData({ notice: '语音播报失败，可看下方全文' }),
    });
    this.speaker = speaker;
    this.setData({ speaking: true, notice: '' });
    splitSentences(item.script).forEach((s) => speaker.push(`${s}`));
    speaker.endInput();
    speaker.start();
  },

  onCancelDelete() {
    this.setData({ confirmDelete: false });
  },

  onConfirmDelete() {
    const result = removeHighlight(loadHighlights(), this.highlightId);
    saveHighlights(result.list);
    this.setData({ confirmDelete: false });
    navigateBack().catch(() => {});
  },

  onGoBack() {
    navigateBack().catch(() => {});
  },
};
</script>

<page>
  <view class="page">
    <view class="header">
      <text class="title">名场面</text>
      <text class="meta" ink:if="{{found}}">{{meta}}</text>
    </view>
    <view class="divider"></view>

    <view class="empty" ink:if="{{!found}}">
      <text class="display">这条名场面不在了</text>
      <button class="action is-focus" bindtap="onGoBack">返回</button>
    </view>

    <scroll-view class="body" scroll-y="true" ink:if="{{found}}">
      <text class="caption">{{styleLabel}}</text>
      <text class="display">{{title}}</text>
      <view class="subtitle-wrap">
        <timed-text class="subtitle" text="{{sentence}}" active-start="{{cueStart}}" active-length="{{cueLen}}"></timed-text>
      </view>
      <text class="script">{{script}}</text>

      <view class="actions">
        <button class="action {{focus == 0 ? 'is-focus' : ''}}" data-index="0" bindtap="onTapButton">{{speaking ? '停止' : '再听一遍'}}</button>
        <button class="action {{focus == 1 ? 'is-focus' : ''}}" data-index="1" bindtap="onTapButton">删除</button>
      </view>
      <text class="caption" ink:if="{{notice}}">{{notice}}</text>

      <view class="confirm" ink:if="{{confirmDelete}}">
        <text class="body-sm">删除这条名场面？</text>
        <view class="actions">
          <button class="action is-focus" bindtap="onConfirmDelete">确认删除</button>
          <button class="action" bindtap="onCancelDelete">取消</button>
        </view>
      </view>
    </scroll-view>
  </view>
</page>

<style>
.page {
  --c-primary: #40ff5e;
  --c-72: rgba(64, 255, 94, 0.72);
  --c-48: rgba(64, 255, 94, 0.48);
  --c-24: rgba(64, 255, 94, 0.24);
  --c-12: rgba(64, 255, 94, 0.12);
  --timed-text-color: rgba(64, 255, 94, 0.48);
  --timed-text-active-color: #40ff5e;
  width: 100%;
  height: 100vh;
  display: flex;
  flex-direction: column;
  padding: 12px 16px;
  box-sizing: border-box;
  color: var(--c-72);
  background-color: #000000;
  font-family: sans-serif;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}

.title {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
  color: var(--c-48);
}

.meta {
  font-size: 10px;
  letter-spacing: 0.05em;
  color: var(--c-48);
}

.divider {
  height: 1px;
  background-color: var(--c-24);
  margin: 8px 0 12px;
}

.body {
  flex-grow: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.empty {
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 10px;
}

.display {
  font-size: 22px;
  font-weight: 500;
  line-height: 1.2;
  color: var(--c-primary);
}

.caption {
  font-size: 10px;
  letter-spacing: 0.05em;
  color: var(--c-48);
}

.body-sm {
  font-size: 12px;
  line-height: 1.4;
  color: var(--c-72);
}

.subtitle-wrap {
  display: flex;
  justify-content: center;
}

.subtitle {
  font-size: 14px;
  line-height: 1.45;
  text-align: center;
}

.script {
  font-size: 13px;
  line-height: 1.6;
  color: var(--c-72);
}

.actions {
  display: flex;
  flex-direction: row;
  gap: 8px;
}

.action {
  min-height: 32px;
  padding: 0 12px;
  border: 1px solid var(--c-48);
  border-radius: 4px;
  background-color: transparent;
  color: var(--c-72);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
  line-height: 30px;
  text-align: center;
}

.action.is-focus {
  border: 2px solid var(--c-72);
  background-color: var(--c-12);
  color: var(--c-primary);
}

.confirm {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px dashed var(--c-72);
  border-radius: 4px;
}
</style>

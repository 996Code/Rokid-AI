<script def>
{
  "navigationBarTitleText": "名场面",
  "description": "生活解说员的名场面集锦：收藏过的解说片段列表，可点开回听。"
}
</script>

<script setup>
import { loadHighlights, highlightRows } from '../../lib/highlights.js';
import { STYLES } from '../../lib/styles.js';
import { openHighlight, navigateBack } from '../../lib/nav.js';

const LABELS = {};
Object.keys(STYLES).forEach((k) => { LABELS[k] = STYLES[k].label; });

export default {
  data: {
    rows: [],
    total: 0,
    empty: true,
    focus: -1,
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const rows = highlightRows(loadHighlights(), LABELS);
    this.setData({ rows, total: rows.length, empty: rows.length === 0, focus: -1 });
  },

  onTapRow(event) {
    const ds = event.currentTarget && event.currentTarget.dataset;
    const id = ds ? ds.id : null;
    if (id) openHighlight(id).catch((error) => console.warn('[highlights] nav failed', error));
  },

  onTapBack() {
    navigateBack().catch(() => {});
  },

  onKeyUp(event) {
    const code = event.code;
    const n = this.data.rows.length;
    if (code === 'ArrowDown' || code === 'ArrowUp') {
      if (n) {
        const cur = this.data.focus;
        this.setData({ focus: cur < 0 ? 0 : (code === 'ArrowDown' ? (cur + 1) % n : (cur - 1 + n) % n) });
      }
      event.preventDefault();
      return;
    }
    if (code === 'Enter' || code === 'GlobalHook') {
      const row = this.data.rows[this.data.focus];
      if (row) openHighlight(row.id).catch((error) => console.warn('[highlights] nav failed', error));
      event.preventDefault();
    }
  },
};
</script>

<page>
  <view class="page">
    <view class="header">
      <text class="brand">名场面</text>
      <text class="meta">共 {{total}} 条</text>
    </view>
    <view class="divider"></view>

    <view class="body" ink:if="{{empty}}">
      <text class="display">还没有名场面</text>
      <text class="caption">解说完点头，就会存进这里</text>
      <button class="action is-focus" bindtap="onTapBack">返回</button>
    </view>

    <scroll-view class="list" scroll-y="true" ink:if="{{!empty}}">
      <view class="row {{focus == index ? 'is-focus' : ''}}" ink:for="{{rows}}" data-id="{{item.id}}" bindtap="onTapRow">
        <text class="row-title">{{item.title}}</text>
        <text class="row-meta">{{item.styleLabel}} · {{item.meta}}</text>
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

.brand {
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
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 10px;
}

.display {
  font-size: 22px;
  font-weight: 500;
  color: var(--c-primary);
}

.caption {
  font-size: 10px;
  letter-spacing: 0.05em;
  color: var(--c-48);
}

.list {
  flex-grow: 1;
  min-height: 0;
}

.row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  border: 1px solid var(--c-24);
  border-radius: 4px;
  margin-bottom: 8px;
}

.row.is-focus {
  border: 2px solid var(--c-72);
  background-color: var(--c-12);
}

.row-title {
  font-size: 14px;
  line-height: 1.4;
  color: var(--c-72);
}

.row-meta {
  font-size: 10px;
  letter-spacing: 0.05em;
  color: var(--c-48);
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
</style>

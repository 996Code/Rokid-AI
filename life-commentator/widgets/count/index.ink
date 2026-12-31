<script def>
{
  "widget": { "family": "1x1" }
}
</script>

<script setup>
import { loadHighlights, countHighlights } from '../../lib/highlights.js';

export default {
  data: {
    total: 0,
  },

  onCreate() {
    this.refresh();
  },

  onAttach() {
    this.refresh();
  },

  onDetach() {},

  onDestroy() {},

  refresh() {
    try {
      this.setData({ total: countHighlights(loadHighlights()) });
    } catch (error) {
      console.warn('[widget] refresh failed', error);
    }
  },
};
</script>

<widget>
  <view class="widget">
    <view class="row">
      <text class="value">{{total}}</text>
      <text class="label">名场面</text>
    </view>
  </view>
</widget>

<style>
.widget {
  --c-primary: #40ff5e;
  --c-72: rgba(64, 255, 94, 0.72);
  --c-48: rgba(64, 255, 94, 0.48);
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  background-color: #000000;
  font-family: sans-serif;
}

.row {
  display: flex;
  flex-direction: row;
  align-items: baseline;
  gap: 6px;
}

.value {
  font-size: 22px;
  font-weight: 500;
  color: var(--c-primary);
}

.label {
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--c-48);
}
</style>

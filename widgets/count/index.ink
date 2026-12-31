<script def>
{
  "widget": { "family": "1x1" }
}
</script>

<script setup>
import { loadStats, weekCountOf } from '../../lib/stats.js';

// 桌面 Widget：显示本周跟做次数。数据键 cc.stats.v1 由跟做引擎在每次出锅后更新，
// 与主页读同一个真相源（stats.js 负责归一化与周滚动）。
export default {
  data: {
    count: 0,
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
      this.setData({ count: weekCountOf(loadStats()) });
    } catch (error) {
      console.warn('[widget] refresh failed', error);
    }
  },
};
</script>

<widget>
  <view class="widget">
    <view class="row">
      <text class="value">{{count}}</text>
      <text class="label">本周下厨</text>
    </view>
  </view>
</widget>

<style>
.widget {
  --c-primary: #40ff5e;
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

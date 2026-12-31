<script def>
{
  "widget": { "family": "1x1" }
}
</script>

<script setup>
import { getStorage } from '../../lib/env.js';

// 桌面 Widget：显示本周跟做次数。数据键 cc.stats.v1 由跟做引擎在每次完成后更新
// （结构见 cook-coach/AGENTS.md「存储设计」；引擎未上线前恒为 0）。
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
      const storage = getStorage();
      const stats = storage ? JSON.parse(storage.getItem('cc.stats.v1') || '{}') : {};
      this.setData({ count: Number(stats.weekCount) || 0 });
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

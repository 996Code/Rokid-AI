<script def>
{
  "navigationBarTitleText": "跟做教练",
  "description": "跟做教练主页：说菜名或按键选择一道菜，眼镜逐步引导、自动计时，全程免手跟做到出锅。"
}
</script>

<script setup>
import { builtinRecipes, matchDish } from '../../lib/recipes.js';
import { COMMAND_EXAMPLES, HOTWORDS } from '../../lib/commands.js';
import { openCook } from '../../lib/nav.js';
import { loadStats, weekCountOf } from '../../lib/stats.js';
import { asrAvailable, listenOnce } from '../../lib/asr.js';

// 主页：菜谱列表 + 本周次数（存储为唯一真相源，Widget 读同一份）。
// 说「乐奇」再说菜名（「跟做番茄炒蛋」）直接进跟做页；跟做流程本身在 cook 页的控制器里。
export default {
  data: {
    recipes: builtinRecipes().map((r) => ({
      id: r.id,
      name: r.name,
      meta: `${r.minutes} 分钟 · ${r.steps.length} 步 · ${r.ingredients.length} 种食材`,
    })),
    examples: COMMAND_EXAMPLES.join(' · '),
    focus: -1,
    count: 0,
    listening: false,
  },

  onShow() {
    this.refreshCount();
  },

  refreshCount() {
    try {
      this.setData({ count: weekCountOf(loadStats()) });
    } catch (error) {
      console.warn('[home] stats failed', error);
    }
  },

  onKeyUp(event) {
    const code = event && event.code;
    console.log('[cc] home keyUp', code);
    const n = this.data.recipes.length;
    if (code === 'ArrowDown' || code === 'ArrowUp') {
      const cur = this.data.focus < 0 ? 0 : this.data.focus;
      const next = code === 'ArrowDown' ? (cur + 1) % n : (cur - 1 + n) % n;
      this.setData({ focus: next });
      event.preventDefault();
      return;
    }
    // GlobalHook 是每种镜腿操作都会附带的原始信号（单击 = GlobalHook + Enter），只认 Enter，否则会触发两次
    if (code === 'Enter') {
      const target = this.data.focus >= 0 ? this.data.recipes[this.data.focus] : this.data.recipes[0];
      this.open(target.id);
      event.preventDefault();
    }
  },

  onTapRow(event) {
    const id = event && event.currentTarget && event.currentTarget.dataset.id;
    if (id) this.open(id);
  },

  open(id) {
    openCook(id).catch((error) => console.warn('[home] nav failed', error));
  },

  // 语音唤醒：听一句，是菜名就进跟做页；不是就当没说（列表仍可用按键选择）
  async onVoiceWakeup(event) {
    if (!asrAvailable()) return;
    event.preventDefault();
    this.setData({ listening: true });
    let text = null;
    try {
      text = await listenOnce({ hotwords: HOTWORDS });
    } finally {
      this.setData({ listening: false });
    }
    const dish = matchDish(text, this.data.recipes.length ? builtinRecipes() : []);
    if (dish) this.open(dish.id);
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
    <text class="caption">说「跟做菜名」或选择：</text>
    <view class="list">
      <view class="row {{focus == index ? 'is-focus' : ''}}" ink:for="{{recipes}}" data-id="{{item.id}}" bindtap="onTapRow">
        <text class="row-name">{{item.name}}</text>
        <text class="row-meta">{{item.meta}}</text>
      </view>
    </view>
    <view class="listen" ink:if="{{listening}}">
      <view class="listen-meter">
        <view class="listen-dot"></view>
        <view class="listen-dot"></view>
        <view class="listen-dot"></view>
      </view>
      <text class="caption">在听 · 说菜名</text>
    </view>
    <text class="caption examples" ink:if="{{!listening}}">{{examples}}</text>
  </view>
</page>

<style>
.page { background-color: #000000; padding: 12px 16px; }
.header { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; }
.brand { font-size: 11px; font-weight: 500; letter-spacing: 0.08em; color: rgba(64, 255, 94, 0.48); }
.meta { font-size: 10px; letter-spacing: 0.05em; color: rgba(64, 255, 94, 0.48); }
.divider { height: 1px; background-color: rgba(64, 255, 94, 0.24); margin: 8px 0 12px; }
.caption { font-size: 12px; color: rgba(64, 255, 94, 0.48); }
.examples { margin-top: 10px; }
.list { margin-top: 8px; }
.row { padding: 8px 6px; border: 1px solid rgba(64, 255, 94, 0.24); margin-bottom: 6px; }
.row.is-focus { border-color: #40FF5E; background-color: rgba(64, 255, 94, 0.12); }
.row-name { font-size: 16px; font-weight: 500; color: rgba(64, 255, 94, 0.72); }
.row.is-focus .row-name { color: #40FF5E; }
.row-meta { font-size: 12px; color: rgba(64, 255, 94, 0.48); margin-left: 8px; }
.listen { display: flex; flex-direction: row; align-items: center; gap: 10px; margin-top: 10px; }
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

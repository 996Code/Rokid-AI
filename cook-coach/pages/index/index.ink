<script def>
{
  "navigationBarTitleText": "跟做教练",
  "description": "跟做教练主页：说菜名或按键选择一道菜，眼镜逐步引导、自动计时，全程免手跟做到出锅。"
}
</script>

<script setup>
import { builtinRecipes, formatStep } from '../../lib/recipes.js';
import { COMMAND_EXAMPLES } from '../../lib/commands.js';

// 主页 v0：内置菜谱列表。跟做流程（选菜进入 cook 页 → 状态机接管）见 AGENTS.md 开发计划。
export default {
  data: {
    recipes: builtinRecipes().map((r) => ({
      id: r.id,
      name: r.name,
      meta: `${r.minutes} 分钟 · ${r.steps.length} 步 · ${r.ingredients.length} 种食材`,
      focus: 0,
    })),
    examples: COMMAND_EXAMPLES.join(' · '),
    focus: -1,
    count: 0,
  },

  onKeyUp(event) {
    const code = event && event.code;
    const n = this.data.recipes.length;
    if (code === 'ArrowDown' || code === 'ArrowUp') {
      const cur = this.data.focus < 0 ? 0 : this.data.focus;
      const next = code === 'ArrowDown' ? (cur + 1) % n : (cur - 1 + n) % n;
      this.setData({ focus: next });
      event.preventDefault();
      return;
    }
    if (code === 'Enter' || code === 'GlobalHook') {
      const target = this.data.focus >= 0 ? this.data.recipes[this.data.focus] : this.data.recipes[0];
      wx.navigateTo({ url: `/pages/cook/index?id=${target.id}` });
      event.preventDefault();
    }
  },

  onTapRow(event) {
    const id = event && event.currentTarget && event.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: `/pages/cook/index?id=${id}` });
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
    <text class="caption examples">{{examples}}</text>
  </view>
</page>

<style>
.page { background-color: #000000; padding: 12px 14px; }
.header { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; }
.brand { font-size: 14px; color: #5B8F6E; }
.meta { font-size: 12px; color: #5B8F6E; }
.divider { height: 1px; background-color: #2E5A3C; margin: 8px 0; }
.caption { font-size: 12px; color: #5B8F6E; }
.examples { margin-top: 10px; }
.list { margin-top: 8px; }
.row { padding: 8px 6px; border: 1px solid #2E5A3C; margin-bottom: 6px; }
.row.is-focus { border-color: #40FF5E; }
.row-name { font-size: 16px; color: #40FF5E; }
.row.is-focus .row-name { font-weight: bold; }
.row-meta { font-size: 12px; color: #5B8F6E; margin-left: 8px; }
</style>

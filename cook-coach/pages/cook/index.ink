<script def>
{
  "navigationBarTitleText": "跟做中",
  "description": "跟做教练跟做页：逐步显示步骤与计时、语音朗读提醒；点头下一步、摇头上一步。跟做引擎见 AGENTS.md。"
}
</script>

<script setup>
import { builtinRecipes, formatStep } from '../../lib/recipes.js';

// 跟做页 v0：静态展示选中菜谱的步骤清单（供预览验证排版与路由）。
// TODO(跟做引擎)：把这里的整页渲染换成 lib/controller.js 输出的 setData 补丁——
// 当前步骤大字 + 倒计时 + 到点语音提醒 + 免手指令（下一步/暂停/定时/问一句）。
// 交接文档 AGENTS.md「开发计划 · 第 1 周」有完整的状态机设计要求。
export default {
  data: {
    name: '',
    steps: [],
    total: 0,
  },

  onLoad(query) {
    const recipe = builtinRecipes().find((r) => r.id === (query && query.id)) || builtinRecipes()[0];
    this.setData({
      name: recipe.name,
      steps: recipe.steps.map((s, i) => ({ text: formatStep(s, i, recipe.steps.length), tip: s.tip || '' })),
      total: recipe.steps.length,
    });
  },
};
</script>

<page>
  <view class="page">
    <view class="header">
      <text class="brand">{{name}}</text>
      <text class="meta">共 {{total}} 步</text>
    </view>
    <view class="divider"></view>
    <view class="list">
      <view class="row" ink:for="{{steps}}">
        <text class="step">{{item.text}}</text>
        <text class="tip" ink:if="{{item.tip}}">{{item.tip}}</text>
      </view>
    </view>
    <text class="hint">跟做引擎开发中：本页当前为步骤总览</text>
  </view>
</page>

<style>
.page { background-color: #000000; padding: 12px 14px; }
.header { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; }
.brand { font-size: 14px; color: #5B8F6E; }
.meta { font-size: 12px; color: #5B8F6E; }
.divider { height: 1px; background-color: #2E5A3C; margin: 8px 0; }
.row { margin-bottom: 8px; }
.step { font-size: 14px; color: #EAF7EE; }
.tip { font-size: 12px; color: #5B8F6E; }
.hint { margin-top: 12px; font-size: 12px; color: #5B8F6E; }
</style>

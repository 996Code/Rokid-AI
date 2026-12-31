<script def>
{
  "navigationBarTitleText": "菜谱详情",
  "description": "跟做教练菜谱详情页：食材清单与全部步骤，可从头浏览。"
}
</script>

<script setup>
import { builtinRecipes } from '../../lib/recipes.js';

export default {
  data: {
    name: '',
    minutes: 0,
    ingredients: [],
    steps: [],
  },

  onLoad(query) {
    const recipe = builtinRecipes().find((r) => r.id === (query && query.id)) || builtinRecipes()[0];
    this.setData({
      name: recipe.name,
      minutes: recipe.minutes,
      ingredients: recipe.ingredients.map((i) => `${i.name} ${i.amount}`),
      steps: recipe.steps.map((s) => s.action),
    });
  },

  onKeyUp(event) {
    if (event && (event.code === 'Backspace' || event.code === 'GlobalHook')) {
      wx.navigateBack({ delta: 1 });
      event.preventDefault();
    }
  },
};
</script>

<page>
  <view class="page">
    <view class="header">
      <text class="brand">{{name}}</text>
      <text class="meta">约 {{minutes}} 分钟</text>
    </view>
    <view class="divider"></view>
    <text class="section">食材</text>
    <text class="ingredient" ink:for="{{ingredients}}">{{item}}</text>
    <text class="section">步骤</text>
    <text class="step" ink:for="{{steps}}">· {{item}}</text>
  </view>
</page>

<style>
.page { background-color: #000000; padding: 12px 14px; }
.header { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; }
.brand { font-size: 14px; color: #5B8F6E; }
.meta { font-size: 12px; color: #5B8F6E; }
.divider { height: 1px; background-color: #2E5A3C; margin: 8px 0; }
.section { display: block; font-size: 12px; color: #5B8F6E; margin: 8px 0 4px; }
.ingredient { display: block; font-size: 14px; color: #EAF7EE; }
.step { display: block; font-size: 14px; color: #EAF7EE; margin-bottom: 4px; }
</style>

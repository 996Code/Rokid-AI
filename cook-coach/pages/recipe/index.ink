<script def>
{
  "navigationBarTitleText": "菜谱详情",
  "description": "跟做教练菜谱详情页：食材清单与全部步骤，可从头浏览；自创菜谱可以在这里用语音删除。"
}
</script>

<script setup>
import { allRecipes, removeCustomRecipe } from '../../lib/library.js';
import { homeDeps, createTalker } from '../../lib/platform.js';
import { matchCommand } from '../../lib/commands.js';
import { speakMinutes, withTimeout } from '../../lib/util.js';
import { setTimer } from '../../lib/timers.js';
import { CONFIG, fill } from '../../data/config.js';

// 菜谱详情：只读页。内置 + 自创都在这里看；自创的说「删除」再说「确认删除」才删（两次确认，防误删）。
export default {
  data: {
    name: '',
    minutes: '',
    custom: false,
    plain: false,
    ingredients: [],
    steps: [],
    subtitle: '',
  },

  recipe: null,
  talker: null,
  deps: null,
  deleteArmedAt: 0,

  onLoad(query) {
    this.deps = homeDeps();
    this.talker = createTalker({ onSentenceStart: (sentence) => this.setData({ subtitle: sentence }) });
    const list = allRecipes();
    const recipe = list.find((r) => r.id === (query && query.id)) || list[0];
    this.recipe = recipe;
    if (!recipe) return;
    this.setData({
      name: recipe.name,
      minutes: recipe.plain ? '口述 · 不计时' : `约 ${speakMinutes(recipe.minutes)}`,
      custom: recipe.custom === true,
      plain: recipe.plain === true,
      ingredients: recipe.ingredients.map((i) => `${i.name}${i.amount ? ` ${i.amount}` : ''}`),
      steps: recipe.steps.map((s, i) => `第 ${i + 1} 步 · ${s.action}${s.heat ? `（${s.heat}）` : ''}`),
    });
  },

  onUnload() {
    if (this.talker) this.talker.stop();
  },

  onKeyUp(event) {
    const code = event && event.code;
    if (code === 'Backspace') {
      wx.navigateBack({ delta: 1 });
      event.preventDefault();
    }
  },

  // 只有自创菜谱响应语音：删除 → 复述确认 → 删除 → 返回
  async onVoiceWakeup(event) {
    const recipe = this.recipe;
    if (!recipe || !this.deps.asrAvailable()) return;
    event.preventDefault();
    let text = null;
    try {
      text = await withTimeout(this.deps.listen({}), CONFIG.voice.listenTimeoutMs + CONFIG.voice.listenGuardMs, () => new Error('listen timeout'));
    } catch (error) {
      console.warn('[recipe] listen failed', error);
      return;
    }
    const command = matchCommand(text);
    if (command.id === 'delete') {
      if (!recipe.custom) {
        this.talker.say(CONFIG.copy.homeNotCustom);
        return;
      }
      this.deleteArmedAt = Date.now();
      this.talker.say(CONFIG.copy.homeDeleteAsk);
    } else if (command.id === 'confirmDelete') {
      if (!recipe.custom) {
        this.talker.say(CONFIG.copy.homeNotCustom);
        return;
      }
      // 「确认删除」必须紧跟在一次「删除」之后（30 秒内），单独说一句不算
      if (Date.now() - this.deleteArmedAt > 30000) {
        this.talker.say(CONFIG.copy.homeDeleteAsk);
        return;
      }
      if (removeCustomRecipe(recipe.id, this.deps.storage)) {
        this.talker.say(fill(CONFIG.copy.homeDeleted, { name: recipe.name }));
        setTimer(() => wx.navigateBack({ delta: 1 }), 1200); // 等这句念完再返回
      }
    }
  },
};
</script>

<page>
  <view class="page">
    <view class="header">
      <text class="brand">{{name}}</text>
      <text class="meta">{{minutes}}</text>
    </view>
    <view class="divider"></view>
    <text class="section">食材</text>
    <text class="ingredient" ink:for="{{ingredients}}">{{item}}</text>
    <text class="section">步骤</text>
    <text class="step" ink:for="{{steps}}">{{item}}</text>
    <text class="hint" ink:if="{{custom}}">自创菜谱 · 说「删除」可删掉</text>
    <text class="hint" ink:if="{{subtitle}}">{{subtitle}}</text>
  </view>
</page>

<style>
.page { background-color: #000000; padding: 12px 14px; height: 100vh; box-sizing: border-box; }
.header { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; }
.brand { font-size: 14px; color: #5B8F6E; }
.meta { font-size: 12px; color: #5B8F6E; }
.divider { height: 1px; background-color: #2E5A3C; margin: 8px 0; }
.section { display: block; font-size: 12px; color: #5B8F6E; margin: 8px 0 4px; }
.ingredient { display: block; font-size: 14px; color: #EAF7EE; }
.step { display: block; font-size: 14px; color: #EAF7EE; margin-bottom: 4px; }
.hint { display: block; font-size: 11px; color: #5B8F6E; margin-top: 10px; }
</style>

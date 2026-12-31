<script def>
{
  "navigationBarTitleText": "跟做中",
  "description": "跟做教练跟做页：逐步显示步骤与倒计时、语音朗读与提醒，到点自动进入下一步；点头下一步、摇头上一步，说「乐奇」可暂停、继续、定时、切菜或提问，说「看一眼」拍一张锅里的照片判断熟没熟，全程免手做到出锅。"
}
</script>

<script setup>
import { createController, initialView } from '../../lib/controller.js';
import { platformDeps } from '../../lib/platform.js';

// 页面只做三件事：开启世界感知（头部手势依赖 Page 级能力）、渲染控制器输出的 setData 补丁、转发事件。
// 所有流程逻辑在 lib/controller.js，可在 Node 中用假实现跑通（test/controller.test.mjs）。
export default {
  data: initialView(),

  controller: null,

  onLoad(query) {
    try {
      this.enableWorldAwareness();
    } catch (error) {
      console.warn('[cc] world awareness unavailable', error);
    }
    this.controller = createController({
      ...platformDeps(),
      setData: (patch) => this.setData(patch),
    });
    this.controller.load(query && query.id);
  },

  onShow() {
    if (this.controller) this.controller.show();
  },

  onHide() {
    if (this.controller) this.controller.hide();
  },

  onUnload() {
    if (this.controller) this.controller.unload();
  },

  // 平台事件原样记一条日志：模拟器 / 真机上看实际键码与手势（镜腿操作到底派发哪些事件，文档没写全）
  onHeadGesture(event) {
    console.log('[cc] gesture', event && event.gesture, event && event.confidence);
    if (this.controller) this.controller.headGesture(event);
  },

  onKeyUp(event) {
    console.log('[cc] keyUp', event && event.code);
    if (this.controller && this.controller.keyUp(event)) event.preventDefault();
  },

  onKeyDown(event) {
    console.log('[cc] onKeyDown', event && event.code);
  },

  // 语音唤醒（「乐奇」）：接管默认动作，先听一句指令再分发
  onVoiceWakeup(event) {
    console.log('[cc] wakeup', event && event.keyword);
    if (this.controller && this.controller.voiceWakeup()) event.preventDefault();
  },
};
</script>

<page>
  <view class="page">
    <view class="header">
      <text class="brand">{{recipeName}}</text>
      <text class="meta">{{stepNo}} · {{phase == 'paused' ? '已暂停' : (phase == 'finished' ? '出锅' : '跟做中')}}</text>
    </view>

    <view class="divider"></view>
    <text class="memo" ink:if="{{memo}}">上次备注：{{memo}}</text>

    <view class="body">
      <view class="step" ink:if="{{phase == 'cooking' || phase == 'paused'}}">
        <view class="step-head">
          <text class="label">第 {{stepIndex + 1}} 步</text>
          <text class="chip" ink:if="{{heat}}">{{heat}}</text>
          <text class="chip chip-paused" ink:if="{{phase == 'paused'}}">‖ 已暂停</text>
          <text class="chip chip-paused" ink:if="{{creating}}">整理菜谱中</text>
          <text class="chip chip-paused" ink:if="{{looking}}">看一眼中</text>
        </view>
        <text class="display">{{stepText}}</text>
        <text class="body-sm tip" ink:if="{{tip}}">{{tip}}</text>
      </view>

      <view class="clocks" ink:if="{{timers.length > 0 || others.length > 0 || free}}">
        <view class="clock {{phase == 'paused' ? 'is-paused' : ''}}" ink:for="{{timers}}">
          <text class="clock-title">{{item.title}}</text>
          <text class="clock-value">{{item.done ? '到点' : item.remain}}</text>
        </view>
        <view class="clock clock-other" ink:for="{{others}}">
          <text class="clock-title">第 {{item.stepNo}} 步 · {{item.title}}</text>
          <text class="clock-value">{{item.remain}}</text>
        </view>
        <view class="clock {{phase == 'paused' ? 'is-paused' : ''}}" ink:if="{{free}}">
          <text class="clock-title">{{free.title}}</text>
          <text class="clock-value">{{free.remain}}</text>
        </view>
      </view>

      <view class="subtitle-wrap" ink:if="{{sentence}}">
        <timed-text class="subtitle" text="{{sentence}}" active-start="{{cueStart}}" active-length="{{cueLen}}"></timed-text>
      </view>

      <view class="done" ink:if="{{phase == 'finished'}}">
        <text class="display">✓ 出锅啦</text>
        <text class="body-sm">装盘开吃 · 本周第 {{weekCount}} 次下厨</text>
        <text class="body-sm" ink:if="{{score}}">记下了：{{score}} 分</text>
      </view>
    </view>

    <view class="footer">
      <view class="listen" ink:if="{{listening}}">
        <view class="listen-meter">
          <view class="listen-dot"></view>
          <view class="listen-dot"></view>
          <view class="listen-dot"></view>
        </view>
        <text class="label">在听 · 说指令或菜名</text>
      </view>
      <text class="caption" ink:if="{{!listening}}">{{hint}}</text>
    </view>
  </view>
</page>

<style>
.page {
  --c-primary: #40ff5e;
  --c-72: rgba(64, 255, 94, 0.72);
  --c-48: rgba(64, 255, 94, 0.48);
  --c-24: rgba(64, 255, 94, 0.24);
  --c-12: rgba(64, 255, 94, 0.12);
  --c-06: rgba(64, 255, 94, 0.06);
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
  margin: 8px 0 8px;
}

/* 复做记忆：上次做完留的调整，整轮跟做都看得到 */
.memo {
  font-size: 11px;
  line-height: 1.4;
  color: var(--c-48);
  margin-bottom: 4px;
}

.body {
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 0;
}

.step {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.step-head {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 6px;
}

.label {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
  color: var(--c-72);
}

/* 状态靠文字 + 边框样式表达，不靠颜色 */
.chip {
  min-height: 22px;
  padding: 1px 8px;
  border: 1px solid var(--c-24);
  border-radius: 4px;
  font-size: 10px;
  letter-spacing: 0.05em;
  line-height: 18px;
  color: var(--c-72);
}

.chip-paused {
  border: 1px dashed var(--c-72);
  background-color: var(--c-12);
  color: var(--c-primary);
}

.display {
  font-size: 22px;
  font-weight: 500;
  line-height: 1.15;
  letter-spacing: 0.01em;
  color: var(--c-primary);
}

.tip {
  font-size: 12px;
  line-height: 1.4;
  letter-spacing: 0.01em;
  color: var(--c-72);
}

/* 计时器：当前步骤 / 其他步骤仍在跑的 / 自由定时，一行一个 */
.clocks {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 10px;
}

.clock {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
  min-height: 26px;
  padding: 2px 10px;
  border: 1px solid var(--c-24);
  border-radius: 4px;
  background-color: var(--c-06);
}

.clock.is-paused {
  border: 1px dashed var(--c-72);
}

.clock-other {
  border: 1px solid var(--c-24);
  background-color: transparent;
}

.clock-title {
  font-size: 12px;
  line-height: 1.4;
  color: var(--c-72);
}

.clock-value {
  font-family: monospace;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.03em;
  color: var(--c-primary);
}

.subtitle-wrap {
  display: flex;
  justify-content: center;
  margin-top: 10px;
}

.subtitle {
  font-size: 14px;
  line-height: 1.45;
  text-align: center;
  max-width: 416px;
}

.done {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.done .body-sm {
  text-align: center;
}

.body-sm {
  font-size: 12px;
  line-height: 1.4;
  letter-spacing: 0.01em;
  color: var(--c-72);
}

.footer {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-top: 8px;
}

.caption {
  font-size: 10px;
  line-height: 1.35;
  letter-spacing: 0.05em;
  color: var(--c-48);
  text-align: center;
}

.listen {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 10px;
}

.listen-meter {
  display: flex;
  flex-direction: row;
  gap: 6px;
  align-items: center;
}

.listen-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background-color: var(--c-primary);
  opacity: 0.3;
  animation: cc-pulse 1200ms ease-in-out infinite;
}

.listen-dot:nth-child(2) {
  animation-delay: 200ms;
}

.listen-dot:nth-child(3) {
  animation-delay: 400ms;
}

@keyframes cc-pulse {
  0% { opacity: 0.3; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.4); }
  100% { opacity: 0.3; transform: scale(1); }
}
</style>

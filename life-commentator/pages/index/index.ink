<script def>
{
  "navigationBarTitleText": "生活解说员",
  "description": "生活解说员主页：看向街上一件正在发生的事，说「乐奇」或按确认键，智能体拍照并把眼前的一切解说成足球赛事、动物世界、美食纪录片或新闻联播；点头收藏名场面，说「继续直播」可以连续解说。"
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

  onLoad() {
    try {
      this.enableWorldAwareness();
    } catch (error) {
      console.warn('[lc] world awareness unavailable', error);
    }
    this.controller = createController({
      ...platformDeps(),
      setData: (patch) => this.setData(patch),
    });
    this.controller.load();
  },

  onShow() {
    if (this.controller) this.controller.show();
  },

  onHide() {
    if (this.controller) this.controller.hide();
  },

  onUnload() {
    if (this.controller) this.controller.hide();
  },

  onHeadGesture(event) {
    if (this.controller) this.controller.headGesture(event);
  },

  onKeyUp(event) {
    if (this.controller && this.controller.keyUp(event)) event.preventDefault();
  },

  // 语音唤醒（「乐奇」/「Hi Rokid」）：接管默认动作，先听一句指令再分发
  onVoiceWakeup(event) {
    if (this.controller && this.controller.voiceWakeup()) event.preventDefault();
  },

  onTapAction(event) {
    if (this.controller) this.controller.tapAction(event);
  },
};
</script>

<page>
  <view class="page">
    <view class="header">
      <text class="brand">生活解说员</text>
      <text class="meta">名场面 {{countTotal}}</text>
    </view>

    <view class="divider"></view>

    <view class="body">
      <view class="state" ink:if="{{phase == 'idle'}}">
        <text class="display">看向正在发生的事</text>
        <text class="body-text">说「乐奇」唤醒，再说指令；或按确认键</text>
        <text class="caption">风格：{{styleLabel}} · {{styleTag}}</text>
        <text class="caption">{{examples}}</text>
      </view>

      <view class="state" ink:if="{{phase == 'listening'}}">
        <view class="listen-meter">
          <view class="listen-dot"></view>
          <view class="listen-dot"></view>
          <view class="listen-dot"></view>
        </view>
        <text class="display">在听 · 请说指令</text>
        <text class="caption">{{examples}}</text>
        <text class="caption">没说指令会直接开始解说 · 返回键取消</text>
      </view>

      <view class="state" ink:if="{{phase == 'capturing' || phase == 'identifying'}}">
        <text class="display">{{live && phase == 'capturing' ? '直播中 · 第 ' + (round + 1) + ' 回合' : (phase == 'capturing' ? '正在取景' : '观察中')}}</text>
        <view class="scan">
          <view class="scan-bar"></view>
        </view>
        <text class="caption">{{live ? '返回键结束直播 · 已录 ' + round + ' 回合' : '通常 1–3 秒 · 按返回键取消'}}</text>
      </view>

      <view class="subject" ink:if="{{title}}">
        <text class="label">{{styleTag}}</text>
        <text class="display">{{title}}</text>
        <text class="caption" ink:if="{{sceneText}}">{{sceneText}}</text>
      </view>

      <view class="subtitle-wrap" ink:if="{{phase == 'narrating' || phase == 'saved'}}">
        <timed-text class="subtitle" text="{{sentence}}" active-start="{{cueStart}}" active-length="{{cueLen}}"></timed-text>
      </view>

      <view class="status" ink:if="{{phase == 'narrating' && live}}">
        <text class="label">● 直播 · 第 {{round}} 回合 / {{maxRounds}}</text>
      </view>

      <view class="status" ink:if="{{phase == 'saved'}}">
        <text class="label">{{savedToHighlights ? '✓ 已存入名场面' : '解说完毕'}}</text>
        <text class="caption">{{hint}}</text>
      </view>

      <view class="error" ink:if="{{phase == 'error'}}">
        <text class="label">⚠ 无法解说</text>
        <text class="body-sm">{{errorText}}</text>
        <text class="caption error-code" ink:if="{{errorCode}}">{{errorCode}}</text>
      </view>
    </view>

    <view class="footer">
      <view class="actions" ink:if="{{actionCount > 0}}">
        <button class="action {{focus == 0 ? 'is-focus' : ''}}" data-id="{{actions[0].id}}" bindtap="onTapAction">{{actions[0].label}}</button>
        <button class="action {{focus == 1 ? 'is-focus' : ''}}" ink:if="{{actionCount > 1}}" data-id="{{actions[1].id}}" bindtap="onTapAction">{{actions[1].label}}</button>
        <button class="action {{focus == 2 ? 'is-focus' : ''}}" ink:if="{{actionCount > 2}}" data-id="{{actions[2].id}}" bindtap="onTapAction">{{actions[2].label}}</button>
      </view>
      <text class="caption" ink:if="{{busy}}">{{live ? '返回键结束直播' : '返回键取消 · 上下键切换 · 确认键选择'}}</text>
      <text class="caption" ink:if="{{!busy && actionCount > 0}}">确认键选择 · 上下键切换</text>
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
  margin: 8px 0 12px;
}

.body {
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 0;
}

.state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.display {
  font-size: 22px;
  font-weight: 500;
  line-height: 1.15;
  letter-spacing: 0.01em;
  color: var(--c-primary);
  text-align: center;
}

.body-text {
  font-size: 14px;
  line-height: 1.45;
  color: var(--c-72);
  text-align: center;
}

.body-sm {
  font-size: 12px;
  line-height: 1.4;
  letter-spacing: 0.01em;
  color: var(--c-72);
  text-align: center;
}

.caption {
  font-size: 10px;
  line-height: 1.35;
  letter-spacing: 0.05em;
  color: var(--c-48);
}

.label {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
  color: var(--c-72);
}

.scan {
  position: relative;
  width: 160px;
  height: 1px;
  background-color: var(--c-24);
  overflow: hidden;
}

.scan-bar {
  position: absolute;
  top: 0px;
  left: 0px;
  width: 24px;
  height: 1px;
  background-color: var(--c-primary);
  animation: lc-scan 1200ms linear infinite;
}

@keyframes lc-scan {
  from { transform: translateX(0); }
  to { transform: translateX(136px); }
}

.listen-meter {
  display: flex;
  flex-direction: row;
  gap: 10px;
  align-items: center;
  justify-content: center;
}

.listen-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background-color: var(--c-primary);
  opacity: 0.3;
  animation: lc-pulse 1200ms ease-in-out infinite;
}

.listen-dot:nth-child(2) {
  animation-delay: 200ms;
}

.listen-dot:nth-child(3) {
  animation-delay: 400ms;
}

@keyframes lc-pulse {
  0% { opacity: 0.3; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.4); }
  100% { opacity: 0.3; transform: scale(1); }
}

.subject {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  margin-bottom: 12px;
}

.subtitle-wrap {
  display: flex;
  justify-content: center;
}

.subtitle {
  font-size: 14px;
  line-height: 1.45;
  text-align: center;
  max-width: 416px;
}

.status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  margin-top: 12px;
}

.status .caption {
  text-align: center;
}

.error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  margin-top: 12px;
  padding: 8px 12px;
  border: 1px dashed var(--c-72);
  border-radius: 4px;
  background-color: rgba(64, 255, 94, 0.06);
  max-width: 416px;
}

.error-code {
  font-family: monospace;
}

.footer {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-top: 8px;
}

.actions {
  display: flex;
  flex-direction: row;
  gap: 8px;
  justify-content: center;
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

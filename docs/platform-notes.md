# AIUI 平台要点与深坑（2026-12-30 实测，Ink 运行时 0.22.1）

> 完整 API 参考：`life-commentator/.agents/skills/aiui-dev/references/`（SKILL.md 是索引）。本文件只记「文档没写、但会咬人」的部分。

## 坑 1（最严重）：`globalThis` 不是标准全局对象

Ink 页面/模块里 `globalThis` 是运行时逐步挂载属性的沙箱对象：

- `globalThis.setTimeout / clearTimeout / console / JSON / Promise / fetch` **始终是 undefined**
- `globalThis.navigator / localStorage` 在一次冷启动里是 undefined，热重载后变 object（不可依赖）
- 裸标识符 `navigator`、`localStorage`、`setTimeout`、`SpeechSynthesisUtterance` 等始终可用

所以：**任何 `globalThis.xxx` 写法在真机/预览上都可能拿到 undefined，而 Node 测试全绿**（Node 里 globalThis 是真全局）。已封装：

- `lib/timers.js`：`setTimer / clearTimer / sleep`（从裸名解析）
- `lib/env.js`：`getNavigator() / getStorage() / getSpeechSynthesis() / constructorOf('名字') / encodeBase64() / imageBlobEncoder()`（裸名优先，回退 window/globalThis；`getStorage()` 无存储时返回 null）

提交前检查：`grep -rn "globalThis\." lib pages widgets workers` 只允许命中 env.js / timers.js。
官方 `references/apis/window.md` 声称 window/self/globalThis/global 是同一对象——以它的**代码示例**（裸标识符）为准，别信那句话。

## 坑 2：预览沙箱的能力边界

`npx aix preview . --dev`（与 AIUI Studio 在线预览同一 Ink 运行时）：

- **有**：页面渲染、按键模拟（Enter/Backspace/ArrowUp/Down）、路由、定时器、`localStorage`（裸名）、错误态
- **无/假**：`ImageCapture`/`MediaRecorder` 构造器缺失（相机路径可走到 `getUserMedia` 但永不 resolve → 10s 超时）、`LanguageModel`、`speechSynthesis`、`SpeechRecognition*`、`enableWorldAwareness`
- 后台标签页定时器被节流——直播/倒计时类测试别按真实墙钟断言

结论：渲染/状态/导航/计时逻辑在预览验证；媒体与模型的真实效果用 Node 假实现测交互，最终以真机为准。

## 坑 3：`SpeechSynthesisTask` 事件绑定

文档只列了 `onerror/onabort` 属性，没提 `addEventListener`——**两种都绑**（`lib/tts.js` 的 `onEvent` 已处理）。TTS 逐词字幕：`synthesize(utterance, { subtitles: 'word' })` → `SpeechAudioPlayer(task, { trackMode })` → `textTrack` 的 cuechange 事件 → `cue.charIndex/charLength` 驱动 `<timed-text>` 高亮。

## 坑 4：ASR 两条路径

- `SpeechRecognitionSession`（热词 `phrases` + boost，需 `getCapabilities().phrases` 支持；自己 `getUserMedia` + `MediaRecorder(250ms timeslice)` 喂 `session.audio.getWriter()`，写入要串行化）
- `SpeechRecognition`（平台开麦，无热词）作为回退
- 两条都要在安静假设下实测识别率再择优；失败要有 `sessionPathBroken` 类的一次运行内熔断（参考 `lib/asr.js`）

## 坑 5：打包与权限

- `.aixignore` 必须配（`aix check` 会扫 node_modules）；`aix pack` 把不在排除表里的全塞进去——AGENTS.md/docs/test 都要排除
- **改完代码重新 pack**（曾有旧包缺新模块的事故）
- `app.json.permissions` 与实际调用必须一致（商店审核核查）； cook-coach 需要 `RECORD_AUDIO` + `CAMERA`（视觉辅助，2027-01-01 起）
- `aix check` 0 诊断是「完成」的定义之一

## 坑 6：`LanguageModel`（大模型入口）

API 按 2026-12-31 的官方文档（https://open.rokid.com/aiui/api/ai/language-model ，v0.22.1）写；**真机上一次都没跑过**，模拟器 / 预览沙箱里 `LanguageModel` 不存在（`modelAvailable()` 直接 false，走降级）。

- `import { LanguageModel } from 'language-model'`（也可当全局用）；`LanguageModel.availability()` → `'available' | 'unavailable'`；`LanguageModel.create({ initialPrompts: [{ role: 'system', content }], tools? })` → 会话；`session.prompt(string | messages)` → `Promise<string>`（整段返回；要流式用 `promptStreaming`）；用完 `session.destroy()`
- `initialPrompts` 只能在 `create` 时给，之后不能改；system / assistant 消息的 content 只能是字符串。**同一会话同一时间只能有一个活动请求**——`cook-coach/lib/llm.js` 的做法是每次调用开一个会话、`finally` 里销毁（`withSession`），天然不会并发
- 默认模型 Qwen3.6-plus（多模态，上下文 1M / 输出 64K）；`create({ model })` 可换，但 DeepSeek-V4-Pro 是纯文本模型。图像只在 `role: 'user'` 的结构化消息里（`content: [{ type: 'text' }, { type: 'image_url', image_url: { url } }]`）——**跟做教练不用图像**（策划案 4.3，且相机权限是红线）
- 文档没写提示词长度 / 频率限制 / 超时，**超时必须自己加**（`withTimeout` 包住 `prompt`）；空文本 / 空数组 / 空图片 URL 会直接失败。文档没有错误类，捕获后按「不可用」或「请求失败」自行映射（`LlmError(code)`）
- 模型输出进库前要过 schema（`library.normalizeGenerated` + `validateRecipe`）：输出不是 JSON、字段越界、步骤不足都是正常现象，提示词里给示例 + 失败带反馈重试一次（`authoring.composeRecipe`），再不行就降级

## 坑 7：相机（`getUserMedia` → `ImageCapture.takePhoto`）

按 skill `references/apis/media.md`（v0.22.1）与生活解说员的 `lib/capture.js` 写；cook-coach 的 `lib/capture.js` 从那里移植。**真机一项没跑过**；本地预览沙箱里 `getUserMedia` 永不 resolve → 10s 后 `CAMERA_TIMEOUT` 走降级。

- `app.json.permissions` 必须声明 `CAMERA`，且**从用户交互（语音唤醒 / 按键 / 点击）中调用** `getUserMedia`；声明不等于授权，拒绝与无硬件都要在调用处处理（`mapCameraError`）
- `new ImageCapture(videoTrack)` → `takePhoto({ mode, quality, enableSystemPreview })` 返回编码好的 `Blob`；`grabFrame()` 返回 `ImageBitmap`。`mode`：`default` 通用（默认编码 3024×4032）/ `wide` 近距广角（2016×2688，文档说是扫码用）/ `telephoto` 远处文字（2016×1512）。Blob 不带宽高，要 `createImageBitmap()` 解码才知道；用完 `close()`
- 送模型前缩放：`createImageBitmap(blob, { resizeWidth | resizeHeight, resizeQuality })` → `createImageBlob(bitmap, { type: 'image/jpeg', quality })`（`lib/env.js` 的 `imageBitmapDecoder()` / `imageBlobEncoder()`）。两个 API 在眼镜上有没有**未验**——没有就退到原图（几 MB 的 base64，要测模型能不能收）
- 约束逐级降级：`{ facingMode: { ideal: 'environment' }, width, height }` → `{ facingMode: 'environment' }` → `true`，只在 `TypeError` / `OverconstrainedError` 时降；`NotAllowedError` 直接报 `CAMERA_DENIED`。眼镜只有朝外的摄像头，`facingMode` 可能根本不被接受
- **视频轨必须在 `finally` 里 stop**，相机才释放；`getUserMedia` 超时后迟到的流也要立刻 stop（`withTimeout(..., onLate)`），不然相机一直被占着、下次 `CAMERA_BUSY`
- 图像进模型：`role: 'user'` 的结构化消息 `content: [{ type: 'text' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,…' } }]`（`lib/llm.js` `imageMessage`）；system 消息只能放字符串
- 测试里用 `Object.defineProperty(globalThis, 'navigator' | 'ImageCapture' | 'createImageBitmap' | 'createImageBlob', { value, configurable: true })` 注入假实现（Node 22 的 `navigator` 是全局 getter，直接赋值不行），`afterEach` 恢复——见 `cook-coach/test/capture.test.mjs`

## 测试基建（直接复用）

- `node --import ./test/register.mjs --test --test-timeout=15000 test/*.test.mjs`（register.mjs 把 AIUI 内置模块 `'language-model'` 映射到 `test/stubs/`）
- 控制器 + 依赖注入：平台能力全部走 `deps` 参数（`lib/platform.js` 生产装配），Node 里用假实现跑全流程；定时器注入假时钟，避免真实 sleep 的 flaky
- 计时类断言用可控时钟，不要 `await realSleep`

## 在线/真机

- AIUI Studio（https://aiui.rokid.com，作者账号登录；2026-12-31 实测 v1.4.0）：顶部页签 `AIUI CODING / 代码 / 模拟调试 / 真机调试 / 提审`
  - **新建智能体**三入口：对话创建（AI Coding 生成，不是导入我们的代码）/ **本地导入**（原生目录选择框 `showDirectoryPicker(mode:'readwrite')`，浏览器自动化驱动不了，只能人选）/ **GitHub 导入**（支持 `https://github.com/<owner>/<repo>/tree/<ref>/<path>` 子目录；**它是未登录抓取，私有仓库会报「仓库不存在」**；导入是只读快照，不回写 GitHub，更新 = 重新导入）
  - **工程接入方式**：`cd cook-coach && npm run publish:studio` → 把运行文件（app / lib / pages / widgets / data，不含 node_modules / 测试 / 文档 / skill）推成孤儿分支 `studio`，并校验每个相对 import 在导出树里都能解析到 → Studio 里 GitHub 导入 `https://github.com/996Code/Rokid-AI/tree/studio`
  - **`.aix` 直传**入口在「提审」页签的「AIX 打包」区（「打包并保存」= 打云端工程 /「直接上传AIX包」= 传本地 `npm run pack` 产物）
  - **GitHub 导入受 Studio 服务端 IP 的未登录 API 配额限制**（报错「GitHub 限流或鉴权失败：API rate limit exceeded」），所有 Studio 用户共享，重新导入会间歇性失败，等它重置再试；所以日常迭代仍以本地 `npm run preview` 为主，Studio 只做上线前的官方环境复核
  - **模拟调试**（2026-12-31 实测）：模拟器 = 480×352 设备屏（canvas，DOM 读不到文字、截图有滞后）+ 右侧「语音输入 / 镜腿操作（单击 / 双击 / 向前滑动 / 向后滑动）/ 摄像头 / 位置」+ 底部日志面板（DOM 文字，可靠，看 `[cc]` 日志用这个，但刷新有十几秒延迟）。**镜腿单击 = `GlobalHook` + `Enter`，向前滑动 = `GlobalHook` + `ArrowDown`（每个动作都附带 GlobalHook，keydown / keyup 各一轮）——页面绝不能把 GlobalHook 当确认用，否则每个动作触发两次**（主页上被 navigateTo 同路径幂等掩盖，跟做页会跳两步）。TTS 报 `Host capability speech.synthesize is not configured`（预期，speaker 单句失败继续走，不崩）。**模拟器里两条 ASR 路径都没有后端**：会话路径 `getCapabilities()` 不返回（1.5s 超时）、回退的 `SpeechRecognition` 直接报 `network`——「语音识别 → 发送」注入的文字送不进 `listenOnce`，语音往返只能真机验证；模拟器能验的只有唤醒事件（`onVoiceWakeup`，`event.keyword === 'leqi'`）和保护逻辑（挂起 → 超时解除「在听」）。**没有头部手势模拟**，点头 / 摇头也只能真机验
  - 控件都在 **shadow DOM** 里：`document.querySelectorAll` 穿不透，要递归 `shadowRoot`；Playwright 定位器对菜单项常超时，用坐标点；`cua` 不支持右键
  - **真机调试页签**表单（填完才能「打包并保存」）：智能体图标（1:1）、智能体名称 ≤50、版本号、应用类别（生活 / 工作 / 娱乐 / 学习）、Agent ID、意图描述 ≤500（目标场景 / 使用前提 / 典型用户问题）、权限依赖：麦克风（「Rokid 账号信息」仅获取手机号时勾选）、麦克风用途 ≤300、AIX 打包（设置 / 打包并保存 / 直接上传AIX包）
  - **提审页签**表单（仅用于商店审核与展示）：功能介绍 ≤500、开场白 ≤500（Markdown）、**预览素材 3–5 个 JPG/PNG/MP4 且至少 1 图 + 1 视频**、小组件预览图、更新日志 ≤1000、提交审核；页内提示「提审前请先前往真机调试页面……进行 aix 打包」
  - 账户菜单里有**「样机申请」**真实入口（https://www.xmplus.cn/lite/10992112061662208 ）、开发者论坛、乐奇开放平台
  - 自动化注意：Playwright 定位器对 Studio 的下拉菜单项常点不到（超时），用截图取坐标点；`aix` CLI 没有 upload / publish 命令，进 Studio 只能走网页
  - **GitHub 导入的自动化路径（2026-12-31 实测）**：`新建智能体` 按钮坐标点开 → 菜单项「GitHub 导入远程仓库」坐标点 → 地址输入框坐标点一下聚焦、**先 `Ctrl+A` 再** `cua.type` 填 `https://github.com/996Code/Rokid-AI/tree/studio`（输入框会保留上次的值，点进去光标落在中间，直接打字会把新地址插进旧地址里）→ 「确认导入」坐标点。导入弹窗不是 `[role=dialog]`，结果文字要用 `body.innerText` 在「GitHub 子目录导入」之后截取读；**导入完成后这段文字仍停在「处理中...」不更新**，要看截图（成功时弹窗直接消失、模拟器自动启动智能体）；失败时标题不变、按钮从「确认导入」变成「返回修改 / 关闭」，限流报错形如「GitHub 限流或鉴权失败：API rate limit exceeded for <Studio 服务端 IP>」，几分钟后重试通常就能过。弹窗关掉后 DOM 里还残留着菜单项和标题（`innerText` 仍读得到），判断状态以截图为准；刷新页面后 Studio 落在「AIUI CODING」页签，要先点「模拟调试」再点 ↻「重新运行智能体」（旁边 ⬇ 是「下载截图」，点错会往下载目录存一张设备截图）
- 真机：Rokid AI App 推送，或 `npx aix install/launch-page/launch-widget`（走 ADB）；按键 = 上/下/确认/返回，「乐奇」语音唤醒，Page 内 `enableWorldAwareness()` → `onHeadGesture('nod'|'shake')`（置信度阈值 + 去抖）

## 文档工具链（对外材料）

- docx/pptx 一律脚本生成（`docs/make-proposal.mjs` / `make-deck.mjs`，脚本与产物仅本地、仓库公开版不含），docx 用 `docx` npm 包，pptx 用 `pptxgenjs`
- 生成后必须渲染目检：LibreOffice headless 转 PDF → `pdftoppm -png` 逐页看（本机：ZCode 预装工具 `~/.zcode/preinstalled-tools/production/bin/zcode-soffice` 经插件启动器调用，**不要直接调 soffice**——会弹错误框并留下垃圾配置）
- docx 目录：生成后跑 docx 插件的 `add_toc_placeholders.py --auto` + `postcheck.py`（需 zcode-python，`-I` 参数）
- 已修过的排版坑：封面色块行高 `exact` + 文档默认 1.3 倍行距 → 标题撑高裁掉副标题（改为显式单倍行距 + `atLeast`）；表格行高按字体回退计算

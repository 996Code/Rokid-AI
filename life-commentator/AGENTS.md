# 生活解说员 (Life Commentator)

Rokid AIUI 智能体 · Spatial Joy 2026 Rokid AI 赛道参赛作品（娱乐类）。街景讲解员的姊妹作品，工程结构、平台封装与开发约定保持一致，便于真机到手后一起验证。

把眼前的一切解说成名场面的 AI 眼镜娱乐智能体：确认键 / 语音 / 点头 → 第一视角拍照 + 多模态识别 → 按当前风格生成 20–40 秒解说（逐词字幕，音色随风格切换）→ 点头收藏「名场面」、摇头换风格、说「继续直播」进入多回合连续剧式直播。

六种风格：足球解说 / 动物世界 / 舌尖上的 / 走近科学 / 武侠小说 / 新闻联播，各有独立人设 prompt 与平台音色。

完整策划案：`docs/生活解说员-作品策划案.docx`（由 `docs/make-proposal.mjs` 生成：`node docs/make-proposal.mjs`，生成后需用 docx skill 的 `add_toc_placeholders.py --auto` 补目录占位再跑 `postcheck.py`）。**仓库已公开：策划案 / 介绍 PPT / `提审材料.md` 及其生成脚本只留本地、不入库**（`.git/info/exclude`）；下文提到这些路径的地方，新 clone 里都没有，需要时向作者要。

## 技术栈

- **运行时**：Rokid AIUI（.ink 单文件页面 + JS，类小程序的 WXML/WXSS 语法，`export default {}` 注册）
- **目标设备**：Rokid AI 眼镜（单绿色显示，480×352 参考画布，主色 `#40FF5E`）+ Rokid AI App
- **工具链**：Node ≥ 20，`@yodaos-pkg/aix-cli`（本地 devDependency），`docx`（策划案生成）
- **开发文档**：`aiui-dev` Skill（`.agents/skills/aiui-dev/`，锁定在 `skills-lock.json`），**写任何 AIUI 代码前必须先读其 `SKILL.md`**

## 常用命令

```bash
npm run verify    # aix check（必须 0 diagnostic）+ 单元/集成测试（node --test）
npm run preview   # 本地预览运行时（Ink 0.22.1），浏览器打开并带眼镜按键模拟
npm run pack      # 打包到 dist/life-commentator.aix
```

## 工程结构

```
life-commentator/
├── app.js / app.json           # 生命周期；路由 / Widget / permissions（CAMERA / GEOLOCATION / RECORD_AUDIO）
├── lib/
│   ├── controller.js           # 主页流程控制器（状态机；平台能力全部注入，有全流程集成测试）
│   ├── platform.js             # 生产依赖装配：把 AIUI 能力接到控制器（测试用假实现替换）
│   ├── styles.js               # 纯逻辑：六种风格（人设 prompt / 音色 / 标签）、场景识别与解说 prompt 拼装（有单元测试）
│   ├── commands.js             # 指令正则匹配 → { id, style, matched }，含 ASR 同音容错与热词表（有单元测试）
│   ├── highlights.js           # 纯逻辑：名场面存储（localStorage，最新在前，上限 200）（有单元测试）
│   ├── llm.js                  # LanguageModel：场景识别（严格 JSON）+ 流式解说 + 文案清洗（有单元测试）
│   ├── tts.js                  # 逐句合成队列 + 逐词字幕 cue 回调（与街景讲解员同源，有单元测试）
│   ├── capture.js              # 相机 → 缩放 → base64（含约束降级与超时）
│   ├── asr.js                  # 听一句指令：热词路径（SpeechRecognitionSession + MediaRecorder）→ 回退 SpeechRecognition
│   ├── geo.js                  # 带超时的单次定位，失败返回 NaN 坐标
│   ├── util.js                 # withTimeout 等通用工具
│   ├── timers.js               # setTimer / clearTimer / sleep（Ink 运行时里 globalThis.setTimeout 不是函数，禁止直接调用）
│   ├── env.js                  # 平台全局统一取法：裸标识符优先，回退 window / globalThis（禁止直接写 globalThis.xxx）
│   └── nav.js                  # wx 路由封装（主页 / 名场面列表 / 名场面详情）
├── pages/
│   ├── index/index.ink         # 主页：薄适配层（渲染 setData、转发事件），逻辑在 lib/controller.js
│   ├── highlights/index.ink    # 名场面列表（ink:for + 按键导航）
│   └── highlight/index.ink     # 名场面详情：再听一遍 / 删除（二次确认）
├── widgets/count/index.ink     # 桌面 1x1 Widget：名场面数量
├── test/                       # 67 个自动化测试：单元 + 全流程 mock 集成（register.mjs 把 'language-model' 映射到桩）
└── docs/                       # 策划案 / 提审材料 / PPT 及其生成脚本
```

## 已验证 / 未验证（2026-12-30）

**已验证**（静态检查 + 自动化测试 + 本地 Ink 运行时预览）：`aix check` 0 诊断；67 个测试全部通过——单元测试覆盖风格与 prompt 拼装 / 指令匹配 / 名场面存储 / 场景 JSON 解析与清洗 / 切句与字幕 cue / 相机管线 / 定位；全流程 mock 集成测试覆盖「解说 → 再来一段 → 换风格 → 更夸张 → 直播（含中断保留、退格结束）→ 点头收藏」与语音指令、手势、按键导航、取消与错误分支。预览中验证：主页各状态（空闲 / 听指令 / 取景识别 / 直播中 / 解说完毕 / 错误）、直播逐回合推进与退格结束、名场面列表与详情。

**未验证**（需要真机或平台服务，预览沙箱不提供）：相机实际拍照、`LanguageModel` 识别与流式生成的真实文案质量与耗时、六种音色在 `speechSynthesis` 上的实际效果与逐词 cue 时序、`SpeechRecognition` 与热词路径识别率、`onVoiceWakeup`、`geolocation`、头部手势、桌面 Widget、`localStorage` 持久化。**真机到手后逐项跑通**；重点验证从拍照到首句播报的等待时间（目标 ≤ 5s，超了就缩短解说篇幅或改流式首句优先）。

## 开发约定

**未验证**文案里的「与街景讲解员一起验证」指作者本地另一工程（不在本仓库）；本仓库内所有需要的规则都在下面对照 `../docs/platform-notes.md`：

1. **先读 Skill 再写代码**：AIUI 不是浏览器也不是微信小程序，不要假设任何 Web API、组件或生命周期存在。
2. **显示规范**：单绿色屏，正文 12–16px，一屏 6–8 行；颜色不能编码语义，状态用图标 / 标签 / 线型区分。
3. **权限**：相机、麦克风、定位都要在 `app.json.permissions` 声明，并单独处理拒绝授权。
4. **资源释放**：相机流、识别会话、TTS 任务在 `onHide` / `onUnload` 里释放。
5. **每次改完跑** `npm run verify`，必须 0 error 且测试全绿才算完成。
6. **流程逻辑写在 `lib/controller.js`，页面 `.ink` 只做薄适配**；平台能力全部通过 `deps` 注入（生产装配在 `lib/platform.js`）。**新功能先补 `test/controller.test.mjs` 的用例，再改代码。**
7. **跑测试用 `npm test`**（通过 `test/register.mjs` 把 AIUI 内置模块 `'language-model'` 映射到 `test/stubs/`）。
8. **平台全局一律走 `lib/env.js`，绝不直接写 `globalThis.xxx`**。Ink 运行时里 `globalThis` 不是标准全局对象（预览实测：`globalThis.setTimeout / console / JSON` 始终是 undefined，`globalThis.navigator / localStorage` 冷启动时可能还没挂上），而裸标识符 `navigator` / `localStorage` / `setTimeout` 始终可用。定时器从 `lib/timers.js` 导入 `setTimer` / `clearTimer` / `sleep`；navigator、存储、speechSynthesis、`btoa`、`createImageBlob` 用 `env.js` 的 `getNavigator()` / `getStorage()` / `getSpeechSynthesis()` / `encodeBase64()` / `imageBlobEncoder()`；平台构造器（MediaRecorder / ImageCapture / SpeechRecognition / SpeechSynthesisUtterance / SpeechAudioPlayer）用 `constructorOf('名字')`。`env.js` 先取裸名，取不到再退回 window / globalThis，所以 Node 测试（假实现挂在 `globalThis` 上）、Ink 页面、Agent Worker 三种环境都成立。提交前 `grep -rn "globalThis\." lib pages widgets workers` 应只剩 `env.js` 与 `timers.js`。
9. **内容边界写进 prompt**：不评价外貌与身材、不拿残障 / 疾病 / 政治开玩笑、不制造具体人名；解说内容一律经 `cleanCommentary` 去掉 Markdown 与括号动作说明再播报。
10. **直播会话复用**：同一直播里的多回合复用同一个模型会话（`continuation: true` 带上文），退格结束直播时保留会话，解说完毕后再次直播继续沿用；换风格则新建会话。

## 核心模块与对应 AIUI 能力

| 模块 | AIUI 能力 | 参考 |
|---|---|---|
| 拍照 | `getUserMedia` → `ImageCapture.takePhoto({ mode })` | `references/apis/media.md` |
| 场景识别 + 解说生成 | `LanguageModel.create()`，user 消息带 `image_url`；识别要求严格 JSON `{subject, action, mood, details[]}`；解说 `promptStreaming` | `references/apis/ai.md` |
| 语音播报 + 字幕 | `speechSynthesis.synthesize(utterance, { subtitles: 'word' })`，音色按风格切换（平台 11 种音色中的 5 种） | `references/apis/ai.md` |
| 语音指令 | `onVoiceWakeup` → `listenOnce()`：优先 `SpeechRecognitionSession`（热词 `phrases` + `MediaRecorder` 喂音频），不可用时回退 `new SpeechRecognition()` → `commands.matchCommand()` | `references/apis/ai.md`、`references/events.md` |
| 点头 / 摇头 | Page 内 `enableWorldAwareness()` → `onHeadGesture`（空闲点头 = 开始解说；解说完毕点头 = 收藏、摇头 = 换风格） | `references/events.md` |
| 桌面计数 | Widget 1x1，`onAttach` 刷新 | `references/apis/widget.md` |
| 名场面存储 | localStorage（`lc.highlights.v1`） | `references/apis/opfs.md` |

## 赛事关键信息

- **作品提交截止：2027-01-28**，之前可反复修改提交
- 评分：实用价值 30% / 完成度 20% / 产品体验 20% / 差异亮点 20% / 使用频率与传播性 10%；综合榜 = 评委 70% + 用户使用 30%
- 提交物：智能体上架商店 + 100 字内测试说明 + 作品介绍 PPT + 眼镜自带录屏的真机视频 + Rokid 社区发帖
- 硬性红线：不能和 Rokid AI 助手 / 官方功能高度相似；拿掉眼镜必须不成立

## 当前进度（2026-12-30）

- [x] 工程脚手架、aix-cli、aiui-dev Skill（与街景讲解员同构）
- [x] 报名策划案 `docs/生活解说员-作品策划案.docx`（**报名表待用户提交**）
- [x] 六种风格 + 场景识别 + 解说生成（流程与 UI 完成，真机待验）
- [x] 再来一段 / 换风格 / 更夸张点 / 连续剧式直播（最多 8 回合，中断保留已播回合）
- [x] 名场面收藏（点头 / 语音）、列表、详情回听、删除；桌面 Widget
- [x] 语音指令 + 热词路径 + 回退；头部手势；按键导航
- [x] 67 个自动化测试；定时器统一走 `lib/timers.js`（预览实测直播逐回合推进）
- [x] 平台全局统一走 `lib/env.js`（Ink 的 `globalThis` 不是标准全局对象；相机 / 麦克风 / 定位 / TTS / 存储改为裸标识符 + 回退，冷启动预览实测）
- [x] 提审文字材料（`docs/提审材料.md`）、作品介绍 PPT（`node docs/make-deck.mjs`）
- [ ] **报名表提交**（作品名称「生活解说员」/ 赛道 Rokid AI / 作品类型 娱乐 / 策划案文件）
- [ ] **真机验证**（样机到位后，与街景讲解员一起）：相机、模型文案质量与耗时、六种音色、ASR 两条路径、手势、Widget、存储
- [ ] 真机录屏视频（按 `docs/提审材料.md` 分镜）
- [ ] 智能体商店提审上架 → 社区发帖 + 视频号 + 小红书 → 赛事系统提交（截止 2027-01-28）

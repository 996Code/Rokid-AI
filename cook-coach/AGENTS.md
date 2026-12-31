# 跟做教练 (Cook Coach) — 开发主战场

Rokid AIUI 智能体 · Spatial Joy 2026 Rokid AI 赛道 · **策划案已过审（2026-12-31）**，作者：仓库所有者（个人参赛，作品类型：生活）。

把一道菜从开火陪到出锅：说菜名 → 眼前分步显示 + 语音朗读 + 自动计时 → 点头/摇头/免手语音推进 → 完成收藏复做。**主链路零模型依赖**（内置菜谱库 + 状态机 + 多计时器）；LanguageModel 只做「问一句 / 自创菜谱 / 一句话小结」三个可降级的文本入口。

策划案：`docs/跟做教练-作品策划案.docx`（生成：`node docs/make-proposal.mjs`，生成后用 docx 插件 `add_toc_placeholders.py --auto` 补目录）——**仓库已公开，策划案与生成脚本只留本地、不入库**（`.git/info/exclude`）。

## 当前状态（交接基线，2026-12-31）

- ✅ 策划案过审；工程骨架：`aix check` 0 诊断，`npm test` 68 个测试全绿（基线 26 + 跟做引擎 34 + 数据层 5 + 导出闭合 3）
- ✅ **跟做引擎第 1 周已上线（2026-12-31，dev-agent）**：`lib/controller.js`（状态机 idle/cooking/paused/finished + 多计时器 + 暂停/继续 + hide/show 墙钟语义 + 免手语音 + 手势 + 按键）、`lib/platform.js`（生产装配）、`lib/stats.js`（cc.stats.v1 读写）；cook 页已改为薄适配；主页支持说菜名直达 + 本周次数；Widget 走同一份存储。3 道内置菜谱可完整跟做到出锅（`test/controller.test.mjs` 全流程集成测试），`npm run preview` 已过状态
- ✅ 可复用底盘（来自已验证的姊妹工程，全部有测试）：`lib/timers.js`（定时器）、`lib/env.js`（平台全局）、`lib/util.js`（withTimeout / formatClock）、`lib/tts.js`（逐句合成 + 逐词字幕）、`lib/asr.js`（热词路径 + 回退）、`lib/nav.js`
- ✅ **数据层（2026-12-31，dev-agent）**：`data/recipes/` 一菜一文件（目前 3 道）+ `data/config.js`（全部可调参数与播报文案）+ `data/README.md`（作者指南）+ `npm run data:check`（schema + 内容 lint + 清单核对）；`lib/recipes.js` 只剩 schema / 校验 / lint / 匹配（步骤计时器支持 `seconds` 简写或 `timers[]` 0–2 个，见 `timersOf`）、`lib/commands.js`（免手指令 + 中文数字定时解析）
- ❌ 未开发：第 2 周的菜谱扩容 / 问一句接模型 / 自创菜谱 / 复做记忆；真机调优；提审材料
- ⚠️ 引擎的媒体与手势效果只在 Node 假实现里验证过，**真机一项都没验**（清单见「开发计划 · 真机调优」和仓库根目录 `BLOCKERS.md`）

## 跟做引擎设计决策（第 1 周落地，改之前先看测试）

- **计时器以 `endsAt` 墙钟为准**，`setTimer` 只是唤醒手段：页面 hide 时清掉句柄、show 时按真实时间重挂，已过期的立刻到点——炉子不会因为你看了别处而停；只有用户「暂停」才平移 `endsAt`。暂停中进入的新步骤，其计时器等恢复后才起步
- **到点语义**：`advanceOnDone` 且用户仍停在该步 → 语音提醒 + 自动下一步；用户已翻去别处 → 只报「第 N 步，时间到」不拉回（长炖煮不阻塞浏览）。`seconds` 简写 = 单计时器 + 自动推进；显式 `timers[]` 默认只提醒
- **「定时 N 分钟」** = 不绑步骤的自由计时器（上限 120 分钟，再次定时会重置），出锅后仍在跑
- **免手语音**：唤醒 → `listen`（热词 = commands.HOTWORDS）→ `matchCommand` → 未命中 `matchDish` 切菜 → 仍未命中重复当前步骤；ASR 不可用降级为重复步骤；监听期间计时器照跑；「问一句」第 1 周走降级（读步骤要点），`deps.ask` 接上即生效（8s 超时降级）
- **手势**：点头 = 下一步 / 暂停时继续 / 完成后回主页，摇头 = 上一步；置信度 ≥ 0.5、1 秒去抖。**按键**：确认 / 下 = 下一步，上 = 上一步，监听中返回 = 取消监听，其余返回键交还系统（= 退出跟做）
- **播报**是一个长生命周期 speaker（`push` 随时加句子、串行播出、hide 时 stop）；所有朗读文本必须以句末标点结尾，否则 TTS 会把残余压在缓冲里不说

## 开发约定（必须遵守，全部来自真踩过的坑）

1. **先读 `.agents/skills/aiui-dev/SKILL.md` 再写 AIUI 代码**（skill 已装在本项目 `.agents/`，锁定在 `skills-lock.json`；按需读 `references/`）。AIUI 不是浏览器：不要假设 `window`/`document`/`App()`/`Page()` 存在。
2. **绝不直接写 `globalThis.xxx`**。Ink 运行时里 `globalThis` 是沙箱对象：`globalThis.setTimeout/console/JSON` 恒为 undefined，`globalThis.navigator/localStorage` 冷启动时可能还没挂上；裸标识符 `navigator`/`localStorage`/`setTimeout`/构造器名始终可用。定时器从 `lib/timers.js` 导入；平台全局从 `lib/env.js` 导入（`getNavigator()/getStorage()/getSpeechSynthesis()/constructorOf('名字')/encodeBase64()`）。提交前跑 `grep -rn "globalThis\." lib pages widgets` 应只命中 env.js / timers.js。
3. **显示规范**：单绿色屏（480×352 参考画布），主色 `#40FF5E`，正文 12–16px，一屏 6–8 行，颜色不能编码语义（状态用文字/图标/边框表达）。照抄现有页面的样式骨架即可。
4. **流程逻辑写进控制器，页面只做薄适配**：控制器 `lib/controller.js` 不 import 任何平台模块，相机外的能力（speaker/listen/model/storage/navigate/now/setTimer…）全部走 `deps` 注入（生产装配 `lib/platform.js`），每条流程在 Node 里用假实现跑全流程测试（参考姊妹工程 life-commentator 的 `test/controller.test.mjs` 写法）。
5. **新功能先写测试再写实现**；每次改动后 `npm run verify`（= `aix check` 必须 0 诊断 + 测试全绿）。
6. **权限最小化**：目前只声明 `RECORD_AUDIO`。不要加 CAMERA/GEOLOCATION（用不到，审核会问）。改 `app.json` 后重启预览。
7. **单次运行的指令状态**（如 ASR 会话失败标记）要有 reset 导出，测试间互不污染（参考 `resetAsrState`）。
8. **数据与逻辑分离**：菜谱在 `data/recipes/`（一菜一文件，`index.js` 登记），可调参数与播报文案在 `data/config.js`，作者指南在 `data/README.md`。改菜谱 / 调阈值只改 `data/`，`lib/` 不放魔法数字和文案。加菜或改菜后跑 `npm run data:check`（schema + 内容 lint + 清单核对），内置菜谱必须 0 error 0 warning（有测试守着）。Ink 运行时没有文档化的 JSON 模块导入，所以数据用纯数据 JS 模块。**运行代码不要 import 下划线开头的文件**（`_template.js` 不进包也不进 studio 导出）；导出清单对 import 闭合有测试守着（`test/export-plan.test.mjs`），`publish:studio` 也会拦。

## 主链路设计要求（跟做引擎）

状态机（`lib/controller.js`）：`PHASES = idle / cooking / paused / finished`；状态 = `{ recipeId, stepIndex, timers: Map, pausedAt }`。

- **步骤推进**：next/prev/jump 都有边界校验；进入新步骤时朗读（speaker.push 步骤文本），带 `seconds` 的步骤自动挂计时器。
- **计时器**：每步 0–2 个；到点语音提醒（「该下来了」）并自动 next（仅当该计时器标记 `advanceOnDone`）；炖煮类长计时器不阻塞用户浏览其他步骤。所有定时器经 `deps.setTimer` 注入，测试里用假时钟（参考 life-commentator 测试的 `now`/可控 clock 模式，避免真实 sleep 导致的 flaky）。
- **免手语音**：`onVoiceWakeup`（「乐奇」）→ `asr.listenOnce({ hotwords: HOTWORDS })` → `commands.matchCommand()`；未命中 → `recipes.matchDish()`（可以说「跟做番茄炒蛋」切菜）；仍未命中 → 朗读当前步骤。TTS 用 `lib/tts.js` 的 createSpeaker（已实现逐句队列 + 逐词字幕 cue）。
- **手势**：`enableWorldAwareness()`（try/catch 包住，预览沙箱没有）→ 点头=next/确认，摇头=prev；置信度 ≥ 0.5、1 秒去抖。
- **问一句**（`lib/llm.js`，新写）：`LanguageModel` 纯文本调用；system prompt 注入当前菜谱 JSON + stepIndex；回答限 2 句；**必须可降级**：`modelAvailable()` false 或 8s 超时 → 语音提示「先看步骤要点」，跟做不受影响。参考姊妹工程 `lib/llm.js` 的错误码映射与 `parseJsonObject`。
- **自创菜谱**（同 llm.js）：口述文本 → 按 `validateRecipe` 的 schema 生成 JSON → 校验通过才入库（`localStorage cc.recipes.v1`）；失败则逐步引导手动改。入库后与内置菜谱完全等价，不再依赖模型。
- **存储设计**：`cc.recipes.v1`（自创菜谱，上限 100）、`cc.stats.v1`（`{ weekKey, weekCount, total, history: [{recipeId, at, rating?, note?}] }`，history 上限 200）——Widget 读 `weekCount`。复用姊妹工程的「存储为唯一真相源」模式：页面 / Widget 之间不直接通信。
- **复做记忆**：完成后打分（点头次数 1–3 或语音「打个分」）+ 可选备注；列表按「常做优先」排序。

## 开发计划（策划案承诺的节奏；当前在第 1 周）

1. **第 1 周（到 2027-01-05）**：✅ 跟做状态机 + 多计时器 + cook 页改造 + 免手语音 + 3 道菜可完整跟做；全流程集成测试（2026-12-31 完成，见「当前状态」）。→ 剩余：真机过一遍按键/手势/语音
2. **第 2 周（到 01-12）**：菜谱库扩到 50 道（schema 不变，注意 `validateRecipeList` 唯一性）；问一句 / 自创菜谱（含降级路径）；收藏复做记忆；Widget 联动。
3. **真机调优（01-13 至 01-18，样机到位后）**：油烟环境语音识别率（热词 vs 回退择优）、TTS 可听性、计时提醒及时性、手势识别率。
4. **提审上架（01-19 至 01-22）** → **材料提交（01-23 至 01-28 18:00，硬截止）**：真机视频（眼镜自带录屏）、作品介绍 PPT、100 字内测试说明、社区发帖。

完成标准（策划案 7.1）：核心闭环真机稳定运行；从开火到出锅全程免手；主链路零模型依赖；50 道菜谱经实际烹饪核对；`aix check` 0 诊断 + 测试全绿 + 100 字测试说明。

## 提审材料（提交前补齐）

- Studio「真机调试」「提审」两个表单的全部字段与字数上限见仓库根目录 `BLOCKERS.md`「Studio 提审 / 真机调试表单要填的材料」（2026-12-31 实测；硬要求：预览素材 3–5 个、至少 1 图 + 1 视频）
- `docs/提审材料.md`（参考姊妹工程同名文件——仅本地——的格式：测试说明 ≤100 字、社区帖、视频号/小红书文案、分镜脚本、时间节点）——**待写**
- `docs/make-deck.mjs` → 作品介绍 PPT——**待写**
- 字数按含标点、不含空格的严格口径复核（参考 life-commentator `docs/count-chars.mjs`）

## 环境与命令

Node ≥ 20。`npm install` 后：

```bash
npm run verify    # aix check（必须 0 诊断）+ node --test
npm run preview   # 本地 Ink 运行时预览（浏览器，带眼镜按键模拟）
npm run data:check  # 菜谱数据体检：schema + 内容 lint + index.js 登记核对（--strict 把告警也算失败）
npm run pack      # dist/cook-coach.aix
node docs/export-studio.mjs --push   # 推送孤儿分支 studio 给 AIUI Studio 导入（只含运行文件）
```

预览沙箱**没有**真实 TTS/ASR/模型/手势——渲染、按键、路由、计时、状态流转可以完整验证，其余在 Node 集成测试里用假实现验证，真实效果等真机。

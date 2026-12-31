# 跟做教练 (Cook Coach) — 开发主战场

Rokid AIUI 智能体 · Spatial Joy 2026 Rokid AI 赛道 · **策划案已过审（2026-12-31）**，作者：仓库所有者（个人参赛，作品类型：生活）。

把一道菜从开火陪到出锅：说菜名 → 眼前分步显示 + 语音朗读 + 自动计时 → 点头/摇头/免手语音推进 → 完成收藏复做。**主链路零模型依赖**（内置菜谱库 + 状态机 + 多计时器）；LanguageModel 只做「问一句 / 自创菜谱 / 一句话小结」三个可降级的文本入口。

策划案：`docs/跟做教练-作品策划案.docx`（生成：`node docs/make-proposal.mjs`，生成后用 docx 插件 `add_toc_placeholders.py --auto` 补目录）——**仓库已公开，策划案与生成脚本只留本地、不入库**（`.git/info/exclude`）。

## 当前状态（交接基线，2027-01-01）

- ✅ 策划案过审；工程骨架：`aix check` 0 诊断，`npm test` 128 个测试全绿（按文件：asr 3 / capture 4 / env 4 / tts 15 / util 3 / controller 29 / recipes 16 / commands 13 / stats 6 / export-plan 3 / library 8 / llm 9 / authoring 7 / home 8——`grep -c '^test(' test/*.test.mjs` 可核对）
- ✅ **跟做引擎第 1 周已上线（2026-12-31，dev-agent）**：`lib/controller.js`（状态机 idle/cooking/paused/finished + 多计时器 + 暂停/继续 + hide/show 墙钟语义 + 免手语音 + 手势 + 按键）、`lib/platform.js`（生产装配）、`lib/stats.js`（cc.stats.v1 读写）；cook 页已改为薄适配；Widget 走同一份存储。`npm run preview` 与 AIUI Studio 模拟器（`studio@685f884`）都已过状态
- ✅ **数据层**：`data/recipes/` 一菜一文件 + `data/config.js`（全部可调参数与播报文案）+ `data/prompts.js`（三个模型入口的提示词）+ `data/README.md`（作者指南）+ `npm run data:check`（schema + 内容 lint + 清单核对，默认 `--strict`）
- ✅ **第 2 周已上线（2026-12-31，dev-agent，main@`9fdf3de`）**：**50 道菜**（全部「估算」，待真灶核对，清单见根目录 `BLOCKERS.md`）；**问一句**接模型（`lib/llm.js`，可降级）；**库里没有的菜**说「跟做 X」由模型整理一份再进入；**口述自创菜谱**（`lib/authoring.js`，模型不可用时退化为「朴素菜谱」：口述原句直接当步骤、不计时）；**复做记忆**（出锅后说「三分」「备注少盐」，下次进这道菜先念备注，主页按常做优先排序）；主页改成**菜谱库**（`lib/home.js`：分类条 + 滚动列表 + 语音入口）；详情页（`pages/recipe`，自创菜可语音两步删除）
- ✅ **视觉辅助（2027-01-01，dev-agent，main@`a8231eb`，作者拍板上）**：跟做页说「看一眼 / 熟了没 / 好了没」拍一张锅中画面，模型对照本步「怎么判断到位」给结论（`lib/capture.js` + `lib/llm.js` `lookAtStep`，结论只是建议、推进由用户点头）；主页说「看看能做什么 / 看看这些」拍食材 → 模型认食材名 → `suggestByIngredients` 用菜谱库匹配 → 念出最多 3 道并出现「看到」分类。只在用户开口时拍，照片不落盘。权限加了 `CAMERA`。**真机一项没验**（预览沙箱没有相机也没有模型）
- ✅ 可复用底盘（来自已验证的姊妹工程，全部有测试）：`lib/timers.js`（定时器）、`lib/env.js`（平台全局）、`lib/util.js`（withTimeout / formatClock / speakDuration / speakMinutes）、`lib/tts.js`（逐句合成 + 逐词字幕）、`lib/asr.js`（热词路径 + 回退）、`lib/nav.js`
- ⚠️ **真机一项都没验**：语音识别率 / TTS 可听性 / 手势 / 镜腿按键映射，以及三个模型入口在真机上的输出质量（模拟器既没有 ASR 后端也没有 `LanguageModel`）。清单见「开发计划 · 真机调优」和仓库根目录 `BLOCKERS.md`
- ❌ 未完成：50 道菜的真灶核对（需要作者 / 真灶）；提审材料（表单文案已起草在本地 `docs/提审材料.md`，预览视频只能真机录屏）

## 第 2 周设计决策（2026-12-31 落地，改之前先看测试）

一切按**使用场景**定：灶台前 = 手上有油、眼睛盯着锅、耳朵能用、抽油烟机在响 → 指令要短、回答要短、一切能自动就自动；**不在灶台前**（主页挑菜、口述自创）→ 可以听长一点的提示。

- **跟做页的语音路由顺序**（`controller.runCommand`，越靠前越优先）：定时（「定时三分钟」）→ 打分（「三分」，只认 1–3，且出锅后才记）→ 备注（「备注少盐」）→ 跳步（「跳到第三步」）→ 固定指令（暂停 / 继续 / 上下一步 / 重复 / 问一句…）→ **说菜名 = 切菜**（ heard 与菜名完全一致，或只比菜名长 2 字以内——防止把一句问话当菜名）→ 像菜名的短句（2–8 个汉字、不带疑问词）→ 当作菜名去库里找 → **4 字以上的其他句子 = 问一句**（送模型）→ 其余重复当前步骤
- **三个模型入口全部可降级，主链路不经过模型**（`lib/llm.js` 只做调用 + 收拾输出，超时与话术由调用方决定）：问一句 8s / 整理菜谱 20s / 口述整理 40s / 小结 5s（`CONFIG.voice.*TimeoutMs`）。失败一律有话术、跟做照常。回答限 2 句 60 字（`clampSentences`），因为灶台前听不了长答案
- **库里没有的菜**：说「跟做 X」→ `createRecipe` 整理一份（提示「稍等」）→ 进入库（`cc.recipes.v1`，上限 100）→ 直接进入跟做；整理中计时照常、不重复整理（`creating` + `busy`）。同名已存在 → 复用。**口述自创**（主页说「自创菜谱」）：说菜名 → 逐步口述（每步复述「第 N 步」，听写窗口 12s，说「好了」结束）→ 模型整理；模型不可用 / 失败 → **退化为朴素菜谱**（口述原句即步骤、不计时、`plain: true`），口述的内容不会丢。连续两次没听清 → 取消
- **复做记忆**：出锅后说「三分」记评分、「备注少盐」记调整（≤30 字，只记最后一条到本次记录）；下次进这道菜先念「上次你备注：少盐」；主页「常做」分类按次数优先。评分只在 `finished` 阶段接受，提前说会被提示「出锅以后再打分」
- **备料提醒**：进入新步骤时，下一步会用到的、之前步骤没出现过的食材（去掉盐 / 糖 / 油 / 水 等常备品，`CONFIG.step.prepIgnore`）会提前一句「下一步用到 X，先备好」——灶台前腾不出手翻冰箱
- **自动推进只给固定时长的步骤**（2026-12-31 晚补）：50 道菜起草时有 21 个「等状态」步骤（两碗水烧开 / 煮到饺子全浮起 / 煎至金黄 / 大火收汁）用了 `seconds` 简写 → 到点自动跳下一步，等于水没开就下面条、饺子没熟就关火。全部改成 `advanceOnDone: false`（到点只提醒，用户点头再走），并加了 lint（`CONFIG.lint.waitStateWords`）守着。原则：**时间能保证的才自动，要看锅的都交给人**
- **一句话小结**：出锅时把实际用时 / 暂停次数 / 人不在场的计时次数 / 备注交给模型，生成 ≤40 字的一句；失败静默（不打断出锅的成就感）。页面 hide 或切菜后迟到的小结丢弃
- **主页 = 菜谱库**（`lib/home.js`）：分类条「全部 | 常做（做过才有）| 快手 | 家常 | 汤 …」只列非空的；列表按常做优先 → 最近做过 → 稳定序；**选中的分类按 tag 记不按下标**（做完一道菜「常做」会插进来，下标整体后移）。按键：列表里上 / 下移动，顶上再按上进入分类条，分类条里上 / 下换类、确认回列表；列表里确认 = 打开聚焦行（没聚焦则第一行），**选中某行后按返回 = 看详情**，没选中时返回交还系统。语音：菜名 / 「跟做 X」直达；「有什么汤」读这一类最多 6 个菜名 + 「等 N 道」；「自创菜谱」进口述；其余「没听清，说菜名，或者说「有什么汤」」
- **详情页删除自创菜要两步**：说「删除」→ 复述「要说确认删除才会删」→ 30 秒内说「确认删除」→ 删 → 1.2s 后返回；内置菜不响应删除
- **导出闭合**：`docs/export-plan.mjs` 算出运行时文件集（从 `app.json` 出发沿 import 闭包），导出集必须对 import 闭合——引用了不导出的文件在本地就拦下（`test/export-plan.test.mjs`），别等 Studio 导入后崩

## 视觉辅助设计决策（2027-01-01 落地，改之前先看测试）

场景定了它的形态：灶台前视线不离锅、手上有油，所以**视觉只在用户开口时用，而且是辅助**——判断「熟没熟」这类原来只能看锅的事；主链路（进步骤 / 计时 / 推进 / 出锅）照旧不依赖它。

- **两个入口、两条指令**：跟做页 `look`（「看一眼 / 看看 / 熟了没 / 好了没」）；主页 `scan`（「看看能做什么 / 看看这些」）。主页说 `look` 给引导，跟做页说 `scan` 提示回主页。「看看有什么汤」仍是分类（`LOOK_PREFIX_RE` 去掉「看看」再匹配分类）
- **只在你开口时拍**：没有自动拍照、没有到点自动拍。`platform.withPhoto` 先 `modelAvailable()` 再 `capturePhoto`——模型不在就不白开相机（隐私上也少开一次）；`lookAvailable()` 同步判断「明摆着看不了」（没 mediaDevices / ImageCapture，预览沙箱就是），控制器据此**不先应一声**再改口
- **结论只是建议**：`lookAtStep` 要求模型以「到位了 / 还差点 / 看不准」开头，`classifyVerdict` 按开头归类（没按规定开头一律 `unsure`）；控制器只念结论，推进永远由用户点头——提示词写明「宁可说看不准，也不把可能没熟的肉、蛋、豆角说成到位」
- **推荐交给库不交给模型**：`scan` 只让模型列食材名（JSON 数组，`parseStringList` 只认数组或清单，一句话不算），推荐由 `suggestByIngredients` 算：主料覆盖率 ≥ `vision.minCoverage`（0.6）才算能做，按覆盖率 → 用到的认出食材数 → 用时短排。葱蒜姜与酱料不算主料（`vision.ignore`），模型的叫法用 `vision.synonyms` 归一（西红柿 → 番茄）
- **降级分三种话术**：环境看不了（没相机 / 没权限 / 没模型）→ 「看不了，」+ 本步要点；拍了没判出来（超时 20s / 模型出错）→ 「没看清楚，」+ 要点；本步没有要点 → 「按时间来」。主页看不了 → 「看不了，说菜名，或者说「有什么汤」」。计时照常、跟做状态不变
- **看的几秒里用户翻了步骤**：结论前加「第 N 步，」，不把人拉回去；出锅后说「看一眼」→ 「出锅啦，不用看了」，不拍
- **照片**：`takePhoto({ mode: config.vision.photoMode, quality: 0.6 })` → `createImageBitmap` 缩到长边 `vision.maxDim`（1024）→ JPEG 0.72 → base64 data URL → 只放在 `role: 'user'` 的结构化消息里（`imageMessage`）。bitmap API 缺失时退到原图。相机流在 `finally` 里关；迟到的流（超时后才回来）也立刻释放
- **真机待验**（都在 `BLOCKERS.md`）：`photoMode` 哪个合适（default / wide）、缩放 API 在眼镜上有没有、一张图 + 模型要几秒（20s / 25s 的超时够不够）、模型判「熟没熟」准不准、认食材的召回率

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
6. **权限最小化**：声明 `RECORD_AUDIO`（语音指令与口述菜谱）+ `CAMERA`（视觉辅助，2027-01-01 作者拍板，只在用户开口时拍）。不要加 GEOLOCATION / 媒体库（用不到，审核会问）。`app.json.permissions` 必须与实际调用一致——加能力就加权限，去掉能力就去掉权限。改 `app.json` 后重启预览。
7. **单次运行的指令状态**（如 ASR 会话失败标记）要有 reset 导出，测试间互不污染（参考 `resetAsrState`）。
8. **数据与逻辑分离**：菜谱在 `data/recipes/`（一菜一文件，`index.js` 登记），可调参数与播报文案在 `data/config.js`，模型提示词在 `data/prompts.js`，作者指南在 `data/README.md`。改菜谱 / 调阈值 / 改提示词只改 `data/`，`lib/` 不放魔法数字和文案。加菜或改菜后跑 `npm run data:check`（schema + 内容 lint + 清单核对，默认 `--strict`），内置菜谱必须 0 error 0 warning（有测试守着）。Ink 运行时没有文档化的 JSON 模块导入，所以数据用纯数据 JS 模块。**运行代码不要 import 下划线开头的文件**（`_template.js` 不进包也不进 studio 导出）；导出清单对 import 闭合有测试守着（`test/export-plan.test.mjs`），`publish:studio` 也会拦。
9. **模型与相机是增强，不是依赖**：任何新功能只要调用 `lib/llm.js` 或 `lib/capture.js`，就必须回答「模型不可用 / 没相机 / 超时 / 输出不合格时用户看到什么」，并把这条路写进测试（`test/llm.test.mjs` 用 `test/stubs/language-model.mjs` 假模型；`test/capture.test.mjs` 用 `defineProperty` 注入假的 navigator / ImageCapture / createImageBitmap）。拍照只能由用户的一句话触发，绝不自动拍。跟做状态机（进步骤 / 计时 / 推进 / 出锅）永远不经过 `lib/llm.js`。模型输出进库前必须过 `library.normalizeGenerated` + `validateRecipe`——模型说什么不算，schema 说了算。
10. **页面保持薄**：主页逻辑在 `lib/home.js`、口述流程在 `lib/authoring.js`、详情页删除流程尽量少；页面只转发按键 / 语音事件和渲染 `setData` 补丁。`grep -rn "globalThis\." lib pages widgets data` 应只命中 env.js / timers.js（**注意范围包含 `data/`**）。

## 主链路设计要求（跟做引擎）

状态机（`lib/controller.js`）：`PHASES = idle / cooking / paused / finished`；状态 = `{ recipeId, stepIndex, timers: Map, pausedAt }`。

- **步骤推进**：next/prev/jump 都有边界校验；进入新步骤时朗读（speaker.push 步骤文本），带 `seconds` 的步骤自动挂计时器。
- **计时器**：每步 0–2 个；到点语音提醒（「该下来了」）并自动 next（仅当该计时器标记 `advanceOnDone`）；炖煮类长计时器不阻塞用户浏览其他步骤。所有定时器经 `deps.setTimer` 注入，测试里用假时钟（参考 life-commentator 测试的 `now`/可控 clock 模式，避免真实 sleep 导致的 flaky）。
- **免手语音**：`onVoiceWakeup`（「乐奇」）→ `asr.listenOnce({ hotwords: HOTWORDS })` → `commands.matchCommand()`；未命中按「第 2 周设计决策」的路由顺序走（切菜 / 问一句 / 重复当前步骤）。TTS 用 `lib/tts.js` 的 createSpeaker（已实现逐句队列 + 逐词字幕 cue）。
- **手势**：`enableWorldAwareness()`（try/catch 包住，预览沙箱没有）→ 点头=next/确认，摇头=prev；置信度 ≥ 0.5、1 秒去抖。
- **视觉辅助**（`lib/capture.js` + `lib/llm.js` `lookAtStep` / `listIngredients` + `lib/recipes.js` `suggestByIngredients`，已上线、真机未验）：见「视觉辅助设计决策」。图像走 `role: 'user'` 的结构化消息，默认模型 Qwen3.6-plus 支持；换成纯文本模型会在请求时失败 → 走降级。
- **问一句**（`lib/llm.js` `answerQuestion`，已上线）：`LanguageModel` 纯文本调用；system prompt 在 `data/prompts.js`，注入当前菜谱 + stepIndex；回答限 2 句 60 字；**必须可降级**：`modelAvailable()` false 或 8s 超时 → 语音提示「先看步骤要点」，跟做不受影响。**真机上模型输出质量未验**。
- **自创菜谱**（`lib/authoring.js` + `lib/library.js`，已上线）：口述 → `generateRecipe` 按 schema 生成 JSON → `normalizeGenerated` + `validateRecipe` 校验通过才入库（`localStorage cc.recipes.v1`，上限 100）；两次尝试都失败 → 退化为朴素菜谱（口述原句当步骤）。入库后与内置菜谱完全等价，不再依赖模型。
- **存储设计**：`cc.recipes.v1`（自创菜谱，上限 100）、`cc.stats.v1`（`{ weekKey, weekCount, total, history: [{recipeId, at, rating?, note?}] }`，history 上限 200）——Widget 读 `weekCount`。复用姊妹工程的「存储为唯一真相源」模式：页面 / Widget 之间不直接通信。
- **复做记忆**（已上线）：完成后语音「三分」打分 + 「备注少盐」留调整；下次进这道菜先念备注；列表按「常做优先」排序。

## 开发计划（策划案承诺的节奏；第 1、2 周已完成，等样机）

1. **第 1 周（到 2027-01-05）**：✅ 跟做状态机 + 多计时器 + cook 页改造 + 免手语音 + 全流程集成测试（2026-12-31 完成）。→ 剩余：真机过一遍按键/手势/语音
2. **第 2 周（到 01-12）**：✅ 菜谱库扩到 50 道；问一句 / 自创菜谱 / 库里没有的菜现整理（含降级路径）；复做记忆；主页菜谱库 + 详情页；Widget 联动（2026-12-31 完成，比计划提前）；✅ 视觉辅助（2027-01-01，作者拍板，比原计划多出来的）。→ 剩余：50 道**真灶核对**（需要作者 / 真灶；不确定的时间点见根目录 `BLOCKERS.md`）
3. **真机调优（01-13 至 01-18，样机到位后）**：油烟环境语音识别率（热词 vs 回退择优）、TTS 可听性、计时提醒及时性、手势识别率；**三个模型入口的真实输出质量**（问一句会不会答非所问、整理出的菜谱步骤能不能照着做、小结是否自然）；**视觉辅助**（拍照模式 / 缩放 / 时长 / 判熟准不准 / 认食材召回率）。
4. **提审上架（01-19 至 01-22）** → **材料提交（01-23 至 01-28 18:00，硬截止）**：真机视频（眼镜自带录屏）、作品介绍 PPT、100 字内测试说明、社区发帖。表单文案草稿在本地 `docs/提审材料.md`。

完成标准（策划案 7.1）：核心闭环真机稳定运行；从开火到出锅全程免手；主链路零模型依赖；50 道菜谱经实际烹饪核对；`aix check` 0 诊断 + 测试全绿 + 100 字测试说明。

## 提审材料（表单文案已起草，等真机素材）

- Studio「真机调试」「提审」两个表单的全部字段与字数上限见仓库根目录 `BLOCKERS.md`「Studio 提审 / 真机调试表单要填的材料」（2026-12-31 实测；硬要求：预览素材 3–5 个、至少 1 图 + 1 视频）
- `docs/提审材料.md`（**仅本地**，已写入 `.git/info/exclude`）：各表单字段文案（含字数）、≤100 字测试说明两版、社区帖、分镜脚本、时间节点——**待作者按真机效果改话术**；参考姊妹工程同名文件的格式
- `docs/make-deck.mjs` → 作品介绍 PPT——**待写**（等真机截图 / 录屏到位再做，不然没素材）
- 字数按含标点、不含空格的严格口径复核（工具：`life-commentator/docs/count-chars.mjs`）

## 环境与命令

Node ≥ 20。`npm install` 后：

```bash
npm run verify      # aix check（必须 0 诊断）+ node --test
npm run preview     # 本地 Ink 运行时预览（浏览器，带眼镜按键模拟）
npm run data:check  # 菜谱数据体检：schema + 内容 lint + index.js 登记核对；默认 --strict（告警也算失败）
npm run data:check -- --only mapo-tofu   # 只查一道（改一道菜时省时间）
npm run pack         # dist/cook-coach.aix
npm run publish:studio   # 推送孤儿分支 studio 给 AIUI Studio 导入（只含运行文件，先校验导出闭合）
```

预览沙箱**没有**真实 TTS/ASR/模型/手势——渲染、按键、路由、计时、状态流转可以完整验证，其余在 Node 集成测试里用假实现验证，真实效果等真机。

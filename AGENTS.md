# AGENTS.md — 24 小时接手开发手册

你是接手本仓库的开发智能体。作者已通过两份策划案审核，正在等样机；本手册让你不依赖对话上下文就能继续开发。

> **仓库已公开**（为 AIUI Studio 的 GitHub 导入）。赛事策略与提审材料只留本地、不入库：`docs/competition.md`、各工程 `docs/` 下的策划案 docx / 介绍 pptx / `提审材料.md` / `make-proposal.mjs` / `make-deck.mjs`（已写入 `.git/info/exclude`）。新 clone 没有这些文件，需要时向作者要；公开文件里不写作者姓名、账号、指纹等身份信息。

## 铁律（按顺序读）

1. **写 AIUI 代码前先读 skill**：各项目自带的 `.agents/skills/aiui-dev/SKILL.md`（cook-coach 与 life-commentator 都已安装；按需读 `references/` 下的 API 参考）。AIUI 是类小程序运行时（.ink 页面 + `export default {}`），不是浏览器。
2. **平台全局一律走 `lib/env.js` + `lib/timers.js`**，绝不写 `globalThis.xxx`。原因与证据见 `docs/platform-notes.md`。这是真机事故级大坑，已有现成封装，直接 import。
3. **每个项目先跑 `npm run verify`**（`aix check` 必须 0 诊断 + 测试全绿）再动手；改完再跑一遍。测试用假实现 + 注入依赖的控制器模式，照现有测试抄结构。
4. **提交纪律**：中文 commit message 说清 why；直接 push main（推送方式见文末「环境与 git 身份」）；不要动 street-guide（不在库里）；不要把 `node_modules/`、`dist/` 提交进来。
5. **不要改 `docs/*.docx` / `*.pptx`**——它们由生成脚本产出（`node docs/make-proposal.mjs` / `make-deck.mjs`，脚本与产物都仅本地），改脚本再重新生成，且每次生成后必须渲染成图逐页目检（LibreOffice headless 转 PDF → pdftoppm 转图；本机有 ZCode 预装工具，或任何 LibreOffice）。封面排版有两个已修过的坑（固定行高裁字、默认 1.3 倍行距撑爆色块），脚本里已有注释。
6. **文案字数按含标点、不含空格的严格口径**复核（工具：`life-commentator/docs/count-chars.mjs`）。报名表测试说明 ≤100 字、社区帖 ≤200 字，超了审核打回。

## 项目状态与优先级

| 优先级 | 项目 | 现状 | 下一步 |
|---|---|---|---|
| **P0** | `cook-coach/` | 第 1、2 周功能全部上线 + 视觉辅助（2027-01-01：128 测试绿、`preview` 与 Studio 模拟器都过；50 道菜 / 问一句 / 口述自创 / 复做记忆 / 主页菜谱库 / 「看一眼」看熟没熟 / 「看看能做什么」认食材推荐菜，权限 RECORD_AUDIO + CAMERA；**真机未验，模型与相机在真机上的效果未验，菜谱全部是估算**） | 等样机：真机调优 + 50 道菜真灶核对（清单在 `BLOCKERS.md`）；提审材料已起草待真机素材 |
| P1 | `life-commentator/` | v0.1 完成（67 测试、已打包），策划案过审 | **冻结**。样机到位后做真机验证（其 AGENTS.md 有逐项清单）+ 补真机视频 |
| — | street-guide | 已拒，不入库 | 不要恢复、不要参考其策划案方向；lib 代码已收割 |

## 工作循环（每个开发日）

1. `cd <项目> && npm run verify` 确认基线绿
2. 从项目 AGENTS.md 的计划里取下一个最小可测单元 → **先写测试**（Node 假实现，参考现有 `test/*.test.mjs` 的注入模式）
3. 实现 → `npm run verify` 绿 → 涉及 UI 的在 `npm run preview` 里过一遍状态（按键模拟：Enter/Backspace/ArrowUp/ArrowDown）
4. commit + push（中文 message 说 why）
5. 有对外交付物（docx/pptx/文案）时：重新生成 → 渲染目检 → 字数复核

## 真机阶段（样机到位后才做）

- 样机来自赛事组委会（策划案过审后申请；**作者需尽快申请，先到先得，4/1 前须归还**——申请入口在 AIUI Studio 账户菜单「样机申请」：https://www.xmplus.cn/lite/10992112061662208 ，赛事页 https://spatialjoy.rokid.com ）
- 推送：Rokid AI App 或 `npx aix install`（ADB）；眼镜按键 = 上/下/确认/返回，另有「乐奇」语音唤醒 + 头部手势（Page 内 `enableWorldAwareness()`）
- 真机验证清单：cook-coach 在根目录 `BLOCKERS.md`「真机到位后第一批要验的」+「真机验证清单」（第 2 周新增：三个模型入口的输出质量、口述自创的听写窗口、备料提醒会不会太啰嗦）；life-commentator 的在其 AGENTS.md「未验证」一节
- 录视频必须用**眼镜自带录屏**（提交硬性要求），分镜脚本见 `life-commentator/docs/提审材料.md` §6

## 时间红线

- **2027-01-28 18:00**：赛事系统材料提交截止（智能体商店提审 + 100 字测试说明 + 作品介绍 PPT + 真机视频 + Rokid 社区发帖 https://vip.rokid.com 带话题 `#SpatialJoy 26全球开发大赛#`）
- 每周四 18:00 榜单更新；综合榜 TOP5 有周奖金
- 决赛为线下路演（2027-03 中旬，缺席视为弃权）；样机归还截止 2027-04-01

## 联系上下文缺口时

作者：仓库所有者（个人参赛）。仓库：`github.com/996Code/Rokid-AI`。赛事信息页：https://spatialjoy.rokid.com/2026/rules（SPA，需浏览器渲染）。AIUI Studio：https://aiui.rokid.com（作者账号登录；可在线预览运行时、绑定工程提审商店；工作流与导入方式见 `docs/platform-notes.md`「在线 / 真机」）。

## 只有作者本人能做的事（不要浪费时间模拟）

这些环节需要作者的人类账号/物理在场，智能体把材料准备到位即可，并在对应 commit/文档里标注「待作者执行」：

1. **申请样机**（赛事系统，先到先得；当前最紧急）
2. AIUI Studio 登录、绑定工程、**智能体商店提审**
3. 社区发帖（vip.rokid.com）、视频号/小红书发布（作者账号；发布前文案已备好在各项目 `docs/提审材料.md`）
4. 真机上的最终验收与真机录屏（设备操作）
5. 赛事系统最终「提交」按钮、线下路演出席

## 环境与 git 身份

- Node ≥ 20；每个项目 `npm install` 后即可 `npm run verify`
- 首次 commit 前：`git config user.name "dev-agent"`、`git config user.email "<你的机器人邮箱>"`（本仓库不做强制校验，但历史要能区分人机）
- 本机 SSH 密钥未被 GitHub 接受、`gh` 未安装：clone/push 走 HTTPS（`https://github.com/996Code/Rokid-AI.git`，凭据在 Git Credential Manager 里）

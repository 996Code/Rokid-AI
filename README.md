# Rokid-AI · Spatial Joy 2026 参赛项目仓库

作者：尹锦涛（个人参赛）· AI 赛道（AIUI 智能体）· **两份策划案均已过审（2026-12-31）**

| 项目 | 状态 | 说明 |
|---|---|---|
| [`cook-coach/`](cook-coach/) | 🔨 **开发主战场** | 跟做教练——厨房免手跟做智能体（生活类）。骨架就绪（0 诊断 / 26 测试），开发计划见其 `AGENTS.md` |
| [`life-commentator/`](life-commentator/) | ✅ v0.1 冻结待真机 | 生活解说员——六种风格 + 连续直播的娱乐解说智能体（娱乐类）。67 测试全绿、已打包，等样机验证 |
| ~~street-guide~~ | ❌ 策划案被拒，不入库 | 街景讲解员：审核意见「完全依赖多模态模型返回 / 与官方 AI 助手重叠度极高」。可复用代码已收割进 cook-coach（本地仍有备份） |

## 给接手开发的重磅上下文

1. **先读根目录 [`AGENTS.md`](AGENTS.md)**——24 小时接手开发的操作手册（工作流、红线、验收标准）。
2. 平台深坑与验证方法：[`docs/platform-notes.md`](docs/platform-notes.md)
3. 赛事背景、时间线、审核反馈、榜单调研：[`docs/competition.md`](docs/competition.md)

## 提交纪律

- 本仓库直接 push（main 分支），commit message 用中文、说清 why
- `node_modules/`、`dist/` 不入库；`.aixignore` 已配置好打包排除
- 时间红线：**2027-01-28 18:00** 前完成商店提审 + 赛事系统材料提交

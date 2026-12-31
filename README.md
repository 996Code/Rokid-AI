# Rokid-AI · Spatial Joy 2026 参赛作品

Rokid 眼镜（AIUI / Ink 运行时）上的两个智能体工程。

| 工程 | 说明 |
|---|---|
| [`cook-coach/`](cook-coach/) | **跟做教练**（生活类）——厨房免手跟做：说菜名，眼镜逐步显示 + 语音朗读 + 自动计时，点头 / 摇头 / 语音推进，从开火陪到出锅。内置 50 道家常菜；主链路零模型依赖（菜谱库 + 状态机 + 多计时器），大模型只做可降级的增强：问一句、口述自创菜谱、出锅小结；视觉是辅助——说「看一眼」拍锅中画面判断熟没熟，说「看看能做什么」认食材推荐菜，只在你开口时拍 |
| [`life-commentator/`](life-commentator/) | **生活解说员**（娱乐类）——把眼前正在发生的事解说成足球赛事、动物世界、美食纪录片、新闻联播等六种风格，支持连续直播与名场面收藏 |

## 开发

Node ≥ 20。每个工程目录内：

```bash
npm install
npm run verify    # aix check（必须 0 诊断）+ node --test
npm run preview   # 本地 Ink 运行时预览（浏览器，带眼镜按键模拟）
npm run pack      # dist/<工程名>.aix
```

平台要点与深坑见 [`docs/platform-notes.md`](docs/platform-notes.md)；各工程的开发约定与测试写法见其目录下的 `AGENTS.md`。

## 提交约定

直接 push `main`，commit message 用中文、说清 why；`node_modules/`、`dist/` 不入库。

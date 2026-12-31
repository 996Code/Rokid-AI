# data/ —— 跟做教练的数据层

代码不认识任何一道菜；菜谱、可调参数、播报文案、模型提示词都在这里。**改数据不改代码。**

```
data/
├── config.js          全部可调参数 + 播报文案（真机调优只改这个文件）
├── prompts.js         模型入口的提示词（问一句 / 整理菜谱 / 一句话小结 / 看一眼 / 看食材），{占位符} 由 config.fill 填
└── recipes/
    ├── _template.js   新菜谱模板（不会打进包）
    ├── tomato-egg.js  一道菜一个文件，默认导出菜谱对象
    └── index.js       清单：新菜谱在这里登记一行（顺序 = 主页默认顺序）
```

## 新增一道菜

1. 复制 `recipes/_template.js` → `recipes/<id>.js`（id 用小写字母 / 数字 / 连字符，如 `mapo-tofu`）
2. 按下面的字段说明填写
3. `npm run data:check -- --only <id>` 先查这一道
4. 在 `recipes/index.js` 加一行 `import`，放进 `RECIPES`
5. `npm run data:check` —— 必须 0 error 0 warning（默认 strict）
6. `npm run preview` 主页看一眼菜名和一行简介的长度
7. commit（消息里写「估算」还是「已核对」）

## 字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` / `name` | ✓ | id 唯一；name 用于语音「跟做番茄炒蛋」的匹配，别太长（说菜名切菜时要求听到的和菜名一致或只长 2 字以内） |
| `tags[]` | | 从 `config.js` 的 `recipeTags` 里选；主页分类条按它分组，一道菜可以属于多类 |
| `minutes` | ✓ | 总时长（分钟），**必须 ≥ 所有计时之和** |
| `ingredients[]` | ✓ | `{ name, amount }`；**name 要在某个步骤的 action 里原样出现**（「列了没用到」会被警告） |
| `steps[].action` | ✓ | 做什么，≤ 26 字（单绿屏 22px 大字一行约 20 字） |
| `steps[].heat` | | 大火 / 中火 / 小火 / 关火 |
| `steps[].tip` | 建议 | 「怎么判断到位」。**有计时的步骤必须写**——到点前看着它比看表准 |
| `steps[].seconds` | | 简写：一个计时器。到点是否自动进下一步由 `config.step.advanceOnDone` 决定，本步想例外就加 `advanceOnDone: true/false` |
| `steps[].timers[]` | | 一步 0–2 个计时器的显式写法（与 `seconds` 二选一）：`{ label, seconds, remind?, advanceOnDone? }`，**缺省只提醒不推进**；两个以上每个都要有 `label` |
| `qa[]` | 建议 | 离线问答（`{ q, a }`）。会作为上下文喂给「问一句」的模型；模型不可用时降级读当前步骤的 tip |

## 自动推进是怎么回事

`seconds` 简写的步骤到点后：`config.step.advanceOnDone = true` → 语音提醒 + 自动进下一步（整道菜从开火到出锅不用推进）；`false` → 只提醒，点头 / 说「下一步」才推进。用户已经翻去别的步骤时**永远只提醒不拉回**。显式 `timers[]` 永远按每个计时器自己写的来。

**自动推进只给「固定时长」的步骤**（炒一分钟、腌十分钟、炖半小时）。**「等状态」的步骤——水烧开、饺子浮起、煎到金黄、汁收浓——到没到要看锅，时间只是参考，必须写 `advanceOnDone: false`**，否则水还没开就自动跳到「下面条」。`config.lint.waitStateWords` 列了这些词，`data:check` 见到「等状态的词 + 自动推进」会告警（strict 下即失败）。

| 步骤类型 | 例子 | 写法 |
|---|---|---|
| 固定时长 | 下锅炒 1 分钟、腌 10 分钟、小火炖 50 分钟 | `seconds: N`（自动推进）；长炖煮用 `timers: [{ label, seconds }]`（只提醒） |
| 等状态 | 两碗水烧开、煮到饺子全浮起、大火收汁 | `seconds: N, advanceOnDone: false`（到点只提醒） |

## 备料提醒用到数据层哪一项

进入新步骤时，`recipes.newIngredientsNext` 看下一步的 action 里有没有之前步骤没出现过的食材名（`config.step.prepIgnore` 里的常备品不算），有就多说一句「下一步用到 X，先备好」。所以**食材名要和 action 里的写法完全一致**，否则提醒不出来。

## 核对流程（完成标准要求「50 道菜谱经实际烹饪核对」）

**目前 50 道菜的时间全部是估算**，没有一道在真灶上核过；起草时标出来的不确定点（熟透时长、油温、炖煮时间……）汇总在仓库根目录 `BLOCKERS.md`「50 道菜真灶核对清单」。核对 = 戴上眼镜真做一遍：哪一步到点时还没到位 / 早到位了，就改那一步的 `seconds`，并把当时判断的依据写进 `tip`。改完 `data:check` 过、commit 标「已核对」。优先核对前 10 道（主页最前面的番茄炒蛋 / 紫菜蛋花汤 / 炒青菜 + 快手小炒）——评委和用户最先碰到的就是这些。

## `npm run data:check` 查什么

schema（运行时也查，坏数据直接起不来）+ 内容 lint + 清单核对。默认 `--strict`，warning 也算失败；`-- --only <id>` 只查一道（不查清单，加菜时先查这一道再登记）。

# data/ —— 跟做教练的数据层

代码不认识任何一道菜；菜谱、可调参数、播报文案都在这里。**改数据不改代码。**

```
data/
├── config.js          全部可调参数 + 播报文案（真机调优只改这个文件）
└── recipes/
    ├── _template.js   新菜谱模板（不会打进包）
    ├── tomato-egg.js  一道菜一个文件，默认导出菜谱对象
    └── index.js       清单：新菜谱在这里登记一行
```

## 新增一道菜

1. 复制 `recipes/_template.js` → `recipes/<id>.js`（id 用小写字母 / 数字 / 连字符，如 `mapo-tofu`）
2. 按下面的字段说明填写
3. 在 `recipes/index.js` 加一行 `import`，放进 `RECIPES`
4. `npm run data:check` —— 必须 0 error；warning 逐条看
5. `npm run preview` 主页看一眼菜名和一行简介的长度
6. commit（消息里写「估算」还是「已核对」）

## 字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` / `name` | ✓ | id 唯一；name 用于语音「跟做番茄炒蛋」的匹配，别太长 |
| `tags[]` | | 从 `config.js` 的 `recipeTags` 里选；主页按它筛选 |
| `minutes` | ✓ | 总时长（分钟），**必须 ≥ 所有计时之和** |
| `ingredients[]` | ✓ | `{ name, amount }`；**name 要在某个步骤的 action 里原样出现**（「列了没用到」会被警告） |
| `steps[].action` | ✓ | 做什么，≤ 26 字（单绿屏 22px 大字一行约 20 字） |
| `steps[].heat` | | 大火 / 中火 / 小火 / 关火 |
| `steps[].tip` | 建议 | 「怎么判断到位」。**有计时的步骤必须写**——到点前看着它比看表准 |
| `steps[].seconds` | | 简写：一个计时器。到点是否自动进下一步由 `config.step.advanceOnDone` 决定，本步想例外就加 `advanceOnDone: true/false` |
| `steps[].timers[]` | | 一步 0–2 个计时器的显式写法（与 `seconds` 二选一）：`{ label, seconds, remind?, advanceOnDone? }`，**缺省只提醒不推进**；两个以上每个都要有 `label` |
| `qa[]` | 建议 | 离线问答，模型不可用时「问一句」降级读步骤 tip，这些留作第 2 周参考 |

## 自动推进是怎么回事

`seconds` 简写的步骤到点后：`config.step.advanceOnDone = true` → 语音提醒 + 自动进下一步（整道菜从开火到出锅不用推进）；`false` → 只提醒，点头 / 说「下一步」才推进。用户已经翻去别的步骤时**永远只提醒不拉回**。显式 `timers[]` 永远按每个计时器自己写的来。

## 核对流程（完成标准要求「50 道菜谱经实际烹饪核对」）

目前的菜谱时间都是**估算**。核对 = 戴上眼镜真做一遍：哪一步到点时还没到位 / 早到位了，就改那一步的 `seconds`，并把当时判断的依据写进 `tip`。改完 `data:check` 过、commit 标「已核对」。

## `npm run data:check` 查什么

schema（运行时也查，坏数据直接起不来）+ 内容 lint + 清单核对。`-- --strict` 下 warning 也算失败——50 道齐了之后再开。

// 新菜谱模板：复制成 <id>.js（id 用小写字母 / 数字 / 连字符），再到 index.js 登记一行，然后跑 `npm run data:check`。
// 字段含义与写法见 data/README.md。本文件不会被打进包（.aixignore），也不会被 index.js 引用。
export default {
  id: 'dish-id',
  name: '菜名',
  tags: ['快手'],            // 从 data/config.js 的 recipeTags 里选，主页按它筛选 / 排序
  minutes: 10,               // 总时长（分钟），必须 ≥ 所有计时之和，否则 data:check 会警告
  ingredients: [
    { name: '食材', amount: '用量' },  // name 要在某个步骤的 action 里原样出现，否则警告（防「列了没用到」）
  ],
  steps: [
    // action 必填（≤ 26 字）；heat：大火 / 中火 / 小火 / 关火；tip 建议「怎么判断到位」，到点前看着它比看表准
    { action: '第一步，不计时', tip: '要点' },

    // 带计时（简写）：seconds = 一个计时器。到点是否自动进下一步由 config.step.advanceOnDone 决定；
    // 这一步想例外，就写 advanceOnDone（true / false）
    { action: '第二步，计时并自动推进', seconds: 60, heat: '大火', tip: '到什么状态算好', advanceOnDone: true },

    // 一步最多 2 个计时器（显式写法，与 seconds 二选一）：每个计时器各自决定 advanceOnDone，缺省只提醒不推进
    {
      action: '第三步，两个计时器',
      heat: '小火',
      timers: [
        { label: '翻面', seconds: 120, advanceOnDone: true },   // 有 label：到点说「翻面时间到」
        { label: '炖好', seconds: 600, remind: '该关火了' },      // remind：自定义到点提醒语（≤ 12 字）
      ],
      tip: '中途别开盖',
    },
  ],

  // 「问一句」的离线问答：模型不可用时降级读当前步骤 tip；这些留给第 2 周接入模型时的参考
  qa: [{ q: '常见问题', a: '一句话回答' }],
};

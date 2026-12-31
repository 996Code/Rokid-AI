// 土豆炖牛腩 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'potato-beef-stew',
  name: '土豆炖牛腩',
  tags: ['家常', '荤菜'],
  minutes: 120,
  ingredients: [
    { name: '牛腩', amount: '500 克' },
    { name: '土豆', amount: '2 个' },
    { name: '胡萝卜', amount: '1 根' },
    { name: '姜', amount: '3 片' },
    { name: '葱', amount: '1 根' },
    { name: '八角', amount: '1 个' },
    { name: '料酒', amount: '2 勺' },
    { name: '生抽', amount: '2 勺' },
    { name: '老抽', amount: '半勺' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '牛腩切 3 厘米块，土豆、胡萝卜切滚刀块', tip: '牛腩切大点炖完会缩，土豆切好泡水' },
    {
      action: '牛腩冷水下锅，加姜片、料酒焯水',
      heat: '大火',
      timers: [{ label: '焯好', seconds: 600, remind: '该撇沫捞牛腩了' }],
      tip: '水开后撇净浮沫，再煮 3 分钟捞出',
    },
    { action: '牛腩捞出，温水冲净沥干', tip: '一定要用温水冲，遇冷水肉会发紧' },
    { action: '锅中放少许油，下牛腩煸炒至微焦', seconds: 180, heat: '中火', tip: '表面焦黄出油就翻面，闻到肉香' },
    { action: '加姜、葱、八角、料酒、生抽、老抽炒匀', seconds: 60, heat: '中火', tip: '酒气散掉、每块都裹上酱色' },
    {
      action: '倒热水没过牛腩，烧开后小火炖',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 4500, remind: '该下土豆了' }],
      tip: '汤面微沸冒小泡，水少了补热水、别烧干',
    },
    {
      action: '下土豆、胡萝卜，继续小火炖',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 1200, remind: '该加盐了' }],
      tip: '土豆能用勺子压碎、牛腩软烂就好',
    },
    { action: '加盐调味，关火装碗', heat: '关火', tip: '盐最后放，牛腩才容易炖烂' },
  ],
  qa: [
    { q: '牛腩炖了很久还咬不动', a: '盐放早了肉会发紧，中途要加热水别加冷水，再继续炖 15 分钟。' },
    { q: '土豆炖化了怎么办', a: '土豆切大块、最后 20 分钟再放，别和牛腩一起从头炖。' },
  ],
};

// 红烧鸡块 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'braised-chicken',
  name: '红烧鸡块',
  tags: ['家常', '荤菜'],
  minutes: 60,
  ingredients: [
    { name: '鸡块', amount: '500 克（剁好）' },
    { name: '姜', amount: '3 片' },
    { name: '蒜', amount: '2 瓣' },
    { name: '葱', amount: '1 根' },
    { name: '八角', amount: '1 个' },
    { name: '料酒', amount: '2 勺' },
    { name: '生抽', amount: '2 勺' },
    { name: '老抽', amount: '半勺' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '鸡块冲净血水，姜切片，蒜拍碎', tip: '选鸡腿肉，炖出来比鸡胸嫩' },
    {
      action: '鸡块冷水下锅，加姜片、料酒焯水',
      heat: '大火',
      timers: [{ label: '焯好', seconds: 420, remind: '该撇沫捞鸡块了' }],
      tip: '水开后撇净浮沫，鸡肉变白就捞',
    },
    { action: '鸡块捞出，温水冲净沥干', tip: '冲到表面不滑，沥干水再下锅' },
    { action: '锅中放少许油，下鸡块煸炒至微黄', seconds: 180, heat: '中火', tip: '鸡皮微黄出油就翻面，闻到香味' },
    { action: '加姜、葱、蒜、八角、料酒、生抽、老抽炒匀', seconds: 60, heat: '中火', tip: '酒气散掉、每块都裹上酱色' },
    {
      action: '倒热水没过鸡块，烧开后小火炖',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 1800, remind: '该收汁了' }],
      tip: '汤面刚冒小泡，鸡块能用筷子轻松戳开',
    },
    {
      action: '加盐，大火收汁',
      heat: '大火',
      timers: [{ label: '收好', seconds: 300, remind: '该关火了' }],
      tip: '汤汁变稠、能裹住鸡块、冒大泡就好',
    },
    { action: '关火，撒葱花上桌', heat: '关火', tip: '趁热吃，凉了鸡块会发紧' },
  ],
  qa: [
    { q: '鸡块怎么才算熟透', a: '筷子能轻松戳透最厚的肉块、没有血水渗出，就熟透了。' },
    { q: '要不要加土豆', a: '可以，炖 15 分钟后放土豆块，和鸡块一起炖到软。' },
  ],
};

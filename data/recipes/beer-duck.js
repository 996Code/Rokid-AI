// 啤酒鸭 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'beer-duck',
  name: '啤酒鸭',
  tags: ['家常', '荤菜'],
  minutes: 85,
  ingredients: [
    { name: '鸭肉', amount: '500 克（剁块）' },
    { name: '啤酒', amount: '1 听（500 毫升）' },
    { name: '姜', amount: '3 片' },
    { name: '蒜', amount: '3 瓣' },
    { name: '干辣椒', amount: '2 个' },
    { name: '八角', amount: '1 个' },
    { name: '生抽', amount: '2 勺' },
    { name: '老抽', amount: '半勺' },
    { name: '料酒', amount: '1 勺' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '鸭肉冲净血水，姜切片，蒜拍碎', tip: '鸭皮肥油太多可以剪掉一点，不那么腻' },
    {
      action: '鸭肉冷水下锅，加姜片、料酒焯水',
      heat: '大火',
      timers: [{ label: '焯好', seconds: 600, remind: '该撇沫捞鸭肉了' }],
      tip: '水开后撇净浮沫，再煮 3 分钟捞出',
    },
    { action: '鸭肉捞出，温水冲净沥干', tip: '冲到没有浮沫，沥干水才不会炸油' },
    { action: '锅中放少许油，下鸭肉煸炒出油', seconds: 240, heat: '中火', tip: '鸭皮金黄出油就翻面，闻到香味' },
    { action: '加姜、蒜、干辣椒、八角、生抽、老抽炒香', seconds: 30, heat: '中火', tip: '闻到香料香、蒜微黄就好' },
    {
      action: '倒入啤酒没过鸭肉，烧开后小火炖',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 3000, remind: '该收汁了' }],
      tip: '保持微沸别翻滚，鸭皮发亮、肉戳得透',
    },
    {
      action: '加盐，大火收汁',
      heat: '大火',
      timers: [{ label: '收好', seconds: 480, remind: '该关火了' }],
      tip: '汤汁变稠、能裹住鸭块、冒大泡就好',
    },
    { action: '关火，装盘上桌', heat: '关火', tip: '留点汤汁，鸭肉蘸着吃不柴' },
  ],
  qa: [
    { q: '啤酒要没过鸭肉吗', a: '最好没过，不够就加半碗热水，中途别加冷水。' },
    { q: '鸭肉腥味重怎么办', a: '焯水时多放姜片和料酒，煸出油再炖，腥味就轻了。' },
  ],
};

// 红烧排骨 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'braised-ribs',
  name: '红烧排骨',
  tags: ['家常', '荤菜'],
  minutes: 75,
  ingredients: [
    { name: '排骨', amount: '500 克' },
    { name: '姜', amount: '3 片' },
    { name: '葱', amount: '1 根' },
    { name: '八角', amount: '1 个' },
    { name: '冰糖', amount: '1 小把' },
    { name: '生抽', amount: '2 勺' },
    { name: '老抽', amount: '半勺' },
    { name: '料酒', amount: '2 勺' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '排骨冲净血水，姜切片、葱打结', tip: '血水冲到水变清，炖出来才没腥味' },
    {
      action: '排骨冷水下锅，加姜片、料酒焯水',
      heat: '大火',
      timers: [{ label: '焯好', seconds: 600, remind: '该撇沫捞排骨了' }],
      tip: '水开后撇净浮沫，再煮 2 分钟捞出',
    },
    { action: '排骨捞出，温水冲净沥干', tip: '温水冲净浮沫，表面摸着不发滑' },
    { action: '锅中放少许油，下排骨煎至两面黄', seconds: 180, heat: '中火', tip: '表面微焦发黄就翻面，闻到焦香' },
    { action: '加姜、葱、八角、料酒、生抽、老抽、冰糖炒匀', seconds: 60, heat: '中火', tip: '冰糖炒化、每块排骨都裹上酱色' },
    {
      action: '倒热水没过排骨，烧开后小火炖',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 2400, remind: '该收汁了' }],
      tip: '汤面微沸冒小泡，筷子能戳进肉就烂了',
    },
    {
      action: '加盐，大火收汁',
      heat: '大火',
      timers: [{ label: '收好', seconds: 480, remind: '该关火了' }],
      tip: '汤汁浓稠、能裹住排骨、冒大泡就好',
    },
    { action: '关火，装盘上桌', heat: '关火', tip: '留点汤汁拌饭，趁热吃' },
  ],
  qa: [
    { q: '排骨要不要焯水', a: '要。冷水下锅煮出血沫，捞出用温水冲，炖出来才没腥味。' },
    { q: '炖多久排骨才烂', a: '小火 40 分钟左右，筷子能轻松戳进肉就行，没烂就加热水再炖。' },
  ],
};

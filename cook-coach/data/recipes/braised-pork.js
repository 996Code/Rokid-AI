// 红烧肉 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'braised-pork',
  name: '红烧肉',
  tags: ['家常', '荤菜'],
  minutes: 90,
  ingredients: [
    { name: '五花肉', amount: '500 克' },
    { name: '冰糖', amount: '1 小把' },
    { name: '姜', amount: '3 片' },
    { name: '葱', amount: '1 根' },
    { name: '八角', amount: '1 个' },
    { name: '生抽', amount: '2 勺' },
    { name: '老抽', amount: '半勺' },
    { name: '料酒', amount: '2 勺' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '五花肉切 3 厘米块，姜切片、葱打结', tip: '切得大小一致，炖出来才软烂均匀' },
    {
      action: '五花肉冷水下锅，加姜、料酒焯水',
      heat: '大火',
      timers: [{ label: '焯好', seconds: 720, remind: '该撇沫捞肉了' }],
      tip: '水开后浮沫变白不再增多，撇净就捞',
    },
    { action: '五花肉捞出，温水冲净沥干', tip: '冲到表面不滑不黏，沥干下锅不炸油' },
    { action: '锅洗净烧干，放少许油和冰糖炒糖色', seconds: 120, heat: '小火', tip: '冰糖化开变枣红色、冒小泡就下肉' },
    { action: '下五花肉翻炒，裹匀糖色', seconds: 120, heat: '中火', tip: '每块都上色、边缘微焦、锅里出油' },
    { action: '加姜、葱、八角、生抽、老抽、料酒炒香', heat: '中火', tip: '酒气散掉、闻到酱香就行' },
    {
      action: '倒热水没过肉，烧开后转小火炖',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 3000, remind: '该收汁了' }],
      tip: '保持微沸冒小泡，筷子能戳透肉皮就炖好',
    },
    {
      action: '加盐，大火收汁',
      heat: '大火',
      timers: [{ label: '收好', seconds: 480, remind: '该关火了' }],
      tip: '汤汁变稠、能挂在肉上、冒大泡就关火',
    },
    { action: '关火，装盘上桌', heat: '关火', tip: '趁热吃，凉了油会凝住' },
  ],
  qa: [
    { q: '糖色炒糊了怎么办', a: '糖色发黑冒烟就是糊了，会发苦，倒掉刷锅重炒，颜色宁浅勿深。' },
    { q: '汤汁收干了肉还没烂', a: '加热水继续炖 10 分钟，下次水一次加够、火再小一点。' },
  ],
};

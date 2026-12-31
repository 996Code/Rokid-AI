// 可乐鸡翅 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'cola-chicken-wings',
  name: '可乐鸡翅',
  tags: ['家常', '荤菜'],
  minutes: 40,
  ingredients: [
    { name: '鸡翅', amount: '500 克（约 10 只）' },
    { name: '可乐', amount: '1 听（约 330 毫升）' },
    { name: '姜', amount: '3 片' },
    { name: '生抽', amount: '2 勺' },
    { name: '老抽', amount: '半勺' },
    { name: '料酒', amount: '1 勺' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '鸡翅洗净，两面各划两刀，姜切片', tip: '刀口划深一点，炖的时候才入味' },
    {
      action: '鸡翅冷水下锅，加姜片、料酒焯水',
      heat: '大火',
      timers: [{ label: '焯好', seconds: 420, remind: '该撇沫捞鸡翅了' }],
      tip: '水开后撇净浮沫，鸡翅变白没有血水就捞',
    },
    { action: '鸡翅捞出，温水冲净沥干', tip: '冲到表面不滑，沥干再煎不炸锅' },
    {
      action: '锅中放少许油，下鸡翅煎至两面金黄',
      heat: '中火',
      timers: [
        { label: '翻面', seconds: 150, remind: '该翻面了' },
        { label: '煎好', seconds: 300, remind: '该加调料了' },
      ],
      tip: '底面金黄、边缘焦脆再翻，别急着动',
    },
    { action: '加姜片、生抽、老抽和盐，翻炒匀', seconds: 30, heat: '中火', tip: '每块都裹上酱色，闻到酱香' },
    {
      action: '倒入可乐没过鸡翅，小火炖',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 900, remind: '该收汁了' }],
      tip: '汤面微沸冒小泡，筷子能轻松戳透就好',
    },
    { action: '大火收汁，不停翻动', seconds: 180, advanceOnDone: false, heat: '大火', tip: '汤汁变稠发亮、能挂住鸡翅就关火' },
    { action: '关火，装盘上桌', heat: '关火', tip: '汤汁别收太干，留一点蘸着吃' },
  ],
  qa: [
    { q: '可乐要用普通的吗', a: '要用含糖的普通可乐，无糖可乐上不了色也没有甜味。' },
    { q: '汤汁收干了发苦', a: '可乐糖多很容易烧干，汁变稠发亮就关火，最后要盯着。' },
  ],
};

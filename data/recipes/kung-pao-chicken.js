// 宫保鸡丁 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'kung-pao-chicken',
  name: '宫保鸡丁',
  tags: ['家常', '荤菜'],
  minutes: 25,
  ingredients: [
    { name: '鸡胸肉', amount: '300 克' },
    { name: '花生米', amount: '1 小把（炸熟的）' },
    { name: '干辣椒', amount: '6 个' },
    { name: '花椒', amount: '1 小撮' },
    { name: '葱', amount: '1 根' },
    { name: '姜', amount: '2 片' },
    { name: '蒜', amount: '2 瓣' },
    { name: '料酒', amount: '1 勺' },
    { name: '生抽', amount: '2 勺' },
    { name: '糖', amount: '1 勺半' },
    { name: '醋', amount: '1 勺半' },
    { name: '淀粉', amount: '1 勺半' },
    { name: '清水', amount: '2 勺' },
  ],
  steps: [
    {
      action: '鸡胸肉切丁，加料酒、生抽、淀粉抓匀腌 10 分钟',
      timers: [{ label: '腌好', seconds: 600, remind: '鸡丁腌好了' }],
      tip: '鸡丁切成拇指头大小，抓到表面发黏',
    },
    { action: '葱姜蒜切末，干辣椒剪段去籽', tip: '辣椒籽去干净，炒时不容易糊' },
    { action: '调宫保汁：糖、醋、生抽、淀粉加清水拌匀', tip: '糖醋一样多，搅到糖化开；等腌好提醒再开火' },
    { action: '热锅倒油，下鸡丁滑散炒至全白盛出', seconds: 120, heat: '中火', tip: '掰开最大的一块，没有透明感就是熟了' },
    { action: '补少许油，下花椒、干辣椒、葱姜蒜末', seconds: 30, heat: '小火', tip: '辣椒变棕红、闻到麻辣香就马上下一步' },
    { action: '倒回鸡丁，淋宫保汁翻炒', seconds: 30, heat: '大火', tip: '汁变亮、能挂在鸡丁上就好了' },
    { action: '加花生米翻匀，关火装盘', heat: '关火', tip: '花生米最后放才脆，别再炒' },
  ],
  qa: [
    { q: '鸡丁炒老了', a: '鸡丁别切太小，下锅后中火快炒，变白就盛出别恋战。' },
    { q: '能用鸡腿肉吗', a: '可以，鸡腿肉更嫩不容易柴，炒的时间多半分钟。' },
  ],
};

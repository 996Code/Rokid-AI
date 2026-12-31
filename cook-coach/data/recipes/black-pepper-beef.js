// 黑椒牛柳 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'black-pepper-beef',
  name: '黑椒牛柳',
  tags: ['家常', '荤菜'],
  minutes: 25,
  ingredients: [
    { name: '牛里脊', amount: '300 克' },
    { name: '洋葱', amount: '半个' },
    { name: '蒜', amount: '2 瓣' },
    { name: '黑胡椒', amount: '1 小勺（现磨）' },
    { name: '蚝油', amount: '1 勺' },
    { name: '生抽', amount: '1 勺' },
    { name: '料酒', amount: '1 勺' },
    { name: '淀粉', amount: '1 勺' },
    { name: '糖', amount: '少许' },
    { name: '清水', amount: '2 勺' },
  ],
  steps: [
    {
      action: '牛里脊逆纹切条，加料酒、生抽、淀粉腌 10 分钟',
      timers: [{ label: '腌好', seconds: 600, remind: '牛柳腌好了' }],
      tip: '逆着纹路切、条和筷子一样粗，肉才不柴',
    },
    { action: '洋葱切丝，蒜切片，黑胡椒碾碎', tip: '洋葱逆纹切丝不散，胡椒现磨的更香' },
    { action: '调黑椒汁：蚝油、生抽、糖、黑胡椒加清水拌匀', tip: '搅到糖和蚝油化开、没有沉淀；等腌好提醒再开火' },
    { action: '热锅倒油，下蒜片和牛柳快炒到变色盛出', seconds: 90, heat: '大火', tip: '油面起波纹再下锅；牛柳全部变褐、不见红就盛' },
    { action: '补少许油，下洋葱丝炒到微软透明', seconds: 60, heat: '中火', tip: '洋葱丝变软、边缘微透明、闻到甜香就好' },
    { action: '倒回牛柳，淋入黑椒汁快速翻匀', seconds: 30, heat: '大火', tip: '汁裹住牛柳、锅里不见汤汁就关火' },
    { action: '关火装盘，再磨一点黑胡椒', heat: '关火', tip: '最后撒的胡椒是香气关键，别省' },
  ],
  qa: [
    { q: '牛柳炒老了嚼不动', a: '一定逆纹切、腌够 10 分钟，下锅大火快炒，变色就盛出。' },
    { q: '没有现磨黑胡椒', a: '用黑胡椒粉代替，出锅前撒，用量减半。' },
  ],
};

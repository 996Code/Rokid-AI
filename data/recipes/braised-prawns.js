// 油焖大虾 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'braised-prawns',
  name: '油焖大虾',
  tags: ['家常', '荤菜'],
  minutes: 20,
  ingredients: [
    { name: '大虾', amount: '500 克（约 12 只）' },
    { name: '葱', amount: '1 根' },
    { name: '姜', amount: '2 片' },
    { name: '蒜', amount: '2 瓣' },
    { name: '食用油', amount: '2 勺' },
    { name: '料酒', amount: '1 勺' },
    { name: '生抽', amount: '1 勺' },
    { name: '糖', amount: '1 勺' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '大虾剪须开背挑出虾线，葱姜蒜切末', tip: '剪刀从虾背剪开，虾线一拉就出来' },
    { action: '锅中放 2 勺食用油，下大虾煎至两面红', seconds: 180, heat: '中火', tip: '虾变红弯曲、油色发红就是虾油出来了' },
    { action: '加葱姜蒜末爆香', seconds: 15, heat: '中火', tip: '闻到蒜香、葱末微黄就好' },
    { action: '加料酒、生抽、糖、盐和小半碗水', heat: '中火', tip: '糖盐化开、汤汁冒小泡' },
    { action: '盖上锅盖，中火焖 3 分钟', seconds: 180, heat: '中火', tip: '虾全部变红、弯成弓形就熟了，别焖久' },
    { action: '开盖，大火收汁', seconds: 60, advanceOnDone: false, heat: '大火', tip: '汤汁变稠、能挂住虾、锅底冒大泡就好' },
    { action: '关火，装盘，浇上汤汁', heat: '关火', tip: '虾趁热吃，凉了皮不好剥' },
  ],
  qa: [
    { q: '虾怎么判断熟了', a: '虾身全部变红、弯成弓形就是熟了，焖 3 分钟足够。' },
    { q: '可以加番茄酱吗', a: '可以，加 1 勺番茄酱颜色更红亮，糖就减到半勺。' },
  ],
};

// 回锅肉 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'twice-cooked-pork',
  name: '回锅肉',
  tags: ['家常', '荤菜'],
  minutes: 45,
  ingredients: [
    { name: '五花肉', amount: '500 克（带皮）' },
    { name: '姜', amount: '3 片' },
    { name: '料酒', amount: '1 勺' },
    { name: '豆瓣酱', amount: '1 勺' },
    { name: '甜面酱', amount: '半勺' },
    { name: '蒜苗', amount: '2 根' },
    { name: '糖', amount: '少许' },
  ],
  steps: [
    {
      action: '五花肉冷水下锅，加姜片、料酒煮开',
      heat: '大火',
      timers: [{ label: '煮开', seconds: 420, remind: '水该开了' }],
      tip: '锅底冒密集小泡、响声变大就是开了',
    },
    {
      action: '撇净浮沫，转中火加盖煮 20 分钟',
      heat: '中火',
      timers: [{ label: '肉煮好', seconds: 1200, remind: '该捞肉了' }],
      tip: '筷子能不费力插透肉皮、没血水就熟了',
    },
    { action: '筷子能插透后捞出放凉，切薄片', tip: '晾到不烫手再切，约硬币厚、越薄越好' },
    { action: '蒜苗斜切段，蒜白蒜叶分开放；豆瓣酱剁细', tip: '豆瓣酱剁细，炒时才容易出红油' },
    { action: '热锅少油，下肉片煸到卷曲出油', seconds: 90, heat: '中火', tip: '肉片边缘卷成小窝、油变清亮就到位了' },
    { action: '把肉推到锅边，下豆瓣酱、甜面酱炒出红油', seconds: 30, heat: '小火', tip: '闻到酱香、油变红就好，别炒糊发苦' },
    { action: '下蒜白炒几下，再下蒜叶、糖翻匀', seconds: 30, heat: '大火', tip: '蒜叶刚变深绿、塌下去就可以关火' },
    { action: '关火装盘', heat: '关火', tip: '回锅肉要趁热吃，凉了肉片会发硬' },
  ],
  qa: [
    { q: '肉片切不薄怎么办', a: '肉晾凉或冷藏十分钟再切，刀蘸点水，一刀到底别来回拉。' },
    { q: '没有甜面酱怎么办', a: '可以不加，豆瓣酱多一点，再补半勺糖提味。' },
  ],
};

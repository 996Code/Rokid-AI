// 红烧狮子头 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'lion-head-meatballs',
  name: '红烧狮子头',
  tags: ['家常', '荤菜'],
  minutes: 70,
  ingredients: [
    { name: '猪肉馅', amount: '500 克（三肥七瘦）' },
    { name: '马蹄', amount: '4 个' },
    { name: '姜', amount: '2 片' },
    { name: '葱', amount: '1 根' },
    { name: '鸡蛋', amount: '1 个' },
    { name: '淀粉', amount: '1 勺' },
    { name: '料酒', amount: '1 勺' },
    { name: '生抽', amount: '2 勺' },
    { name: '老抽', amount: '半勺' },
    { name: '糖', amount: '1 勺' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '马蹄切碎，姜切末，葱切花', tip: '马蹄切细丁，吃起来脆、丸子又不散' },
    { action: '猪肉馅加马蹄、姜、葱、鸡蛋、淀粉、料酒、盐搅匀', tip: '顺一个方向搅到肉馅发黏、能抱团' },
    { action: '肉馅来回摔打，团成 4 个大丸子', tip: '表面摔到光滑发黏，下锅才不散' },
    { action: '锅中多放油，下丸子煎至定型金黄', seconds: 240, advanceOnDone: false, heat: '中火', tip: '一面金黄结壳再轻轻翻动，别急着铲' },
    { action: '倒掉余油，加热水、生抽、老抽、糖没过丸子', heat: '大火', tip: '水要没过丸子大半，不够再补热水' },
    {
      action: '烧开后转小火炖 45 分钟',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 2700, remind: '该收汁了' }],
      tip: '汤面微沸冒小泡，筷子能戳透丸子就好',
    },
    { action: '大火收汁，把汤汁浇在丸子上', seconds: 180, advanceOnDone: false, heat: '大火', tip: '汤汁变稠、能挂住勺背就好' },
    { action: '关火，装盘上桌', heat: '关火', tip: '丸子软嫩、一夹就开，趁热吃' },
  ],
  qa: [
    { q: '丸子一下锅就散', a: '肉馅要搅到发黏、多摔打几下，煎到结壳再加汤，别急着翻。' },
    { q: '没有马蹄怎么办', a: '用藕丁或山药丁代替，脆的口感差不多。' },
  ],
};

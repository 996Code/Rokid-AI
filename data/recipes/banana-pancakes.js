// 香蕉松饼 · 快手早餐（无泡打粉版）。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'banana-pancakes',
  name: '香蕉松饼',
  tags: ['早餐'],
  minutes: 15,
  ingredients: [
    { name: '香蕉', amount: '1 根（熟透带黑点的）' },
    { name: '鸡蛋', amount: '1 个' },
    { name: '牛奶', amount: '3 勺' },
    { name: '糖', amount: '半勺（可不加）' },
    { name: '面粉', amount: '4 勺' },
  ],
  steps: [
    { action: '香蕉去皮压泥，鸡蛋打散', tip: '香蕉表皮有黑点最甜，压到没大块' },
    { action: '香蕉泥加鸡蛋、牛奶、糖搅匀', tip: '搅到看不见蛋清、颜色均匀' },
    { action: '倒入面粉，搅到没干粉就停', tip: '面糊像酸奶能缓慢流动，别使劲搅' },
    { action: '不粘锅小火预热半分钟', seconds: 30, heat: '小火', tip: '滴水能滚动、锅不冒烟就是温度对' },
    { action: '舀一勺面糊摊成小圆饼', seconds: 90, heat: '小火', tip: '表面冒小泡、边缘凝固不再湿就翻面' },
    { action: '翻面再煎半分钟出锅', seconds: 30, heat: '小火', tip: '两面金黄、按下去回弹就熟了' },
    { action: '面糊全部煎完，关火装盘', heat: '关火', tip: '锅太热就先离火晾几秒，再摊下一张' },
  ],
  qa: [
    { q: '松饼为什么发硬', a: '面粉搅太久会上劲，搅到没干粉就停；小火慢煎别煎过头。' },
    { q: '面糊太稠摊不开', a: '一勺一勺加牛奶，调到能缓慢流动的酸奶状。' },
  ],
};

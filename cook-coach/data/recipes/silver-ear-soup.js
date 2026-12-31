// 银耳莲子羹 · 甜品汤，长炖煮。时间为估算，未经真灶核对（核对流程见 data/README.md）。
// 泡发是「提前做」的备料，故意不挂计时：用户若已提前泡好直接下一步，不会在一小时后收到「该撕银耳了」的误提醒。
export default {
  id: 'silver-ear-soup',
  name: '银耳莲子羹',
  tags: ['甜品', '汤'],
  minutes: 130,
  ingredients: [
    { name: '银耳', amount: '半朵（干）' },
    { name: '莲子', amount: '1 把' },
    { name: '红枣', amount: '6 颗' },
    { name: '枸杞', amount: '1 小把' },
    { name: '冰糖', amount: '1 勺' },
  ],
  steps: [
    { action: '银耳提前一小时冷水泡发', tip: '泡到完全舒展、颜色发白、捏着软有弹性' },
    { action: '银耳去黄蒂撕小朵，莲子红枣洗净', tip: '撕得越碎越容易出胶' },
    { action: '银耳莲子红枣加足水，大火煮开', seconds: 240, advanceOnDone: false, heat: '大火', tip: '水量没过食材三倍，水面翻大泡就是开了' },
    {
      action: '转小火慢炖到银耳出胶',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 2700, remind: '该放冰糖了' }],
      tip: '汤变稠、能挂勺就是出胶了，中途别开盖加水',
    },
    {
      action: '放冰糖和枸杞，再炖十分钟',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 600, remind: '该关火了' }],
      tip: '冰糖化开、汤色微黄透亮就好',
    },
    { action: '关火，盛出趁热喝或放凉', heat: '关火', tip: '盖上焖十分钟汤更稠' },
  ],
  qa: [
    { q: '炖了很久还是不出胶', a: '银耳要泡透、撕得越碎越出胶，水别加太多，小火保持微沸。' },
    { q: '莲子要不要提前泡', a: '干莲子提前泡半小时更容易煮软，新鲜莲子可以直接下锅。' },
  ],
};

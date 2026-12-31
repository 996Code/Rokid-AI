// 葱油拌面 · 家常主食。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'scallion-noodles',
  name: '葱油拌面',
  tags: ['主食'],
  minutes: 15,
  ingredients: [
    { name: '小葱', amount: '1 把' },
    { name: '食用油', amount: '3 勺' },
    { name: '生抽', amount: '3 勺' },
    { name: '老抽', amount: '1 勺' },
    { name: '糖', amount: '半勺' },
    { name: '面条', amount: '1 把（约 200 克）' },
  ],
  steps: [
    { action: '小葱洗净切段，生抽老抽糖调匀', tip: '葱段沥干水，带水下油锅会溅油' },
    {
      action: '锅中倒食用油，放葱段小火慢熬',
      heat: '小火',
      timers: [{ label: '葱油', seconds: 300, remind: '看看葱段颜色' }],
      tip: '葱段焦黄、不再冒大泡就可以捞出',
    },
    { action: '捞出葱段，热葱油倒进酱汁里', heat: '关火', tip: '热油激出酱香，趁热倒进去搅匀' },
    { action: '另起一锅，多放些水烧开', seconds: 240, advanceOnDone: false, heat: '大火', tip: '水面翻大泡、水声变响就是开了' },
    { action: '水开下面条，中火煮到浮起', seconds: 180, advanceOnDone: false, heat: '中火', tip: '面条浮起、掰开中间没白芯就捞' },
    { action: '面条捞出沥干，倒进酱汁拌匀', heat: '关火', tip: '趁热拌，面条凉了容易坨' },
  ],
  qa: [
    { q: '葱段炸糊了怎么办', a: '发黑就有苦味，这锅油别用了，换油重熬；一定要小火、守着别走开。' },
    { q: '面条怎么不坨', a: '煮好立刻捞出沥干拌上酱汁，别泡在水里等。' },
  ],
};

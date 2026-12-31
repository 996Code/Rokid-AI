// 香菇鸡汤 · 家常汤。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'chicken-mushroom-soup',
  name: '香菇鸡汤',
  tags: ['家常', '汤'],
  minutes: 70,
  ingredients: [
    { name: '鸡肉', amount: '半只（约 750 克）' },
    { name: '香菇', amount: '6 朵（干的先泡发）' },
    { name: '姜', amount: '4 片' },
    { name: '料酒', amount: '1 勺' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '鸡肉洗净剁块，泡软的香菇切片', tip: '干香菇要提前用温水泡 1 小时，捏着软弹' },
    {
      action: '鸡肉冷水下锅，加姜片料酒焯水',
      heat: '大火',
      timers: [{ label: '焯好', seconds: 300, remind: '该捞鸡块了' }],
      tip: '水开、灰褐色浮沫浮满水面就能捞',
    },
    { action: '倒掉焯水，鸡块温水冲净放回锅', tip: '用温水冲，冷水一激肉就发柴' },
    { action: '加姜片、香菇和开水没过鸡块，烧开', seconds: 180, advanceOnDone: false, heat: '大火', tip: '汤面翻滚就是开了；水一次加够别中途添' },
    {
      action: '撇净浮沫，转小火慢炖',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 3600, remind: '该加盐了' }],
      tip: '保持微沸，汤面刚冒小泡就行，别翻滚',
    },
    { action: '加盐调味，尝一口', heat: '关火', tip: '筷子能轻松戳进鸡肉，咸淡合适就出锅' },
  ],
  qa: [
    { q: '香菇用干的还是鲜的', a: '干的更香，提前用温水泡 1 小时；鲜香菇洗净切块直接用。' },
    { q: '炖多久鸡肉最嫩', a: '小火 1 小时筷子能戳透就够，久炖肉会散、汤会浑。' },
  ],
};

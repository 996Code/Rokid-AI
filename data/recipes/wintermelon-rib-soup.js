// 冬瓜排骨汤 · 家常汤。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'wintermelon-rib-soup',
  name: '冬瓜排骨汤',
  tags: ['家常', '汤'],
  minutes: 60,
  ingredients: [
    { name: '排骨', amount: '500 克' },
    { name: '冬瓜', amount: '500 克' },
    { name: '姜', amount: '4 片' },
    { name: '料酒', amount: '1 勺' },
    { name: '盐', amount: '少许' },
    { name: '葱花', amount: '少许' },
  ],
  steps: [
    { action: '排骨洗净，冬瓜去皮切厚块', tip: '冬瓜去瓤切 3 厘米块，太薄会炖化' },
    {
      action: '排骨冷水下锅，加姜片料酒焯水',
      heat: '大火',
      timers: [{ label: '焯好', seconds: 300, remind: '该捞排骨了' }],
      tip: '水开、灰褐色浮沫浮满水面就能捞',
    },
    { action: '倒掉焯水，排骨温水冲净放回锅', tip: '用温水冲，冷水一激肉就发柴' },
    { action: '加姜片和开水没过排骨，烧开', seconds: 180, advanceOnDone: false, heat: '大火', tip: '汤面翻滚就是开了；水一次加够别中途添' },
    {
      action: '撇净浮沫，转小火慢炖',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 1800, remind: '该放冬瓜了' }],
      tip: '保持微沸，汤面刚冒小泡就行，别翻滚',
    },
    {
      action: '下冬瓜，继续炖至半透明',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 900, remind: '该加盐了' }],
      tip: '冬瓜边缘变透明、筷子能轻松戳透',
    },
    { action: '加盐调味，撒葱花', heat: '关火', tip: '先尝汤再补盐，咸淡合适就关火' },
  ],
  qa: [
    { q: '汤浑、不清亮', a: '排骨焯水后用温水冲净，烧开后再撇一遍浮沫，盐最后放。' },
    { q: '中途水不够了', a: '只能加开水，加冷水汤会浑、肉会紧，所以一开始要加够。' },
  ],
};

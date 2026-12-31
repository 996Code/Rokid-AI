// 玉米排骨汤 · 家常汤。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'corn-rib-soup',
  name: '玉米排骨汤',
  tags: ['家常', '汤'],
  minutes: 55,
  ingredients: [
    { name: '排骨', amount: '500 克' },
    { name: '玉米', amount: '2 根' },
    { name: '姜', amount: '4 片' },
    { name: '料酒', amount: '1 勺' },
    { name: '盐', amount: '少许' },
    { name: '葱花', amount: '少许' },
  ],
  steps: [
    { action: '排骨洗净，玉米切段', tip: '玉米须撕干净，切 3 厘米宽的段' },
    {
      action: '排骨冷水下锅，加姜片料酒焯水',
      heat: '大火',
      timers: [{ label: '焯好', seconds: 300, remind: '该捞排骨了' }],
      tip: '水开、灰褐色浮沫浮满水面就能捞',
    },
    { action: '倒掉焯水，排骨温水冲净放回锅', tip: '用温水冲，冷水一激肉就发柴' },
    { action: '加姜片、玉米和开水没过排骨，烧开', seconds: 180, advanceOnDone: false, heat: '大火', tip: '汤面翻滚就是开了；水一次加够别中途添' },
    {
      action: '撇净浮沫，转小火慢炖',
      heat: '小火',
      timers: [{ label: '炖好', seconds: 2400, remind: '该加盐了' }],
      tip: '保持微沸别翻滚，闻到玉米香、汤色浅黄',
    },
    { action: '加盐调味，撒葱花', heat: '关火', tip: '筷子能戳进排骨肉、玉米粒软了就好' },
  ],
  qa: [
    { q: '汤不甜、玉米味淡', a: '选甜玉米和排骨一起下锅，炖足 40 分钟，盐最后放。' },
    { q: '能用高压锅吗', a: '能，上汽后压 15 分钟，水一次加够，放气后再加盐。' },
  ],
};

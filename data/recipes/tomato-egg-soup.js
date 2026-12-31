// 番茄鸡蛋汤 · 快手汤。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'tomato-egg-soup',
  name: '番茄鸡蛋汤',
  tags: ['快手', '汤'],
  minutes: 10,
  ingredients: [
    { name: '番茄', amount: '2 个' },
    { name: '鸡蛋', amount: '2 个' },
    { name: '盐', amount: '少许' },
    { name: '葱花', amount: '少许' },
    { name: '香油', amount: '几滴' },
  ],
  steps: [
    { action: '番茄切小块，鸡蛋加盐打散', tip: '番茄选熟软的，切小块出汁快' },
    { action: '热锅倒油，下番茄炒出汁', seconds: 120, heat: '中火', tip: '番茄变软塌、锅底出红汁就加水' },
    { action: '倒入两碗水烧开', seconds: 180, advanceOnDone: false, heat: '大火', tip: '汤面翻滚、汤色变成橙红就是开了' },
    { action: '转小火，绕圈淋入蛋液', seconds: 30, heat: '小火', tip: '蛋液细线淋入，等 5 秒蛋花浮起再推' },
    { action: '加盐调味，撒葱花，淋香油', heat: '关火', tip: '先尝汤再补盐，蛋花浮起就出锅' },
  ],
  qa: [
    { q: '蛋花成大块不散', a: '关小火、汤停止翻滚后再细线淋入蛋液，等 5 秒再推。' },
    { q: '汤色不够红', a: '番茄先炒出汁再加水，选熟软的番茄，加半勺番茄酱更浓。' },
  ],
};

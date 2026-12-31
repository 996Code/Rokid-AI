// 西红柿鸡蛋面 · 快手主食。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'tomato-egg-noodles',
  name: '西红柿鸡蛋面',
  tags: ['快手', '主食'],
  minutes: 15,
  ingredients: [
    { name: '番茄', amount: '2 个' },
    { name: '鸡蛋', amount: '2 个' },
    { name: '面条', amount: '1 把（约 200 克）' },
    { name: '生抽', amount: '1 勺' },
    { name: '盐', amount: '少许' },
    { name: '葱花', amount: '少许' },
  ],
  steps: [
    { action: '番茄切块，鸡蛋打散', tip: '番茄切小块更容易炒出汁' },
    { action: '热锅倒油，倒入鸡蛋液炒散', seconds: 30, heat: '大火', tip: '蛋液边缘凝固就用铲子划散，别炒老' },
    { action: '鸡蛋盛出，下番茄炒出汁', seconds: 90, heat: '中火', tip: '番茄变软、锅底出红汁就可以加水' },
    { action: '倒入两碗水，大火烧开', seconds: 240, advanceOnDone: false, heat: '大火', tip: '水面翻大泡、冒白汽就是开了' },
    { action: '下面条，中火煮到浮起', seconds: 180, advanceOnDone: false, heat: '中火', tip: '面条浮起、掰开没白芯就是熟了' },
    { action: '倒回鸡蛋，加生抽和盐调味', seconds: 60, heat: '中火', tip: '尝一口汤，咸淡合适就关火' },
    { action: '关火，撒葱花连汤出锅', heat: '关火', tip: '盛出趁热吃，面泡久了会坨' },
  ],
  qa: [
    { q: '番茄要不要去皮', a: '不去皮也行；想口感更细，顶上划十字烫半分钟就能撕掉皮。' },
    { q: '面条煮烂了', a: '面条浮起、掰开没白芯就关火，别等汤收干。' },
  ],
};

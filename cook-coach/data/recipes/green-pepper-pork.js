// 青椒炒肉丝 · 快手荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'green-pepper-pork',
  name: '青椒炒肉丝',
  tags: ['快手', '荤菜'],
  minutes: 15,
  ingredients: [
    { name: '猪里脊', amount: '250 克' },
    { name: '青椒', amount: '3 个' },
    { name: '蒜', amount: '2 瓣' },
    { name: '料酒', amount: '1 勺' },
    { name: '生抽', amount: '1 勺' },
    { name: '淀粉', amount: '半勺' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    {
      action: '猪里脊切丝，加料酒、生抽、淀粉抓匀腌 5 分钟',
      timers: [{ label: '腌好', seconds: 300, remind: '肉腌好了' }],
      tip: '肉丝切匀，抓到表面发黏、没有干粉',
    },
    { action: '青椒去蒂去籽切丝，蒜切片', tip: '青椒丝和肉丝差不多粗；等腌好提醒再开火' },
    { action: '热锅倒油，下肉丝快速滑散', seconds: 30, heat: '中火', tip: '油面起波纹、没冒烟时下肉，才不粘锅' },
    { action: '炒至肉丝完全变白，盛出', seconds: 90, heat: '中火', tip: '掰开一根看，中间没有粉色就是熟了' },
    { action: '补少许油，下蒜片和青椒丝翻炒', seconds: 60, heat: '大火', tip: '青椒丝边缘微皱、颜色更绿就好了' },
    { action: '倒回肉丝，加盐翻炒匀', seconds: 30, heat: '大火', tip: '翻匀到盐化开、锅底没有水汽就出锅' },
    { action: '关火装盘', heat: '关火', tip: '趁热吃，放久了青椒会变黄' },
  ],
  qa: [
    { q: '肉丝粘锅怎么办', a: '锅要烧够热再倒油，下肉后先别急着翻，等 10 秒再滑散。' },
    { q: '青椒要不要先焯水', a: '不用，直接大火炒更香更脆，焯水会流失味道。' },
  ],
};

// 清炒时蔬 · 快手素菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'stir-greens',
  name: '清炒时蔬',
  tags: ['快手', '素菜'],
  minutes: 6,
  ingredients: [
    { name: '绿叶菜', amount: '一把（应季）' },
    { name: '蒜', amount: '2 瓣' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '绿叶菜洗净沥干，蒜拍碎', tip: '叶子带水下锅会炸锅，一定沥干' },
    { action: '热锅凉油，下蒜爆香', seconds: 15, heat: '大火', tip: '蒜微黄即可，糊了发苦' },
    { action: '下菜大火快炒', seconds: 60, heat: '大火', tip: '全程大火，菜才脆' },
    { action: '加盐翻匀立即出锅', heat: '关火', tip: '盐晚放不出水' },
  ],
  qa: [
    { q: '菜炒蔫了', a: '锅要够热、火要够大、时间减半，分两次炒比一次炒一堆好。' },
  ],
};

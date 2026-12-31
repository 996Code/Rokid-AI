// 丝瓜蛋汤 · 快手汤。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'loofah-egg-soup',
  name: '丝瓜蛋汤',
  tags: ['快手', '汤'],
  minutes: 10,
  ingredients: [
    { name: '丝瓜', amount: '1 根' },
    { name: '鸡蛋', amount: '2 个' },
    { name: '盐', amount: '少许' },
    { name: '香油', amount: '几滴' },
  ],
  steps: [
    { action: '丝瓜去皮切滚刀块，鸡蛋打散', tip: '丝瓜选捏着硬实的，软的已经老了' },
    { action: '热锅倒油，下丝瓜炒软', seconds: 120, heat: '中火', tip: '丝瓜边缘变透明、出水变软就好' },
    { action: '加两碗水没过丝瓜，烧开', seconds: 180, advanceOnDone: false, heat: '大火', tip: '汤面翻滚、丝瓜块浮起来就是开了' },
    { action: '转小火，绕圈淋入蛋液', seconds: 30, heat: '小火', tip: '蛋液细线淋入，等 5 秒蛋花浮起再推' },
    { action: '加盐调味，关火淋香油', heat: '关火', tip: '丝瓜软而不烂、蛋花浮起、咸淡合适就好' },
  ],
  qa: [
    { q: '丝瓜发黑', a: '丝瓜去皮后别久放，切好泡淡盐水，盐留到最后放。' },
    { q: '汤发苦还能喝吗', a: '丝瓜发苦含葫芦素，加热去不掉，整锅倒掉别喝。' },
  ],
};

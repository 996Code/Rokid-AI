// 鲫鱼豆腐汤 · 家常汤。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'crucian-tofu-soup',
  name: '鲫鱼豆腐汤',
  tags: ['家常', '汤'],
  minutes: 35,
  ingredients: [
    { name: '鲫鱼', amount: '1 条（约 500 克）' },
    { name: '豆腐', amount: '1 块（约 300 克）' },
    { name: '姜', amount: '4 片' },
    { name: '料酒', amount: '1 勺' },
    { name: '盐', amount: '少许' },
    { name: '葱花', amount: '少许' },
  ],
  steps: [
    { action: '鲫鱼洗净擦干，豆腐切块，姜切片', tip: '鱼腹黑膜撕净、擦干水，煎时才不破皮' },
    { action: '热锅倒油，下姜片和鲫鱼，煎一面', seconds: 180, heat: '中火', tip: '晃锅鱼能滑动、边缘金黄就翻面' },
    { action: '翻面煎至金黄，淋入料酒', seconds: 150, advanceOnDone: false, heat: '中火', tip: '两面金黄、闻到焦香就加热水' },
    {
      action: '倒入开水没过鱼，滚至汤色奶白',
      heat: '大火',
      timers: [{ label: '汤白', seconds: 600, remind: '该放豆腐了' }],
      tip: '汤色从清转奶白才算好，中途别转小火',
    },
    {
      action: '下豆腐，继续煮至豆腐浮起',
      heat: '中火',
      timers: [{ label: '煮好', seconds: 480, remind: '该加盐了' }],
      tip: '豆腐变胖浮起、汤更浓白就好',
    },
    { action: '加盐调味，撒葱花', heat: '关火', tip: '先尝汤再补盐，咸淡合适就关火' },
  ],
  qa: [
    { q: '鱼汤怎么熬成奶白色', a: '鱼先煎到两面金黄，加开水后一直大火滚 10 分钟，中途别转小火。' },
    { q: '鱼皮粘锅破了', a: '鱼擦干水、锅烧热再下油，下锅后别急着翻，晃锅能滑动再翻面。' },
  ],
};

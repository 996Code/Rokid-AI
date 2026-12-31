// 糖醋里脊 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'sweet-sour-pork',
  name: '糖醋里脊',
  tags: ['家常', '荤菜'],
  minutes: 35,
  ingredients: [
    { name: '猪里脊', amount: '300 克' },
    { name: '鸡蛋', amount: '1 个' },
    { name: '淀粉', amount: '4 勺' },
    { name: '番茄酱', amount: '3 勺' },
    { name: '糖', amount: '2 勺' },
    { name: '醋', amount: '1 勺' },
    { name: '料酒', amount: '1 勺' },
    { name: '盐', amount: '少许' },
    { name: '白芝麻', amount: '少许' },
  ],
  steps: [
    {
      action: '猪里脊切条，加盐、料酒抓匀腌 10 分钟',
      timers: [{ label: '腌好', seconds: 600, remind: '肉腌好了' }],
      tip: '切成拇指粗的条，抓到表面发黏',
    },
    { action: '加鸡蛋和淀粉抓匀，让肉条挂上糊', tip: '糊能薄薄挂住肉条、不往下滴就行' },
    { action: '锅中多倒些油，烧到六成热', heat: '中火', tip: '筷子插进油里冒小泡就是六成热；等腌好提醒再下锅' },
    { action: '肉条逐条下锅，炸到浮起微黄后捞出', seconds: 150, advanceOnDone: false, heat: '中火', tip: '逐条下锅别粘连，浮起浅金黄就捞出' },
    { action: '把油烧到八成热', heat: '大火', tip: '油面开始微微冒烟、筷子插进去冒大泡' },
    { action: '倒回肉条复炸 30 秒，捞出沥油', seconds: 30, heat: '大火', tip: '肉条变成深金黄色、外壳变硬就捞出' },
    { action: '倒出油，下番茄酱、糖、醋、淀粉和半碗水煮开', seconds: 60, advanceOnDone: false, heat: '小火', tip: '汁冒大泡、能挂住勺背就浓了' },
    { action: '关火，倒入肉条快速翻匀，撒白芝麻', heat: '关火', tip: '每根都裹上汁、锅里没有多余的汁就好' },
  ],
  qa: [
    { q: '油温怎么判断', a: '筷子插进油里冒小泡是六成热，油面冒青烟是八成热。' },
    { q: '想少油怎么办', a: '用平底锅半煎炸，油没过肉条一半，翻面炸到金黄。' },
  ],
};

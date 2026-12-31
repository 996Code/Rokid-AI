// 番茄炒蛋 · 快手家常。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'tomato-egg',
  name: '番茄炒蛋',
  tags: ['快手', '家常'],
  minutes: 10,
  ingredients: [
    { name: '番茄', amount: '2 个' },
    { name: '鸡蛋', amount: '3 个' },
    { name: '盐', amount: '少许' },
    { name: '糖', amount: '半勺' },
    { name: '葱花', amount: '可选' },
  ],
  steps: [
    { action: '番茄切块，鸡蛋加少许盐打散', tip: '蛋液打匀起小泡更蓬松' },
    { action: '热锅倒油，倒入蛋液', seconds: 10, heat: '大火', tip: '油面微微起波纹就倒蛋液' },
    { action: '炒鸡蛋至定型盛出', seconds: 60, heat: '大火', tip: '八成熟就盛，回锅再熟不显瘦老' },
    { action: '补少许油，下番茄炒出汁', seconds: 90, heat: '中火', tip: '用锅铲轻压番茄加速出汁' },
    { action: '倒回鸡蛋，加盐和糖翻炒均匀', seconds: 30, heat: '中火', tip: '糖盐化开、翻匀就出锅' },
    { action: '装盘，撒葱花', heat: '关火' },
  ],
  qa: [
    { q: '番茄太酸怎么办', a: '加半勺糖中和酸味，也可以选熟透的软番茄。' },
    { q: '鸡蛋炒老了', a: '下一轮在第 3 步提前 10 秒盛出，八成熟口感最嫩。' },
  ],
};

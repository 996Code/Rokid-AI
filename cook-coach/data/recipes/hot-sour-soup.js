// 酸辣汤 · 快手汤。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'hot-sour-soup',
  name: '酸辣汤',
  tags: ['快手', '汤'],
  minutes: 15,
  ingredients: [
    { name: '豆腐', amount: '半块' },
    { name: '香菇', amount: '3 朵' },
    { name: '泡发木耳', amount: '一小把' },
    { name: '鸡蛋', amount: '1 个' },
    { name: '醋', amount: '2 勺' },
    { name: '白胡椒粉', amount: '半勺' },
    { name: '淀粉', amount: '1 勺' },
    { name: '盐', amount: '少许' },
    { name: '香油', amount: '几滴' },
  ],
  steps: [
    { action: '豆腐、香菇、泡发木耳分别切丝', tip: '切得细而匀，豆腐丝放盐水里泡着不碎' },
    { action: '鸡蛋打散，淀粉加水调成水淀粉', tip: '淀粉和水 1 比 3，调到没有干粉疙瘩' },
    { action: '锅中加两碗水烧开', seconds: 180, advanceOnDone: false, heat: '大火', tip: '锅底冒密集小泡、响声变大就是开了' },
    { action: '下香菇丝、木耳丝和豆腐丝', seconds: 180, heat: '中火', tip: '汤重新滚起来、豆腐丝浮起来就好' },
    { action: '加盐和白胡椒粉，淋入水淀粉', seconds: 30, heat: '中火', tip: '边倒边搅，汤能薄薄挂住勺背就好' },
    { action: '绕圈淋入蛋液，先别搅', seconds: 20, heat: '小火', tip: '蛋液细线淋入，等 5 秒蛋花浮起再轻推' },
    { action: '关火，加醋，淋香油', heat: '关火', tip: '搅匀尝一口，够酸够辣就出锅' },
  ],
  qa: [
    { q: '蛋花成块不散', a: '先勾芡再淋蛋液，关小火细线淋入，等 5 秒蛋花浮起再推。' },
    { q: '木耳没提前泡', a: '用热水加一点糖泡 10 分钟应急，或者换成金针菇。' },
  ],
};

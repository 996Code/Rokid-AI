// 皮蛋豆腐 · 快手凉菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'tofu-century-egg',
  name: '皮蛋豆腐',
  tags: ['快手', '凉菜'],
  minutes: 8,
  ingredients: [
    { name: '内酯豆腐', amount: '1 盒' },
    { name: '皮蛋', amount: '2 个' },
    { name: '蒜', amount: '2 瓣' },
    { name: '生抽', amount: '2 勺' },
    { name: '醋', amount: '1 勺' },
    { name: '香油', amount: '几滴' },
    { name: '葱花', amount: '少许' },
  ],
  steps: [
    { action: '皮蛋剥壳切瓣，蒜切末', tip: '刀蘸水再切，皮蛋不粘刀、蛋黄不散' },
    { action: '内酯豆腐倒扣出来，切成小块', tip: '盒角剪个小口吹一下，整块就能脱出' },
    { action: '豆腐装盘，皮蛋摆在豆腐上', tip: '豆腐嫩，用刀背轻轻推着码整齐' },
    { action: '蒜末、生抽、醋、香油调成汁', tip: '搅到香油不再浮成一层就好' },
    { action: '酱汁淋在豆腐皮蛋上，撒葱花', tip: '每块豆腐都沾到汁才够味' },
  ],
  qa: [
    { q: '内酯豆腐怎么完整取出', a: '盒角剪个小口吹一下，倒扣轻拍就能整块脱出。' },
    { q: '皮蛋要用开水烫吗', a: '正规品牌的皮蛋可以直接吃，不放心就剥壳后用开水烫半分钟。' },
  ],
};

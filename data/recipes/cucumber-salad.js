// 凉拌黄瓜 · 快手凉菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'cucumber-salad',
  name: '凉拌黄瓜',
  tags: ['快手', '凉菜'],
  minutes: 15,
  ingredients: [
    { name: '黄瓜', amount: '2 根' },
    { name: '蒜', amount: '3 瓣' },
    { name: '盐', amount: '半勺' },
    { name: '醋', amount: '2 勺' },
    { name: '生抽', amount: '1 勺' },
    { name: '糖', amount: '半勺' },
    { name: '香油', amount: '几滴' },
  ],
  steps: [
    { action: '黄瓜拍裂切块，蒜切末', tip: '拍过的黄瓜粗糙更挂汁，比切的好入味' },
    {
      action: '黄瓜加盐抓匀腌上',
      timers: [{ label: '腌好', seconds: 600, remind: '该倒掉腌出的水' }],
      tip: '黄瓜变软、碗底渗出一层水就腌透了',
    },
    { action: '倒掉腌出的水，轻轻挤干黄瓜', tip: '水挤得越干，拌好后越不出汤' },
    { action: '加蒜末、醋、生抽、糖、香油拌匀', tip: '糖盐化开、每块都挂上汁就好' },
    { action: '装盘上桌，拌好就吃最脆', tip: '放久了会出水变软，别提前拌' },
  ],
  qa: [
    { q: '黄瓜要不要去皮', a: '不用，拍裂后带皮更脆；怕不干净就用盐搓洗表皮再冲净。' },
    { q: '拌好后出好多水', a: '盐腌这步别省，腌完把水倒干再拌，拌好尽快吃。' },
  ],
};

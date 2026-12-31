// 麻婆豆腐 · 快手家常。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'mapo-tofu',
  name: '麻婆豆腐',
  tags: ['快手', '家常'],
  minutes: 15,
  ingredients: [
    { name: '嫩豆腐', amount: '1 盒（约 400 克）' },
    { name: '猪肉末', amount: '100 克' },
    { name: '豆瓣酱', amount: '1 勺' },
    { name: '姜', amount: '2 片' },
    { name: '蒜', amount: '3 瓣' },
    { name: '生抽', amount: '1 勺' },
    { name: '淀粉', amount: '半勺' },
    { name: '清水', amount: '半碗' },
    { name: '花椒粉', amount: '少许' },
    { name: '蒜苗', amount: '1 根' },
  ],
  steps: [
    { action: '嫩豆腐切块，姜蒜切末，淀粉加水调成水淀粉', tip: '豆腐切 2 厘米见方，轻拿轻放别切碎' },
    { action: '热锅倒油，下猪肉末炒散炒香', seconds: 60, heat: '中火', tip: '肉末完全变白、颗粒分明就是熟了' },
    { action: '下豆瓣酱、姜蒜末炒出红油', seconds: 30, heat: '小火', tip: '闻到酱香、油变红就好，别炒糊发苦' },
    { action: '加生抽和清水，煮开后下嫩豆腐', heat: '大火', tip: '下豆腐后用锅铲背轻推，别翻炒' },
    { action: '烧 3 分钟让豆腐入味', seconds: 180, heat: '中火', tip: '汤保持微微冒泡就好，大滚会冲碎豆腐' },
    { action: '淋水淀粉勾芡，轻推到汤汁浓稠', seconds: 30, heat: '中火', tip: '汤汁变透亮、能挂在豆腐上就好了' },
    { action: '关火装盘，撒花椒粉和蒜苗', heat: '关火', tip: '花椒粉最后撒，麻味才足' },
  ],
  qa: [
    { q: '豆腐容易碎怎么办', a: '别用铲子翻，用铲背轻推，水淀粉分两次淋更稳。' },
    { q: '没有花椒粉', a: '花椒粒小火干焙香后擀碎，或者省略，麻味会淡一些。' },
  ],
};

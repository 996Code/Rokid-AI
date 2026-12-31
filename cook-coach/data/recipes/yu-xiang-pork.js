// 鱼香肉丝 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'yu-xiang-pork',
  name: '鱼香肉丝',
  tags: ['家常', '荤菜'],
  minutes: 25,
  ingredients: [
    { name: '猪里脊', amount: '250 克' },
    { name: '青笋', amount: '1 根' },
    { name: '木耳', amount: '1 小把（提前泡发）' },
    { name: '姜', amount: '2 片' },
    { name: '蒜', amount: '3 瓣' },
    { name: '豆瓣酱', amount: '1 勺' },
    { name: '料酒', amount: '1 勺' },
    { name: '生抽', amount: '2 勺' },
    { name: '糖', amount: '1 勺半' },
    { name: '醋', amount: '1 勺半' },
    { name: '淀粉', amount: '1 勺半' },
    { name: '清水', amount: '2 勺' },
  ],
  steps: [
    {
      action: '猪里脊切丝，加料酒、生抽、淀粉抓匀腌 10 分钟',
      timers: [{ label: '腌好', seconds: 600, remind: '肉腌好了' }],
      tip: '肉丝切匀，抓到表面发黏、看不见干粉',
    },
    { action: '青笋、木耳切丝，姜蒜切末', tip: '和肉丝差不多粗细，下锅才熟得一致' },
    { action: '调鱼香汁：糖、醋、生抽、淀粉加清水拌匀', tip: '搅到糖化开、没有淀粉沉底；等腌好提醒再开火' },
    { action: '热锅倒油，下肉丝滑散炒至变白盛出', seconds: 90, heat: '中火', tip: '肉丝完全变白、掰开一根没有粉色就熟' },
    { action: '补少许油，下豆瓣酱、姜蒜末炒香', seconds: 30, heat: '小火', tip: '闻到酱香、油变红就好，别炒糊发苦' },
    { action: '下青笋丝、木耳丝翻炒', seconds: 60, heat: '大火', tip: '青笋丝变透亮、闻到香味就差不多了' },
    { action: '倒回肉丝，淋鱼香汁翻炒收汁', seconds: 30, advanceOnDone: false, heat: '大火', tip: '汁变亮、能挂在肉丝上就出锅' },
    { action: '关火装盘', heat: '关火', tip: '汁别收太干，留一点拌饭' },
  ],
  qa: [
    { q: '鱼香汁太酸或太甜', a: '糖和醋按 1 比 1 放，出锅前尝一口，差什么补什么。' },
    { q: '木耳下锅为什么会爆', a: '木耳泡发后沥干水再下锅，响声会小很多，可先用锅盖挡一下。' },
  ],
};

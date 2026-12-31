// 腰果鸡丁 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'cashew-chicken',
  name: '腰果鸡丁',
  tags: ['家常', '荤菜'],
  minutes: 25,
  ingredients: [
    { name: '鸡胸肉', amount: '300 克' },
    { name: '腰果', amount: '1 小把（炸熟的）' },
    { name: '青椒', amount: '1 个' },
    { name: '蒜', amount: '2 瓣' },
    { name: '料酒', amount: '1 勺' },
    { name: '生抽', amount: '2 勺' },
    { name: '淀粉', amount: '1 勺' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    {
      action: '鸡胸肉切丁，加料酒、生抽、淀粉抓匀腌 10 分钟',
      timers: [{ label: '腌好', seconds: 600, remind: '鸡丁腌好了' }],
      tip: '鸡丁切成拇指头大小，抓到表面发黏',
    },
    { action: '青椒去蒂去籽切丁，蒜切片', tip: '青椒籽和白筋去干净，口感更脆；等腌好提醒再开火' },
    { action: '热锅倒油，下鸡丁滑散炒至全白盛出', seconds: 120, heat: '中火', tip: '掰开最大的一块，没有透明感就是熟了' },
    { action: '补少许油，下蒜片、青椒丁翻炒', seconds: 60, heat: '大火', tip: '青椒丁边缘微皱、颜色更绿就好了' },
    { action: '倒回鸡丁，加盐翻炒匀', seconds: 30, heat: '大火', tip: '翻匀到盐化开、没有白粒就可以' },
    { action: '加腰果快速翻匀，关火装盘', heat: '关火', tip: '腰果最后放才脆，别再炒' },
  ],
  qa: [
    { q: '腰果要提前处理吗', a: '买炸熟的腰果直接用；生腰果要先小火干炒到微黄。' },
    { q: '鸡丁炒老了', a: '鸡丁别切太小，腌时淀粉别省，下锅快炒变白就盛出。' },
  ],
};

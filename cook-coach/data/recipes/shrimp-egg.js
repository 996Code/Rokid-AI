// 虾仁炒蛋 · 快手荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'shrimp-egg',
  name: '虾仁炒蛋',
  tags: ['快手', '荤菜'],
  minutes: 15,
  ingredients: [
    { name: '虾仁', amount: '150 克' },
    { name: '鸡蛋', amount: '3 个' },
    { name: '料酒', amount: '1 勺' },
    { name: '淀粉', amount: '半勺' },
    { name: '盐', amount: '少许' },
    { name: '葱花', amount: '少许' },
  ],
  steps: [
    {
      action: '虾仁去虾线，加料酒、淀粉、少许盐抓匀腌 5 分钟',
      timers: [{ label: '腌好', seconds: 300, remind: '虾仁腌好了' }],
      tip: '虾线用牙签从背部挑掉，抓到表面滑滑的',
    },
    { action: '鸡蛋加盐打散', tip: '打到挑不起成块的蛋白；等腌好提醒再开火' },
    { action: '热锅倒油，下虾仁炒到变红卷曲盛出', seconds: 90, heat: '中火', tip: '虾身微弯、通体变红就是熟了' },
    { action: '补少许油，倒入蛋液，等边缘凝固后推炒', seconds: 30, heat: '中火', tip: '蛋液边缘发白凝固、中间还流动时推' },
    { action: '蛋液半凝固时倒回虾仁，轻轻翻匀', seconds: 30, heat: '小火', tip: '蛋液刚凝固、还带点湿润感就关火' },
    { action: '关火装盘，撒葱花', heat: '关火', tip: '余温会继续加热，别等到全干' },
  ],
  qa: [
    { q: '虾仁出水怎么办', a: '虾仁洗净后用厨房纸吸干水，再拌淀粉，下锅先别急着翻。' },
    { q: '怎么去虾线', a: '虾仁背部划一刀，用牙签把黑线挑出来，冲净即可。' },
  ],
};

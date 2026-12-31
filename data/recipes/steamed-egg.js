// 蒸蛋羹 · 快手早餐。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'steamed-egg',
  name: '蒸蛋羹',
  tags: ['快手', '早餐'],
  minutes: 15,
  ingredients: [
    { name: '鸡蛋', amount: '2 个' },
    { name: '盐', amount: '少许' },
    { name: '生抽', amount: '半勺' },
    { name: '香油', amount: '几滴' },
    { name: '葱花', amount: '少许' },
  ],
  steps: [
    { action: '蒸锅加水烧上，鸡蛋加盐打散', heat: '大火', tip: '先烧水再打蛋，打完蛋水正好开' },
    { action: '兑 1.5 倍温水搅匀，过筛撇去浮泡', tip: '温水摸着不烫手，表面没气泡才光滑' },
    { action: '盖上保鲜膜扎孔，水开后放入蒸锅', tip: '蒸屉冒大量白汽、响声变大就是水开了' },
    {
      action: '盖上锅盖蒸，中途别揭盖',
      heat: '中火',
      timers: [{ label: '蒸好', seconds: 720, remind: '该关火了' }],
      tip: '表面凝固、中心像布丁一样颤就熟了',
    },
    { action: '关火，焖 2 分钟再揭膜', seconds: 120, heat: '关火', tip: '焖到中心不流动，揭膜时小心水汽烫手' },
    { action: '淋生抽和香油，撒葱花', heat: '关火', tip: '表面平整如镜、没有蜂窝就成了' },
  ],
  qa: [
    { q: '蛋羹有蜂窝不嫩', a: '用温水兑蛋液、过筛撇泡、盖上保鲜膜，蒸的时候用中火。' },
    { q: '没有保鲜膜怎么办', a: '用一个盘子倒扣在碗上，效果一样，蒸的时间不变。' },
  ],
};

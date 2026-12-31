// 紫菜蛋花汤 · 快手汤。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'seaweed-egg-soup',
  name: '紫菜蛋花汤',
  tags: ['快手', '汤'],
  minutes: 8,
  ingredients: [
    { name: '紫菜', amount: '1 小块' },
    { name: '鸡蛋', amount: '1 个' },
    { name: '虾皮', amount: '一小撮' },
    { name: '香油', amount: '几滴' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '紫菜撕小块，水冲一下沥干', tip: '去浮尘，汤更清' },
    { action: '锅中烧水，放虾皮', seconds: 120, heat: '大火', tip: '锅底冒密集小泡、响声变大就是开了' },
    { action: '水开后下紫菜', seconds: 30, heat: '大火', tip: '紫菜散开变绿就行' },
    { action: '转小火，淋入打散的鸡蛋液', seconds: 20, heat: '小火', tip: '蛋液绕圈细线淋入，蛋花更漂亮' },
    { action: '加盐调味，关火淋香油', heat: '关火' },
  ],
  qa: [
    { q: '蛋花散不开成大块', a: '关小火再淋蛋液，淋完等 5 秒再推。' },
  ],
};

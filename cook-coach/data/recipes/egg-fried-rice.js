// 蛋炒饭 · 快手主食。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'egg-fried-rice',
  name: '蛋炒饭',
  tags: ['快手', '主食'],
  minutes: 8,
  ingredients: [
    { name: '米饭', amount: '1 碗（隔夜冷饭）' },
    { name: '鸡蛋', amount: '2 个' },
    { name: '葱花', amount: '少许' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '鸡蛋打散，隔夜米饭抓散', tip: '米饭结块先抓散，下锅才炒得匀' },
    { action: '热锅倒油，倒入蛋液炒散', seconds: 30, heat: '大火', tip: '蛋液边缘起泡凝固就用铲子划散' },
    { action: '下米饭，翻炒压散结块', seconds: 120, heat: '大火', tip: '饭粒分明、在锅里跳动就是炒透了' },
    { action: '加盐，撒葱花翻炒均匀', seconds: 30, heat: '中火', tip: '葱花香气出来、颜色发翠就好' },
    { action: '关火，盛盘开吃', heat: '关火', tip: '趁热吃，炒饭凉了会发硬' },
  ],
  qa: [
    { q: '米饭粘锅怎么办', a: '锅要烧够热再下饭，用隔夜冷饭，下锅前把结块抓散。' },
    { q: '鸡蛋炒老了发硬', a: '油热就下蛋液，半凝固马上放米饭，别单独炒太久。' },
  ],
};

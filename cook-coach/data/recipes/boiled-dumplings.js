// 煮饺子 · 速冻饺子工作日主食。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'boiled-dumplings',
  name: '煮饺子',
  tags: ['主食'],
  minutes: 12,
  ingredients: [
    { name: '速冻饺子', amount: '1 袋（约 20 个）' },
    { name: '醋', amount: '1 碟' },
    { name: '香油', amount: '几滴' },
  ],
  steps: [
    { action: '速冻饺子不用解冻，醋加香油调蘸料', tip: '饺子直接下锅，解冻后容易粘破' },
    { action: '锅中多放水，大火烧开', seconds: 240, advanceOnDone: false, heat: '大火', tip: '水面翻大泡、水声变响就是开了' },
    { action: '下速冻饺子，用勺背贴底推一圈', seconds: 90, heat: '大火', tip: '水重新翻滚起来就准备点水' },
    { action: '水开舀半碗凉水浇进去', seconds: 90, heat: '中火', tip: '水再次翻滚起来就点第二次' },
    { action: '再点一次凉水，煮到饺子全浮起', seconds: 150, advanceOnDone: false, heat: '中火', tip: '饺子鼓鼓的、按下去会回弹就是熟了' },
    { action: '关火，捞出饺子配蘸料', heat: '关火', tip: '漏勺轻捞，别把饺子皮戳破' },
  ],
  qa: [
    { q: '饺子怎么煮不破皮', a: '不解冻、水开再下锅，下锅后贴底推一圈别猛搅，点两次凉水。' },
    { q: '不点水行不行', a: '行，转中小火保持微沸煮八分钟左右，别让水大滚。' },
  ],
};

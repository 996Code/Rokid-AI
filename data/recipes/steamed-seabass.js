// 清蒸鲈鱼 · 家常荤菜。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'steamed-seabass',
  name: '清蒸鲈鱼',
  tags: ['家常', '荤菜'],
  minutes: 30,
  ingredients: [
    { name: '鲈鱼', amount: '1 条（约 600 克）' },
    { name: '姜', amount: '1 块' },
    { name: '葱', amount: '2 根' },
    { name: '料酒', amount: '1 勺' },
    { name: '蒸鱼豉油', amount: '3 勺' },
    { name: '食用油', amount: '1 勺' },
    { name: '盐', amount: '少许' },
  ],
  steps: [
    { action: '鲈鱼洗净，两面各划两刀', tip: '肚子里的黑膜和血块冲干净，才不腥' },
    {
      action: '鱼身抹料酒和盐，塞姜片腌 10 分钟',
      timers: [{ label: '腌好', seconds: 600, remind: '该上锅蒸了' }],
      tip: '腌到鱼肉发紧、表面出水就行，顺手烧蒸锅水',
    },
    {
      action: '盘底垫葱段姜片，放上鲈鱼蒸 9 分钟',
      heat: '大火',
      timers: [{ label: '蒸好', seconds: 540, remind: '该出锅了' }],
      tip: '水开后再放鱼；鱼眼变白凸出、筷子能插透鱼背最厚处',
    },
    { action: '取出鱼，倒掉盘中腥水，拣去姜葱', tip: '盘里的汤发浑有腥味，一定要倒掉' },
    { action: '鱼身铺葱丝、姜丝，淋蒸鱼豉油', tip: '豉油沿着盘边淋，别直接浇在鱼肉上' },
    { action: '烧热 1 勺食用油，浇在葱丝上', heat: '大火', tip: '油冒青烟再浇，滋啦一声葱香就出来' },
    { action: '关火，趁热上桌', heat: '关火', tip: '鱼要趁热吃，凉了会有腥味' },
  ],
  qa: [
    { q: '没有蒸鱼豉油怎么办', a: '用生抽加少许糖和热水调匀代替，味道很接近。' },
    { q: '鱼要多大蒸多久', a: '500 克左右蒸 8 分钟，每多 100 克加 1 分钟，别超过 10 分钟。' },
  ],
};

// 小米粥 · 早餐。时间为估算，未经真灶核对（核对流程见 data/README.md）。
export default {
  id: 'millet-porridge',
  name: '小米粥',
  tags: ['早餐'],
  minutes: 30,
  ingredients: [
    { name: '小米', amount: '半碗（约 80 克）' },
    { name: '香油', amount: '几滴' },
  ],
  steps: [
    { action: '小米淘洗两遍，沥干', tip: '淘到水变清就行，别用力搓' },
    {
      action: '小米下锅，加 6 碗水和几滴香油',
      heat: '大火',
      timers: [{ label: '煮开', seconds: 360, remind: '该转小火了' }],
      tip: '中途搅两次防粘底，水面翻滚冒白沫就是开',
    },
    {
      action: '转小火，半盖锅盖慢熬',
      heat: '小火',
      timers: [{ label: '熬好', seconds: 1200, remind: '该关火了' }],
      tip: '保持咕嘟小泡不翻滚，汤变稠、米粒开花',
    },
    { action: '关火，盖严锅盖焖 2 分钟', seconds: 120, heat: '关火', tip: '焖一下更黏稠，揭盖时米油浮在面上' },
    { action: '搅匀盛碗', heat: '关火', tip: '粥面结一层米油、米粒开花就熬好了' },
  ],
  qa: [
    { q: '粥不够黏稠', a: '水减到 5 碗，或者小火多熬 5 分钟，关火再焖一会儿。' },
    { q: '煮的时候溢锅', a: '大火煮开后马上转小火，锅盖留条缝，几滴香油也能防溢。' },
  ],
};

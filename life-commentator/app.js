// 生活解说员 · App 生命周期
export default {
  onLaunch() {
    console.log('[lc] app launch');
  },
  onError(message) {
    console.error('[lc] uncaught error:', message);
  },
  globalData: {
    version: '0.1.0',
  },
};

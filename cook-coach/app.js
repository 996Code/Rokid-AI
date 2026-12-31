// 跟做教练 · App 生命周期
export default {
  onLaunch() {
    console.log('[cc] app launch');
  },
  onError(message) {
    console.error('[cc] uncaught error:', message);
  },
  globalData: {
    version: '0.1.0',
  },
};

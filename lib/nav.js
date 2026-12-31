// 路由封装：页面路径集中在这里，机器开发新页面时同步补 ROUTES。
const ROUTES = {
  home: '/pages/index/index',
  cook: '/pages/cook/index',
  recipe: '/pages/recipe/index',
};

function go(route, query) {
  const path = ROUTES[route];
  if (!path) return Promise.reject(new Error(`unknown route: ${route}`));
  const qs = query ? Object.entries(query).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&') : '';
  return new Promise((resolve, reject) => {
    wx.navigateTo({
      url: qs ? `${path}?${qs}` : path,
      success: resolve,
      fail: reject,
    });
  });
}

export const openCook = (id) => go('cook', id ? { id } : undefined);
export const openRecipe = (id) => go('recipe', id ? { id } : undefined);
export const goHome = () => go('home');
export function navigateBack(delta = 1) {
  wx.navigateBack({ delta });
}

// 回主页：有上一页就返回（跟做页是从主页进来的）；没有上一页（直接打开）时 navigateBack 会走 fail，再导航到主页
export function backOrHome() {
  return new Promise((resolve, reject) => {
    wx.navigateBack({ delta: 1, success: resolve, fail: () => go('home').then(resolve, reject) });
  });
}

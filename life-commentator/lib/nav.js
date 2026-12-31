// 页面路由封装（wx.navigateTo / navigateBack 的 Promise 包装）
import wx from 'wx';

export const ROUTES = {
  index: 'pages/index/index',
  highlights: 'pages/highlights/index',
  highlight: 'pages/highlight/index',
};

function pathOf(route, query) {
  const keys = Object.keys(query || {});
  if (!keys.length) return route;
  const qs = keys.map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(query[k]))}`).join('&');
  return `${route}?${qs}`;
}

export function navigateTo(route, query) {
  return new Promise((resolve, reject) => {
    wx.navigateTo({
      url: pathOf(route, query),
      success: () => resolve(),
      fail: (error) => reject(error),
    });
  });
}

export function navigateBack(delta = 1) {
  return new Promise((resolve, reject) => {
    wx.navigateBack({
      delta,
      success: () => resolve(),
      fail: (error) => reject(error),
    });
  });
}

export function openHighlights() {
  return navigateTo(ROUTES.highlights);
}

export function openHighlight(id) {
  return navigateTo(ROUTES.highlight, { id });
}

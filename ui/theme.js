/* 外观：跟随系统 / 跟随时间 / 浅色 / 深色。
 * 必须在 CSS 之前加载，先把 data-theme 打到 <html> 上，避免首屏闪一下深色再变浅色。
 */
(function () {
  'use strict';

  const KEY = 'sh_appearance';
  const root = document.documentElement;
  const media = window.matchMedia('(prefers-color-scheme: dark)');

  function stored() {
    try {
      const v = localStorage.getItem(KEY);
      return v === 'light' || v === 'dark' || v === 'time' ? v : 'system';
    } catch (_) {
      return 'system';
    }
  }

  // 跟随时间：6:00–18:00 亮，其余暗。按本地时区算，不看系统设置。
  function byTime() {
    const h = new Date().getHours();
    return h >= 6 && h < 18 ? 'light' : 'dark';
  }

  function resolve(mode) {
    if (mode === 'light' || mode === 'dark') return mode;
    if (mode === 'time') return byTime();
    return media.matches ? 'dark' : 'light';
  }

  function apply(mode) {
    const m = mode || stored();
    const theme = resolve(m);
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-appearance', m);
    root.style.colorScheme = theme;
    return { mode: m, theme: theme };
  }

  function set(mode) {
    try { localStorage.setItem(KEY, mode); } catch (_) { /* 隐私模式就算了 */ }
    return apply(mode);
  }

  // 跟随系统时系统切换要跟着变；跟随时间时每分钟重算（跨 6 点 / 18 点）
  if (media.addEventListener) media.addEventListener('change', () => {
    if (stored() === 'system') apply();
  });
  setInterval(() => { if (stored() === 'time') apply(); }, 60000);

  apply();
  window.ShellTheme = { apply: apply, set: set, get: stored, resolve: resolve };
})();

/* ============================================================
   DROOG.SIGNAL — analytics.js
   Анонимная статистика. ВАЖНО: на GitHub Pages бэкенд не запущен,
   поэтому api по умолчанию пустой и аналитика полностью отключена —
   НИКАКИХ сетевых запросов в консоль (раньше был фейл на localhost).
   При собственном развёртывании укажите api в __SIGNAL_CONFIG__.
   ============================================================ */

const CONFIG = window.__SIGNAL_CONFIG__ || { api: '' };

/** Отправляет анонимное событие. Никогда не бросает исключений. */
export function track(event, data = {}) {
  if (!CONFIG.api) return; // отключено (Pages) — никаких запросов
  const payload = {
    event,
    data,
    meta: {
      ts: Date.now(),
      lang: navigator.language,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      theme: document.documentElement.getAttribute('data-theme'),
    },
  };
  try {
    const body = JSON.stringify(payload);
    if (navigator.sendBeacon) {
      navigator.sendBeacon(`${CONFIG.api}/api/stats`, body);
    } else {
      fetch(`${CONFIG.api}/api/stats`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => { /* недоступно — молча игнорируем */ });
    }
  } catch (e) { /* noop */ }
}

/** Отправляет «открытие страницы» и изменения темы. */
export function initAnalytics() {
  if (!CONFIG.api) return;
  track('pageview');
  let lastTheme = document.documentElement.getAttribute('data-theme');
  setInterval(() => {
    const t = document.documentElement.getAttribute('data-theme');
    if (t !== lastTheme) {
      track('theme_change', { to: t });
      lastTheme = t;
    }
  }, 3000);
}

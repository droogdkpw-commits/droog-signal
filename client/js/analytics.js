/* ============================================================
   DROOG.SIGNAL — analytics.js
   Анонимная статистика. Отправляет события на бэкенд (server/).
   На GitHub Pages сервер не запущен, поэтому запрос молча
   проваливается — это by design: аналитика работает при собственном
   развёртывании (docs/deploy.sh).
   ============================================================ */

const CONFIG = window.__SIGNAL_CONFIG__ || { api: '' };

/** Отправляет анонимное событие. Никогда не бросает исключений. */
export function track(event, data = {}) {
  if (!CONFIG.api) return;
  const payload = {
    event,
    data,
    // Анонимные технические метрики (без персональных данных)
    meta: {
      ts: Date.now(),
      ua: navigator.userAgent.slice(0, 160),
      lang: navigator.language,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      theme: document.documentElement.getAttribute('data-theme'),
    },
  };
  try {
    fetch(`${CONFIG.api}/api/stats`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => { /* сервер недоступен — игнорируем */ });
  } catch { /* noop */ }
}

/** Отправляет «открытие страницы» и переключатель тем по таймеру. */
export function initAnalytics() {
  track('pageview');
  let lastTheme = document.documentElement.getAttribute('data-theme');
  setInterval(() => {
    const t = document.documentElement.getAttribute('data-theme');
    if (t !== lastTheme) {
      track('theme_change', { to: t });
      lastTheme = t;
    }
  }, 2000);
}

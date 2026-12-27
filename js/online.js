// 軽量オンライン計測モジュール（GA4 アクセス解析・file://時は安全スキップ）（Ver 1.0.0）
window.Gungi = window.Gungi || {};

window.Gungi.Online = (function () {
  const GA4_MEASUREMENT_ID = 'G-80GJPWTZWN';
  let analyticsInitialized = false;

  function isWebOrigin() {
    return (
      typeof location !== 'undefined' &&
      (location.protocol === 'http:' || location.protocol === 'https:')
    );
  }

  function isAnalyticsEnabled() {
    return isWebOrigin() && /^G-[A-Z0-9]+$/i.test(GA4_MEASUREMENT_ID.trim());
  }

  function initAnalytics() {
    if (analyticsInitialized || !isAnalyticsEnabled()) return;
    analyticsInitialized = true;
    const id = GA4_MEASUREMENT_ID.trim();
    try {
      window.dataLayer = window.dataLayer || [];
      window.gtag =
        window.gtag ||
        function () {
          window.dataLayer.push(arguments);
        };
      window.gtag('js', new Date());
      window.gtag('config', id, { anonymize_ip: true });
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
      document.head.appendChild(s);
    } catch (_e) {}
  }

  function trackEvent(eventName, params) {
    if (!analyticsInitialized || typeof window.gtag !== 'function') return;
    try {
      window.gtag('event', eventName, params || {});
    } catch (_e) {}
  }

  return {
    initAnalytics,
    trackEvent
  };
})();

// G2 個人スタジオ共通ミニ基盤（XSS防御・HiDPI Canvas・動的スクリプトロード）
window.Gungi = window.Gungi || {};

window.Gungi.Utils = {
  _loadedScripts: new Set(),

  // HTMLエスケープ（ユーザー入力・API応答のXSS防御）
  escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  // HiDPI Canvas セットアップ（論理座標系を保ちつつRetina/スマホで鮮明描画）
  setupHiDPICanvas(canvas, logicalW, logicalH) {
    if (!canvas) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.floor(logicalW * dpr);
    const targetH = Math.floor(logicalH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  },

  // 動的スクリプトロード（クリア特典アーカイブ等を開く瞬間だけ読み込み）
  loadScriptOnce(src) {
    if (this._loadedScripts.has(src)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => {
        this._loadedScripts.add(src);
        resolve();
      };
      s.onerror = () => reject(new Error(`スクリプト読み込み失敗: ${src}`));
      document.head.appendChild(s);
    });
  },

  clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }
};

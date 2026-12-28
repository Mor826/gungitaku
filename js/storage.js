// G2共通セーブ基盤（schemaVersion検証・JSONバックアップ・エンディング記録・マルチバース連動 mor826_multiverse_v1）
window.Gungi = window.Gungi || {};

window.Gungi.Storage = {
  KEY: 'gungitaku_save_v03',
  META_KEY: 'gungitaku_meta_v1',
  MULTIVERSE_KEY: 'mor826_multiverse_v1',
  SCHEMA_VERSION: 3,

  save(state) {
    try {
      const payload = Object.assign({ schemaVersion: this.SCHEMA_VERSION }, state, {
        isProcessing: false
      });
      localStorage.setItem(this.KEY, JSON.stringify(payload));
    } catch (e) {
      console.warn('オートセーブ失敗:', e);
    }
  },

  validateSave(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.schemaVersion !== this.SCHEMA_VERSION) return false;
    if (typeof obj.turn !== 'number' || !obj.truth || !Array.isArray(obj.truth.playerUnits)) return false;
    if (!obj.playerMap || !obj.playerMap.units) return false;
    return true;
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return this.validateSave(parsed) ? parsed : null;
    } catch (_e) {
      return null;
    }
  },

  clear() {
    try {
      localStorage.removeItem(this.KEY);
    } catch (_e) {}
  },

  exportJSON(state) {
    const payload = Object.assign({ schemaVersion: this.SCHEMA_VERSION }, state, {
      isProcessing: false
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gungitaku-save-turn${state.turn}.json`;
    a.click();
    URL.revokeObjectURL(url);
  },

  importJSON(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!this.validateSave(parsed)) {
      throw new Error('セーブデータの形式またはバージョンが一致しません。');
    }
    this.save(parsed);
    return parsed;
  },

  loadMeta() {
    try {
      const raw = localStorage.getItem(this.META_KEY);
      const def = {
        clearedCount: 0,
        winCount: 0,
        highVirtueWins: 0,
        hardWins: 0,
        endings: [],
        tsuBranches: [],
        tosaBranches: [],
        wakaCollection: [],
        archiveUnlocked: false,
        bestVirtue: 50
      };
      return raw ? Object.assign(def, JSON.parse(raw)) : def;
    } catch (_e) {
      return {
        clearedCount: 0,
        winCount: 0,
        highVirtueWins: 0,
        hardWins: 0,
        endings: [],
        tsuBranches: [],
        tosaBranches: [],
        wakaCollection: [],
        archiveUnlocked: false,
        bestVirtue: 50
      };
    }
  },

  recordEnd(resultType, virtue, extra) {
    const meta = this.loadMeta();
    const isWin = resultType === 'VICTORY' || resultType === 'MAJOR_VICTORY';
    const isHardWin = Boolean(isWin && extra && extra.difficulty === 'hard');
    meta.clearedCount = (meta.clearedCount || 0) + 1;
    if (isWin) meta.winCount = (meta.winCount || 0) + 1;
    if (isWin && virtue >= 60) meta.highVirtueWins = (meta.highVirtueWins || 0) + 1;
    if (isHardWin) meta.hardWins = (meta.hardWins || 0) + 1;
    meta.archiveUnlocked = true; // 1回完走で特典アーカイブ解放（ライト勢にも優しい設計）
    if (resultType && !meta.endings.includes(resultType)) meta.endings.push(resultType);
    if (extra && extra.tsuResult && !meta.tsuBranches.includes(extra.tsuResult)) {
      meta.tsuBranches.push(extra.tsuResult);
    }
    if (!Array.isArray(meta.tosaBranches)) meta.tosaBranches = [];
    if (extra && extra.tosaResult && !meta.tosaBranches.includes(extra.tosaResult)) {
      meta.tosaBranches.push(extra.tosaResult);
    }
    if (typeof virtue === 'number' && virtue > (meta.bestVirtue || 0)) meta.bestVirtue = virtue;
    try {
      localStorage.setItem(this.META_KEY, JSON.stringify(meta));
    } catch (_e) {}

    // 同一オリジン・マルチバース連動（mor826_multiverse_v1）へ記録
    try {
      const raw = localStorage.getItem(this.MULTIVERSE_KEY);
      const base = {
        taisei: { cleared: false, ritsuryo: false },
        td: { cleared: false, hard: false },
        cic: { cleared: false, hard: false },
        labScale: { cleared: false, hard: false },
        gungitaku: { cleared: false, highVirtue: false }
      };
      const st = raw ? Object.assign({}, base, JSON.parse(raw)) : base;
      st.gungitaku = Object.assign({ cleared: false, highVirtue: false, hard: false }, st.gungitaku, {
        cleared: Boolean((st.gungitaku && st.gungitaku.cleared) || isWin),
        highVirtue: Boolean((st.gungitaku && st.gungitaku.highVirtue) || (isWin && virtue >= 60)),
        hard: Boolean((st.gungitaku && st.gungitaku.hard) || isHardWin),
        updatedAt: Date.now()
      });
      localStorage.setItem(this.MULTIVERSE_KEY, JSON.stringify(st));
    } catch (_e) {}
  },

  recordWaka(wakaText, authorName, resultLabel) {
    const text = String(wakaText || '').trim();
    if (!text) return;
    const meta = this.loadMeta();
    if (!Array.isArray(meta.wakaCollection)) meta.wakaCollection = [];
    // 直近と完全同一の重複登録を避ける
    if (!meta.wakaCollection.some((w) => w.text === text && w.author === authorName)) {
      meta.wakaCollection.unshift({
        text,
        author: authorName || '次郎',
        resultLabel: resultLabel || '',
        at: new Date().toISOString().slice(0, 10)
      });
      meta.wakaCollection = meta.wakaCollection.slice(0, 15);
      try {
        localStorage.setItem(this.META_KEY, JSON.stringify(meta));
      } catch (_e) {}
    }
  },

  getMultiverseStatus() {
    const empty = {
      taisei: { cleared: false, ritsuryo: false },
      td: { cleared: false, hard: false },
      cic: { cleared: false, hard: false },
      labScale: { cleared: false, hard: false },
      gungitaku: { cleared: false, highVirtue: false, hard: false },
      senbatsu: { cleared: false, won: false, champion: false }
    };
    try {
      const raw = localStorage.getItem(this.MULTIVERSE_KEY);
      if (!raw) return empty;
      const p = JSON.parse(raw);
      return {
        taisei: Object.assign({ cleared: false, ritsuryo: false }, p && p.taisei),
        td: Object.assign({ cleared: false, hard: false }, p && p.td),
        cic: Object.assign({ cleared: false, hard: false }, p && p.cic),
        labScale: Object.assign({ cleared: false, hard: false }, p && p.labScale),
        gungitaku: Object.assign({ cleared: false, highVirtue: false, hard: false }, p && p.gungitaku),
        senbatsu: Object.assign({ cleared: false, won: false, champion: false }, p && p.senbatsu)
      };
    } catch (_e) {
      return empty;
    }
  }
};

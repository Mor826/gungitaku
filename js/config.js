// ゲーム定数・Gemini API設定・バリデーション上限（Ver 1.0.0）
window.Gungi = window.Gungi || {};

window.Gungi.Config = {
  APP_VERSION: '1.0.0',
  GAME_URL: 'https://mor826.github.io/gungitaku/',
  MAX_TURNS: 8,
  MAX_MESSENGERS_PER_TURN: 2,

  // 盤面サイズ（コンパクト・ヘックス 9列×5行＝45マス）
  GRID: {
    COLS: 9,
    ROWS: 5,
    VIEW_W: 860,
    VIEW_H: 540
  },

  // 伝達手段の仕様
  DISPATCH_MODES: {
    oral: {
      id: 'oral',
      label: '口頭伝令',
      maxChars: 60,
      delayTurns: 0,
      desc: '今刻すぐ届く（最大60字）。細部が欠落し、指揮官の性格による解釈ブレ・フライングが起きやすい。'
    },
    letter: {
      id: 'letter',
      label: '書状（花押・封蝋）',
      maxChars: 150,
      delayTurns: 1,
      desc: '通常は次刻着（健太なら今刻即着／最大150字）。総督直筆のため統制ボーナス（+10）＆時刻合わせ協同作戦が安定。'
    },
    supply: {
      id: 'supply',
      label: '小荷駄隊（弾薬補給＋書状）',
      maxChars: 100,
      delayTurns: 1,
      ammoRestore: 45,
      desc: '通常は次刻着（健太なら今刻即着／最大100字）。弾薬を+45%回復＆信頼+8しつつ正確な命令を届ける。'
    }
  },

  // 1d100上方ロール閾値（達成値＝素出目＋補正合計 ≧ 目標値）
  DICE: {
    CRIT_MIN: 95,           // 通常クリティカル（素出目95〜100）
    COOP_CRIT_MIN: 85,      // 二隊協同作戦成功時のクリティカル緩和（素出目85〜100！）
    FUMBLE_MAX: 5,          // 素出目1〜5は大失敗
    SEED_COUNT: 12
  },

  // ハルシネーション防止用JS側バリデーション上限
  VALIDATION: {
    MAX_STRENGTH_LOSS_PER_TURN: 95,
    MAX_STRENGTH_GAIN_PER_TURN: 15,
    MAX_MORALE_DELTA_PER_TURN: 30,
    MAX_AMMO_LOSS_PER_TURN: 30,
    MAX_VIRTUE_DELTA_PER_TURN: 12
  },

  // Gemini API デフォルト設定
  API: {
    DEFAULT_MODEL: 'gemini-3-flash-preview',
    MODELS: [
      { id: 'gemini-3-flash-preview', label: 'gemini-3-flash-preview（推奨・動作確認済）' },
      { id: 'gemini-flash-latest', label: 'gemini-flash-latest（標準Flash）' },
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash（安定Flash）' },
      { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite（軽量・混雑注意）' }
    ],
    STORAGE_KEY_API: 'gungitaku_gemini_api_key',
    STORAGE_KEY_API_MODE: 'gungitaku_gemini_api_storage_mode', // 'local' | 'session'
    STORAGE_KEY_MODEL: 'gungitaku_gemini_model'
  },

  // 閻魔帳のプリセット付箋タグ
  ENMA_TAGS: [
    '忠実・正確',
    '猪突・盛る',
    '頑迷・白兵派',
    '慎重・弱気',
    '報告に違和感',
    '要監視',
    '頼れるエース'
  ]
};

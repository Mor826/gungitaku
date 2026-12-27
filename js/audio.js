// G2共通オーディオ基盤（DynamicsCompressor＋和風BGMバス＋木駒/ダイス/陣太鼓/鼓SE＋永続設定）
window.Gungi = window.Gungi || {};

window.Gungi.Audio = (function () {
  const PREF_KEY = 'gungitaku_audio_pref_v1';
  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let bgmBus = null;
  let enabled = true;
  let bgmEnabled = true;
  let seEnabled = true;
  let volume = 0.8;
  let bgmTimer = null;
  let bgmStep = 0;

  function initPrefs() {
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (typeof p.enabled === 'boolean') enabled = p.enabled;
        if (typeof p.bgmEnabled === 'boolean') bgmEnabled = p.bgmEnabled;
        if (typeof p.seEnabled === 'boolean') seEnabled = p.seEnabled;
        if (typeof p.volume === 'number') volume = Math.max(0, Math.min(1, p.volume));
      }
    } catch (_e) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        PREF_KEY,
        JSON.stringify({ enabled, bgmEnabled, seEnabled, volume })
      );
    } catch (_e) {}
  }

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.ratio.value = 6;

      masterGain = ctx.createGain();
      masterGain.gain.value = volume;
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      // 和風・OB会館パーラー風BGM専用バス（ローパス＋控えめ残響）
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1600;
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.28;
      const fb = ctx.createGain();
      fb.gain.value = 0.24;
      const bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.24;

      filter.connect(bgmGain);
      filter.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(bgmGain);
      bgmGain.connect(masterGain);
      bgmBus = filter;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration = 0.1, type = 'sine', gainVal = 0.08, delay = 0, useBgmBus = false) {
    if (!useBgmBus && !seEnabled) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(useBgmBus && bgmBus ? bgmBus : masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  // 穏やかな和風ヨナ抜き音階（Dマイナーペンタ／都節風）BGM
  function startBgm() {
    if (!enabled || !bgmEnabled || bgmTimer) return;
    const scale = [293.66, 329.63, 349.23, 440.0, 466.16, 587.33]; // D E F A Bb D5
    const pattern = [0, 3, 2, 0, 4, 3, 2, 1, 0, 5, 3, 2, 3, 0, 1, 0];
    const playStep = () => {
      if (!enabled || !bgmEnabled) return;
      const idx = pattern[bgmStep % pattern.length];
      const f = scale[idx];
      if (bgmStep % 4 === 0) {
        // 低い琴の伴奏音
        playTone(scale[0] * 0.5, 1.5, 'triangle', 0.04, 0, true);
      }
      if (bgmStep % 2 === 0 || bgmStep % 8 === 7) {
        playTone(f, 0.72, 'triangle', 0.032, 0, true);
      }
      bgmStep = (bgmStep + 1) % 16;
    };
    playStep();
    bgmTimer = setInterval(playStep, 680);
  }

  function stopBgm() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function playKoma() {
    if (!seEnabled) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.06);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  function playDiceRoll() {
    if (!seEnabled) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.06 + Math.random() * 0.02;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(680 + Math.random() * 480, t);
      osc.frequency.exponentialRampToValueAtTime(220, t + 0.03);
      gain.gain.setValueAtTime(0.07, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.04);
    }
  }

  function playCrit() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      playTone(f, 0.24, 'sine', 0.12, idx * 0.065, false);
    });
  }

  function playFumble() {
    [196, 174.6].forEach((f, idx) => {
      playTone(f, 0.28, 'sawtooth', 0.08, idx * 0.13, false);
    });
  }

  function playTaiko() {
    if (!seEnabled) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.28);
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  // 和歌を詠み上げる際の小鼓「ポン！」SE
  function playTsuzumi() {
    if (!seEnabled) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.16);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (masterGain && ctx) masterGain.gain.setValueAtTime(volume, ctx.currentTime);
    savePrefs();
  }

  function setBgmEnabled(on) {
    bgmEnabled = Boolean(on);
    if (!bgmEnabled) stopBgm();
    else if (enabled) startBgm();
    savePrefs();
  }

  function setSeEnabled(on) {
    seEnabled = Boolean(on);
    savePrefs();
  }

  function toggleAll() {
    enabled = !enabled;
    if (!enabled) stopBgm();
    else if (bgmEnabled) startBgm();
    savePrefs();
    return enabled;
  }

  function getPrefs() {
    return { enabled, bgmEnabled, seEnabled, volume };
  }

  initPrefs();

  return {
    startBgm,
    stopBgm,
    playKoma,
    playDiceRoll,
    playCrit,
    playFumble,
    playTaiko,
    playTsuzumi,
    setVolume,
    setBgmEnabled,
    setSeEnabled,
    toggleAll,
    getPrefs
  };
})();

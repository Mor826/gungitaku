// アプリ起動・イベント束ね・トランザクション進行・動的アーカイブ・和歌＆Xシェア（Ver 1.0.0）
window.Gungi = window.Gungi || {};

(function () {
  const { Config, Data, GMs, State, Events, Storage, Arbiter, Render, Audio, UI, Utils, Online } = window.Gungi;

  let state = null;

  function renderAll() {
    UI.renderHeader(state);
    Render.render(state);
    UI.renderReplayBar(state, handleSelectReplayTurn);
    UI.renderNodeInspector(state, handleToggleManualEnemy, handleInsertHexToOrder);
    UI.renderDiceTray(state);
    UI.renderTimeline(state);
    UI.renderDispatchControls(state, handleRemoveDraft, handlePickQuickChip);
    UI.renderEnma(state, handleToggleEnmaTag, handleUpdateEnmaMemo);
    UI.renderDebugDrawer(state);
  }

  function startNewGame(gmId, difficulty) {
    Storage.clear();
    Render.setShowTruthOverlay(false);
    Render.setReplayTurn(null);
    const diff = difficulty || (state ? state.difficulty : 'normal') || 'normal';
    state = State.createInitialState(gmId || (state ? state.gmId : 'takase'), diff);
    UI.renderBriefingPane(state, handleApplyPreset, false);
    document.getElementById('modal-aar').classList.add('hidden');
    renderAll();
    if (window.innerWidth <= 920) switchMobileView('log');
  }

  function handleApplyPreset(presetId) {
    const preset = Data.PRESET_PLANS.find((p) => p.id === presetId);
    if (!preset) return;
    Audio.playKoma();
    document.querySelectorAll('[data-briefing-unit]').forEach((ta) => {
      const uid = ta.getAttribute('data-briefing-unit');
      if (preset.orders[uid]) ta.value = preset.orders[uid];
    });
  }

  async function handleStartBattleAndFirstTurn() {
    if (state.isProcessing) return;
    state.orderHistory = [];
    document.querySelectorAll('[data-briefing-unit]').forEach((ta) => {
      const uid = ta.getAttribute('data-briefing-unit');
      const unit = state.truth.playerUnits.find((u) => u.id === uid);
      if (unit && ta.value.trim()) {
        unit.currentOrder = ta.value.trim();
        state.orderHistory.push({
          turn: 0,
          targetUnitId: unit.id,
          targetUnitName: unit.name,
          modeLabel: '開戦前軍議',
          messengerName: '本陣直接下達',
          arriveTurn: 0,
          text: unit.currentOrder
        });
      }
    });

    Audio.playTaiko();
    Audio.startBgm();
    if (Online) {
      Online.trackEvent('game_start', {
        gm: state.gmId,
        difficulty: state.difficulty || 'normal',
        mode: Boolean(Arbiter.getApiKey()) ? 'gemini' : 'standard'
      });
    }
    state.phase = 'PLAYING';
    switchSideTab('log');
    renderAll();
    await executeTurnTransaction();
  }

  function handleSelectReplayTurn(turnNum) {
    Audio.playKoma();
    Render.setReplayTurn(turnNum);
    renderAll();
  }

  function handleToggleManualEnemy(hexId) {
    Audio.playKoma();
    const idx = state.playerMap.enemies.findIndex((e) => e.isManual && e.hex === hexId);
    if (idx >= 0) {
      state.playerMap.enemies.splice(idx, 1);
    } else {
      state.playerMap.enemies.push({
        id: `MAN_${Date.now()}`,
        label: '敵？',
        hex: hexId,
        reportedTurn: state.turn,
        estimateText: '次郎の推測配置',
        isManual: true
      });
    }
    Storage.save(state);
    renderAll();
  }

  function handlePickQuickChip(text) {
    Audio.playKoma();
    const ta = document.getElementById('txt-order');
    const maxLen = ta.maxLength || 60;
    ta.value = text.slice(0, maxLen);
    updateCharCounter();
    ta.focus();
  }

  function handleAddDispatch(e) {
    e.preventDefault();
    if (state.phase !== 'PLAYING') return;
    if (state.draftDispatches.length >= Config.MAX_MESSENGERS_PER_TURN) return;

    const targetUnitId = document.getElementById('sel-target-unit').value;
    const mode = document.getElementById('sel-dispatch-mode').value;
    const messengerId = document.getElementById('sel-messenger').value;
    const text = document.getElementById('txt-order').value.trim();

    if (!text) return;
    if (state.draftDispatches.some((d) => d.targetUnitId === targetUnitId)) {
      alert('この部隊には今刻すでに伝令を控えています。別の部隊を選ぶか、控えを取り消してから送り直してください。');
      return;
    }
    const delay = State.computeDispatchDelay(mode, messengerId);
    if (state.turn + 1 + delay > state.maxTurns) return;

    Audio.playKoma();
    state.draftDispatches.push({ targetUnitId, mode, messengerId, text });
    document.getElementById('txt-order').value = '';
    updateCharCounter();
    Storage.save(state);
    renderAll();
  }

  function handleRemoveDraft(idx) {
    Audio.playKoma();
    state.draftDispatches.splice(idx, 1);
    Storage.save(state);
    renderAll();
  }

  function handleToggleEnmaTag(unitId, tag) {
    Audio.playKoma();
    const note = state.enma[unitId];
    if (!note) return;
    const idx = note.tags.indexOf(tag);
    if (idx >= 0) note.tags.splice(idx, 1);
    else note.tags.push(tag);
    Storage.save(state);
    renderAll();
  }

  function handleUpdateEnmaMemo(unitId, memo) {
    if (state.enma[unitId]) {
      state.enma[unitId].memo = memo;
      Storage.save(state);
    }
  }

  function handleInsertHexToOrder(hexId) {
    if (!state || state.phase !== 'PLAYING') return;
    const cell = State.getHex(hexId);
    if (!cell) return;
    Audio.playKoma();
    const label = cell.short ? `${cell.short}(${cell.id})` : cell.id;
    const ta = document.getElementById('txt-order');
    const cur = ta.value;
    const sep = cur && !cur.endsWith(' ') && !cur.endsWith('、') ? ' ' : '';
    const nextVal = (cur + sep + label).slice(0, ta.maxLength || 60);
    ta.value = nextVal;
    updateCharCounter();
    switchSideTab('dispatch');
    if (window.innerWidth <= 920) switchMobileView('dispatch');
    ta.focus();
  }

  function handleComposeWaka(wakaText) {
    Audio.playTsuzumi();
    const gm = GMs.find((g) => g.id === state.gmId) || GMs[0];
    state.playerWaka = wakaText;
    state.playerWakaReply = gm.wakaComment ? gm.wakaComment(wakaText) : '「見事な一首だ！」';
    Storage.recordWaka(`「${wakaText}」`, '次郎', state.ending?.headline || '感想戦');
    if (Online) Online.trackEvent('waka_composed', { gm: state.gmId });
    Storage.save(state);
    UI.renderAarModal(state, handleComposeWaka);
  }

  function updateCharCounter() {
    const mode = document.getElementById('sel-dispatch-mode').value;
    const maxLen = Config.DISPATCH_MODES[mode]?.maxChars || 60;
    const ta = document.getElementById('txt-order');
    ta.maxLength = maxLen;
    if (ta.value.length > maxLen) ta.value = ta.value.slice(0, maxLen);
    document.getElementById('char-counter').textContent = `${ta.value.length} / ${maxLen}字`;
    if (state) UI.updateArrivalHint(state);
  }

  async function executeTurnTransaction() {
    if (state.phase !== 'PLAYING' || state.isProcessing) return;

    const tx = State.prepareTurnTransaction(state);
    const reinforcementEvents = Events.evaluateReinforcements(state, tx.nextTurn);

    state.isProcessing = true;
    Audio.playDiceRoll();
    renderAll();

    const nextBtn = document.getElementById('btn-next-turn');
    let elapsedSec = 0;
    let statusMsg = `🎲 第${tx.nextTurn}刻の補正計算＆裁定中...`;
    const tickTimer = setInterval(() => {
      elapsedSec += 1;
      if (state.isProcessing && nextBtn) {
        nextBtn.textContent = `${statusMsg} (${elapsedSec}秒)`;
      }
    }, 1000);

    try {
      const result = await Arbiter.resolveTurn(state, tx, reinforcementEvents, (msg) => {
        statusMsg = msg;
        if (nextBtn) nextBtn.textContent = `${statusMsg} (${elapsedSec}秒)`;
      });

      State.commitTurnResult(state, tx, result, reinforcementEvents);

      const rolls = result.dice_rolls || [];
      if (rolls.some((r) => r.result === 'CRIT')) Audio.playCrit();
      else if (rolls.some((r) => r.result === 'FUMBLE')) Audio.playFumble();
      else Audio.playKoma();

      switchSideTab('log');
      if (window.innerWidth <= 920) switchMobileView('log');

      if (state.phase === 'ENDED') {
        UI.renderAarModal(state, handleComposeWaka);
        document.getElementById('modal-aar').classList.remove('hidden');
      }
    } catch (err) {
      if (state.turn === 0) state.phase = 'BRIEFING';
      alert(
        `裁定中にエラーが発生しました（伝令・書状は失われていません）：\n${err.message}\n\n⚙️ 設定で別モデルを試すか、キーを消去して「標準裁定（オフライン）」でお楽しみください。`
      );
    } finally {
      clearInterval(tickTimer);
      state.isProcessing = false;
      renderAll();
    }
  }

  async function handleNextTurnButton() {
    if (state.phase === 'BRIEFING') {
      await handleStartBattleAndFirstTurn();
      return;
    }
    if (state.phase === 'ENDED') {
      UI.renderAarModal(state, handleComposeWaka);
      document.getElementById('modal-aar').classList.remove('hidden');
      return;
    }
    await executeTurnTransaction();
  }

  async function openArchiveLazy() {
    Audio.playKoma();
    try {
      await Utils.loadScriptOnce('js/archive.js?v=20261227v111');
      if (window.Gungi.Archive) window.Gungi.Archive.open();
    } catch (err) {
      alert(`特典資料の読み込みに失敗しました: ${err.message}`);
    }
  }

  function shareToX() {
    const end = state.ending;
    if (!end) return;
    if (Online) Online.trackEvent('share_x', { result: end.resultType });
    const wakaLine = state.playerWaka
      ? `\n敗者の余興和歌：「${state.playerWaka}」`
      : end.wakaOchi && end.wakaOchi.includes('「')
        ? `\n${end.wakaOchi}`
        : '';
    const text = `『軍議卓：鳥羽伏見の戦い』${end.headline}（戦術${end.tacticalRank}／徳${end.virtue}）${wakaLine}\n#軍議卓 #大政稟議\n${Config.GAME_URL}`;
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function switchSideTab(tabName) {
    document.querySelectorAll('.side-tab').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-side-tab') === tabName);
    });
    document.querySelectorAll('.side-body').forEach((p) => {
      p.classList.toggle('active', p.id === `tab-${tabName}`);
    });
  }

  function switchMobileView(target) {
    document.querySelectorAll('.mnav-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-mnav') === target);
    });
    const mapPane = document.querySelector('[data-mobile-pane="map"]');
    const sidePane = document.querySelector('[data-mobile-pane="side"]');
    if (target === 'map') {
      mapPane.classList.add('active-mobile');
      sidePane.classList.remove('active-mobile');
    } else {
      mapPane.classList.remove('active-mobile');
      sidePane.classList.add('active-mobile');
      if (state && state.phase !== 'BRIEFING') switchSideTab(target);
    }
  }

  function bindEvents() {
    document.getElementById('map-canvas').addEventListener('click', (e) => {
      const hit = Render.hitTest(e.clientX, e.clientY);
      if (hit && hit.hexId) {
        Audio.playKoma();
        state.selectedHexId = hit.hexId;
        if (hit.unitId) {
          state.selectedUnitId = hit.unitId;
        } else {
          const pu = Object.values(state.playerMap.units).find((u) => u.hex === hit.hexId);
          if (pu) state.selectedUnitId = pu.id;
        }
        renderAll();
      }
    });

    document.getElementById('btn-diff-normal').addEventListener('click', () => {
      if (!state || state.phase !== 'BRIEFING' || state.difficulty === 'normal') return;
      Audio.playKoma();
      startNewGame(state.gmId, 'normal');
    });
    document.getElementById('btn-diff-hard').addEventListener('click', () => {
      if (!state || state.phase !== 'BRIEFING' || state.difficulty === 'hard') return;
      Audio.playKoma();
      startNewGame(state.gmId, 'hard');
    });

    document.getElementById('btn-toggle-map-mode').addEventListener('click', () => {
      Audio.playKoma();
      const nextMode = Render.getMapMode() === 'pictorial' ? 'tactical' : 'pictorial';
      Render.setMapMode(nextMode);
      const btn = document.getElementById('btn-toggle-map-mode');
      btn.textContent = nextMode === 'pictorial' ? '🗺️ 街道絵図' : '⬡ 戦術六角';
      renderAll();
    });

    document.getElementById('dispatch-form').addEventListener('submit', handleAddDispatch);
    document.getElementById('sel-target-unit').addEventListener('change', () => {
      if (state) UI.updateArrivalHint(state);
    });
    document.getElementById('sel-dispatch-mode').addEventListener('change', updateCharCounter);
    document.getElementById('sel-messenger').addEventListener('change', () => {
      if (state) UI.updateArrivalHint(state);
    });
    document.getElementById('txt-order').addEventListener('input', updateCharCounter);
    document.getElementById('btn-next-turn').addEventListener('click', handleNextTurnButton);

    document.getElementById('btn-dismiss-guide').addEventListener('click', () => {
      state.flags.firstTurnGuideDismissed = true;
      Storage.save(state);
      renderAll();
    });

    document.querySelectorAll('.side-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchSideTab(btn.getAttribute('data-side-tab')));
    });
    document.querySelectorAll('.mnav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchMobileView(btn.getAttribute('data-mnav')));
    });

    // 説明書・特典アーカイブ
    const openManual = () => {
      Audio.playKoma();
      document.getElementById('modal-manual').classList.remove('hidden');
    };
    const closeManual = () => document.getElementById('modal-manual').classList.add('hidden');
    document.getElementById('btn-open-manual').addEventListener('click', openManual);
    document.getElementById('btn-close-manual').addEventListener('click', closeManual);
    document.getElementById('btn-close-manual-foot').addEventListener('click', closeManual);

    const closeArchive = () => document.getElementById('modal-archive').classList.add('hidden');
    document.getElementById('btn-open-archive').addEventListener('click', openArchiveLazy);
    document.getElementById('btn-aar-open-archive').addEventListener('click', openArchiveLazy);
    document.getElementById('btn-close-archive').addEventListener('click', closeArchive);
    document.getElementById('btn-close-archive-foot').addEventListener('click', closeArchive);

    const openRecords = () => {
      Audio.playKoma();
      UI.renderRecordsModal();
      document.getElementById('modal-records').classList.remove('hidden');
    };
    const closeRecords = () => document.getElementById('modal-records').classList.add('hidden');
    document.getElementById('btn-open-records').addEventListener('click', openRecords);
    document.getElementById('btn-close-records').addEventListener('click', closeRecords);
    document.getElementById('btn-close-records-foot').addEventListener('click', closeRecords);

    // Escapeキーで開いているモーダルを閉じる（アクセシビリティ対応）
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      ['modal-records', 'modal-archive', 'modal-manual', 'modal-settings', 'modal-aar'].forEach((id) => {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) el.classList.add('hidden');
      });
    });

    // リサイズ時のCanvas白紙化防止（デバウンス付き再描画）
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        Render.resizeCanvas();
        if (state) Render.render(state);
      }, 120);
    });

    // 設定モーダル
    const openSettings = () => {
      UI.renderSettingsModal(state);
      document.getElementById('modal-settings').classList.remove('hidden');
    };
    document.getElementById('btn-open-settings').addEventListener('click', openSettings);
    document.getElementById('pill-mode').addEventListener('click', openSettings);
    document.getElementById('btn-close-settings').addEventListener('click', () => {
      document.getElementById('modal-settings').classList.add('hidden');
    });

    document.getElementById('rng-volume').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      document.getElementById('vol-label').textContent = `${v}%`;
      Audio.setVolume(v / 100);
    });
    document.getElementById('chk-bgm').addEventListener('change', (e) => Audio.setBgmEnabled(e.target.checked));
    document.getElementById('chk-se').addEventListener('change', (e) => Audio.setSeEnabled(e.target.checked));

    document.getElementById('btn-save-settings').addEventListener('click', () => {
      state.gmId = document.getElementById('sel-gm').value;
      const newKey = document.getElementById('inp-api-key').value;
      const keyMode = document.getElementById('chk-session-only').checked ? 'session' : 'local';
      Arbiter.setApiKey(newKey, keyMode);
      Arbiter.setModel(document.getElementById('sel-model').value);

      const showDebug = document.getElementById('chk-debug-drawer').checked;
      document.getElementById('debug-drawer').classList.toggle('hidden', !showDebug);

      if (state.phase === 'BRIEFING') UI.renderBriefingPane(state, handleApplyPreset, true);
      document.getElementById('modal-settings').classList.add('hidden');
      renderAll();
    });

    document.getElementById('btn-clear-api-key').addEventListener('click', () => {
      Arbiter.setApiKey('', 'local');
      document.getElementById('inp-api-key').value = '';
      renderAll();
    });

    // JSONセーブ書き出し・復元
    document.getElementById('btn-export-save').addEventListener('click', () => Storage.exportJSON(state));
    document.getElementById('btn-import-save').addEventListener('click', () => {
      document.getElementById('inp-import-file').click();
    });
    document.getElementById('inp-import-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          state = Storage.importJSON(String(reader.result || ''));
          Render.setShowTruthOverlay(false);
          Render.setReplayTurn(null);
          document.getElementById('modal-settings').classList.add('hidden');
          switchSideTab('log');
          renderAll();
          alert('✅ セーブデータを復元しました！');
        } catch (err) {
          alert(`❌ 復元失敗: ${err.message}`);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // モデル取得・接続テスト
    document.getElementById('btn-fetch-models').addEventListener('click', async () => {
      const key = document.getElementById('inp-api-key').value.trim();
      const statusEl = document.getElementById('model-fetch-status');
      const modelSel = document.getElementById('sel-model');
      statusEl.textContent = '🔍 Google API から利用可能なモデルを取得中...';
      try {
        const models = await Arbiter.fetchAvailableModels(key);
        if (!models.length) {
          statusEl.textContent = '利用可能なGeminiモデルが見つかりませんでした。';
          return;
        }
        modelSel.innerHTML = models
          .map((m) => `<option value="${UI.esc(m.id)}">${UI.esc(m.label)}</option>`)
          .join('');
        const preferred =
          models.find((m) => m.id.includes('flash') && !m.id.includes('lite')) ||
          models.find((m) => m.id.includes('flash')) ||
          models[0];
        if (preferred) modelSel.value = preferred.id;
        statusEl.textContent = `✅ ${models.length}件取得！「⚡ 接続テスト」で確認できます。`;
      } catch (err) {
        statusEl.textContent = `❌ 取得失敗: ${err.message}`;
      }
    });

    document.getElementById('btn-test-model').addEventListener('click', async () => {
      const key = document.getElementById('inp-api-key').value.trim();
      const model = document.getElementById('sel-model').value;
      const statusEl = document.getElementById('model-fetch-status');
      statusEl.textContent = `⚡ ${model} に接続テスト中...`;
      try {
        await Arbiter.testModelConnection(key, model);
        statusEl.textContent = `✅ ${model} は正常に応答しました！このまま保存して遊べます。`;
      } catch (err) {
        statusEl.textContent = `❌ ${model} は応答不可 (${err.message})`;
      }
    });

    document.getElementById('btn-mute').addEventListener('click', (e) => {
      const on = Audio.toggleAll();
      e.target.textContent = on ? '🔊' : '🔇';
    });

    document.getElementById('btn-reset').addEventListener('click', () => {
      if (confirm('現在の卓を片付けて、最初からやり直しますか？')) startNewGame(state.gmId);
    });

    document.getElementById('debug-bar').addEventListener('click', () => {
      const drawer = document.getElementById('debug-drawer');
      drawer.classList.toggle('collapsed');
      document.getElementById('debug-chevron').textContent = drawer.classList.contains('collapsed')
        ? '▲ 開く'
        : '▼ 閉じる';
    });

    const toggleTruthMap = () => {
      Audio.playKoma();
      Render.setShowTruthOverlay(!Render.isShowingTruthOverlay());
      renderAll();
    };
    document.getElementById('btn-debug-truth-map').addEventListener('click', toggleTruthMap);
    document.getElementById('btn-toggle-truth').addEventListener('click', toggleTruthMap);

    const copyFullLog = async (feedbackEl) => {
      const text = State.buildFullExportText(state);
      try {
        await navigator.clipboard.writeText(text);
      } catch (_err) {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      if (feedbackEl) {
        const orig = feedbackEl.textContent;
        feedbackEl.textContent = '✅ 全ログをコピーしました！';
        setTimeout(() => {
          feedbackEl.textContent = orig;
        }, 2200);
      }
    };
    document.getElementById('btn-copy-full-log').addEventListener('click', () => {
      copyFullLog(document.getElementById('copy-log-status'));
    });
    document.getElementById('btn-aar-copy-log').addEventListener('click', (e) => copyFullLog(e.currentTarget));

    document.getElementById('btn-aar-share-x').addEventListener('click', shareToX);
    document.getElementById('btn-close-aar').addEventListener('click', () => {
      document.getElementById('modal-aar').classList.add('hidden');
    });
    document.getElementById('btn-aar-view-truth').addEventListener('click', () => {
      Render.setShowTruthOverlay(true);
      Render.setReplayTurn(1);
      document.getElementById('modal-aar').classList.add('hidden');
      renderAll();
      if (window.innerWidth <= 920) switchMobileView('map');
    });
    document.getElementById('btn-aar-restart').addEventListener('click', () => startNewGame(state.gmId));
  }

  window.addEventListener('DOMContentLoaded', () => {
    if (Online) Online.initAnalytics();
    Render.init(document.getElementById('map-canvas'));
    bindEvents();
    updateCharCounter();

    const ap = Audio.getPrefs();
    document.getElementById('btn-mute').textContent = ap.enabled ? '🔊' : '🔇';

    if (new URLSearchParams(window.location.search).get('debug') === '1') {
      const drawer = document.getElementById('debug-drawer');
      drawer.classList.remove('hidden');
      drawer.classList.remove('collapsed');
      document.getElementById('debug-chevron').textContent = '▼ 閉じる';
    }

    const saved = Storage.load();
    if (saved && saved.turn > 0 && saved.phase !== 'ENDED') {
      state = saved;
      switchSideTab('log');
      renderAll();
      // セーブ再開時は最初のユーザー操作でBGMを開始
      const resumeBgmOnce = () => {
        Audio.startBgm();
        document.removeEventListener('pointerdown', resumeBgmOnce);
      };
      document.addEventListener('pointerdown', resumeBgmOnce, { once: true });
    } else {
      startNewGame('takase');
    }
  });
})();

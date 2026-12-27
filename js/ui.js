// UI描画・TRPG補正チップ・定型文チップ・和紙短冊和歌メーカー・衝立リプレイUI（Ver 0.3.0）
window.Gungi = window.Gungi || {};

window.Gungi.UI = (function () {
  const { Config, Data, GMs, State, Storage, Arbiter, Render, Audio, Utils } = window.Gungi;
  const esc = Utils.escapeHtml;

  function renderHeader(state) {
    const label = Data.SCENARIO.turnLabels[state.turn] || `第${state.turn}刻`;
    const diffTag = state.difficulty === 'hard' ? ' 🔥激戦' : '';
    document.getElementById('turn-label').textContent = `${label}${diffTag}`;
    document.getElementById('pill-turn').textContent = `刻：${state.turn} / ${state.maxTurns}`;

    const btnNorm = document.getElementById('btn-diff-normal');
    const btnHard = document.getElementById('btn-diff-hard');
    if (btnNorm && btnHard) {
      const isHard = state.difficulty === 'hard';
      btnNorm.style.borderColor = isHard ? '' : '#fbbf24';
      btnNorm.style.background = isHard ? '' : 'rgba(251, 191, 36, 0.22)';
      btnHard.style.borderColor = isHard ? '#ef4444' : '';
      btnHard.style.background = isHard ? 'rgba(220, 38, 38, 0.28)' : '';
    }

    const modePill = document.getElementById('pill-mode');
    const apiKey = Arbiter.getApiKey();
    if (apiKey) {
      modePill.textContent = `✨ AI自由裁定 (${Arbiter.getModel()})`;
      modePill.classList.add('is-live');
    } else {
      modePill.textContent = '🎲 標準裁定（オフライン）';
      modePill.classList.remove('is-live');
    }

    // 完走特典アーカイブボタンの解放表示
    const meta = Storage.loadMeta();
    const archBtn = document.getElementById('btn-open-archive');
    if (archBtn) archBtn.classList.toggle('hidden', !meta.archiveUnlocked);

    const nextBtn = document.getElementById('btn-next-turn');
    if (state.phase === 'BRIEFING') {
      nextBtn.textContent = state.isProcessing
        ? '🥁 開戦！ 第1刻を裁定中...'
        : '🥁 軍議完了・開戦する！（第1刻へ）';
      nextBtn.disabled = Boolean(state.isProcessing);
    } else if (state.phase === 'ENDED') {
      nextBtn.textContent = '📜 感想戦（AAR）を開く';
      nextBtn.disabled = false;
    } else if (state.isProcessing) {
      nextBtn.textContent = '🎲 GMが補正を計算してダイスを振っています...';
      nextBtn.disabled = true;
    } else {
      nextBtn.textContent = `🎲 第${state.turn + 1}刻を進める（GM裁定）`;
      nextBtn.disabled = false;
    }

    const isBriefing = state.phase === 'BRIEFING';
    document.getElementById('briefing-pane').classList.toggle('hidden', !isBriefing);
    document.getElementById('side-tabs').classList.toggle('hidden', isBriefing);
    document.getElementById('tab-log').classList.toggle('hidden', isBriefing);
    document.getElementById('tab-dispatch').classList.toggle('hidden', isBriefing);
    document.getElementById('tab-enma').classList.toggle('hidden', isBriefing);

    // 初回1刻目ガイドの表示
    const guideEl = document.getElementById('first-turn-guide');
    if (guideEl) {
      const showGuide = state.phase === 'PLAYING' && state.turn === 1 && !state.flags.firstTurnGuideDismissed;
      guideEl.classList.toggle('hidden', !showGuide);
    }

    const truthBtn = document.getElementById('btn-toggle-truth');
    const mapBadge = document.getElementById('map-view-badge');
    const replayBar = document.getElementById('replay-bar');
    if (state.phase === 'ENDED') {
      truthBtn.classList.remove('hidden');
      replayBar.classList.remove('hidden');
    } else {
      truthBtn.classList.add('hidden');
      replayBar.classList.add('hidden');
    }

    if (Render.isShowingTruthOverlay()) {
      mapBadge.textContent = '衝立オープン：真の戦況図（全駒開示）';
      truthBtn.textContent = '次郎の戦況図に戻す';
    } else {
      mapBadge.textContent = '次郎の戦況図（伝令報告ベース）';
      truthBtn.textContent = '衝立オープン（真の盤面）';
    }
  }

  function renderReplayBar(state, onSelectTurn) {
    const container = document.getElementById('replay-turns');
    if (!container || state.phase !== 'ENDED') return;
    const snaps = state.turnSnapshots || [];
    const currentReplay = Render.getReplayTurn();
    const btns = snaps.map(
      (s) =>
        `<button type="button" class="replay-btn ${currentReplay === s.turn ? 'active' : ''}" data-replay-t="${s.turn}">第${s.turn}刻</button>`
    );
    btns.push(
      `<button type="button" class="replay-btn ${currentReplay === null ? 'active' : ''}" data-replay-t="live">終局</button>`
    );
    container.innerHTML = btns.join('');
    container.querySelectorAll('[data-replay-t]').forEach((b) => {
      b.addEventListener('click', () => {
        const v = b.getAttribute('data-replay-t');
        onSelectTurn(v === 'live' ? null : Number(v));
      });
    });
  }

  function renderNodeInspector(state, onToggleManualEnemy, onInsertHex) {
    const el = document.getElementById('node-inspector');
    if (!state.selectedHexId) {
      el.innerHTML =
        '<span class="muted">和紙戦況図のヘックスや木駒をタップすると地形・防御値・ZOC確認・座標挿入・推測敵駒の配置ができます。</span>';
      return;
    }
    const cell = State.getHex(state.selectedHexId);
    if (!cell) return;

    const hasManual = state.playerMap.enemies.some((e) => e.isManual && e.hex === cell.id);
    const unitsHere = Object.values(state.playerMap.units)
      .filter((pu) => pu.hex === cell.id)
      .map((pu) => pu.name);

    const insertBtnHtml =
      state.phase === 'PLAYING' && !cell.impassable
        ? `<button class="btn-small" id="btn-insert-hex" title="伝令作成タブの命令欄へこの座標を挿入">📍 座標を命令欄へ</button>`
        : '';

    el.innerHTML = `
      <div>
        <strong>${esc(cell.id)}：${esc(cell.name)}</strong>
        <span class="muted">（${esc(cell.terrain)}・防御+${cell.defenseBonus}・移動費${cell.moveCost}${cell.artilleryAllowed ? '' : '・砲不可'}）</span>
        <div class="small muted">${cell.note ? esc(cell.note) + ' ／ ' : ''}${unitsHere.length ? `報告位置の味方：${esc(unitsHere.join('・'))}` : '（味方報告なし）'}</div>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
        ${insertBtnHtml}
        ${
          cell.impassable
            ? '<span class="small muted">河川（通行不可）</span>'
            : `<button class="btn-small" id="btn-manual-enemy">${hasManual ? '✕ 推測敵駒を撤去' : '＋ 推測敵駒「敵？」'}</button>`
        }
      </div>
    `;
    const btn = document.getElementById('btn-manual-enemy');
    if (btn) btn.addEventListener('click', () => onToggleManualEnemy(cell.id));
    const insBtn = document.getElementById('btn-insert-hex');
    if (insBtn && onInsertHex) insBtn.addEventListener('click', () => onInsertHex(cell.id));
  }

  // TRPG式・補正内訳チップ付き卓上ダイストレイ
  function renderDiceTray(state) {
    const listEl = document.getElementById('dice-list');
    const tagEl = document.getElementById('dice-turn-tag');
    if (!state.diceHistory.length) {
      tagEl.textContent = '—';
      listEl.innerHTML =
        '<div class="muted small">開戦後、ここに友人GMのオープンロールと補正内訳チップが転がります。</div>';
      return;
    }
    const latest = state.diceHistory[state.diceHistory.length - 1];
    tagEl.textContent = `第${latest.turn}刻の出目`;
    if (!latest.rolls.length) {
      listEl.innerHTML = '<div class="muted small">判定記録なし</div>';
      return;
    }
    listEl.innerHTML = latest.rolls
      .map((r) => {
        const resLabel =
          r.result === 'CRIT'
            ? r.isCoop
              ? '協同大成功!'
              : '大成功!'
            : r.result === 'FUMBLE'
              ? '大失敗!'
              : r.result === 'SUCCESS'
                ? '成功'
                : '失敗';
        const modSign = r.modTotal >= 0 ? `+${r.modTotal}` : `${r.modTotal}`;
        const chipsHtml = (r.modifiers || [])
          .map(
            (m) =>
              `<span class="mod-chip ${m.value >= 0 ? 'pos' : 'neg'}">${esc(m.label)} ${m.value >= 0 ? '+' : ''}${m.value}</span>`
          )
          .join('');
        return `
          <div class="dice-chip ${esc(r.result)}" title="${esc(r.comment || '')}">
            <span class="dice-num" title="素出目">${esc(r.roll)}</span>
            <div>
              <div>
                <strong>${esc(r.actor)}</strong>：${esc(r.action)}
                <span class="small" style="color:#fde68a;">（素${r.roll} ${modSign} ＝ 達成${r.finalTotal} ／ 目標${r.threshold} → <strong>${resLabel}</strong>）</span>
              </div>
              ${chipsHtml ? `<div class="mod-chips">${chipsHtml}</div>` : ''}
              <div class="muted" style="font-size:0.72rem; margin-top:2px;">${esc(r.comment || '')}</div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderTimeline(state) {
    const el = document.getElementById('timeline');
    const byTurn = new Map();
    for (const item of state.timeline) {
      if (!byTurn.has(item.turn)) byTurn.set(item.turn, []);
      byTurn.get(item.turn).push(item);
    }
    const turnsDesc = Array.from(byTurn.keys()).sort((a, b) => b - a);
    const htmlChunks = [];

    for (const t of turnsDesc) {
      const list = byTurn.get(t);
      const evItems = list.filter((x) => x.type === 'event');
      const gmItems = list.filter((x) => x.type === 'gm');
      const repItems = list.filter((x) => x.type === 'report');

      for (const item of [...evItems, ...gmItems, ...repItems]) {
        if (item.type === 'event') {
          htmlChunks.push(`
            <article class="card-event">
              <div class="card-gm-head">
                <span>⚡ 増援・戦局イベント（GM：${esc(item.speaker)}）</span>
                <span>第${item.turn}刻</span>
              </div>
              <div class="card-gm-body">${esc(item.text)}</div>
            </article>
          `);
        } else if (item.type === 'gm') {
          htmlChunks.push(`
            <article class="card-gm">
              <div class="card-gm-head">
                <span>🎲 GM：${esc(item.speaker)}</span>
                <span>${item.turn === 0 ? '開戦前' : `第${item.turn}刻`}</span>
              </div>
              <div class="card-gm-body">${esc(item.text)}</div>
            </article>
          `);
        } else {
          const hexObj = State.getHex(item.reportedHex);
          const tags = state.enma[item.fromUnitId]?.tags || [];
          const tagHtml = tags.length ? ` <span>[${tags.map((tag) => esc(tag)).join(' / ')}]</span>` : '';
          htmlChunks.push(`
            <article class="card-report">
              <div class="card-report-head">
                <span>📜 ${esc(item.fromUnitName)} 報告${tagHtml}</span>
                <span>第${item.turn}刻 ／ ${esc(item.messengerName)}</span>
              </div>
              <div class="card-report-body">${esc(item.text)}</div>
              <div class="card-report-meta">
                <span>報告位置：${esc(hexObj ? `${hexObj.name}(${hexObj.id})` : '不明')}</span>
                <span>敵情：${esc(item.reportedEnemyEstimate || '特記なし')}</span>
              </div>
            </article>
          `);
        }
      }
    }
    el.innerHTML = htmlChunks.join('');
  }

  function updateArrivalHint(state) {
    const targetUnitId = document.getElementById('sel-target-unit')?.value;
    const mode = document.getElementById('sel-dispatch-mode').value;
    const msgId = document.getElementById('sel-messenger').value;
    const hintEl = document.getElementById('dispatch-arrival-hint');
    const addBtn = document.getElementById('btn-add-dispatch');
    const nextTurn = state.turn + 1;
    const delay = State.computeDispatchDelay(mode, msgId);
    const arriveTurn = nextTurn + delay;
    const isDupUnit = Boolean(
      targetUnitId && state.draftDispatches.some((d) => d.targetUnitId === targetUnitId)
    );

    if (arriveTurn > state.maxTurns) {
      hintEl.innerHTML = `<span style="color:#f87171;">⚠️ 第${arriveTurn}刻（終戦後）到着となり無効です。「口頭伝令」または「健脚・健太」を選んでください。</span>`;
      addBtn.disabled = true;
    } else {
      const speedNote = delay === 0 ? `第${arriveTurn}刻（今刻即着！）` : `第${arriveTurn}刻（次刻到着）`;
      const dupWarn = isDupUnit
        ? ' <span style="color:#fbbf24;">⚠️ この部隊には今刻すでに伝令を控えています（宛先重複）</span>'
        : '';
      hintEl.innerHTML = `到着予定：${esc(speedNote)}${dupWarn}`;
      addBtn.disabled =
        state.draftDispatches.length >= Config.MAX_MESSENGERS_PER_TURN || state.phase !== 'PLAYING';
    }
  }

  function renderQuickChips(onPickChip) {
    const el = document.getElementById('quick-order-chips');
    if (!el || el.children.length > 0) return;
    el.innerHTML = Data.QUICK_ORDER_CHIPS.map(
      (c, idx) => `<button type="button" class="quick-chip" data-chip-idx="${idx}">${esc(c.label)}</button>`
    ).join('');
    el.querySelectorAll('[data-chip-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chip = Data.QUICK_ORDER_CHIPS[Number(btn.getAttribute('data-chip-idx'))];
        if (chip) onPickChip(chip.text);
      });
    });
  }

  function renderDispatchControls(state, onRemoveDraft, onPickChip) {
    renderQuickChips(onPickChip);

    const unitSel = document.getElementById('sel-target-unit');
    const prevUnit = unitSel.value;
    const aliveUnits = state.truth.playerUnits.filter((u) => u.strength > 0 && !u.routed);
    const usedUnitIds = state.draftDispatches.map((d) => d.targetUnitId);
    unitSel.innerHTML = aliveUnits
      .map((u) => {
        const pu = state.playerMap.units[u.id];
        const hexId = pu ? pu.hex : u.startHex;
        const hName = State.getHex(hexId)?.short || hexId;
        const dupTag = usedUnitIds.includes(u.id) ? ' ★今刻手配済' : '';
        return `<option value="${esc(u.id)}">${esc(u.name)}（報告位置：${esc(hName)}/${esc(hexId)}）${dupTag}</option>`;
      })
      .join('');
    // すでに今刻発遣済みの部隊を選んでいた場合は、誤送信防止のため未発遣の部隊へ自動移動
    if (prevUnit && aliveUnits.some((u) => u.id === prevUnit) && !usedUnitIds.includes(prevUnit)) {
      unitSel.value = prevUnit;
    } else {
      const nextAvail = aliveUnits.find((u) => !usedUnitIds.includes(u.id));
      if (nextAvail) unitSel.value = nextAvail.id;
      else if (prevUnit && aliveUnits.some((u) => u.id === prevUnit)) unitSel.value = prevUnit;
    }

    const msgSel = document.getElementById('sel-messenger');
    const prevMsg = msgSel.value;
    const usedMsgIds = state.draftDispatches.map((d) => d.messengerId);
    msgSel.innerHTML = Data.MESSENGERS.map((m) => {
      const used = usedMsgIds.includes(m.id);
      const tag = m.speedBonus ? '［即達］' : '［冷静］';
      return `<option value="${esc(m.id)}" ${used ? 'disabled' : ''}>${esc(m.name)}${tag}${used ? '（手配済）' : ''}</option>`;
    }).join('');
    if (prevMsg && !usedMsgIds.includes(prevMsg)) {
      msgSel.value = prevMsg;
    } else {
      const avail = Data.MESSENGERS.find((m) => !usedMsgIds.includes(m.id));
      if (avail) msgSel.value = avail.id;
    }

    const count = state.draftDispatches.length;
    document.getElementById('dispatch-count').textContent = `${count}/${Config.MAX_MESSENGERS_PER_TURN}`;
    document.getElementById('draft-num').textContent = String(count);
    updateArrivalHint(state);

    const draftEl = document.getElementById('draft-list');
    if (!count) {
      draftEl.innerHTML =
        '<div class="small muted">まだ発遣予定はありません（伝令なしでも刻を進められます）。</div>';
    } else {
      draftEl.innerHTML = state.draftDispatches
        .map((d, idx) => {
          const u = state.truth.playerUnits.find((x) => x.id === d.targetUnitId);
          const m = Data.MESSENGERS.find((x) => x.id === d.messengerId);
          const delay = State.computeDispatchDelay(d.mode, d.messengerId);
          const timing = delay === 0 ? '今刻着' : '次刻着';
          const modeLabel =
            d.mode === 'oral'
              ? `口頭（${timing}）`
              : d.mode === 'supply'
                ? `📦小荷駄（${timing}・弾薬+45）`
                : `書状（${timing}・統制+10）`;
          return `
            <div class="queued-item">
              <div class="queued-item-top">
                <span>→ ${esc(u?.name)} ［${modeLabel}／${esc(m?.short)}］</span>
                <button class="btn-small" data-remove-draft="${idx}">取消</button>
              </div>
              <div>${esc(d.text)}</div>
            </div>
          `;
        })
        .join('');
      draftEl.querySelectorAll('[data-remove-draft]').forEach((btn) => {
        btn.addEventListener('click', () => onRemoveDraft(Number(btn.getAttribute('data-remove-draft'))));
      });
    }

    const pendBox = document.getElementById('pending-letters-box');
    const pendEl = document.getElementById('pending-letters-list');
    if (state.pendingOrders.length > 0) {
      pendBox.style.display = 'block';
      pendEl.innerHTML = state.pendingOrders
        .map((p) => {
          const u = state.truth.playerUnits.find((x) => x.id === p.targetUnitId);
          const icon = p.mode === 'supply' ? '📦' : '✉️';
          return `
            <div class="queued-item">
              <div class="queued-item-top"><span>${icon} ${esc(u?.name)} 宛（第${p.arriveTurn}刻着予定）</span></div>
              <div class="small muted">${esc(p.text)}</div>
            </div>
          `;
        })
        .join('');
    } else {
      pendBox.style.display = 'none';
    }
  }

  function renderEnma(state, onToggleTag, onUpdateMemo) {
    const el = document.getElementById('enma-list');
    el.innerHTML = state.truth.playerUnits
      .map((u) => {
        const note = state.enma[u.id] || { tags: [], memo: '' };
        const pu = state.playerMap.units[u.id];
        const hexId = pu?.hex || u.startHex;
        const hName = State.getHex(hexId)?.short || hexId;
        return `
          <div class="enma-card">
            <div class="enma-card-head">
              <strong>${esc(u.name)}</strong>
              <span class="small muted">${esc(u.weapon)} ／ 報告地：${esc(hName)}(${esc(hexId)})</span>
            </div>
            <div class="small muted">${esc(u.publicNote)}</div>
            <div class="small" style="margin-top:4px; color:#e2cfa9;">直近命令：${esc(u.currentOrder)}</div>
            <div class="enma-tags">
              ${Config.ENMA_TAGS.map((tag) => {
                const active = note.tags.includes(tag);
                return `<button type="button" class="tag-pill ${active ? 'active' : ''}" data-enma-unit="${esc(u.id)}" data-enma-tag="${esc(tag)}">${esc(tag)}</button>`;
              }).join('')}
            </div>
            <input type="text" class="enma-memo-input" data-enma-memo="${esc(u.id)}" value="${esc(note.memo)}" placeholder="推理メモ（入力即保存）" />
          </div>
        `;
      })
      .join('');

    el.querySelectorAll('[data-enma-tag]').forEach((btn) => {
      btn.addEventListener('click', () => onToggleTag(btn.getAttribute('data-enma-unit'), btn.getAttribute('data-enma-tag')));
    });
    el.querySelectorAll('[data-enma-memo]').forEach((inp) => {
      inp.addEventListener('input', () => onUpdateMemo(inp.getAttribute('data-enma-memo'), inp.value));
    });
  }

  function renderDebugDrawer(state) {
    document.getElementById('debug-virtue-peek').textContent = `裏の徳：${state.virtue}`;
    const truthBtn = document.getElementById('btn-debug-truth-map');
    truthBtn.textContent = `和紙マップに真の戦況を重ねる：${Render.isShowingTruthOverlay() ? 'ON' : 'OFF'}`;

    const bodyEl = document.getElementById('debug-log-body');
    if (!state.secretLogs.length) {
      bodyEl.innerHTML = '<div class="muted small">ターンを進めると、ここに秘密ログが表示されます。</div>';
      return;
    }

    const logs = [...state.secretLogs].reverse();
    bodyEl.innerHTML = logs
      .map((log) => {
        const entriesHtml = log.entries.map((e) => `<li>${esc(e)}</li>`).join('');
        const pHtml = log.truthUnits
          .map(
            (u) => `<div class="debug-truth-cell"><strong>${esc(u.name)}</strong> @${esc(u.hex)}<br/>兵${u.strength}/士${u.morale}/弾${u.ammo}/信${u.trust ?? '-'}</div>`
          )
          .join('');
        const eHtml = log.truthEnemies
          .map(
            (e) => `<div class="debug-truth-cell enemy"><strong>${esc(e.name)}</strong> @${esc(e.hex)}<br/>兵${e.strength}/士${e.morale}/弾${e.ammo ?? '-'}</div>`
          )
          .join('');
        return `
          <div class="debug-turn-block">
            <h4>第${log.turn}刻 秘密ログ ［${esc(log.mode)}］ ／ 徳 ${log.virtueDelta >= 0 ? '+' : ''}${log.virtueDelta}（${esc(log.virtueReason || '—')}）</h4>
            <ul>${entriesHtml || '<li>（特記なし）</li>'}</ul>
            <div class="debug-truth-grid">${pHtml}${eHtml}</div>
          </div>
        `;
      })
      .join('');
  }

  function renderBriefingPane(state, onApplyPreset, preserveInputs) {
    const gm = GMs.find((g) => g.id === state.gmId) || GMs[0];
    document.getElementById('briefing-intro').textContent = Data.SCENARIO.intro;
    const hardNote =
      state.difficulty === 'hard'
        ? gm.id === 'takase'
          ? '<div class="small" style="color:#fca5a5; margin-top:4px;">🔥 「おっ、激戦モードで行くのか次郎！ 桃山高台（I5）に薩摩の遊撃隊を追加しておいたぜ、覚悟しろよ！」</div>'
          : '<div class="small" style="color:#fca5a5; margin-top:4px;">🔥 「激戦設定だな。桃山高台（I5）の薩摩遊撃隊と土佐藩の厳しい参戦閾値——勝率の期待値はかなり下がるぞ。」</div>'
        : '';
    document.getElementById('briefing-gm-callout').innerHTML =
      `<strong>🎲 ${esc(gm.name)}（${esc(gm.badge)}）</strong><br/>${esc(gm.intro)}${hardNote}`;

    const presetEl = document.getElementById('preset-buttons');
    presetEl.innerHTML = Data.PRESET_PLANS.map(
      (p) => `<button type="button" class="btn-small" data-preset="${esc(p.id)}">${esc(p.label)}</button>`
    ).join('');
    presetEl.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => onApplyPreset(btn.getAttribute('data-preset')));
    });

    const ordersEl = document.getElementById('briefing-orders');
    if (preserveInputs && ordersEl.querySelector('[data-briefing-unit]')) return;

    ordersEl.innerHTML = state.truth.playerUnits
      .map((u) => {
        const cell = State.getHex(u.startHex);
        return `
          <div class="briefing-unit-card">
            <div class="label-flex">
              <strong>${esc(u.name)}（${esc(cell?.short || u.startHex)} / ${esc(u.startHex)}）</strong>
              <span class="small muted">${esc(u.weapon)}</span>
            </div>
            <div class="small muted">${esc(u.publicNote)}</div>
            <textarea rows="2" maxlength="120" data-briefing-unit="${esc(u.id)}">${esc(u.currentOrder)}</textarea>
          </div>
        `;
      })
      .join('');
  }

  function renderSettingsModal(state) {
    const gmSel = document.getElementById('sel-gm');
    gmSel.innerHTML = GMs.map(
      (g) => `<option value="${esc(g.id)}">${esc(g.name)} ── ${esc(g.title)}</option>`
    ).join('');
    gmSel.value = state.gmId;

    const updatePreview = () => {
      const g = GMs.find((x) => x.id === gmSel.value) || GMs[0];
      document.getElementById('gm-desc-preview').textContent = g.intro;
    };
    gmSel.onchange = updatePreview;
    updatePreview();

    document.getElementById('inp-api-key').value = Arbiter.getApiKey();
    document.getElementById('chk-session-only').checked = Arbiter.getApiStorageMode() === 'session';

    // 名勝負AIリプレイ見本の描画
    const sample = Data.SAMPLE_AI_REPLAY;
    document.getElementById('sample-ai-replay-box').innerHTML = `
      <div style="background:#1c120a; padding:8px; border-radius:5px; border:1px solid #5a3f28;">
        <div style="color:#fde68a; font-weight:700; margin-bottom:4px;">${esc(sample.title)}</div>
        <div class="small">✉️ ${esc(sample.playerOrders[0])}</div>
        <div class="small">✉️ ${esc(sample.playerOrders[1])}</div>
        <div class="small" style="color:#86efac; margin-top:4px;">🎲 ${esc(sample.diceRoll)}</div>
        <div class="small" style="margin-top:4px;">🗣️ ${esc(sample.gmQuote)}</div>
        <div class="small muted" style="margin-top:4px;">📜 ${esc(sample.report)}</div>
      </div>
    `;

    const modelSel = document.getElementById('sel-model');
    const currentModel = Arbiter.getModel();
    const list = [...Config.API.MODELS];
    if (currentModel && !list.some((m) => m.id === currentModel)) {
      list.unshift({ id: currentModel, label: `${currentModel}（保存済）` });
    }
    modelSel.innerHTML = list.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
    modelSel.value = currentModel;

    // 音声設定反映
    const ap = Audio.getPrefs();
    document.getElementById('chk-bgm').checked = ap.bgmEnabled;
    document.getElementById('chk-se').checked = ap.seEnabled;
    document.getElementById('rng-volume').value = String(Math.round(ap.volume * 100));
    document.getElementById('vol-label').textContent = `${Math.round(ap.volume * 100)}%`;

    const drawer = document.getElementById('debug-drawer');
    document.getElementById('chk-debug-drawer').checked = !drawer.classList.contains('hidden');
  }

  // 終戦・感想戦AARモーダル（敗者の余興：和紙短冊・和歌メーカー付き！）
  function renderAarModal(state, onComposeWaka) {
    const end = state.ending;
    if (!end) return;
    const gm = (GMs && GMs.find((g) => g.id === state.gmId)) || GMs[0];

    document.getElementById('aar-headline').textContent = end.headline;

    const meaningfulVirtueLogs = state.virtueLog.filter((v) => v.delta !== 0);
    const virtueLogsHtml = meaningfulVirtueLogs.length
      ? meaningfulVirtueLogs
          .map((v) => `<li>第${v.turn}刻：${v.delta >= 0 ? '+' : ''}${v.delta} ── ${esc(v.reason)}</li>`)
          .join('')
      : '<li>特段の徳・不徳の増減なし（基準値50を維持）</li>';

    const traitDefs = [
      { key: 'courage', label: '胆力' },
      { key: 'ambition', label: '功名心' },
      { key: 'autonomy', label: '独断性' },
      { key: 'modernTactics', label: '近代戦術' },
      { key: 'benevolence', label: '慈愛・徳' }
    ];

    const revealHtml = state.truth.playerUnits
      .map((u) => {
        const tr = u.traits || {};
        const bars = traitDefs
          .map((td) => {
            const val = tr[td.key] ?? 50;
            return `
              <div class="trait-bar-row">
                <span class="trait-label">${td.label}</span>
                <div class="trait-track"><div class="trait-fill" style="width:${val}%"></div></div>
                <span class="trait-val">${val}</span>
              </div>
            `;
          })
          .join('');
        return `
          <div class="aar-reveal-card">
            <strong>${esc(u.name)}</strong>（残存 ${u.strength}/${u.maxStrength}名・最終地 ${esc(u.hex)}）
            <div class="small" style="color:#fbbf24; margin:3px 0 6px;">最終・総督信頼度：${u.trust ?? 65} / 100</div>
            <div class="trait-bars">${bars}</div>
          </div>
        `;
      })
      .join('');

    // 和歌セクション（敗北／不徳勝利時は和紙短冊・和歌メーカー！高徳勝利時はGMの祝勝和歌短冊）
    let wakaHtml = '';
    if (end.playerMustComposeWaka) {
      if (state.playerWaka) {
        wakaHtml = `
          <div class="waka-composer">
            <h4>📜 敗者の余興 ── 次郎の一首</h4>
            <div class="waka-tanzaku">「${esc(state.playerWaka)}」</div>
            <div class="small" style="color:#5c3a1e;"><strong>🎲 GM講評：</strong>${esc(state.playerWakaReply)}</div>
          </div>
        `;
      } else {
        const kamiOpts = Data.WAKA_PARTS.kami.map((k) => `<option value="${esc(k)}">${esc(k)}</option>`).join('');
        const shimoOpts = Data.WAKA_PARTS.shimo.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
        wakaHtml = `
          <div class="waka-composer">
            <h4>📜 敗者の余興 ── 和紙短冊に辞世の一首を詠め！</h4>
            <div class="form-row-2">
              <div>
                <label style="color:#5c3a1e;" for="sel-waka-kami">上の句（5・7・5）</label>
                <select id="sel-waka-kami">${kamiOpts}</select>
              </div>
              <div>
                <label style="color:#5c3a1e;" for="sel-waka-shimo">下の句（7・7）</label>
                <select id="sel-waka-shimo">${shimoOpts}</select>
              </div>
            </div>
            <div>
              <label style="color:#5c3a1e;" for="inp-waka-custom">または自由に一首詠む（空欄なら上の選択を使用）</label>
              <input type="text" id="inp-waka-custom" maxlength="45" placeholder="例：淀川の 霧に消えゆく わが軍議 酒のお代わり 頼む高瀬よ" />
            </div>
            <button type="button" class="btn-primary" id="btn-submit-waka">🥁 短冊に詠み上げる！</button>
          </div>
        `;
      }
    } else if (end.wakaOchi && end.wakaOchi.startsWith('「')) {
      wakaHtml = `
        <div class="waka-composer">
          <h4>📜 敗者の余興 ── 悪友GM（${esc(gm.name)}）の敗北・祝勝一首</h4>
          <div class="waka-tanzaku">${esc(end.wakaOchi)}</div>
          <div class="small" style="color:#5c3a1e;">※高徳勝利につき約束どおりGMが短冊に一首詠みました（戦績帳へ自動収録）</div>
        </div>
      `;
    } else if (end.wakaOchi) {
      wakaHtml = `<div class="aar-waka-box">${esc(end.wakaOchi)}</div>`;
    }

    const secretSummary = state.secretLogs
      .map((l) => {
        const erChips = (l.enemySecretRolls || [])
          .map((r) => {
            const tag =
              r.result === 'CRIT'
                ? '🔥大成功!'
                : r.result === 'FUMBLE'
                  ? '💥大失敗!'
                  : r.result === 'SUCCESS'
                    ? '成功'
                    : '失敗';
            const cls = r.result === 'CRIT' ? 'neg' : r.result === 'FUMBLE' ? 'pos' : '';
            return `<span class="mod-chip ${cls}" style="margin:2px 4px 2px 0;">${esc(r.short || r.actor)}：出目${Number(r.roll) || 0}（${tag}）</span>`;
          })
          .join('');
        const erRow = erChips
          ? `<div style="margin:4px 0 6px;"><span class="small" style="color:#fbbf24; font-weight:700;">🎲 衝立裏の薩長ダイス：</span>${erChips}</div>`
          : '';
        return `
        <div class="debug-turn-block">
          <h4>第${l.turn}刻の真相</h4>
          ${erRow}
          <ul>${l.entries.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
        </div>
      `;
      })
      .join('');

    document.getElementById('aar-body').innerHTML = `
      <div class="card-gm">
        <div class="card-gm-head"><span>🎲 感想戦コメント</span><span>${esc(end.reason)}</span></div>
        <div class="card-gm-body">${esc(end.gmComment)}</div>
      </div>

      ${end.historyColumn ? `<div class="aar-column-box">${esc(end.historyColumn)}</div>` : ''}
      ${wakaHtml}

      <div class="aar-scores">
        <div class="aar-score-box">
          <div class="aar-score-label">戦術評価</div>
          <div class="aar-score-val">${esc(end.tacticalRank)}</div>
        </div>
        <div class="aar-score-box">
          <div class="aar-score-label">徳（とく）評価</div>
          <div class="aar-score-val">${Number(end.virtue) || 0}（${esc(end.virtueRank)}）</div>
        </div>
        <div class="aar-score-box">
          <div class="aar-score-label">幕府軍 残存率</div>
          <div class="aar-score-val">${Number(end.survivalRate) || 0}%</div>
        </div>
      </div>

      <div>
        <h3 style="font-size:0.92rem; color:#f7e6c0; margin-bottom:6px;">🎭 各隊指揮官の隠しパラメータ（5軸＋信頼度）答え合わせ</h3>
        <div class="aar-reveal-grid">${revealHtml}</div>
      </div>

      <div>
        <h3 style="font-size:0.92rem; color:#f7e6c0; margin-bottom:4px;">⚖️ 「徳」の採点内訳</h3>
        <ul class="small" style="padding-left:18px; line-height:1.5;">${virtueLogsHtml}</ul>
      </div>

      <div>
        <h3 style="font-size:0.92rem; color:#f7e6c0; margin-bottom:6px;">📜 審判の秘密ログ振り返り</h3>
        ${secretSummary}
      </div>
    `;

    const submitWakaBtn = document.getElementById('btn-submit-waka');
    if (submitWakaBtn && onComposeWaka) {
      submitWakaBtn.addEventListener('click', () => {
        const custom = document.getElementById('inp-waka-custom').value.trim();
        const kami = document.getElementById('sel-waka-kami').value;
        const shimo = document.getElementById('sel-waka-shimo').value;
        const finalWaka = custom || `${kami} ${shimo}`;
        onComposeWaka(finalWaka);
      });
    }
  }

  // OB会館・戦績帳 ＆ 迷和歌コレクションモーダル描画
  function renderRecordsModal() {
    const body = document.getElementById('records-body');
    if (!body) return;
    const meta = Storage.loadMeta();
    const tsu = meta.tsuBranches || [];
    const tosa = meta.tosaBranches || [];
    const badge = (ok, label) =>
      `<span class="mod-chip ${ok ? 'pos' : ''}" style="padding:4px 9px; font-size:0.8rem; ${ok ? 'background:#14532d; color:#f0fdf4; border:1px solid #166534;' : 'background:#e8dcc0; color:#5c452d; border:1px solid #bfa77a;'}">${ok ? '✅' : '⬜'} ${label}</span>`;

    const wakaList = (meta.wakaCollection || []).length
      ? (meta.wakaCollection || [])
          .map(
            (w, idx) => `
          <div class="waka-composer" style="padding:8px 12px; margin-bottom:8px;">
            <div class="waka-tanzaku" style="margin:2px 0 4px; font-size:0.92rem;">${esc(w.text)}</div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <div class="small" style="color:#5c3a1e;">詠み手：${esc(w.author)} ／ ${esc(w.resultLabel)}（${esc(w.at)}）</div>
              <button type="button" class="btn-small" data-share-waka="${idx}">🐦 この一首をシェア</button>
            </div>
          </div>
        `
          )
          .join('')
      : '<p class="small muted">まだ短冊の記録はありません。高徳勝利または敗北・不徳勝利で一首詠むとここに収録されます！</p>';

    body.innerHTML = `
      <div class="manual-sec">
        <h3>一、OB会館・通算対局記録</h3>
        <div class="aar-scores" style="margin-top:6px;">
          <div class="aar-score-box">
            <div class="aar-score-label">累計完走卓数</div>
            <div class="aar-score-val">${meta.clearedCount || 0} 卓</div>
          </div>
          <div class="aar-score-box">
            <div class="aar-score-label">勝利 / 高徳 / 激戦</div>
            <div class="aar-score-val">${meta.winCount || 0}勝 / 仁徳${meta.highVirtueWins || 0} / 🔥${meta.hardWins || 0}</div>
          </div>
          <div class="aar-score-box">
            <div class="aar-score-label">最高『徳』記録</div>
            <div class="aar-score-val">${meta.bestVirtue ?? 50}</div>
          </div>
        </div>
      </div>

      <div class="manual-sec">
        <h3>二、諸藩去就 達成状況（第5刻 津藩 ／ 第6刻 土佐藩）</h3>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:6px;">
          ${badge(tsu.includes('ally'), '津藩：幕府方へ急行参戦')}
          ${badge(tsu.includes('neutral'), '津藩：日和見・静観')}
          ${badge(tsu.includes('betray'), '津藩：薩長方へ寝返り')}
          ${badge(tosa.includes('neutral'), '土佐藩：静観抑止（高徳＆優勢）')}
          ${badge(tosa.includes('enemy'), '土佐藩：薩長方へ後出し参戦')}
        </div>
      </div>

      <div class="manual-sec">
        <h3>三、和紙短冊・迷和歌コレクション（最新15首）</h3>
        <div style="margin-top:6px;">${wakaList}</div>
      </div>
    `;

    body.querySelectorAll('[data-share-waka]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = (meta.wakaCollection || [])[Number(btn.getAttribute('data-share-waka'))];
        if (!w) return;
        const text = `『軍議卓：鳥羽伏見の戦い』OB会館・迷和歌短冊\n${w.text}（詠み手：${w.author}）\n#軍議卓 #大政稟議\n${Config.GAME_URL}`;
        window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
      });
    });
  }

  return {
    esc,
    renderHeader,
    renderReplayBar,
    renderNodeInspector,
    renderDiceTray,
    renderTimeline,
    updateArrivalHint,
    renderDispatchControls,
    renderEnma,
    renderDebugDrawer,
    renderBriefingPane,
    renderSettingsModal,
    renderAarModal,
    renderRecordsModal
  };
})();

// 3層状態管理（45ヘックス Ground Truth / Unit Views / Player Map）・トランザクション・感想戦AAR（Ver 0.3.0）
window.Gungi = window.Gungi || {};

window.Gungi.State = (function () {
  const { Config, Data, GMs, Hex, Storage, Utils } = window.Gungi;

  function getHex(hexId) {
    return Data.HEX_MAP[hexId] || null;
  }

  function rollTraits(baseTraits) {
    const jitter = () => Math.floor(Math.random() * 29) - 14;
    const out = {};
    for (const k of Object.keys(baseTraits || {})) {
      out[k] = Utils.clamp(baseTraits[k] + jitter(), 5, 98);
    }
    return out;
  }

  function computeDispatchDelay(mode, messengerId) {
    const baseDelay = Config.DISPATCH_MODES[mode]?.delayTurns || 0;
    const msg = Data.MESSENGERS.find((m) => m.id === messengerId);
    const speedBonus = msg ? msg.speedBonus || 0 : 0;
    return Math.max(0, baseDelay - speedBonus);
  }

  function createInitialState(gmId, difficulty) {
    const selectedGm = GMs.find((g) => g.id === gmId) || GMs[0];
    const diffMode = difficulty === 'hard' ? 'hard' : 'normal';
    const doctrine =
      Data.ENEMY_DOCTRINES[Math.floor(Math.random() * Data.ENEMY_DOCTRINES.length)];

    const playerUnits = Data.PLAYER_UNITS.map((u) => ({
      ...u,
      hex: u.startHex,
      strength: u.maxStrength,
      trust: 65,
      traits: rollTraits(u.baseTraits),
      currentOrder: u.defaultOrder,
      lastOrderTurn: 0,
      statusNote: '開戦待機中',
      routed: false
    }));

    const enemyDefs =
      diffMode === 'hard'
        ? [...Data.ENEMY_UNITS, Data.REINFORCEMENTS.SATSUMA_YUGEKI]
        : [...Data.ENEMY_UNITS];
    const enemyUnits = enemyDefs.map((e) => ({
      ...e,
      hex: e.startHex,
      strength: e.maxStrength,
      statusNote: '布陣中',
      routed: false
    }));

    const playerMapUnits = {};
    for (const u of playerUnits) {
      playerMapUnits[u.id] = {
        id: u.id,
        name: u.name,
        short: u.short,
        hex: u.startHex,
        reportedTurn: 0,
        reportedStatus: '初期配置完了'
      };
    }

    const playerMapEnemies = [
      {
        id: 'EST_TOBA',
        label: '薩摩？',
        hex: 'I1',
        reportedTurn: 0,
        estimateText: '城南宮（I1）に薩摩先鋒あり（兵数不明）',
        isManual: false
      },
      {
        id: 'EST_FUSHIMI',
        label: '薩長？',
        hex: 'I4',
        reportedTurn: 0,
        estimateText: '御香宮高台（I4）に敵砲陣らしき動き',
        isManual: false
      }
    ];
    if (diffMode === 'hard') {
      playerMapEnemies.push({
        id: 'EST_YUGEKI',
        label: '薩遊？',
        hex: 'I5',
        reportedTurn: 0,
        estimateText: '桃山高台（I5）に薩摩遊撃隊らしき機動部隊（激戦）',
        isManual: false
      });
    }

    const enma = {};
    for (const u of playerUnits) enma[u.id] = { tags: [], memo: '' };

    return {
      version: Config.APP_VERSION,
      phase: 'BRIEFING', // BRIEFING | PLAYING | ENDED
      turn: 0,
      maxTurns: Config.MAX_TURNS,
      gmId: selectedGm.id,
      difficulty: diffMode,
      virtue: 50,
      virtueLog: [],
      enemyDoctrine: doctrine,
      flags: {
        kuwanaArrived: false,
        tsuDecided: false,
        tsuResult: null,
        tosaDecided: false,
        tosaResult: null,
        firstTurnGuideDismissed: false,
        civilianVirtueAwardedUnits: []
      },

      truth: {
        playerUnits,
        enemyUnits,
        weather: '曇天・北風（硝煙が南へ流れる）'
      },
      playerMap: {
        units: playerMapUnits,
        enemies: playerMapEnemies
      },

      pendingOrders: [],
      draftDispatches: [],
      orderHistory: [],
      timeline: [
        {
          turn: 0,
          type: 'gm',
          speaker: selectedGm.name,
          text: selectedGm.intro
        }
      ],
      diceHistory: [],
      secretLogs: [],
      // 各刻の比較リプレイ用スナップショット（Player Map vs Ground Truth）
      turnSnapshots: [],

      enma,
      selectedHexId: null,
      selectedUnitId: 'U_DENSHU',
      ending: null,
      playerWaka: '',       // 敗者の余興で次郎が詠んだ和歌
      playerWakaReply: '',  // GMの講評
      isProcessing: false
    };
  }

  // 各味方部隊のローカル視界（距離2ヘックス以内）
  function computeUnitViews(state) {
    const views = {};
    for (const u of state.truth.playerUnits) {
      if (u.strength <= 0) continue;
      const reachable = Hex.getReachableHexes(
        u,
        Data.HEX_MAP,
        state.truth.enemyUnits,
        state.truth.playerUnits
      );
      const spottedEnemies = state.truth.enemyUnits
        .filter((e) => e.strength > 0 && Hex.distance(u.hex, e.hex) <= 2)
        .map((e) => ({
          id: e.id,
          name: e.name,
          hex: e.hex,
          dist: Hex.distance(u.hex, e.hex),
          approxStrength: e.strength
        }));
      views[u.id] = {
        currentHex: u.hex,
        currentArea: getHex(u.hex)?.name || u.hex,
        reachableHexes: reachable.map((r) => ({
          hex: r.hex,
          area: getHex(r.hex)?.name || r.hex,
          terrain: getHex(r.hex)?.terrain || '',
          entersZoc: r.entersZoc
        })),
        spottedEnemies
      };
    }
    return views;
  }

  function generateDiceSeeds(count) {
    const seeds = [];
    for (let i = 0; i < count; i++) seeds.push(Math.floor(Math.random() * 100) + 1);
    return seeds;
  }

  // トランザクション準備（副作用なし）
  function prepareTurnTransaction(state) {
    const nextTurn = state.turn + 1;
    const deliveredOrders = [];
    const remainingPending = [];
    const newHistoryRecords = [];

    for (const p of state.pendingOrders) {
      if (p.arriveTurn <= nextTurn) deliveredOrders.push({ ...p });
      else remainingPending.push({ ...p });
    }

    for (const d of state.draftDispatches) {
      const delay = computeDispatchDelay(d.mode, d.messengerId);
      const orderObj = { ...d, sentTurn: nextTurn, arriveTurn: nextTurn + delay };
      const uObj = state.truth.playerUnits.find((x) => x.id === d.targetUnitId);
      const mObj = Data.MESSENGERS.find((x) => x.id === d.messengerId);
      newHistoryRecords.push({
        turn: nextTurn,
        targetUnitId: d.targetUnitId,
        targetUnitName: uObj ? uObj.name : d.targetUnitId,
        modeLabel:
          d.mode === 'oral'
            ? '口頭伝令'
            : d.mode === 'supply'
              ? '小荷駄隊（弾薬補給＋書状）'
              : '書状封蝋',
        messengerName: mObj ? mObj.name : '伝令',
        arriveTurn: orderObj.arriveTurn,
        text: d.text
      });

      if (delay === 0) deliveredOrders.push(orderObj);
      else remainingPending.push(orderObj);
    }

    return { nextTurn, deliveredOrders, remainingPending, newHistoryRecords };
  }

  // トランザクション確定（API成功後のみコミット）
  function commitTurnResult(state, tx, rawResult, reinforcementEvents) {
    const validationNotes = [];
    const V = Config.VALIDATION;

    state.turn = tx.nextTurn;
    state.pendingOrders = tx.remainingPending;
    state.draftDispatches = [];
    if (tx.newHistoryRecords.length) state.orderHistory.push(...tx.newHistoryRecords);

    // 0. 増援イベントの確定適用（第4刻：桑名藩 ／ 第5刻：津藩）
    const gm = GMs.find((g) => g.id === state.gmId) || GMs[0];
    for (const ev of reinforcementEvents || []) {
      if (ev.id === 'kuwana_arrive') {
        state.flags.kuwanaArrived = true;
        state.truth.playerUnits.push(ev.unit);
        state.playerMap.units[ev.unit.id] = {
          id: ev.unit.id,
          name: ev.unit.name,
          short: ev.unit.short,
          hex: ev.unit.hex,
          reportedTurn: state.turn,
          reportedStatus: '千両松へ急行到着！'
        };
        state.enma[ev.unit.id] = { tags: [], memo: '' };
      } else if (ev.id.startsWith('tsu_')) {
        state.flags.tsuDecided = true;
        state.flags.tsuResult = ev.tsuResult;
        if (ev.side === 'player' && ev.unit) {
          state.truth.playerUnits.push(ev.unit);
          state.playerMap.units[ev.unit.id] = {
            id: ev.unit.id,
            name: ev.unit.name,
            short: ev.unit.short,
            hex: ev.unit.hex,
            reportedTurn: state.turn,
            reportedStatus: '中書島へ急行合流！'
          };
          state.enma[ev.unit.id] = { tags: [], memo: '' };
        } else if (ev.side === 'enemy' && ev.unit) {
          state.truth.enemyUnits.push(ev.unit);
          state.playerMap.enemies.push({
            id: `EST_TSU_${state.turn}`,
            label: '津藩！',
            hex: ev.unit.hex,
            reportedTurn: state.turn,
            estimateText: '山崎口（A5）より津藩が裏切り砲撃！',
            isManual: false
          });
        }
      } else if (ev.id.startsWith('tosa_')) {
        state.flags.tosaDecided = true;
        state.flags.tosaResult = ev.tosaResult;
        if (ev.side === 'enemy' && ev.unit) {
          state.truth.enemyUnits.push(ev.unit);
          state.playerMap.enemies.push({
            id: `EST_TOSA_${state.turn}`,
            label: '土佐！',
            hex: ev.unit.hex,
            reportedTurn: state.turn,
            estimateText: '洛南街道（I2）より土佐藩・迅衝隊が薩長方へ後出し参戦！',
            isManual: false
          });
        }
      }
      state.timeline.push({
        turn: state.turn,
        type: 'event',
        speaker: gm.name,
        text: ev.gmLine
      });
      validationNotes.push(ev.secretLine);
    }

    // 1. 到着命令＆小荷駄隊補給の確定
    for (const ord of tx.deliveredOrders) {
      const unit = state.truth.playerUnits.find((u) => u.id === ord.targetUnitId);
      if (unit && unit.strength > 0) {
        unit.currentOrder = ord.text;
        unit.lastOrderTurn = state.turn;
        if (ord.mode === 'supply') {
          const restore = Config.DISPATCH_MODES.supply.ammoRestore || 45;
          const before = unit.ammo;
          unit.ammo = Utils.clamp(unit.ammo + restore, 0, 100);
          unit.trust = Utils.clamp((unit.trust ?? 65) + 8, 0, 100);
          validationNotes.push(
            `[兵站] ${unit.name}へ小荷駄隊到着：弾薬(${before}%→${unit.ammo}%)・信頼+8`
          );
        }
      }
    }

    // 2. Ground Truth のユニット更新（ターン開始スナップショット基準で全隊同時検証→一括反映！）
    const updates = Array.isArray(rawResult.unit_updates) ? rawResult.unit_updates : [];
    const allUnits = [...state.truth.playerUnits, ...state.truth.enemyUnits];
    const snapshotPlayers = state.truth.playerUnits.map((u) => ({ ...u }));
    const snapshotEnemies = state.truth.enemyUnits.map((e) => ({ ...e }));
    const approvedMoves = {};

    // パス1：ターン開始時スナップショットに対して到達可能性を検証（逐次ミューテーションによる誤却下を根絶）
    for (const upd of updates) {
      const unit = allUnits.find((u) => u.id === upd.id);
      if (!unit || unit.strength <= 0 || unit.routed) continue;

      const targetHex = upd.hex || upd.node;
      if (targetHex && targetHex !== unit.hex) {
        const isPlayer = state.truth.playerUnits.some((p) => p.id === unit.id);
        const snapUnit = (isPlayer ? snapshotPlayers : snapshotEnemies).find((x) => x.id === unit.id) || unit;
        const reachable = Hex.getReachableHexes(
          snapUnit,
          Data.HEX_MAP,
          isPlayer ? snapshotEnemies : snapshotPlayers,
          isPlayer ? snapshotPlayers : snapshotEnemies
        );
        if (reachable.some((r) => r.hex === targetHex)) {
          approvedMoves[unit.id] = targetHex;
        } else {
          validationNotes.push(
            `[補正] ${unit.name}の到達不可移動(${unit.hex}→${targetHex})を却下し現在地留置`
          );
        }
      }
    }

    // パス2：検証済み移動と損耗・士気・弾薬・信頼を一括適用（移動先スタック上限2チェック付き）
    for (const upd of updates) {
      const unit = allUnits.find((u) => u.id === upd.id);
      if (!unit) continue;
      if (unit.strength <= 0) {
        validationNotes.push(`[補正] 壊滅済の${unit.name}への更新をスキップ`);
        continue;
      }

      if (approvedMoves[unit.id]) {
        const dest = approvedMoves[unit.id];
        const isPlayer = state.truth.playerUnits.some((p) => p.id === unit.id);
        const sameSide = isPlayer ? state.truth.playerUnits : state.truth.enemyUnits;
        const occ = sameSide.filter((x) => x.id !== unit.id && x.strength > 0 && x.hex === dest).length;
        if (occ < 2) {
          unit.hex = dest;
        } else {
          validationNotes.push(`[補正] ${unit.name}の移動先(${dest})がスタック上限2のため現在地留置`);
        }
      }

      const strDelta = Utils.clamp(
        Math.round(Number(upd.strengthDelta) || 0),
        -V.MAX_STRENGTH_LOSS_PER_TURN,
        V.MAX_STRENGTH_GAIN_PER_TURN
      );
      unit.strength = Utils.clamp(unit.strength + strDelta, 0, unit.maxStrength);

      const morDelta = Utils.clamp(
        Math.round(Number(upd.moraleDelta) || 0),
        -V.MAX_MORALE_DELTA_PER_TURN,
        V.MAX_MORALE_DELTA_PER_TURN
      );
      unit.morale = Utils.clamp(unit.morale + morDelta, 0, 100);

      const ammoDelta = Utils.clamp(Math.round(Number(upd.ammoDelta) || 0), -V.MAX_AMMO_LOSS_PER_TURN, 15);
      unit.ammo = Utils.clamp(unit.ammo + ammoDelta, 0, 100);

      if (typeof unit.trust === 'number' && upd.trustDelta !== undefined) {
        const trustDelta = Utils.clamp(Math.round(Number(upd.trustDelta) || 0), -20, 15);
        unit.trust = Utils.clamp(unit.trust + trustDelta, 0, 100);
      }

      if (upd.statusNote) unit.statusNote = String(upd.statusNote).slice(0, 60);
      unit.routed = unit.strength <= 15 || unit.morale <= 10;
    }

    // 3. 「徳」評価の更新
    const virtueDelta = Utils.clamp(
      Math.round(Number(rawResult.virtue_delta) || 0),
      -V.MAX_VIRTUE_DELTA_PER_TURN,
      V.MAX_VIRTUE_DELTA_PER_TURN
    );
    state.virtue = Utils.clamp(state.virtue + virtueDelta, 0, 100);
    if (virtueDelta !== 0 || rawResult.virtue_reason) {
      state.virtueLog.push({
        turn: state.turn,
        delta: virtueDelta,
        reason: rawResult.virtue_reason || '戦場での振る舞い'
      });
    }

    // 4. ダイス履歴（TRPG補正チップ対応＋敵ロール秘匿＋達成値＆成否再検証）
    const rawDiceRolls = Array.isArray(rawResult.dice_rolls) ? rawResult.dice_rolls : [];
    const enemyActorRe = /(薩摩|長州|奇兵|御香宮|薩長|討幕|新政府|敵砲|裏切り|土佐|迅衝)/;
    const diceRolls = [];

    for (const r of rawDiceRolls) {
      if (enemyActorRe.test(String(r.actor || ''))) {
        validationNotes.push(`[秘匿処理] 敵側ロール(${r.actor}: 出目${r.roll})を除外`);
        continue;
      }
      const rollNum = Utils.clamp(Math.round(Number(r.roll) || 50), 1, 100);
      const thrNum = Utils.clamp(Math.round(Number(r.threshold) || 55), 10, 95);
      const modifiers = Array.isArray(r.modifiers)
        ? r.modifiers
            .filter((m) => m && m.label && Number.isFinite(Number(m.value)))
            .map((m) => ({
              label: String(m.label).slice(0, 24),
              value: Utils.clamp(Math.round(Number(m.value)), -30, 30)
            }))
        : [];
      const modTotal = modifiers.reduce((s, m) => s + m.value, 0);
      const finalTotal = rollNum + modTotal;
      const isCoop =
        Boolean(r.isCoop) || modifiers.some((m) => m.label.includes('協同') || m.label.includes('連携'));
      const critMin = isCoop ? Config.DICE.COOP_CRIT_MIN : Config.DICE.CRIT_MIN;

      let verifiedRes = finalTotal >= thrNum ? 'SUCCESS' : 'FAIL';
      if (rollNum >= critMin) verifiedRes = 'CRIT';
      else if (rollNum <= Config.DICE.FUMBLE_MAX) verifiedRes = 'FUMBLE';

      diceRolls.push({
        actor: String(r.actor || '幕府部隊'),
        action: String(r.action || '行動判定'),
        roll: rollNum,
        modifiers,
        modTotal,
        finalTotal,
        threshold: thrNum,
        isCoop,
        result: verifiedRes,
        comment: String(r.comment || '')
      });
    }

    state.diceHistory.push({ turn: state.turn, rolls: diceRolls });

    const narrations = Array.isArray(rawResult.gm_narration)
      ? rawResult.gm_narration
      : rawResult.gm_narration
        ? [String(rawResult.gm_narration)]
        : [];
    for (const line of narrations) {
      state.timeline.push({ turn: state.turn, type: 'gm', speaker: gm.name, text: line });
    }

    // 5. 歪んだ伝令報告書の反映
    const reports = Array.isArray(rawResult.messenger_reports) ? rawResult.messenger_reports : [];
    for (const rep of reports) {
      const pUnit = state.playerMap.units[rep.fromUnitId];
      const repHex = rep.reportedHex || rep.reportedNode;
      if (pUnit) {
        if (repHex && getHex(repHex)) pUnit.hex = repHex;
        pUnit.reportedTurn = state.turn;
        pUnit.reportedStatus = rep.text ? String(rep.text).slice(0, 40) : '報告受領';
      }

      const repEnemyHex = rep.reportedEnemyHex || rep.reportedEnemyNode;
      if (repEnemyHex && getHex(repEnemyHex)) {
        const existingIdx = state.playerMap.enemies.findIndex(
          (e) => !e.isManual && e.hex === repEnemyHex
        );
        const enemyMarker = {
          id: `EST_${state.turn}_${rep.fromUnitId}`,
          label: '敵影？',
          hex: repEnemyHex,
          reportedTurn: state.turn,
          estimateText: rep.reportedEnemyEstimate || '敵部隊を目撃',
          isManual: false
        };
        if (existingIdx >= 0) state.playerMap.enemies[existingIdx] = enemyMarker;
        else state.playerMap.enemies.push(enemyMarker);
      }

      // 報告書本文のサニタイズ（メタ注釈（※〜）の混入除去＆健太への源蔵専用所見混入を防止）
      let cleanText = String(rep.text || '（報告内容不明）')
        .replace(/[\(（]\s*※[^\)）]*[\)）]/g, '')
        .trim();
      const messengerName = rep.messengerName || '各隊常備伝令';
      if (!messengerName.includes('源蔵')) {
        cleanText = cleanText.replace(/【伝令所見[^】]*】/g, '').trim();
      }

      state.timeline.push({
        turn: state.turn,
        type: 'report',
        fromUnitId: rep.fromUnitId,
        fromUnitName: rep.fromUnitName || (pUnit ? pUnit.name : '前線部隊'),
        messengerName,
        reportedHex: repHex,
        reportedEnemyEstimate: rep.reportedEnemyEstimate || '',
        text: cleanText || '（報告内容不明）'
      });
    }

    // 6. 秘密ログ＆1刻ごと比較リプレイスナップショット保存
    const secretEntries = Array.isArray(rawResult.arbiter_secret_log)
      ? [...rawResult.arbiter_secret_log]
      : [];
    if (validationNotes.length) secretEntries.push(...validationNotes);

    state.secretLogs.push({
      turn: state.turn,
      mode: rawResult._mode || 'gemini',
      entries: secretEntries,
      enemySecretRolls: Array.isArray(rawResult.enemy_secret_rolls) ? rawResult.enemy_secret_rolls : [],
      virtueDelta,
      virtueReason: rawResult.virtue_reason || '',
      truthUnits: state.truth.playerUnits.map((u) => ({
        name: u.name,
        hex: u.hex,
        strength: u.strength,
        morale: u.morale,
        ammo: u.ammo,
        trust: u.trust
      })),
      truthEnemies: state.truth.enemyUnits.map((e) => ({
        name: e.name,
        hex: e.hex,
        strength: e.strength,
        morale: e.morale,
        ammo: e.ammo
      }))
    });

    state.turnSnapshots.push({
      turn: state.turn,
      playerMapUnits: JSON.parse(JSON.stringify(state.playerMap.units)),
      playerMapEnemies: JSON.parse(JSON.stringify(state.playerMap.enemies)),
      truthPlayers: state.truth.playerUnits.map((u) => ({
        id: u.id,
        name: u.name,
        short: u.short,
        hex: u.hex,
        strength: u.strength,
        morale: u.morale,
        ammo: u.ammo,
        trust: u.trust,
        routed: u.routed
      })),
      truthEnemies: state.truth.enemyUnits.map((e) => ({
        id: e.id,
        name: e.name,
        short: e.short,
        hex: e.hex,
        strength: e.strength,
        morale: e.morale,
        routed: e.routed
      }))
    });

    // 7. 勝敗判定＆オートセーブ
    checkVictoryOrDefeat(state);
    Storage.save(state);
  }

  function checkVictoryOrDefeat(state) {
    const alivePlayers = state.truth.playerUnits.filter((u) => !u.routed && u.strength > 0);
    const aliveEnemies = state.truth.enemyUnits.filter((e) => !e.routed && e.strength > 0);

    const enemyAtHq = aliveEnemies.some((e) => e.hex === Data.SCENARIO.hqHex);
    const playerAtHq = alivePlayers.some((u) => u.hex === Data.SCENARIO.hqHex);

    if ((enemyAtHq && !playerAtHq) || alivePlayers.length === 0) {
      finishGame(state, 'DEFEAT', '淀城本陣陥落・総崩れ');
      return;
    }

    if (aliveEnemies.length === 0) {
      finishGame(state, 'MAJOR_VICTORY', '薩長軍の前線部隊を完全撃破');
      return;
    }

    const holdsCleanly = (hexId) =>
      alivePlayers.some((u) => u.hex === hexId) && !aliveEnemies.some((e) => e.hex === hexId);

    const breakthroughHex = Data.SCENARIO.breakthroughHexes.find((hid) => holdsCleanly(hid));
    if (breakthroughHex) {
      const hName = getHex(breakthroughHex)?.short || breakthroughHex;
      finishGame(state, 'MAJOR_VICTORY', `敵前線陣地「${hName}（${breakthroughHex}）」を奪取し京への道を開く`);
      return;
    }

    if (state.turn >= state.maxTurns) {
      const holdsToba = holdsCleanly('G1');
      const holdsFushimi = holdsCleanly('G4');
      if (holdsToba && holdsFushimi) {
        finishGame(state, 'VICTORY', '小枝橋（G1）・伏見奉行所（G4）の両要衝を確保');
      } else if (holdsToba || holdsFushimi) {
        finishGame(state, 'DRAW', '鳥羽・伏見の一方を維持するも決着つかず膠着');
      } else {
        finishGame(state, 'DEFEAT', '両要衝を奪われ淀方面へ後退');
      }
    }
  }

  function finishGame(state, resultType, reason) {
    state.phase = 'ENDED';
    state.ending = buildEnding(state, resultType, reason);
    Storage.recordEnd(resultType, state.virtue, {
      tsuResult: state.flags.tsuResult,
      tosaResult: state.flags.tosaResult,
      difficulty: state.difficulty || 'normal'
    });
    if (state.ending.wakaOchi && state.ending.wakaOchi.startsWith('「')) {
      const gm = GMs.find((g) => g.id === state.gmId) || GMs[0];
      Storage.recordWaka(state.ending.wakaOchi, `${gm.name}（敗北GM）`, state.ending.headline);
    }
    if (window.Gungi.Online) {
      window.Gungi.Online.trackEvent('game_end', {
        result: resultType,
        virtue: state.virtue,
        difficulty: state.difficulty || 'normal',
        tsu: state.flags.tsuResult || 'none',
        tosa: state.flags.tosaResult || 'none',
        gm: state.gmId
      });
    }
  }

  function buildEnding(state, resultType, reason) {
    const gm = GMs.find((g) => g.id === state.gmId) || GMs[0];
    const totalPlayerStr = state.truth.playerUnits.reduce((s, u) => s + u.strength, 0);
    const maxPlayerStr = state.truth.playerUnits.reduce((s, u) => s + u.maxStrength, 0);
    const survivalRate = Math.round((totalPlayerStr / Math.max(1, maxPlayerStr)) * 100);

    let tacticalRank = 'C';
    if (resultType === 'MAJOR_VICTORY') tacticalRank = 'S';
    else if (resultType === 'VICTORY') tacticalRank = survivalRate >= 60 ? 'A' : 'B';
    else if (resultType === 'DRAW') tacticalRank = 'B';
    else tacticalRank = 'D';

    let virtueRank = '並';
    if (state.virtue >= 60) virtueRank = '上（仁徳あり）';
    else if (state.virtue <= 39) virtueRank = '不徳（手荒し）';

    let headline = '';
    let gmComment = '';
    let historyColumn = '';
    let wakaOchi = '';
    let playerMustComposeWaka = false;

    if (resultType === 'MAJOR_VICTORY' || resultType === 'VICTORY') {
      if (state.virtue >= 60) {
        headline = '幕府軍勝利 ── 史実通りの堂々たる収拾';
        gmComment =
          gm.id === 'takase'
            ? '「おおっ、史実通りじゃないか！ しかも戦術だけじゃなく『徳』の評価まで高いとはな。くそっ、俺の負けだ、約束通り祝勝の一首を詠んでやるよ！」'
            : '「見事な収束だ、次郎。勝敗・ZOC運用・『徳』の指標まで史実の枠内に収めてみせた。規約に従い、敗者たる私が一首詠もう。」';
        historyColumn =
          '【付属戦史コラム：史実通り】鳥羽伏見での整然たる収拾により朝幕の和合が成る。敗れた薩長両家にも過酷な改易は行われず、「四国八十八か所お遍路三周にて徳を積みなおすべし」との寛大な詔が下された。';
        wakaOchi =
          gm.id === 'takase'
            ? '「淀川の 霧晴れわたり 勝ち名乗り 酒代おごれと 言わぬが仁徳」（高瀬・渋々）'
            : '「百面体 期待値超えし 軍配に 算博士われ 脱帽いたす」（黒木・棒読み）';
      } else if (state.virtue >= 40) {
        headline = '幕府軍勝利 ── 堅実なる戦術的収束';
        gmComment =
          gm.id === 'takase'
            ? '「お、幕府軍の勝ちだな！ 徳の評価は『並』ってところか。史実ほどの大団円とはいかんが、立派に薩長を押し戻したな！」'
            : '「戦術目標を達成したな、次郎。徳の指標は平均値どまりだが許容範囲内だ。引き分け扱いの余興なし、もう一局いくか？」';
        historyColumn =
          '【付属戦史コラム】幕府軍が要衝を守り切り薩長軍は退却。朝廷の調停により内乱は回避されたが、一部に戦禍のしこりが残ったとされる。';
        wakaOchi = '【余興判定】戦術勝利・徳並につき双方和歌免除（パーラーの肴を割り勘）。';
      } else {
        headline = '幕府軍勝利 ── されど遺恨を残す手荒な決着';
        gmComment =
          gm.id === 'takase'
            ? '「勝つには勝ったが……次郎、お前『徳』の評価がずいぶん低いぞ！ 不徳勝ちは負け同然、約束通り余興に和歌を一首詠んでもらうぞ！」'
            : '「戦術目標は達成したが、『徳』が許容下限を下回っている。規約により不徳判定——さあ、和紙短冊に一首詠んでくれ。」';
        historyColumn =
          '【付属戦史コラム：仮想分岐】武力で薩長をねじ伏せたものの、市街延焼と過酷な損耗が朝野の反発を招き、徳治の秩序は大きく揺らいだという……。';
        playerMustComposeWaka = true;
      }
    } else if (resultType === 'DRAW') {
      headline = '戦線膠着 ── 決着つかず夜明けを迎える';
      gmComment =
        gm.id === 'takase'
          ? '「むぅ、痛み分けか！ 鳥羽も伏見も睨み合いのまま朝になっちまったな。衝立を外して感想戦と行こうぜ！」'
          : '「期待値通りの膠着状態だな。情報遅延の中で片翼しか支えきれなかったのが響いた。衝立を外して検証しよう。」';
      historyColumn =
        '【付属戦史コラム：仮想分岐】勝敗決せぬまま諸藩の去就が割れ、朝幕双方の妥協交渉は長期化したかもしれない。';
      wakaOchi = '【余興判定】痛み分けにつき双方和歌免除。';
    } else {
      headline = '幕府軍敗北 ── もしもの内乱泥沼化へ';
      playerMustComposeWaka = true;
      if (state.virtue >= 40) {
        gmComment =
          gm.id === 'takase'
            ? '「うわっ、幕府が負けちまったぞ次郎！！ 鳥羽伏見で崩れたら、幕府軍が北まで転戦してとんでもない長期内戦になっちまうぞ……さあ、約束通り負けたお前が短冊に辞世の一首を詠め！」'
            : '「幕府軍の敗北か……ここで崩れると北国を巻き込む長期内戦の確率が跳ね上がるな。さあ、約束の和歌を一首頼むぞ、次郎。」';
        historyColumn =
          '【付属戦史コラム：もしもの戦後史】鳥羽伏見を失った幕府軍は江戸開城後も徹底抗戦し、奥羽・北越を巻き込む凄惨な長期内戦へ突入。英仏介入の瀬戸際で辛くも和解したものの、150年後まで「中央閥と旧幕府傍流」の深い派閥・学閥の溝を残すことになったかもしれない……。';
      } else {
        gmComment =
          gm.id === 'takase'
            ? '「うわああ、徳も落として完敗じゃねえか！！ こりゃこないだ深夜ドラマでやってた『もし律令が復活せず急進革命国家になっていたら』のディストピア展開そのままだぞ！ ほら、約束の和歌を詠め！」'
            : '「戦術・徳ともに崩壊か……最悪の展開だな。旧体制も古法も一掃される急進革命のシナリオへ一直線だ。約束の一首を聞かせてもらおう。」';
        historyColumn =
          '【付属戦史コラム：もしもの戦後史】手荒な戦の末に幕府軍が瓦解し、内乱は旧体制も朝廷も古法も一掃する急進的な「大革命」へ。150年後には元号も戸籍も古典も消え、支持率と相対評価だけが支配する異形の社会が誕生したかもしれない……。';
      }
    }

    return {
      resultType,
      reason,
      tacticalRank,
      virtue: state.virtue,
      virtueRank,
      survivalRate,
      headline,
      gmComment,
      historyColumn,
      wakaOchi,
      playerMustComposeWaka
    };
  }

  // 一括Markdownダンプ
  function buildFullExportText(state) {
    const gm = GMs.find((g) => g.id === state.gmId) || GMs[0];
    const lines = [];
    lines.push(`# ${Data.SCENARIO.title}（Ver ${Config.APP_VERSION}） ── プレイログ＆分析用ダンプ`);
    lines.push(`- 進行：第${state.turn}刻 / ${state.maxTurns}刻（フェイズ：${state.phase} ／ 難易度：${state.difficulty === 'hard' ? '激戦' : '通常戦'}）`);
    lines.push(`- GM：${gm.name}（${gm.badge}） ／ 敵ドクトリン：${state.enemyDoctrine?.name || '—'}`);
    if (state.ending) {
      lines.push(`- 結果：${state.ending.headline}（${state.ending.reason}）`);
      lines.push(`- 戦術評価：${state.ending.tacticalRank} ／ 徳：${state.ending.virtue}（${state.ending.virtueRank}） ／ 残存率：${state.ending.survivalRate}%`);
      if (state.playerWaka) lines.push(`- 敗者の余興和歌：「${state.playerWaka}」`);
      else if (state.ending.wakaOchi) lines.push(`- 余興：${state.ending.wakaOchi}`);
    } else {
      lines.push(`- 現在の裏の徳：${state.virtue}`);
    }
    lines.push('');

    const initOrders = state.orderHistory.filter((o) => o.turn === 0);
    if (initOrders.length) {
      lines.push('## フェイズ0：開戦前軍議（初期命令）');
      for (const o of initOrders) lines.push(`- **${o.targetUnitName}**：${o.text}`);
      lines.push('');
    }

    for (let t = 1; t <= state.turn; t++) {
      lines.push(`## 第${t}刻（${Data.SCENARIO.turnLabels[t] || ''}）`);
      const sent = state.orderHistory.filter((o) => o.turn === t);
      lines.push('### ✉️ プレイヤー発遣命令');
      if (sent.length) {
        for (const o of sent) {
          lines.push(`- 宛先：**${o.targetUnitName}** ［${o.modeLabel}／${o.messengerName}／第${o.arriveTurn}刻着］：「${o.text}」`);
        }
      } else {
        lines.push('- （新規伝令なし・前命継続）');
      }

      const dEntry = state.diceHistory.find((d) => d.turn === t);
      if (dEntry && dEntry.rolls.length) {
        lines.push('### 🎲 卓上オープンロール（補正内訳付き）');
        for (const r of dEntry.rolls) {
          const modStr = (r.modifiers || []).map((m) => `${m.label}${m.value >= 0 ? '+' : ''}${m.value}`).join(', ');
          lines.push(
            `- [素出目${r.roll} ${r.modTotal >= 0 ? '+' : ''}${r.modTotal} = 達成${r.finalTotal} / 目標${r.threshold} → ${r.result}] ${r.actor}：${r.action}${modStr ? ` 〔${modStr}〕` : ''}（${r.comment || ''}）`
          );
        }
      }

      const tItems = state.timeline.filter((x) => x.turn === t);
      for (const item of tItems) {
        if (item.type === 'gm' || item.type === 'event') {
          lines.push(`- 🗣️ ${item.speaker}：${item.text}`);
        } else {
          const hName = getHex(item.reportedHex)?.short || item.reportedHex || '不明';
          lines.push(`- 📜 **${item.fromUnitName}**（${item.messengerName}／${hName}／${item.reportedEnemyEstimate || '—'}）：${item.text}`);
        }
      }

      const sec = state.secretLogs.find((s) => s.turn === t);
      if (sec) {
        lines.push(`### 🔧 審判の秘密ログ ［${sec.mode}］（徳 ${sec.virtueDelta >= 0 ? '+' : ''}${sec.virtueDelta}：${sec.virtueReason || '—'}）`);
        if (sec.enemySecretRolls && sec.enemySecretRolls.length) {
          const erStr = sec.enemySecretRolls
            .map((r) => `${r.actor}[${r.roll}/目標${r.threshold}→${r.result}]`)
            .join(' / ');
          lines.push(`- 🎲 衝立裏ロール（薩長）：${erStr}`);
        }
        for (const e of sec.entries) lines.push(`- ${e}`);
      }
      const snap = (state.turnSnapshots || []).find((s) => s.turn === t);
      if (snap) {
        const pStr = (snap.truthPlayers || [])
          .map((u) => `${u.name}@${u.hex}(兵${u.strength}/士${u.morale}/弾${u.ammo}/信${u.trust ?? '-'})`)
          .join(' / ');
        const eStr = (snap.truthEnemies || [])
          .map((e) => `[敵]${e.name}@${e.hex}(兵${e.strength}/士${e.morale})`)
          .join(' / ');
        lines.push(`- 真の戦況：${pStr}${eStr ? ' / ' + eStr : ''}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  return {
    getHex,
    computeDispatchDelay,
    createInitialState,
    computeUnitViews,
    generateDiceSeeds,
    prepareTurnTransaction,
    commitTurnResult,
    buildFullExportText
  };
})();

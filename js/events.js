// 中盤増援イベント（桑名藩・津藩3分岐）・2部隊協同作戦検知・TRPG補正配列ビルダー（Ver 0.3.0）
window.Gungi = window.Gungi || {};

window.Gungi.Events = (function () {
  const { Data, Hex, Utils } = window.Gungi;

  function rollTraits(baseTraits) {
    const jitter = () => Math.floor(Math.random() * 29) - 14;
    const out = {};
    for (const k of Object.keys(baseTraits || {})) {
      out[k] = Utils.clamp(baseTraits[k] + jitter(), 5, 98);
    }
    return out;
  }

  // 第4刻：桑名藩（京都所司代）増援 ／ 第5刻：津藩（藤堂家）の「戦況×徳」3分岐（GM口調分岐対応）
  function evaluateReinforcements(state, nextTurn) {
    const events = [];
    const isKuroki = state.gmId === 'kuroki';

    // 第4刻：桑名藩・雷神隊が幕府方援軍として千両松(C4)へ急行到着
    if (nextTurn === 4 && !state.flags.kuwanaArrived) {
      const def = Data.REINFORCEMENTS.KUWANA;
      const newUnit = {
        ...def,
        hex: def.startHex,
        strength: def.maxStrength,
        trust: 75,
        traits: rollTraits(def.baseTraits),
        currentOrder: def.defaultOrder,
        lastOrderTurn: nextTurn,
        statusNote: '千両松へ急行到着！',
        routed: false
      };
      events.push({
        id: 'kuwana_arrive',
        side: 'player',
        unit: newUnit,
        gmLine: isKuroki
          ? '「第4刻の定時増援だ、次郎。京都所司代・桑名藩『雷神隊（200名・移動3）』が千両松（C4）へ予定通り到着した。戦線の間隙を補填するか、反攻へ投入するか計算して運用しろ。」'
          : '「おおっ、第4刻の定時イベントだぞ次郎！ 京都所司代・松平定敬殿の精鋭『桑名藩・雷神隊（200名・移動3）』が千両松（C4）まで強行軍で駆けつけたぞ！ 前線の穴を塞ぐもよし、本陣の守りに回すもよしだ！」',
        secretLine: '【増援】第4刻：桑名藩・雷神隊がC4（千両松）へ急行到着。幕府軍の指揮下へ編入。'
      });
    }

    // 第5刻：津藩（藤堂家）の去就が「戦況 × 裏の徳」で3分岐！
    if (nextTurn === 5 && !state.flags.tsuDecided) {
      const aliveP = state.truth.playerUnits.filter((u) => u.strength > 0);
      const pRate =
        aliveP.reduce((s, u) => s + u.strength, 0) /
        Math.max(1, state.truth.playerUnits.reduce((s, u) => s + u.maxStrength, 0));
      const enemyNearHq = state.truth.enemyUnits.some(
        (e) => e.strength > 0 && !e.routed && Hex.distance(e.hex, Data.SCENARIO.hqHex) <= 2
      );

      if (state.virtue >= 58 && pRate >= 0.45 && !enemyNearHq) {
        // 分岐1：高徳＆優勢〜互角 → 幕府方へ急行参戦（中書島D5）！
        const def = Data.REINFORCEMENTS.TSU_ALLY;
        const newUnit = {
          ...def,
          hex: def.startHex,
          strength: def.maxStrength,
          trust: 72,
          traits: rollTraits(def.baseTraits),
          currentOrder: def.defaultOrder,
          lastOrderTurn: nextTurn,
          statusNote: '中書島へ急行合流！',
          routed: false
        };
        events.push({
          id: 'tsu_ally',
          side: 'player',
          tsuResult: 'ally',
          unit: newUnit,
          gmLine: isKuroki
            ? '「第5刻・津藩（藤堂家）の去就判定……ふむ、これまでの『徳』指標と戦線維持率が基準を上回っているな。藤堂勢が公儀の仁徳を評価し、中書島（D5）へ急行合流したぞ。」'
            : '「おっと次郎、第5刻の津藩（藤堂家）去就判定だ！ ……おおっ、これまでの采配の『徳』が高く戦線も崩れてねえ！ 津藩が『公儀に大義・仁徳あり』と山崎口から伏見街道を急行し、中書島（D5）へ駆けつけたぞ！！」',
          secretLine: `【増援：津藩】徳(${state.virtue})高＆戦線維持により、津藩・藤堂勢が幕府方援軍としてD5（中書島）へ急行参戦！`
        });
      } else if (state.virtue <= 42 || pRate < 0.38 || enemyNearHq) {
        // 分岐2：低徳または幕府劣勢 → 薩長方へ寝返り（淀城南西側面へ奇襲！）
        const def = Data.REINFORCEMENTS.TSU_ENEMY;
        const newEnemy = {
          ...def,
          hex: def.startHex,
          strength: def.maxStrength,
          statusNote: '山崎口より裏切り砲撃！',
          routed: false
        };
        events.push({
          id: 'tsu_betray',
          side: 'enemy',
          tsuResult: 'betray',
          unit: newEnemy,
          gmLine: isKuroki
            ? '「第5刻・津藩（藤堂家）の去就判定……期待値通り最悪の分岐を引いたな、次郎。徳の低下または戦線劣勢を見て、山崎口（A5）の津藩が薩長方へ寝返った。淀城南西側面の防衛が急務だ。」'
            : '「うわっ、第5刻の津藩（藤堂家）去就判定……マズいぞ次郎！！ これまでの手荒な戦いか戦線の劣勢を見て、山崎口（A5）の津藩が薩長方へ寝返りやがった！ 淀城本陣の南西側面が危ないぞ！！」',
          secretLine: `【増援：津藩裏切り】徳(${state.virtue})低下または戦線劣勢により、津藩が薩長方へ寝返り！A5（山崎口）から淀城(A3)側面を急襲。`
        });
      } else {
        // 分岐3：中間 → 日和見・静観
        events.push({
          id: 'tsu_neutral',
          side: 'none',
          tsuResult: 'neutral',
          unit: null,
          gmLine: isKuroki
            ? '「第5刻・山崎口の津藩（藤堂家）だが……戦況と徳の評価がいずれも閾値の中間に収まったため『日和見・静観』を選択した。増援・裏切りともに発生なしだ。」'
            : '「第5刻、山崎口に控えていた津藩（藤堂家）だが……うーん、戦況も徳も決め手に欠けて『日和見・静観』を決め込んだぞ。敵にも味方にも付かず様子見だな！」',
          secretLine: `【増援：津藩静観】徳(${state.virtue})・戦況ともに中庸のため、津藩は日和見を選択し参戦せず。`
        });
      }
    }

    // 第6刻：土佐藩（迅衝隊）の日和見去就判定（通常戦・激戦の両方で発生、激戦ほど参戦条件が厳しい）
    if (nextTurn === 6 && !state.flags.tosaDecided) {
      const aliveP = state.truth.playerUnits.filter((u) => u.strength > 0);
      const pRate =
        aliveP.reduce((s, u) => s + u.strength, 0) /
        Math.max(1, state.truth.playerUnits.reduce((s, u) => s + u.maxStrength, 0));
      const enemyNearHq = state.truth.enemyUnits.some(
        (e) => e.strength > 0 && !e.routed && Hex.distance(e.hex, Data.SCENARIO.hqHex) <= 2
      );
      const isHard = state.difficulty === 'hard';
      const tosaJoinsEnemy = isHard
        ? state.virtue < 65 || pRate < 0.62 || enemyNearHq
        : state.virtue < 52 || pRate < 0.50 || enemyNearHq;

      if (tosaJoinsEnemy) {
        const def = Data.REINFORCEMENTS.TOSA_ENEMY;
        const newEnemy = {
          ...def,
          hex: def.startHex,
          strength: def.maxStrength,
          statusNote: '洛南街道より後出し参戦！',
          routed: false
        };
        events.push({
          id: 'tosa_enemy',
          side: 'enemy',
          tosaResult: 'enemy',
          unit: newEnemy,
          gmLine: isKuroki
            ? '「第6刻・土佐藩（迅衝隊）の去就判定……ふむ、ここまで日和見を決め込んでいた土佐勢が、戦況の傾きと徳の不足を見て洛南街道（I2）から薩長方へ後出し参戦したぞ。終盤の火力比が厳しくなったな。」'
            : '「うわっ、第6刻の土佐藩（迅衝隊）去就判定だぞ次郎！！ ずっと様子見してた土佐の連中が、ここぞとばかりに洛南街道（I2）から薩長方へ後出し参戦しやがった！ 終盤の総力戦になるぞ！」',
          secretLine: `【増援：土佐藩参戦】${isHard ? '激戦基準' : '通常基準'}（徳${state.virtue}・残存率${Math.round(pRate * 100)}%）により、日和見していた土佐藩・迅衝隊(200名)がI2（洛南街道）から薩長方へ参戦！`
        });
      } else {
        events.push({
          id: 'tosa_neutral',
          side: 'none',
          tosaResult: 'neutral',
          unit: null,
          gmLine: isKuroki
            ? '「第6刻・土佐藩の去就判定……おお、公儀の『徳』と戦線維持率が極めて高いな。日和見していた土佐藩は勝ち目なしと判断し、ついに動かず静観を継続したぞ。」'
            : '「おっと第6刻、ずっと日和見してた土佐藩だが……幕府軍の堂々たる戦ぶりと『徳』に呑まれて、ついに動かず静観のまま引っ込みやがったぞ！ 見事な抑止力だな、次郎！」',
          secretLine: `【増援：土佐藩静観】高徳(${state.virtue})＆優勢維持(${Math.round(pRate * 100)}%)により、土佐藩は日和見のまま動かず。`
        });
      }
    }

    return events;
  }

  // 命令文から「指定刻」と「二隊協同（連携）意図」を解析（暴発・永続発動防止）
  function parseCoopIntent(orderText, nextTurn, isNewlyDelivered) {
    const text = String(orderText || '');
    // 「支援」「援護」単体では砲兵初期命令等で暴発するため、明示的な協同語または他隊名併記を要求
    const explicitCoopRe = /(連携|協同|挟撃|同時|合図|呼応|挟み|合わせ[て、]|歩調を合わせ)/;
    const namedSupportRe = /(伝習|会津|新選|砲兵|桑名|津藩).{0,35}(支援|援護)|(支援|援護).{0,35}(伝習|会津|新選|砲兵|桑名|津藩)/;
    const hasCoopWord = explicitCoopRe.test(text) || namedSupportRe.test(text);

    // 「第4刻」「4刻」「次刻」などを抽出（相対語は新規配達刻のみ有効とし永続発動を防止）
    let targetTurn = null;
    const mNum = text.match(/第?([1-8])刻/);
    if (mNum) {
      targetTurn = parseInt(mNum[1], 10);
    } else if (text.includes('次刻') || text.includes('今刻')) {
      targetTurn = isNewlyDelivered ? nextTurn : -1;
    }

    return {
      hasCoopWord,
      targetTurn,
      matchesTurn: hasCoopWord && (targetTurn === null || targetTurn === nextTurn),
      waitingForFuture: hasCoopWord && targetTurn !== null && targetTurn > nextTurn
    };
  }

  // 2部隊連動（協同作戦）の成否判定（成立済み協同を他隊のfailedで上書きしないよう保護）
  function evaluateCooperation(playerUnits, plannedHexes, nextTurn, deliveredByUnit) {
    const result = {};
    const active = playerUnits.filter((u) => u.strength > 0 && !u.routed);
    const intents = {};

    for (const u of active) {
      const isNew = Boolean(deliveredByUnit[u.id]);
      const ord = isNew ? deliveredByUnit[u.id].text : u.currentOrder;
      intents[u.id] = parseCoopIntent(ord, nextTurn, isNew);
      result[u.id] = { status: 'none', partnerName: '' };
    }

    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        if (!intents[a.id].matchesTurn || !intents[b.id].matchesTurn) continue;

        const hexA = plannedHexes[a.id] || a.hex;
        const hexB = plannedHexes[b.id] || b.hex;
        const dist = Hex.distance(hexA, hexB);
        if (dist <= 3) {
          const aShy = (a.traits?.courage ?? 50) <= 35 && (!deliveredByUnit[a.id] || deliveredByUnit[a.id].mode === 'oral');
          const bShy = (b.traits?.courage ?? 50) <= 35 && (!deliveredByUnit[b.id] || deliveredByUnit[b.id].mode === 'oral');
          if (aShy && !bShy) {
            if (result[b.id].status !== 'coop') result[b.id] = { status: 'failed', partnerName: a.name };
          } else if (bShy && !aShy) {
            if (result[a.id].status !== 'coop') result[a.id] = { status: 'failed', partnerName: b.name };
          } else {
            result[a.id] = { status: 'coop', partnerName: b.name };
            result[b.id] = { status: 'coop', partnerName: a.name };
          }
        }
      }
    }
    return result;
  }

  // TRPG式・補正値（モディファイア）配列をJS側で決定論的に構築
  function buildUnitModifiers(unit, targetHex, enemyUnits, allyUnits, opts) {
    const mods = [];
    const cell = Data.HEX_MAP[targetHex];
    const { isFormalOrder, effAmmo, coopInfo } = opts || {};

    // 1. 地形補正（高台坂道への攻撃 vs 竹藪・城郭・市街防御）
    const adjEnemies = enemyUnits.filter(
      (e) => e.strength > 0 && Hex.distance(targetHex, e.hex) <= Math.max(1, unit.rangeMax || 1)
    );
    const enemyOnHill = adjEnemies.some((e) => Data.HEX_MAP[e.hex]?.isHighGround);
    if (enemyOnHill && !cell?.isHighGround) {
      mods.push({ label: '坂道の上側へ攻撃', value: -10 });
    }
    if (cell && cell.defenseBonus >= 12) {
      mods.push({ label: `${cell.terrain}の利`, value: Math.round(cell.defenseBonus / 2) });
    }
    if (cell && cell.terrainId === 'marsh' && unit.unitType !== 'shock') {
      mods.push({ label: '泥濘の足場不良', value: -5 });
    }

    // 2. 指揮統制・士気・弾薬補正
    if (isFormalOrder) {
      mods.push({ label: '総督直筆書状（統制）', value: 10 });
    }
    if (unit.morale >= 85) {
      mods.push({ label: '士気高揚', value: 5 });
    } else if (unit.morale <= 45) {
      mods.push({ label: '士気低下・動揺', value: -8 });
    }

    if ((unit.rangeMax || 0) >= 2) {
      if (effAmmo <= 0) mods.push({ label: '弾薬枯渇（射撃不能）', value: -20 });
      else if (effAmmo <= 15) mods.push({ label: '残弾僅少', value: -10 });
    } else if (effAmmo <= 0) {
      mods.push({ label: '弾切れ（射撃支援不可）', value: -5 });
    }

    // 3. 側面挟撃ボーナス（ZOCを活かして2隊以上で同じ敵を挟む）
    const primaryEnemy = adjEnemies[0];
    if (primaryEnemy && Hex.countFlankingAllies(primaryEnemy.hex, allyUnits) >= 2) {
      mods.push({ label: '側面挟撃（ZOC包囲）', value: 12 });
    }

    // 4. 二隊協同作戦（時刻合わせ連携）
    if (coopInfo && coopInfo.status === 'coop') {
      mods.push({ label: `二隊協同（${coopInfo.partnerName}）`, value: 15 });
    } else if (coopInfo && coopInfo.status === 'failed') {
      mods.push({ label: `連携不発・孤立（${coopInfo.partnerName}遅滞）`, value: -10 });
    }

    const totalMod = mods.reduce((s, m) => s + m.value, 0);
    return { mods, totalMod, isCoop: Boolean(coopInfo && coopInfo.status === 'coop') };
  }

  return {
    evaluateReinforcements,
    parseCoopIntent,
    evaluateCooperation,
    buildUnitModifiers
  };
})();

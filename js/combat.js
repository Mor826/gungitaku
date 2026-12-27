// 戦闘解決エンジン（兵力比・地形防御・兵科相性・基準損害レンジ・簡易奇策キーワード）（Ver 1.0.0）
window.Gungi = window.Gungi || {};

window.Gungi.Combat = (function () {
  const { Data, Hex, Utils } = window.Gungi;

  // 最も近い生存敵ユニットを返す（フライング前進・交戦対象の正確な解決）
  function findNearestEnemy(unitHex, enemyUnits) {
    let best = null;
    let bestDist = Infinity;
    for (const e of enemyUnits || []) {
      if (!e || e.strength <= 0) continue;
      const d = Hex.distance(unitHex, e.hex);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  // 指定ヘックスまたは隣接6ヘックスが市街地（民間人エリア）かどうか
  function isNearCivilianArea(hexId) {
    const selfCell = Data.HEX_MAP[hexId];
    if (selfCell && selfCell.civilianArea) return true;
    for (const nb of Hex.getNeighbors(hexId)) {
      const c = Data.HEX_MAP[nb];
      if (c && c.civilianArea) return true;
    }
    return false;
  }

  // 標準裁定用の「簡易奇策キーワード」拾い上げ（条件一致時のみ1つだけ付与・軍議放置メタ防止）
  function detectTacticBonus(unit, targetHex, orderText, turnNum, opts) {
    const text = String(orderText || '');
    const cell = Data.HEX_MAP[targetHex];
    if (!text || !cell) return null;
    const { isNewOrder = false, moved = false } = opts || {};

    if ((cell.terrainId === 'bamboo' || cell.terrainId === 'marsh') && /(伏兵|潜伏|待ち伏せ|竹藪|身を潜)/.test(text)) {
      return { label: '伏兵の工夫', value: 5 };
    }
    if ((isNewOrder || moved) && turnNum >= 3 && turnNum <= 6 && /(夜襲|奇襲|急襲|硝煙|北風)/.test(text)) {
      return { label: '夜闇・奇襲の工夫', value: 6 };
    }
    if ((isNewOrder || moved) && /(陽動|牽制|側面|裏取り|回り込|挟撃)/.test(text)) {
      return { label: '陽動・機動の工夫', value: 5 };
    }
    if (isNearCivilianArea(targetHex) && /(民家|延焼|避難|保護|消火)/.test(text)) {
      return { label: '民衆配慮・義の士気', value: 4 };
    }
    return null;
  }

  // 兵力比・地形防御・兵科相性に基づく与ダメージ算出（標準裁定・半決定論基準レンジ共通）
  function calcDealtDamage(attacker, attackerHex, defender, defenderHex, result, isCoop) {
    if (!attacker || !defender || attacker.strength <= 0) return 0;

    // 1. ダイス結果ごとの基本火力
    const baseByRes = result === 'CRIT' ? 46 : result === 'SUCCESS' ? 28 : result === 'FAIL' ? 12 : 4;

    // 2. 兵力比（ランチェスター的投射：無傷1.0、半減0.71、損耗大で低下）
    const ratio = Utils.clamp(attacker.strength / Math.max(100, attacker.maxStrength || 200), 0.15, 1.25);
    const strengthFactor = Math.sqrt(ratio);

    // 3. 敵地形防御による軽減（高台+20→0.70倍、市街+15→0.78倍）
    const defCell = Data.HEX_MAP[defenderHex];
    const defBonus = defCell ? defCell.defenseBonus || 0 : 0;
    const terrainFactor = Utils.clamp(1 - defBonus * 0.015, 0.65, 1.0);

    // 4. 兵科相性（白兵vs砲兵の隣接特効、砲兵vs密集旧式陣形の特効）
    const dist = Hex.distance(attackerHex, defenderHex);
    let matchupFactor = 1.0;
    if (attacker.unitType === 'shock' && defender.isArtillery && dist <= 1) {
      matchupFactor = 1.55; // 白兵隊が砲陣へ斬り込み！
    } else if (attacker.isArtillery && (defender.traits?.modernTactics ?? 50) <= 35) {
      matchupFactor = 1.25; // 密集旧式陣形への砲撃特効
    } else if (attacker.isArtillery && dist <= 1) {
      matchupFactor = 0.65; // 至近距離での砲兵射撃は不利
    }

    let dmg = Math.round(baseByRes * strengthFactor * terrainFactor * matchupFactor);
    if (isCoop && result === 'CRIT') dmg += 16;
    if (isCoop && result === 'SUCCESS') dmg += 6;
    return Utils.clamp(dmg, 2, 75);
  }

  // 兵力比・地形防御・兵科相性に基づく被ダメージ算出
  function calcTakenDamage(defender, defenderHex, threateningEnemies, result, outOfAmmo) {
    if (!threateningEnemies || !threateningEnemies.length) return 0;

    // 最も火力の高い敵（または複数包囲による加算）を基準に算出
    const baseByRes = result === 'CRIT' ? 6 : result === 'SUCCESS' ? 15 : result === 'FAIL' ? 27 : 42;
    const defCell = Data.HEX_MAP[defenderHex];
    const defBonus = defCell ? defCell.defenseBonus || 0 : 0;
    const terrainFactor = Utils.clamp(1 - defBonus * 0.015, 0.65, 1.0);

    // 脅威敵の兵力係数（複数隊に撃たれると増える）
    let enemyPower = 0;
    let meleeVsArty = false;
    let artyVsOld = false;
    for (const e of threateningEnemies) {
      const eRatio = Utils.clamp(e.strength / Math.max(100, e.maxStrength || 220), 0.2, 1.15);
      enemyPower += Math.sqrt(eRatio);
      const dist = Hex.distance(e.hex, defenderHex);
      if (defender.isArtillery && !e.isArtillery && dist <= 1) meleeVsArty = true;
      if (e.isArtillery && (defender.traits?.modernTactics ?? 50) <= 35) artyVsOld = true;
    }
    const powerFactor = Utils.clamp(0.7 + enemyPower * 0.35, 0.65, 1.55);

    let matchupFactor = 1.0;
    if (meleeVsArty) matchupFactor *= 1.45; // 砲兵が白兵に絡まれると甚大被害
    if (artyVsOld) matchupFactor *= 1.2;    // 旧式密集陣形は砲撃に脆い

    let loss = Math.round(baseByRes * terrainFactor * powerFactor * matchupFactor);
    if (outOfAmmo) loss += 8;
    return Utils.clamp(loss, 4, 65);
  }

  // Gemini版プロンプトへ渡す「半決定論・基準損害レンジ」の要約生成
  function buildGuidanceForUnit(unit, enemyUnits) {
    const inRange = (enemyUnits || []).filter(
      (e) => e.strength > 0 && Hex.distance(unit.hex, e.hex) <= (unit.rangeMax || 1)
    );
    const threatened = (enemyUnits || []).filter(
      (e) => e.strength > 0 && e.ammo > 0 && Hex.distance(e.hex, unit.hex) <= (e.rangeMax || 1)
    );
    const target = inRange[0] || findNearestEnemy(unit.hex, enemyUnits);
    const dealtSuccess = target ? calcDealtDamage(unit, unit.hex, target, target.hex, 'SUCCESS', false) : 0;
    const takenSuccess = calcTakenDamage(unit, unit.hex, threatened, 'SUCCESS', false);
    const takenFail = calcTakenDamage(unit, unit.hex, threatened, 'FAIL', false);
    return {
      inCombat: inRange.length > 0 || threatened.length > 0,
      suggestedDealtOnSuccess: dealtSuccess,
      suggestedTakenRange: threatened.length ? [takenSuccess, takenFail] : [0, 6]
    };
  }

  return {
    findNearestEnemy,
    isNearCivilianArea,
    detectTacticBonus,
    calcDealtDamage,
    calcTakenDamage,
    buildGuidanceForUnit
  };
})();

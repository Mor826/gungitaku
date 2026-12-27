// HiDPI Canvas 2D 和紙古地図 ＆ 9×5コンパクト・ヘックス ＆ ZOC ＆ 凸型木駒 ＆ 衝立リプレイ（Ver 0.3.0）
window.Gungi = window.Gungi || {};

window.Gungi.Render = (function () {
  const { Config, Data, Hex, Utils } = window.Gungi;
  const VIEW_W = Config.GRID.VIEW_W;
  const VIEW_H = Config.GRID.VIEW_H;

  let canvas = null;
  let ctx = null;
  let showTruthOverlay = false;
  let mapMode = 'pictorial'; // 'pictorial'（街道絵図） | 'tactical'（戦術六角）
  let replayTurn = null; // null=現在刻、1〜8=衝立比較リプレイ対象刻
  let drawnPieces = [];

  // 主要街道・間道ネットワーク定義（全セグメントがodd-q距離1の隣接ヘックス経由）
  const MAIN_ROADS = [
    // 鳥羽街道（淀城→淀小橋→下鳥羽→鳥羽街道西→赤池→小枝橋→城南宮）
    ['A3', 'B2', 'C2', 'C1', 'D1', 'E1', 'F1', 'G1', 'H1', 'I1'],
    // 伏見・淀堤街道（淀城→淀南口→淀堤→千両松→中書島西→中書島→伏見南→京橋→伏見奉行所→御香宮坂→御香宮）
    ['A3', 'A4', 'B4', 'C4', 'D4', 'D5', 'E5', 'F5', 'G5', 'G4', 'H4', 'I4'],
    // 山崎口への連絡街道
    ['A4', 'A5']
  ];
  const BYROADS = [
    // 竹田間道（赤池→竹田北→竹田間道→竹田竹林→竹田街道口→墨染裏道→竹田街道北）
    ['E1', 'E2', 'E3', 'F3', 'G3', 'H3', 'I3'],
    // 千両松〜伏見西の横連絡
    ['C4', 'D4', 'E4', 'F4', 'G4'],
    // 竹田街道口〜伏見奉行所
    ['G3', 'G4'],
    // 淀小橋〜下鳥羽〜竹田間道
    ['B2', 'C2', 'D2', 'E2']
  ];

  function init(canvasEl) {
    canvas = canvasEl;
    ctx = Utils.setupHiDPICanvas(canvas, VIEW_W, VIEW_H);
  }

  function resizeCanvas() {
    if (canvas) ctx = Utils.setupHiDPICanvas(canvas, VIEW_W, VIEW_H);
  }

  function setShowTruthOverlay(flag) {
    showTruthOverlay = Boolean(flag);
  }

  function isShowingTruthOverlay() {
    return showTruthOverlay;
  }

  function setMapMode(mode) {
    mapMode = mode === 'tactical' ? 'tactical' : 'pictorial';
  }

  function getMapMode() {
    return mapMode;
  }

  function setReplayTurn(turnNum) {
    replayTurn = turnNum;
  }

  function getReplayTurn() {
    return replayTurn;
  }

  // flat-top ヘックスのパスを描く
  function traceHex(cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i;
      const x = cx + r * Math.cos(ang);
      const y = cy + r * Math.sin(ang);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawKoma(x, y, label, options) {
    const {
      fill = '#f7e6c0',
      stroke = '#4a3219',
      textColor = '#1e140a',
      alpha = 1,
      selected = false,
      subText = '',
      hasTag = false,
      isEnemy = false
    } = options || {};

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);

    // 影
    ctx.fillStyle = 'rgba(28, 18, 10, 0.28)';
    ctx.beginPath();
    ctx.moveTo(2, -20);
    ctx.lineTo(19, -10);
    ctx.lineTo(16, 19);
    ctx.lineTo(-13, 19);
    ctx.lineTo(-16, -10);
    ctx.closePath();
    ctx.fill();

    // 凸型本体
    ctx.beginPath();
    if (isEnemy) {
      ctx.moveTo(0, 19);
      ctx.lineTo(-18, 9);
      ctx.lineTo(-15, -18);
      ctx.lineTo(15, -18);
      ctx.lineTo(18, 9);
    } else {
      ctx.moveTo(0, -21);
      ctx.lineTo(18, -11);
      ctx.lineTo(15, 18);
      ctx.lineTo(-15, 18);
      ctx.lineTo(-18, -11);
    }
    ctx.closePath();

    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = selected ? 2.8 : 1.5;
    ctx.strokeStyle = selected ? '#c0392b' : stroke;
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.font = 'bold 12px "Yu Mincho", "Hiragino Mincho ProN", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, isEnemy ? -2 : 1);

    if (subText) {
      ctx.font = 'bold 9px sans-serif';
      ctx.fillStyle = isEnemy ? '#8b1e1e' : '#5b4228';
      ctx.fillText(subText, 0, isEnemy ? -12 : 12);
    }

    if (hasTag) {
      ctx.fillStyle = '#d97706';
      ctx.fillRect(8, -18, 9, 7);
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(8, -18, 9, 7);
    }

    ctx.restore();
  }

  function drawWashiBackground() {
    const grad = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 40, VIEW_W / 2, VIEW_H / 2, 520);
    grad.addColorStop(0, '#f7efd9');
    grad.addColorStop(0.75, '#efe1be');
    grad.addColorStop(1, '#dcc799');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // 二重外枠
    ctx.strokeStyle = '#6e4e2c';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(8, 8, VIEW_W - 16, VIEW_H - 16);
    ctx.lineWidth = 0.8;
    ctx.strokeRect(13, 13, VIEW_W - 26, VIEW_H - 26);

    // 墨書タイトル＆方角
    ctx.save();
    ctx.fillStyle = 'rgba(74, 50, 25, 0.78)';
    ctx.font = 'bold 15px "Yu Mincho", "Hiragino Mincho ProN", serif';
    ctx.fillText('慶応四年・鳥羽伏見戦況図（九×五 六角陣図・ZOC有）', 22, 32);
    ctx.font = '10.5px sans-serif';
    ctx.fillStyle = 'rgba(120, 53, 15, 0.82)';
    ctx.fillText('← 大坂・淀本陣（A3）', 22, VIEW_H - 18);
    ctx.fillText('[本]淀城 / [要]小枝橋G1・伏見奉行所G4（2拠点確保で勝） / [敵]城南宮I1・御香宮I4（奪取で即大勝）', 175, VIEW_H - 18);
    ctx.restore();
  }

  // 地形シンボル（竹藪・湿地・高台・市街地・橋梁）の軽量アイコン描画
  function drawTerrainSymbol(cell, x, y) {
    ctx.save();
    if (cell.terrainId === 'bamboo') {
      // 竹の葉シンボル
      ctx.strokeStyle = 'rgba(63, 98, 42, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - 16, y + 6);
      ctx.lineTo(x - 14, y - 8);
      ctx.moveTo(x - 11, y + 7);
      ctx.lineTo(x - 9, y - 6);
      ctx.moveTo(x - 14, y - 3);
      ctx.lineTo(x - 19, y - 7);
      ctx.moveTo(x - 9, y - 2);
      ctx.lineTo(x - 4, y - 5);
      ctx.stroke();
    } else if (cell.terrainId === 'marsh') {
      // 湿地の波線
      ctx.strokeStyle = 'rgba(71, 98, 79, 0.48)';
      ctx.lineWidth = 1.2;
      for (let i = -1; i <= 1; i++) {
        const yy = y + i * 5;
        ctx.beginPath();
        ctx.moveTo(x - 13, yy);
        ctx.quadraticCurveTo(x - 6, yy - 2.5, x, yy);
        ctx.quadraticCurveTo(x + 6, yy + 2.5, x + 13, yy);
        ctx.stroke();
      }
    } else if (cell.terrainId === 'hill') {
      // 高台・山の稜線
      ctx.strokeStyle = 'rgba(153, 27, 27, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - 18, y + 8);
      ctx.lineTo(x - 6, y - 7);
      ctx.lineTo(x + 4, y + 4);
      ctx.lineTo(x + 11, y - 4);
      ctx.lineTo(x + 19, y + 8);
      ctx.stroke();
    } else if (cell.terrainId === 'urban') {
      // 市街地の屋根
      ctx.strokeStyle = 'rgba(146, 64, 14, 0.36)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - 17, y + 2);
      ctx.lineTo(x - 11, y - 4);
      ctx.lineTo(x - 5, y + 2);
      ctx.moveTo(x + 3, y + 4);
      ctx.lineTo(x + 9, y - 2);
      ctx.lineTo(x + 15, y + 4);
      ctx.stroke();
    } else if (cell.terrainId === 'bridge') {
      // 橋の欄干
      ctx.strokeStyle = 'rgba(161, 98, 7, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 16, y - 6);
      ctx.lineTo(x + 16, y - 6);
      ctx.moveTo(x - 16, y + 6);
      ctx.lineTo(x + 16, y + 6);
      ctx.stroke();
    } else if (cell.terrainId === 'river') {
      // 川の波紋
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 4);
      ctx.quadraticCurveTo(x, y - 8, x + 14, y - 4);
      ctx.moveTo(x - 12, y + 8);
      ctx.quadraticCurveTo(x, y + 4, x + 12, y + 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 街道ネットワーク＆河川・街道名ラベルの重ね描き
  function drawRoadOverlay() {
    const isPic = mapMode === 'pictorial';
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const tracePath = (ids) => {
      ctx.beginPath();
      ids.forEach((id, idx) => {
        const pt = Hex.toPixel(id);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
    };

    // 1. 主要街道（鳥羽街道・伏見街道・山崎街道）
    for (const path of MAIN_ROADS) {
      tracePath(path);
      ctx.strokeStyle = isPic ? 'rgba(110, 68, 30, 0.48)' : 'rgba(110, 68, 30, 0.22)';
      ctx.lineWidth = isPic ? 11 : 6;
      ctx.stroke();

      tracePath(path);
      ctx.strokeStyle = isPic ? 'rgba(246, 229, 188, 0.85)' : 'rgba(246, 229, 188, 0.45)';
      ctx.lineWidth = isPic ? 7 : 3.5;
      ctx.stroke();
    }

    // 2. 竹田間道・横連絡道（破線）
    ctx.setLineDash([7, 5]);
    for (const path of BYROADS) {
      tracePath(path);
      ctx.strokeStyle = isPic ? 'rgba(115, 82, 42, 0.56)' : 'rgba(115, 82, 42, 0.25)';
      ctx.lineWidth = isPic ? 3.2 : 2;
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 3. 絵図モード時の街道名・河川名ラベル（帯の空きスペースに墨書き）
    if (isPic) {
      ctx.font = 'bold 10.5px "Yu Mincho", "Hiragino Mincho ProN", serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(92, 52, 18, 0.88)';
      const pToba = Hex.toPixel('D1');
      ctx.fillText('━━ 鳥羽街道 ━━', pToba.x, pToba.y - 24);
      const pFushimi = Hex.toPixel('E5');
      ctx.fillText('━━ 淀堤・伏見街道 ━━', pFushimi.x, pFushimi.y + 26);
      const pTakeda = Hex.toPixel('F3');
      ctx.fillStyle = 'rgba(85, 65, 32, 0.85)';
      ctx.fillText('⋯ 竹田間道 ⋯', pTakeda.x, pTakeda.y - 20);
      const pKatsura = Hex.toPixel('A1');
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fillText('桂川', pKatsura.x + 28, pKatsura.y + 4);
      const pUji = Hex.toPixel('B5');
      ctx.fillText('宇治川', pUji.x + 30, pUji.y + 4);
    }

    ctx.restore();
  }

  // 45ヘックス描画＋選択中ユニットのZOCハイライト
  function drawHexGrid(state) {
    const isPic = mapMode === 'pictorial';
    // 選択中味方ユニットの報告位置からZOC（周囲6ヘックス）を淡く強調
    let zocSet = new Set();
    if (state.selectedUnitId && !showTruthOverlay) {
      const pu = state.playerMap.units[state.selectedUnitId];
      if (pu && pu.hex) {
        zocSet = new Set(Hex.getNeighbors(pu.hex));
      }
    }

    // パス1：ヘックス下地と地形シンボル
    for (let c = 0; c < Hex.COLS; c++) {
      for (let r = 0; r < Hex.ROWS; r++) {
        const id = Hex.idFromCR(c, r);
        const cell = Data.HEX_MAP[id];
        const { x, y } = Hex.toPixel(id);
        const isSelected = state.selectedHexId === id;

        ctx.save();
        traceHex(x, y, Hex.HEX_R - 1.0);
        ctx.fillStyle = cell.color;
        ctx.fill();

        ctx.lineWidth = isSelected ? 3 : cell.isKeyPoint ? 2.2 : isPic ? 0.75 : 1.35;
        ctx.strokeStyle = isSelected
          ? '#b91c1c'
          : cell.isKeyPoint
            ? '#b45309'
            : isPic
              ? 'rgba(120, 90, 52, 0.35)'
              : cell.stroke;
        ctx.stroke();

        drawTerrainSymbol(cell, x, y);
        ctx.restore();
      }
    }

    // パス2：街道ネットワーク＆間道をヘックス下地の上に美しく重ね描き
    drawRoadOverlay();

    // パス3：ZOC枠・座標・地名・バッジ（街道の上にくっきり描画）
    for (let c = 0; c < Hex.COLS; c++) {
      for (let r = 0; r < Hex.ROWS; r++) {
        const id = Hex.idFromCR(c, r);
        const cell = Data.HEX_MAP[id];
        const { x, y } = Hex.toPixel(id);
        const isSelected = state.selectedHexId === id;
        const inZoc = zocSet.has(id) && !cell.impassable;

        ctx.save();
        if (isSelected) {
          traceHex(x, y, Hex.HEX_R - 1.5);
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#b91c1c';
          ctx.stroke();
        }

        // ZOC支配領域ハイライト（点線金枠）
        if (inZoc) {
          traceHex(x, y, Hex.HEX_R - 5);
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = 'rgba(180, 83, 9, 0.68)';
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // 座標ラベル（上部）
        ctx.fillStyle = cell.impassable
          ? 'rgba(255,255,255,0.88)'
          : isPic
            ? 'rgba(74, 50, 25, 0.62)'
            : 'rgba(55, 34, 15, 0.88)';
        ctx.font = 'bold 9.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(id, x, y - Hex.HEX_R + 13);

        // 戦術六角モードでは防御補正・移動コストを表示
        if (!isPic && !cell.impassable) {
          const statParts = [];
          if (cell.defenseBonus > 0) statParts.push(`防+${cell.defenseBonus}`);
          if (cell.moveCost > 1) statParts.push(`移${cell.moveCost}`);
          if (!cell.artilleryAllowed) statParts.push('砲×');
          if (statParts.length) {
            ctx.fillStyle = 'rgba(92, 48, 16, 0.85)';
            ctx.font = 'bold 8.5px sans-serif';
            ctx.fillText(statParts.join(' '), x, y - 4);
          }
        }

        // 主要地名（下部）
        if (cell.short) {
          ctx.fillStyle = '#241509';
          ctx.font = 'bold 11px "Yu Mincho", "Hiragino Mincho ProN", serif';
          ctx.fillText(cell.short, x, y + Hex.HEX_R - 9);
        } else if (cell.terrainId === 'marsh') {
          ctx.fillStyle = 'rgba(52, 74, 50, 0.82)';
          ctx.font = '9px sans-serif';
          ctx.fillText('湿地', x, y + Hex.HEX_R - 10);
        } else if (cell.terrainId === 'hill') {
          ctx.fillStyle = 'rgba(135, 28, 28, 0.82)';
          ctx.font = '9px sans-serif';
          ctx.fillText('高台', x, y + Hex.HEX_R - 10);
        } else if (cell.terrainId === 'bamboo') {
          ctx.fillStyle = 'rgba(60, 92, 40, 0.8)';
          ctx.font = '9px sans-serif';
          ctx.fillText('竹藪', x, y + Hex.HEX_R - 10);
        }

        // [本][要][敵]バッジ（六角形の内側に収まる座標）
        if (cell.isHq || cell.isKeyPoint || cell.isEnemyBase) {
          const bText = cell.isHq ? '本' : cell.isKeyPoint ? '要' : '敵';
          const bColor = cell.isHq ? '#4a3219' : cell.isKeyPoint ? '#b45309' : '#991b1b';
          const bx = x + 22;
          const by = y - 22;
          ctx.fillStyle = bColor;
          ctx.beginPath();
          ctx.arc(bx, by, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff8eb';
          ctx.font = 'bold 9.5px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(bText, bx, by);
        }

        ctx.restore();
      }
    }
  }

  function drawPieces(state) {
    drawnPieces = [];
    const byHex = {};
    const addToBucket = (hexId, item) => {
      if (!byHex[hexId]) byHex[hexId] = [];
      byHex[hexId].push(item);
    };

    // リプレイ指定刻があればスナップショットを参照
    const snap =
      replayTurn !== null
        ? (state.turnSnapshots || []).find((s) => s.turn === replayTurn)
        : null;

    if (showTruthOverlay) {
      const pList = snap ? snap.truthPlayers : state.truth.playerUnits;
      const eList = snap ? snap.truthEnemies : state.truth.enemyUnits;
      for (const u of pList) {
        if (u.strength <= 0) continue;
        addToBucket(u.hex, {
          kind: 'player',
          id: u.id,
          hexId: u.hex,
          short: u.short,
          subText: `${u.strength}名`,
          selected: state.selectedUnitId === u.id,
          hasTag: (state.enma[u.id]?.tags?.length || 0) > 0,
          alpha: u.routed ? 0.45 : 1
        });
      }
      for (const e of eList) {
        if (e.strength <= 0) continue;
        addToBucket(e.hex, {
          kind: 'enemy',
          id: e.id,
          hexId: e.hex,
          short: e.short,
          subText: `${e.strength}名`,
          alpha: 1
        });
      }
    } else {
      const pmUnits = snap ? snap.playerMapUnits : state.playerMap.units;
      const pmEnemies = snap ? snap.playerMapEnemies : state.playerMap.enemies;
      const refTurn = snap ? snap.turn : state.turn;

      for (const uid of Object.keys(pmUnits)) {
        const pu = pmUnits[uid];
        const age = refTurn - pu.reportedTurn;
        addToBucket(pu.hex, {
          kind: 'player',
          id: pu.id,
          hexId: pu.hex,
          short: pu.short,
          subText: age > 0 ? `${age}刻前` : '最新',
          selected: state.selectedUnitId === pu.id,
          hasTag: (state.enma[pu.id]?.tags?.length || 0) > 0,
          alpha: age >= 2 ? 0.78 : 1
        });
      }
      for (const pe of pmEnemies) {
        const age = refTurn - pe.reportedTurn;
        addToBucket(pe.hex, {
          kind: 'enemy',
          id: pe.id,
          hexId: pe.hex,
          short: pe.label,
          subText: pe.isManual ? '推測' : age > 0 ? `${age}刻前` : '目撃',
          alpha: pe.isManual ? 0.86 : Math.max(0.45, 0.9 - age * 0.14)
        });
      }
    }

    for (const hexId of Object.keys(byHex)) {
      const { x, y } = Hex.toPixel(hexId);
      const list = byHex[hexId];
      const spacing = 30;
      const startX = x - ((list.length - 1) * spacing) / 2;

      list.forEach((item, idx) => {
        const px = startX + idx * spacing;
        const py = item.kind === 'enemy' ? y - 6 : y + 2;
        drawnPieces.push({ x: px, y: py, hexId, unitId: item.kind === 'player' ? item.id : null });

        if (item.kind === 'player') {
          drawKoma(px, py, item.short, {
            fill: '#f7e6c0',
            stroke: '#4a3219',
            textColor: '#1e140a',
            alpha: item.alpha,
            selected: item.selected,
            subText: item.subText,
            hasTag: item.hasTag,
            isEnemy: false
          });
        } else {
          drawKoma(px, py, item.short, {
            fill: showTruthOverlay ? '#f5b7b1' : '#f2d4cc',
            stroke: '#8b1e1e',
            textColor: '#6e1414',
            alpha: item.alpha,
            subText: item.subText,
            isEnemy: true
          });
        }
      });
    }

    // オーバーレイ／リプレイ中のスタンプ表示
    if (showTruthOverlay || replayTurn !== null) {
      ctx.save();
      const label =
        replayTurn !== null
          ? `【衝立リプレイ：第${replayTurn}刻（${showTruthOverlay ? '真の盤面' : '次郎の盤面'}）】`
          : '【衝立オープン：真の戦況図】';
      ctx.fillStyle = showTruthOverlay ? 'rgba(185, 28, 28, 0.9)' : 'rgba(120, 53, 15, 0.9)';
      ctx.fillRect(VIEW_W - 296, 14, 278, 24);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, VIEW_W - 157, 30);
      ctx.restore();
    }
  }

  function render(state) {
    if (!ctx || !state) return;
    drawWashiBackground();
    drawHexGrid(state);
    drawPieces(state);
  }

  function hitTest(clientX, clientY) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * VIEW_W;
    const y = ((clientY - rect.top) / rect.height) * VIEW_H;

    // 駒の直接タップを優先
    let bestPiece = null;
    let bestDist = 26;
    for (const p of drawnPieces) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        bestPiece = p;
      }
    }
    if (bestPiece) {
      return { hexId: bestPiece.hexId, unitId: bestPiece.unitId };
    }

    const hexId = Hex.fromPixel(x, y);
    return hexId ? { hexId, unitId: null } : null;
  }

  return {
    init,
    resizeCanvas,
    render,
    hitTest,
    setShowTruthOverlay,
    isShowingTruthOverlay,
    setMapMode,
    getMapMode,
    setReplayTurn,
    getReplayTurn
  };
})();

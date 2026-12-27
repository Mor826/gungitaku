// コンパクト・ヘックス（9列×5行＝45マス）幾何・距離・ZOC・BFS移動範囲・側面挟撃判定
window.Gungi = window.Gungi || {};

window.Gungi.Hex = (function () {
  const COLS = 9; // A..I
  const ROWS = 5; // 1..5
  const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];

  // 描画レイアウト（860x540 Canvasに左右均等・余白最適化で収まる flat-top ヘックス）
  const HEX_R = 48;
  const ORIGIN_X = 142;
  const ORIGIN_Y = 82;
  const DX = HEX_R * 1.5;               // 72px
  const DY = Math.sqrt(3) * HEX_R;      // 約83.1px

  function idFromCR(c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
    return `${COL_LABELS[c]}${r + 1}`;
  }

  function parseId(hexId) {
    if (!hexId || typeof hexId !== 'string') return null;
    const c = COL_LABELS.indexOf(hexId[0].toUpperCase());
    const r = parseInt(hexId.slice(1), 10) - 1;
    if (c < 0 || c >= COLS || Number.isNaN(r) || r < 0 || r >= ROWS) return null;
    return { c, r };
  }

  // odd-q offset → cube座標（距離計算用）
  function offsetToCube(c, r) {
    const x = c;
    const z = r - ((c - (c & 1)) >> 1);
    const y = -x - z;
    return { x, y, z };
  }

  function distance(idA, idB) {
    const a = parseId(idA);
    const b = parseId(idB);
    if (!a || !b) return 99;
    const ca = offsetToCube(a.c, a.r);
    const cb = offsetToCube(b.c, b.r);
    return Math.max(Math.abs(ca.x - cb.x), Math.abs(ca.y - cb.y), Math.abs(ca.z - cb.z));
  }

  // 隣接する最大6ヘックスのID配列を返す（odd-q flat-top）
  function getNeighbors(hexId) {
    const p = parseId(hexId);
    if (!p) return [];
    const { c, r } = p;
    const isOdd = (c & 1) === 1;
    const dirs = isOdd
      ? [
          [0, -1], [1, 0], [1, 1],
          [0, 1], [-1, 1], [-1, 0]
        ]
      : [
          [0, -1], [1, -1], [1, 0],
          [0, 1], [-1, 0], [-1, -1]
        ];
    const res = [];
    for (const [dc, dr] of dirs) {
      const nid = idFromCR(c + dc, r + dr);
      if (nid) res.push(nid);
    }
    return res;
  }

  // Canvas論理座標上のヘックス中心 (x, y)
  function toPixel(hexId) {
    const p = parseId(hexId);
    if (!p) return { x: 0, y: 0 };
    const x = ORIGIN_X + p.c * DX;
    const y = ORIGIN_Y + p.r * DY + ((p.c & 1) ? DY / 2 : 0);
    return { x, y };
  }

  // クリック論理座標から最寄りヘックスIDを取得
  function fromPixel(px, py) {
    let bestId = null;
    let bestDist = HEX_R * 1.05;
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        const id = idFromCR(c, r);
        const pt = toPixel(id);
        const d = Math.hypot(pt.x - px, pt.y - py);
        if (d < bestDist) {
          bestDist = d;
          bestId = id;
        }
      }
    }
    return bestId;
  }

  // 指定陣営の敵部隊が張っているZOC（敵の現在ヘックス＋隣接ヘックス）のSetを返す
  function computeEnemyZocSet(enemyUnits) {
    const zoc = new Set();
    for (const e of enemyUnits) {
      if (e.strength <= 0 || e.routed) continue;
      for (const n of getNeighbors(e.hex)) {
        zoc.add(n);
      }
    }
    return zoc;
  }

  // 地形コスト＋ZOC（敵隣接で移動停止）＋砲兵制限を考慮したBFS到達可能ヘックス一覧
  function getReachableHexes(unit, hexMap, enemyUnits, allyUnits) {
    const startHex = unit.hex;
    const maxMp = unit.movePoints || (unit.isArtillery ? 1 : 2);
    const enemyZoc = computeEnemyZocSet(enemyUnits);
    const enemyOccupied = new Set(
      enemyUnits.filter((e) => e.strength > 0).map((e) => e.hex)
    );
    const allyCountAt = {};
    for (const a of allyUnits) {
      if (a.id !== unit.id && a.strength > 0) {
        allyCountAt[a.hex] = (allyCountAt[a.hex] || 0) + 1;
      }
    }

    // 結果Map: hexId -> { cost, entersZoc, isEnemyHex, isFlank }
    const bestCost = { [startHex]: 0 };
    const queue = [{ hex: startHex, cost: 0, stoppedByZoc: false }];

    while (queue.length) {
      const curr = queue.shift();
      if (curr.stoppedByZoc) continue;

      for (const nextId of getNeighbors(curr.hex)) {
        const cell = hexMap[nextId];
        if (!cell || cell.impassable) continue;
        if (unit.isArtillery && !cell.artilleryAllowed) continue;
        // 同一ヘックスの味方スタック上限は2隊まで
        if ((allyCountAt[nextId] || 0) >= 2) continue;

        // 街道沿いならコスト1、湿地・竹藪はコスト2（ただしMP上限内の1歩目は最低移動保証）
        let stepCost = cell.moveCost || 1;
        if (curr.cost === 0 && stepCost > maxMp) stepCost = maxMp;

        const nextCost = curr.cost + stepCost;
        if (nextCost > maxMp) continue;

        // 敵が居るヘックスへの突入は白兵/歩兵のみ許可（砲兵は突入不可）
        const isEnemyHex = enemyOccupied.has(nextId);
        if (isEnemyHex && unit.isArtillery) continue;

        const entersZoc = enemyZoc.has(nextId) || isEnemyHex;

        if (bestCost[nextId] === undefined || nextCost < bestCost[nextId]) {
          bestCost[nextId] = nextCost;
          queue.push({ hex: nextId, cost: nextCost, stoppedByZoc: entersZoc });
        }
      }
    }

    return Object.keys(bestCost).map((hid) => ({
      hex: hid,
      cost: bestCost[hid],
      entersZoc: enemyZoc.has(hid),
      isEnemyHex: enemyOccupied.has(hid)
    }));
  }

  // 挟撃・側面攻撃の判定（対象敵ヘックスに隣接する味方が2隊以上、または1ヘックス以上の挟み込み）
  function countFlankingAllies(targetHex, allyUnits) {
    const neighbors = new Set([targetHex, ...getNeighbors(targetHex)]);
    return allyUnits.filter((u) => u.strength > 0 && !u.routed && neighbors.has(u.hex)).length;
  }

  return {
    COLS,
    ROWS,
    HEX_R,
    idFromCR,
    parseId,
    distance,
    getNeighbors,
    toPixel,
    fromPixel,
    computeEnemyZocSet,
    getReachableHexes,
    countFlankingAllies
  };
})();

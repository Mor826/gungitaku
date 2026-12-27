// 第1会戦『鳥羽・伏見の戦い』45ヘックス地形・部隊・増援（桑名/津）・定型文チップ・和歌短冊・見本リプレイ（Ver 0.3.0）
window.Gungi = window.Gungi || {};

window.Gungi.Data = (function () {
  const { Hex } = window.Gungi;

  // 地形マスタ
  const TERRAINS = {
    hq:     { id: 'hq',     label: '城郭・本陣',   defenseBonus: 20, moveCost: 1, artilleryAllowed: true,  impassable: false, color: '#e6cfa3', stroke: '#6b4226' },
    road:   { id: 'road',   label: '街道',         defenseBonus: 0,  moveCost: 1, artilleryAllowed: true,  impassable: false, color: '#f3e5c3', stroke: '#8c6943' },
    bridge: { id: 'bridge', label: '狭隘橋梁',     defenseBonus: 12, moveCost: 1, artilleryAllowed: true,  impassable: false, color: '#f2d99b', stroke: '#a16207' },
    bamboo: { id: 'bamboo', label: '竹藪・伏兵地', defenseBonus: 15, moveCost: 2, artilleryAllowed: true,  impassable: false, color: '#d7e3c4', stroke: '#5d7a47' },
    marsh:  { id: 'marsh',  label: '泥濘湿地',     defenseBonus: 8,  moveCost: 2, artilleryAllowed: false, impassable: false, color: '#cbd9c7', stroke: '#60745d' },
    urban:  { id: 'urban',  label: '市街地・要害', defenseBonus: 15, moveCost: 1, artilleryAllowed: true,  impassable: false, color: '#ecd5be', stroke: '#92400e', civilianArea: true },
    hill:   { id: 'hill',   label: '高台・坂道',   defenseBonus: 20, moveCost: 2, artilleryAllowed: true,  impassable: false, color: '#e6c6b8', stroke: '#991b1b', isHighGround: true },
    plain:  { id: 'plain',  label: '田畑・平地',   defenseBonus: 0,  moveCost: 1, artilleryAllowed: true,  impassable: false, color: '#efe7cf', stroke: '#a59373' },
    river:  { id: 'river',  label: '河川（通行不可）', defenseBonus: 0, moveCost: 99, artilleryAllowed: false, impassable: true, color: '#9abbd0', stroke: '#5a829c' }
  };

  // 9列(A..I) × 5行(1..5) の45ヘックス鳥羽伏見マップを構築
  function buildHexMap() {
    const layout = {
      // A列（西端：淀城本陣・山崎口）
      A1: { t: 'river',  area: '桂川' },
      A2: { t: 'river',  area: '桂川合流' },
      A3: { t: 'hq',     area: '淀城（幕府本陣）', short: '淀城', isHq: true },
      A4: { t: 'road',   area: '淀南口' },
      A5: { t: 'road',   area: '山崎・橋本口', short: '山崎口', note: '津藩（藤堂家）方面への街道' },

      // B列（淀小橋・淀堤入口）
      B1: { t: 'river',  area: '桂川北' },
      B2: { t: 'bridge', area: '淀小橋・鳥羽口', short: '淀小橋' },
      B3: { t: 'plain',  area: '淀東郊' },
      B4: { t: 'road',   area: '淀堤入口', short: '淀堤' },
      B5: { t: 'river',  area: '宇治川西' },

      // C列（下鳥羽・千両松）
      C1: { t: 'road',   area: '鳥羽街道西' },
      C2: { t: 'bamboo', area: '下鳥羽竹藪', short: '下鳥羽' },
      C3: { t: 'marsh',  area: '鳥羽南湿地' },
      C4: { t: 'road',   area: '千両松（淀堤）', short: '千両松' },
      C5: { t: 'river',  area: '宇治川中' },

      // D列（赤池手前・中書島西）
      D1: { t: 'road',   area: '赤池西口' },
      D2: { t: 'bamboo', area: '赤池南竹藪' },
      D3: { t: 'marsh',  area: '竹田西湿地' },
      D4: { t: 'plain',  area: '中書島西' },
      D5: { t: 'road',   area: '中書島堤防', short: '中書島' },

      // E列（赤池・竹田間道）
      E1: { t: 'bamboo', area: '赤池（鳥羽街道）', short: '赤池' },
      E2: { t: 'plain',  area: '竹田北農道' },
      E3: { t: 'marsh',  area: '竹田・湿地間道', short: '竹田間道' },
      E4: { t: 'plain',  area: '伏見西田畑' },
      E5: { t: 'road',   area: '伏見街道中' },

      // F列（小枝橋西・伏見西口）
      F1: { t: 'road',   area: '小枝橋西詰' },
      F2: { t: 'marsh',  area: '竹田東湿地' },
      F3: { t: 'bamboo', area: '竹田竹林' },
      F4: { t: 'urban',  area: '伏見西市街' },
      F5: { t: 'urban',  area: '伏見南町' },

      // G列（2大勝利要衝：小枝橋 G1 ＆ 伏見奉行所 G4）
      G1: { t: 'bridge', area: '小枝橋', short: '小枝橋', isKeyPoint: true },
      G2: { t: 'bamboo', area: '鳥羽南竹林' },
      G3: { t: 'plain',  area: '竹田街道口' },
      G4: { t: 'urban',  area: '伏見奉行所', short: '伏見奉行所', isKeyPoint: true },
      G5: { t: 'urban',  area: '京橋市街' },

      // H列（前線間の坂道・緩衝帯）
      H1: { t: 'road',   area: '城南宮参道' },
      H2: { t: 'plain',  area: '竹田東郊' },
      H3: { t: 'bamboo', area: '墨染裏道' },
      H4: { t: 'hill',   area: '御香宮坂道', short: '御香宮坂' },
      H5: { t: 'urban',  area: '桃山南麓' },

      // I列（敵前線陣地：城南宮 I1 ＆ 御香宮 I4）
      I1: { t: 'hill',   area: '城南宮', short: '城南宮', isEnemyBase: true },
      I2: { t: 'plain',  area: '洛南街道' },
      I3: { t: 'road',   area: '竹田街道北' },
      I4: { t: 'hill',   area: '御香宮（高台砲陣）', short: '御香宮', isEnemyBase: true },
      I5: { t: 'hill',   area: '桃山高台' }
    };

    const map = {};
    for (let c = 0; c < Hex.COLS; c++) {
      for (let r = 0; r < Hex.ROWS; r++) {
        const id = Hex.idFromCR(c, r);
        const def = layout[id] || { t: 'plain', area: `区画${id}` };
        const ter = TERRAINS[def.t];
        map[id] = {
          id,
          col: c,
          row: r,
          terrainId: ter.id,
          terrain: ter.label,
          defenseBonus: ter.defenseBonus,
          moveCost: ter.moveCost,
          artilleryAllowed: ter.artilleryAllowed,
          impassable: ter.impassable,
          civilianArea: Boolean(ter.civilianArea),
          isHighGround: Boolean(ter.isHighGround),
          color: ter.color,
          stroke: ter.stroke,
          name: def.area,
          short: def.short || '',
          note: def.note || '',
          isHq: Boolean(def.isHq),
          isKeyPoint: Boolean(def.isKeyPoint),
          isEnemyBase: Boolean(def.isEnemyBase)
        };
      }
    }
    return map;
  }

  const HEX_MAP = buildHexMap();

  return {
    SCENARIO: {
      id: 'toba_fushimi_hex',
      title: '軍議卓：鳥羽伏見の戦い',
      subtitle: '略式図上演習 — 幕末編（慶応四年正月三日）',
      intro:
        '慶応四年・幕府軍の大勝により徳治の世が続いた「もう一つの21世紀」——高等予備学校のOB会館で、あなた（次郎）は悪友と卓上図上演習『鳥羽伏見の戦い』を囲んでいる。' +
        '盤面はZOC（支配領域）ありの45ヘックス古地図。戦線の隙間を突く側面突破、時刻合わせの二隊協同作戦、そして中盤の桑名藩・津藩（藤堂家）の去就が勝敗と『徳』を分ける！',
      turnLabels: [
        '開戦前（軍議）',
        '第一刻（申の刻・夕暮れ）',
        '第二刻（酉の刻・開戦の硝煙）',
        '第三刻（戌の刻・夜戦突入）',
        '第四刻（亥の刻・桑名藩到着）',
        '第五刻（子の刻・津藩の去就）',
        '第六刻（丑の刻・土佐藩の去就）',
        '第七刻（寅の刻・黎明の決戦）',
        '第八刻（卯の刻・勝敗の行方）'
      ],
      hqHex: 'A3',
      victoryHexes: ['G1', 'G4'],       // 小枝橋 & 伏見奉行所
      breakthroughHexes: ['I1', 'I4']   // 城南宮 or 御香宮奪取で即大勝
    },

    TERRAINS,
    HEX_MAP,

    // 幕府軍（初期4部隊）
    PLAYER_UNITS: [
      {
        id: 'U_DENSHU',
        name: '幕府伝習隊',
        short: '伝習',
        commander: '大鳥 圭介（代理指揮官）',
        weapon: 'ミニエー銃（洋式歩兵・移動2・射程1〜2）',
        unitType: 'infantry',
        movePoints: 2,
        rangeMax: 2,
        isArtillery: false,
        startHex: 'E1',
        maxStrength: 300,
        morale: 80,
        ammo: 100,
        publicNote: 'フランス式調練の精鋭洋式歩兵。射撃戦と時刻合わせ連携に強い。',
        baseTraits: { courage: 78, ambition: 32, autonomy: 25, modernTactics: 90, benevolence: 72 },
        defaultOrder: '赤池（E1）の竹藪に散開し、小枝橋方面の薩摩先鋒を射撃で足止めせよ。'
      },
      {
        id: 'U_AIZU',
        name: '会津藩本隊',
        short: '会津',
        commander: '佐川 官兵衛（先鋒隊長）',
        weapon: 'ゲベール銃・槍隊（混成・移動2・射程1）',
        unitType: 'infantry',
        movePoints: 2,
        rangeMax: 1,
        isArtillery: false,
        startHex: 'G4',
        maxStrength: 350,
        morale: 90,
        ammo: 90,
        publicNote: '士気極めて高い主力藩兵。近接防御は最強クラスだが遠距離砲火に脆い。',
        baseTraits: { courage: 86, ambition: 58, autonomy: 52, modernTactics: 24, benevolence: 68 },
        defaultOrder: '伏見奉行所（G4）の防備を固め、民家延焼を防ぎつつ敵襲に備えよ。'
      },
      {
        id: 'U_SHINSEN',
        name: '新選組',
        short: '新選',
        commander: '土方 歳三（前線指揮）',
        weapon: '抜刀隊・短銃（白兵特化・移動3・射程1）',
        unitType: 'shock',
        movePoints: 3,
        rangeMax: 1,
        isArtillery: false,
        startHex: 'F4',
        maxStrength: 150,
        morale: 95,
        ammo: 80,
        publicNote: '機動3の高速白兵部隊。ZOCの隙間を縫う裏取りと協同突撃が絶大。',
        baseTraits: { courage: 92, ambition: 88, autonomy: 84, modernTactics: 48, benevolence: 35 },
        defaultOrder: '伏見西（F4）より竹田間道（E3）方面へ機動し、迂回する敵の側面を衝け。'
      },
      {
        id: 'U_ARTY',
        name: '幕府砲兵隊',
        short: '砲兵',
        commander: '安藤 砲兵頭',
        weapon: '四斤山砲4門（野砲・移動1・射程2〜3）',
        unitType: 'artillery',
        movePoints: 1,
        rangeMax: 3,
        isArtillery: true,
        startHex: 'B2',
        maxStrength: 120,
        morale: 70,
        ammo: 100,
        publicNote: '長射程の洋式野砲。湿地進入不可。白兵突撃に極端に脆い。',
        baseTraits: { courage: 26, ambition: 45, autonomy: 62, modernTactics: 74, benevolence: 55 },
        defaultOrder: '淀小橋（B2）または千両松（C4）へ展開し、危うき方面へ遠距離支援砲撃を行え。'
      }
    ],

    // 増援ユニット定義（第4刻：桑名藩 ／ 第5刻：津藩［戦況×徳で陣営分岐！］）
    REINFORCEMENTS: {
      KUWANA: {
        id: 'U_KUWANA',
        name: '桑名藩・雷神隊',
        short: '桑名',
        commander: '立見 鑑三郎（雷神隊長）',
        weapon: '洋式歩兵・山砲（強行軍・移動3・射程2）',
        unitType: 'infantry',
        movePoints: 3,
        rangeMax: 2,
        isArtillery: false,
        startHex: 'C4',
        maxStrength: 200,
        morale: 92,
        ammo: 100,
        publicNote: '京都所司代・松平定敬の精鋭援軍。淀城から千両松（C4）まで急行済で即座に前線へ投入可能。',
        baseTraits: { courage: 88, ambition: 55, autonomy: 40, modernTactics: 85, benevolence: 75 },
        defaultOrder: '千両松（C4）より伏見・竹田間道方面の前線へ急行し、危うき戦線を支援せよ。'
      },
      TSU_ALLY: {
        id: 'U_TSU',
        name: '津藩・藤堂勢',
        short: '津藩',
        commander: '藤堂 采女',
        weapon: '洋式銃・野砲混成（急行・移動3・射程2）',
        unitType: 'infantry',
        movePoints: 3,
        rangeMax: 2,
        isArtillery: false,
        startHex: 'D5',
        maxStrength: 180,
        morale: 82,
        ammo: 100,
        publicNote: '公儀の仁徳に応えて山崎口より中書島堤防（D5）へ急行合流した藤堂家の援軍。',
        baseTraits: { courage: 70, ambition: 50, autonomy: 35, modernTactics: 72, benevolence: 78 },
        defaultOrder: '中書島（D5）より伏見街道・竹田間道方面へ急進し、幕府軍の右翼を援護せよ。'
      },
      TSU_ENEMY: {
        id: 'E_TSU',
        name: '津藩・裏切り砲兵隊',
        short: '津藩',
        weapon: '洋式銃・山砲（移動2・射程2）',
        unitType: 'infantry',
        movePoints: 2,
        rangeMax: 2,
        isArtillery: false,
        startHex: 'A5',
        maxStrength: 180,
        morale: 82,
        ammo: 100,
        doctrine: '山崎口（A5）から淀城（A3）の無防備な南西側面へ奇襲砲撃＆急襲を仕掛ける！'
      },
      SATSUMA_YUGEKI: {
        id: 'E_SATSUMA_YUGEKI',
        name: '薩摩藩・遊撃隊',
        short: '薩遊',
        weapon: 'ミニエー銃・機動遊撃（移動3・射程2）',
        unitType: 'infantry',
        movePoints: 3,
        rangeMax: 2,
        isArtillery: false,
        startHex: 'I5',
        maxStrength: 180,
        morale: 90,
        ammo: 100,
        doctrine: '桃山高台（I5）から伏見南翼（G5・F5）へ鋭く食い込み、幕府右翼を崩す激戦モード専用精鋭！'
      },
      TOSA_ENEMY: {
        id: 'E_TOSA',
        name: '土佐藩・迅衝隊',
        short: '土佐',
        weapon: 'スナイドル銃・精鋭歩兵（移動2・射程2）',
        unitType: 'infantry',
        movePoints: 2,
        rangeMax: 2,
        isArtillery: false,
        startHex: 'I2',
        maxStrength: 200,
        morale: 88,
        ammo: 100,
        doctrine: '第6刻まで日和見を続けた後、洛南街道（I2）より薩長方へ後出し参戦！鳥羽・竹田方面へ雪崩れ込む。'
      }
    },

    // 薩長軍（初期3部隊＋3種の作戦ドクトリンを毎卓ランダム選出）
    ENEMY_UNITS: [
      {
        id: 'E_SATSUMA',
        name: '薩摩藩・一番隊',
        short: '薩摩',
        weapon: 'ミニエー銃・四斤山砲（移動2・射程2）',
        unitType: 'infantry',
        movePoints: 2,
        rangeMax: 2,
        isArtillery: false,
        startHex: 'I1',
        maxStrength: 280,
        morale: 88,
        ammo: 100,
        doctrine: '鳥羽街道（G1→E1→B2→A3）を圧迫し、砲撃と射撃で幕府前線を押し潰す。'
      },
      {
        id: 'E_CHOSHU',
        name: '長州藩・奇兵隊',
        short: '奇兵',
        weapon: '最新スナイドル銃（移動3・射程2）',
        unitType: 'infantry',
        movePoints: 3,
        rangeMax: 2,
        isArtillery: false,
        startHex: 'I3',
        maxStrength: 240,
        morale: 85,
        ammo: 100,
        doctrine: 'ZOCの隙間（竹田湿地E3・下鳥羽C2・千両松C4）を縫って側面突破し、砲兵や淀城本陣の裏を狙う。'
      },
      {
        id: 'E_ARTY',
        name: '御香宮・薩摩砲兵',
        short: '敵砲',
        weapon: 'アームストロング砲（移動1・射程3）',
        unitType: 'artillery',
        movePoints: 1,
        rangeMax: 3,
        isArtillery: true,
        startHex: 'I4',
        maxStrength: 110,
        morale: 85,
        ammo: 100,
        doctrine: '御香宮高台（I4）から伏見奉行所（G4）や竹田方面へ長射程砲撃を加え続ける。'
      }
    ],

    // 敵ドクトリン（毎卓ランダムで1つ選ばれ、リプレイ性を強化）
    ENEMY_DOCTRINES: [
      { id: 'flank_marsh', name: '竹田間道・側面突破型', desc: '長州奇兵隊がZOCの隙間を縫って竹田湿地（E3→C3→A3）から淀城本陣の裏を狙う。' },
      { id: 'toba_hammer', name: '鳥羽街道・一点突破型', desc: '薩摩・長州が北の鳥羽街道（G1→E1→B2）へ戦力を集中し、伝習隊を一気に押し潰す。' },
      { id: 'fushimi_siege', name: '御香宮・伏見包囲消耗型', desc: '御香宮の砲撃と奇兵隊の挟撃で伏見奉行所（G4）の会津勢を徹底的に削り落とす。' }
    ],

    // 伝令要員
    MESSENGERS: [
      {
        id: 'M_VETERAN',
        name: '熟練早馬・源蔵',
        short: '早馬・源蔵',
        speedBonus: 0,
        publicTrait: '冷静な目利き（【伝令所見】で客観報告。書状・小荷駄は次刻着）',
        hiddenTrait: '剛胆・熟練',
        hiddenBehavior: '砲火の中でも冷静に戦況を観察し、隊長の主観報告とは別に「伝令の客観所見」を1行添える。'
      },
      {
        id: 'M_ROOKIE',
        name: '健脚伝令・健太',
        short: '健脚・健太',
        speedBonus: 1,
        publicTrait: '無類の健脚（書状・小荷駄も今刻即着！ 激戦地でパニック誤報の恐れ）',
        hiddenTrait: '健脚・パニック体質',
        hiddenBehavior: '書状・小荷駄も今刻中に届け切るが、交戦地帯から帰還すると興奮して敵兵力やヘックス名を言い間違えやすい。'
      }
    ],

    // 開戦前軍議プリセット
    PRESET_PLANS: [
      {
        id: 'balanced',
        label: '堅実防戦（史実・ZOC戦線）',
        orders: {
          U_DENSHU: '赤池（E1）の竹藪に散開し、鳥羽街道をZOCで封鎖せよ。無理な前進は禁ず。',
          U_AIZU: '伏見奉行所（G4）を守りつつ民家延焼を防げ。坂道への無謀な突撃は控えよ。',
          U_SHINSEN: '竹田間道（E3）へ進出し、中央の隙間を塞いで長州の側面突破を奇襲せよ。',
          U_ARTY: '千両松（C4）へ展開し、伏見奉行所方面を遠距離砲撃で援護せよ。'
        }
      },
      {
        id: 'coop_strike',
        label: '二隊協同・竹田挟撃策',
        orders: {
          U_DENSHU: '第2刻に新選組が竹田間道（E3）へ突撃するのに合わせ、北（E1/F2）から援護射撃せよ。',
          U_AIZU: '伏見奉行所（G4）を死守し、御香宮の敵を正面に釘付けにせよ。',
          U_SHINSEN: '第2刻に伝習隊の援護射撃に合わせて竹田間道（E3）の敵へ協同突撃せよ。',
          U_ARTY: '淀小橋（B2）から鳥羽・竹田方面へ長距離援護砲撃を行え。'
        }
      },
      {
        id: 'fushimi_push',
        label: '御香宮奪取（速攻決戦）',
        orders: {
          U_DENSHU: '小枝橋（G1）へ進出して鳥羽街道を完全に塞げ。',
          U_AIZU: '伏見奉行所（G4）から御香宮坂道（H4）へ圧力をかけ敵砲兵を引きつけよ。',
          U_SHINSEN: '墨染裏道（H3）経由で御香宮（I4）の敵砲陣を側面奇襲せよ。',
          U_ARTY: '千両松（C4）より御香宮の高台陣地へ対砲兵戦を挑め。'
        }
      }
    ],

    // 本戦の伝令作成用：ワンタップ定型文チップ（ライト層＆スマホの白紙恐怖を解消！）
    QUICK_ORDER_CHIPS: [
      { label: '⚔ 前進・要衝確保', text: '小枝橋（G1）または前方要衝へ前進し、戦線を押し上げよ。' },
      { label: '🛡 現陣地を死守', text: '現在地を死守しZOCで敵の突破を阻め。民家延焼と無益な玉砕は厳禁。' },
      { label: '🌿 竹田間道へ迂回', text: '竹田間道（E3）の隙間へ機動し、敵の側面・背後を衝け。' },
      { label: '🤝 次刻に二隊協同', text: '次刻、味方主力と時刻を合わせて竹田・前線へ協同支援（連携）を行え。' },
      { label: '↩ 本陣方面へ後退', text: '無理な交戦を避け、淀城（A3）・淀小橋（B2）方面へ整然と後退して戦線を立て直せ。' },
      { label: '📦 弾薬補給と継戦', text: '小荷駄隊の弾薬を受領し、士気を整えて射撃線を維持せよ。' }
    ],

    // 敗者の余興：和紙短冊・和歌メーカーのパーツ（選択式＋自由記述OK）
    WAKA_PARTS: {
      kami: [
        '淀川の 霧にまぎれて 陣崩れ',
        '新選組 止める間もなく 駆け抜けて',
        '砲兵の 腰が引けつつ 夜が明ける',
        '小枝橋 竹藪ぬけて 敵の影',
        '伝令の 健太の声に 惑わされ'
      ],
      shimo: [
        '明日の稟議は 勘弁してくれ',
        '津藩の裏切り 夢であってくれ',
        '馬術の試験じゃ 勝てたはずなのに',
        '次の一卓で 必ず返すぞ',
        '徳の足りなき わが采配かな'
      ]
    },

    // オフラインでもAI裁定の面白さが伝わる「名勝負AIリプレイ見本」
    SAMPLE_AI_REPLAY: {
      title: '【見本】Gemini AI自由裁定・名勝負ハイライト（第4刻・二隊協同＆奇策）',
      playerOrders: [
        '伝習隊へ（書状・源蔵）：「第4刻、北風の硝煙に乗せて竹田間道へ援護射撃せよ。新選組の突撃に合わせよ。」',
        '新選組へ（書状・健太）：「第4刻まで絶対に待つな、いや待て！伝習隊の斉射を合図に竹田間道の長州側面へ斬り込め！」'
      ],
      diceRoll: '新選組：素出目 86 ＋ 補正 +20（二隊協同 +15 / 北風の硝煙奇策 +5）＝ 達成 106（協同クリティカル 85+ 発動！）',
      gmQuote: '高瀬 GM：「おいおい次郎！ 直筆書状で新選組のフライングを抑え込んで、第4刻ドンピシャで伝習隊と挟撃決めたな！ しかも北風の硝煙利用で奇策ボーナス +5 だ！ 素出目『86』、協同クリティカル炸裂だぞ！！」',
      report: '新選組（健太）：「総督殿！ 伝習隊の銃声を合図に泥の中より斬り込み、長州奇兵隊を真っ二つに引き裂きましたぞ！（なお敵は五千ほどおりましたが皆逃げました！）」'
    }
  };
})();

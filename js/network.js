/* =========================================================
 * network.js — 社交接觸網絡與傳染模擬（與畫面無關，可在 Node 測試）
 *  節點 Node = 學生；連線 Edge = 接觸關係（一條連線可同時屬於多種情境）
 *  情境 ctx：seat 座位、friend 好友/下課、club 社團、cram 補習班
 *  NPC 疾病狀態（遊戲化，非醫學）：
 *    S 健康 → E 潛伏 → I 有症狀仍到校 → H 請假在家 → R 康復
 * ========================================================= */
(function (G) {
  'use strict';

  // ---------- 可重現的亂數（種子碼：同一個種子 = 同一個開局） ----------
  function makeRng(seed) {
    let a = seed >>> 0;
    const rng = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    rng.int = (n) => Math.floor(rng() * n);
    rng.pick = (arr) => arr[Math.floor(rng() * arr.length)];
    rng.shuffle = (arr) => {
      const b = arr.slice();
      for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
      return b;
    };
    return rng;
  }

  // ---------- 疾病參數（遊戲化數值） ----------
  const DISEASE = {
    flu:    { name: '流感',   beta: 0.18, incub: 2, color: '#f08c2e' },
    entero: { name: '腸病毒', beta: 0.12, incub: 3, color: '#9b5de5' }
  };

  const SURN = '陳林黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴周徐蘇葉莊呂江何蕭羅'.split('');
  const GIVEN = ['子晴', '宇翔', '品妍', '承恩', '語彤', '冠廷', '芷瑄', '柏宇', '思妤', '彥廷', '詠晴', '昱辰',
    '宥蓁', '俊傑', '佳穎', '睿哲', '以恩', '書豪', '心妍', '子睿', '雨萱', '柏翰', '欣妤', '允澤', '若涵',
    '奕廷', '采潔', '品睿', '亮均', '沛恩', '冠宇', '郁婷', '宸宇', '妍希', '哲維', '怡君', '定謙', '可芸',
    '祐銘', '禹彤', '承翰', '亭妤', '瑋哲', '巧筠', '振宇', '晏如', '孟儒', '詩涵', '博鈞'];
  const CLUBS = ['熱音社', '籃球社', '桌遊社', '童軍社', '科學研究社'];

  // 固定 NPC（劇情角色，對應網絡中的特殊節點）
  const NPC = {
    ahao:    { id: 'c1', name: '阿豪', role: '同桌鄰居／高接觸節點' },
    xiaoya:  { id: 'c2', name: '小雅', role: '社團幹部／跨班橋樑節點' },
    monitor: { id: 'c3', name: '班長', role: '高警覺節點' },
    xiaoan:  { id: 'c4', name: '小安', role: '好朋友／補習班同伴' }
  };

  const ROWS = 5, COLS = 6; // 8 年 3 班：5 排 × 6 行 = 30 個座位

  function edgeKey(a, b) { return a < b ? a + '|' + b : b + '|' + a; }

  function addEdge(net, a, b, ctx, w) {
    if (a === b) return;
    const k = edgeKey(a, b);
    if (!net.edges[k]) net.edges[k] = { a: a < b ? a : b, b: a < b ? b : a, ctx: {} };
    net.edges[k].ctx[ctx] = Math.max(net.edges[k].ctx[ctx] || 0, w);
  }

  /** 建立一個隨機的班級網絡 */
  function build(rng) {
    const used = new Set(Object.values(NPC).map((n) => n.name));
    const genName = () => {
      for (let k = 0; k < 300; k++) { const n = rng.pick(SURN) + rng.pick(GIVEN); if (!used.has(n)) { used.add(n); return n; } }
      return '同學' + used.size;
    };
    const net = { nodes: {}, edges: {}, order: [], club: rng.pick(CLUBS), cls: 1.0, transmissions: [] };
    const add = (id, group, extra) => {
      net.nodes[id] = Object.assign({ id, group, name: null, state: 'S', disease: null, timer: 0, masked: false,
        sus: 0.8 + rng() * 0.4, infectedBy: null, infectedStep: null, zero: false, everInfected: false, seat: null }, extra || {});
      if (!net.nodes[id].name) net.nodes[id].name = genName();
      net.order.push(id);
    };

    add('P', 'class', { name: '你', isPlayer: true, sus: 1 });
    for (let i = 1; i < ROWS * COLS; i++) add('c' + i, 'class');
    Object.values(NPC).forEach((n) => { net.nodes[n.id].name = n.name; net.nodes[n.id].npc = n.role; });
    net.nodes.c1.sus = 1.3;                         // 阿豪：衛生習慣差
    net.nodes.c3.sus = 0.5; net.nodes.c3.masked = true; // 班長：隨身口罩
    for (let i = 1; i <= 8; i++) add('k' + i, 'club', { klass: rng.pick(['7', '8', '9']) + '年' + rng.pick([1, 2, 4, 5, 6, 7]) + '班' });
    for (let i = 1; i <= 6; i++) add('b' + i, 'cram');

    const classIds = net.order.filter((id) => net.nodes[id].group === 'class');
    const others = classIds.filter((id) => id !== 'P');
    const plain = others.filter((id) => !['c1', 'c2', 'c3', 'c4'].includes(id));

    // 隨機座位
    rng.shuffle(classIds).forEach((id, idx) => { net.nodes[id].seat = [Math.floor(idx / COLS), idx % COLS]; });

    // 好友圈：玩家—小安—阿豪
    ['c4', 'c1'].forEach((id) => addEdge(net, 'P', id, 'friend', 0.7));
    addEdge(net, 'c1', 'c4', 'friend', 0.6);
    // 阿豪：高接觸節點，跟很多人都熟
    rng.shuffle(plain).slice(0, 8).forEach((id) => addEdge(net, 'c1', id, 'friend', 0.7));
    // 一般小團體
    let rest = rng.shuffle(plain);
    while (rest.length >= 3) {
      const g = rest.slice(0, Math.min(rest.length, 3 + rng.int(3)));
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (rng() < 0.8) addEdge(net, g[i], g[j], 'friend', 0.6);
      rest = rest.slice(g.length);
    }
    // 班長跟幾位同學有聯絡
    rng.shuffle(plain).slice(0, 4).forEach((id) => addEdge(net, 'c3', id, 'friend', 0.4));

    // 社團：小雅是橋樑，連接所有外班成員
    const clubOut = net.order.filter((id) => net.nodes[id].group === 'club');
    const clubClass = rng.shuffle(plain).slice(0, 2);
    net.clubMembers = ['P', 'c2'].concat(clubClass, clubOut);
    clubOut.forEach((id) => addEdge(net, 'c2', id, 'club', 0.8));
    clubClass.forEach((id) => addEdge(net, 'c2', id, 'club', 0.7));
    for (let i = 0; i < clubOut.length; i++) for (let j = i + 1; j < clubOut.length; j++) if (rng() < 0.35) addEdge(net, clubOut[i], clubOut[j], 'club', 0.6);
    addEdge(net, 'P', 'c2', 'club', 0.7);
    rng.shuffle(clubOut).slice(0, 3).forEach((id) => addEdge(net, 'P', id, 'club', 0.6));
    rng.shuffle(plain).slice(0, 5).forEach((id) => addEdge(net, 'c2', id, 'friend', 0.5)); // 人緣好

    // 補習班：玩家 + 小安 + 外校 6 人
    const cram = net.order.filter((id) => net.nodes[id].group === 'cram');
    net.cramMembers = ['P', 'c4'].concat(cram);
    for (let i = 0; i < cram.length; i++) for (let j = i + 1; j < cram.length; j++) if (rng() < 0.45) addEdge(net, cram[i], cram[j], 'cram', 0.6);
    cram.forEach((id) => { if (rng() < 0.6) addEdge(net, 'c4', id, 'cram', 0.6); });
    addEdge(net, 'P', 'c4', 'cram', 0.8);
    rng.shuffle(cram).slice(0, 3).forEach((id) => addEdge(net, 'P', id, 'cram', 0.6));

    rebuildSeatEdges(net);

    // ---------- 隨機生成初始疫情 ----------
    // 流感零號病人：40% 是阿豪，其餘可能是班上同學或社團外班成員
    const r = rng();
    const fluZero = r < 0.4 ? 'c1' : r < 0.7 ? rng.pick(plain) : rng.pick(clubOut);
    infect(net, fluZero, 'flu', null, 0);
    net.nodes[fluZero].timer = 1; net.nodes[fluZero].zero = true;
    // 腸病毒：75% 機率有一位潛伏者
    if (rng() < 0.75) {
      const ez = rng.pick(plain.filter((id) => id !== fluZero));
      infect(net, ez, 'entero', null, 0); net.nodes[ez].zero = true;
    }
    return net;
  }

  /** 依座位重新計算座位相鄰連線（前後左右 1.0、斜後 0.5） */
  function rebuildSeatEdges(net) {
    Object.keys(net.edges).forEach((k) => {
      delete net.edges[k].ctx.seat;
      if (!Object.keys(net.edges[k].ctx).length) delete net.edges[k];
    });
    const at = {};
    Object.values(net.nodes).forEach((n) => { if (n.seat) at[n.seat.join(',')] = n.id; });
    Object.values(net.nodes).forEach((n) => {
      if (!n.seat) return;
      [[0, 1, 1], [1, 0, 1], [1, 1, 0.5], [1, -1, 0.5]].forEach(([dr, dc, w]) => {
        const o = at[(n.seat[0] + dr) + ',' + (n.seat[1] + dc)];
        if (o) addEdge(net, n.id, o, 'seat', w);
      });
    });
  }

  function swapSeat(net, id, seat) {
    const me = net.nodes[id];
    const other = Object.values(net.nodes).find((n) => n.seat && n.seat[0] === seat[0] && n.seat[1] === seat[1]);
    if (other && other.id !== id) other.seat = me.seat;
    me.seat = seat.slice();
  }

  /** 玩家選座位；阿豪一定會變成同桌鄰居 */
  function chooseSeat(net, rng, mode) {
    let t;
    if (mode === 'window') t = [1 + rng.int(ROWS - 1), 0];
    else if (mode === 'center') t = [2, 2 + rng.int(2)];
    else if (mode === 'back') t = [ROWS - 1, 2 + rng.int(2)];
    else t = [0, COLS - 1];
    swapSeat(net, 'P', t);
    const side = t[1] === 0 ? 1 : -1;
    swapSeat(net, 'c1', [t[0], t[1] + side]);           // 阿豪 = 同桌
    if (mode === 'back') swapSeat(net, 'c4', [t[0], t[1] - side]); // 小安坐另一邊
    rebuildSeatEdges(net);
  }

  /** 和某位 NPC 變熟：彼此連線變粗，也認識對方的朋友 */
  function bond(net, rng, npcId) {
    addEdge(net, 'P', npcId, 'friend', 1);
    neighbors(net, npcId).filter((x) => x.e.ctx.friend && x.id !== 'P' && net.nodes[x.id].group === 'class')
      .slice(0, 3).forEach((x) => addEdge(net, 'P', x.id, 'friend', 0.5));
  }

  function infect(net, id, disease, from, step) {
    const n = net.nodes[id];
    n.state = 'E'; n.disease = disease; n.timer = 0;
    n.infectedBy = from; n.infectedStep = step; n.everInfected = true;
    if (from) net.transmissions.push({ from, to: id, step, disease });
  }

  function neighbors(net, id) {
    const out = [];
    Object.values(net.edges).forEach((e) => {
      if (e.a === id) out.push({ id: e.b, e });
      else if (e.b === id) out.push({ id: e.a, e });
    });
    return out;
  }

  function contactWeight(e, ctxW) {
    let w = 0;
    Object.keys(e.ctx).forEach((c) => { if (ctxW[c]) w = Math.max(w, e.ctx[c] * ctxW[c]); });
    return w;
  }

  const isInfectious = (n) => n.state === 'I' || (n.state === 'E' && n.timer >= 1);

  /**
   * 推進一個時間步（= 一個關卡）
   * level  : { ctx:{seat,friend,club,cram}, enteroBoost }
   * player : { exp 接觸倍率, isolated 是否在家隔離, infected 玩家是否已感染, disease }
   * 回傳玩家受到的網絡暴露 { flu, entero, sources[] }
   */
  function step(net, rng, stepNo, level, player) {
    const ctxW = level.ctx || {};
    const pexp = player.isolated ? 0 : (player.exp == null ? 1 : player.exp);
    const P = net.nodes.P;
    P.state = player.infected ? 'I' : 'S'; P.disease = player.infected ? player.disease : null;
    const newly = [];

    Object.values(net.edges).forEach((e) => {
      let w = contactWeight(e, ctxW);
      if (!w) return;
      if (e.a === 'P' || e.b === 'P') w *= pexp;
      if (!w) return;
      [[e.a, e.b], [e.b, e.a]].forEach(([src, dst]) => {
        const s = net.nodes[src], d = net.nodes[dst];
        if (!isInfectious(s) || d.state !== 'S' || d.isPlayer) return;
        let p = DISEASE[s.disease].beta * w * net.cls * d.sus;
        if (s.disease === 'entero') p *= (level.enteroBoost || 1);
        if (s.state === 'E') p *= 0.5;
        if (s.masked) p *= 0.5;
        if (d.masked) p *= 0.7;
        if (rng() < p) newly.push([dst, s.disease, src]);
      });
    });

    // 玩家的網絡暴露（交給遊戲規則轉換成「感染風險」與 Flu/Entero 點數）
    const expo = { flu: 0, entero: 0, sources: [] };
    if (pexp > 0) {
      neighbors(net, 'P').forEach(({ id, e }) => {
        const s = net.nodes[id];
        if (!isInfectious(s)) return;
        let w = contactWeight(e, ctxW) * pexp;
        if (!w) return;
        if (s.masked) w *= 0.5;
        if (s.disease === 'entero') w *= (level.enteroBoost || 1);
        if (s.state === 'E') w *= 0.5;
        expo[s.disease] += w;
        expo.sources.push({ id, disease: s.disease, w });
      });
    }

    // NPC 病程推進
    Object.values(net.nodes).forEach((n) => {
      if (n.isPlayer) return;
      if (n.state === 'E') { n.timer++; if (n.timer >= DISEASE[n.disease].incub) { n.state = 'I'; n.timer = 0; } }
      else if (n.state === 'I') { n.timer++; if (rng() < 0.4 + n.timer * 0.2) { n.state = 'H'; n.timer = 0; } }
      else if (n.state === 'H') { n.timer++; if (n.timer >= 5) { n.state = 'R'; n.timer = 0; } }
    });
    // 外班、外校的社區零星感染
    Object.values(net.nodes).forEach((n) => {
      if (n.group !== 'class' && n.state === 'S' && rng() < 0.012) infect(net, n.id, rng() < 0.7 ? 'flu' : 'entero', null, stepNo);
    });
    newly.forEach(([dst, dz, src]) => { if (net.nodes[dst].state === 'S') infect(net, dst, dz, src, stepNo); });
    return expo;
  }

  /** 讓某位 NPC 回家休息（若已發病就不再到校） */
  function sendHome(net, id) {
    const n = net.nodes[id];
    if (n.state === 'I' || n.state === 'E') { n.state = 'H'; n.timer = 0; }
    n.masked = true;
  }

  function counts(net) {
    const c = { S: 0, E: 0, I: 0, H: 0, R: 0, classEver: 0, classNow: 0, absent: 0, totalEver: 0, totalNow: 0 };
    Object.values(net.nodes).forEach((n) => {
      if (n.isPlayer) return;
      c[n.state]++;
      if (n.everInfected) c.totalEver++;
      if (n.state === 'I' || n.state === 'H') c.totalNow++;
      if (n.group === 'class') {
        if (n.everInfected) c.classEver++;
        if (n.state === 'I' || n.state === 'H') c.classNow++;
        if (n.state === 'H') c.absent++;
      }
    });
    c.classSize = ROWS * COLS - 1;
    c.cluster = Math.round(c.classEver / c.classSize * 100); // 班級群聚指標（%）
    return c;
  }

  /** 加權度中心性：每個人接觸強度的總和（找出「接觸最多的人」） */
  function degreeRank(net) {
    const deg = {};
    Object.values(net.edges).forEach((e) => {
      const w = Object.values(e.ctx).reduce((s, x) => s + x, 0);
      deg[e.a] = (deg[e.a] || 0) + w; deg[e.b] = (deg[e.b] || 0) + w;
    });
    return Object.keys(deg).map((id) => ({ id, name: net.nodes[id].name, deg: +deg[id].toFixed(2) })).sort((a, b) => b.deg - a.deg);
  }

  G.Net = { makeRng, build, chooseSeat, bond, rebuildSeatEdges, step, sendHome, counts, neighbors, degreeRank, infect, contactWeight, DISEASE, NPC, ROWS, COLS, edgeKey };
})(typeof window !== 'undefined' ? (window.CHG = window.CHG || {}) : (globalThis.CHG = globalThis.CHG || {}));

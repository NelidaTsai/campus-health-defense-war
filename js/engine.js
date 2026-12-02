/* =========================================================
 * engine.js — 遊戲規則引擎（數值計算、感染判定、結局判定）
 *  不處理畫面，可在 Node 中跑自動化測試（tests/simulate.js）。
 * ========================================================= */
(function (G) {
  'use strict';
  const STAT_KEYS = ['v', 'h', 'i', 'm', 'r'];
  const clamp = (x) => Math.max(0, Math.min(100, Math.round(x)));

  function newGame(seed) {
    const D = G.Data, N = G.Net;
    const rng = N.makeRng(seed);
    const net = N.build(rng);
    const s = {
      seed, rng, net, step: 0, levelIdx: 0,
      stats: Object.assign({}, D.START),
      flu: 0, ent: 0, cold: 0, clues: [], mission: false, quizOk: null,
      infected: false, disease: null, infectedAt: null, diagnosed: false,
      maxRisk: D.START.r, fatigue: false, isolated: false,
      reveal: { chain: false, hubs: false }, history: [], daily: [], usedEvents: [], log: [], justInfected: false
    };
    s.morning = rng.pick(D.MORNINGS);
    applyFx(s, s.morning);
    snapshotDay(s, 0);
    return s;
  }

  /** 衛生防護越高，風險上升越少（衛生 60 = 1 倍；90 = 0.7 倍；30 = 1.3 倍） */
  const hygieneFactor = (h) => Math.max(0.5, Math.min(1.4, 1.6 - h / 100));

  /** 套用一個選項/事件的數值效果，回傳實際變化量 */
  function applyFx(s, o) {
    const before = Object.assign({}, s.stats);
    ['v', 'h', 'i', 'm'].forEach((k) => { if (o[k]) s.stats[k] = clamp(s.stats[k] + o[k]); });
    if (o.r) s.stats.r = clamp(s.stats.r + (o.r > 0 ? o.r * hygieneFactor(s.stats.h) : o.r));
    if (o.flu) s.flu += o.flu;
    if (o.ent) s.ent += o.ent;
    if (o.cls) s.net.cls = +(s.net.cls * o.cls).toFixed(3);
    if (o.cold) s.cold += o.cold;
    if (o.clue && !s.clues.includes(o.clue)) s.clues.push(o.clue);
    const d = {};
    STAT_KEYS.forEach((k) => { d[k] = s.stats[k] - before[k]; });
    return d;
  }

  function currentLevel(s) { return G.Data.LEVELS[s.levelIdx]; }

  /** 這一關要顯示的 4 個選項（集滿線索時，第 9 關的 D 換成隱藏任務） */
  function optionsFor(s, level) {
    const opts = level.options.slice();
    if (level.hidden && s.clues.length >= G.Data.RULES.expertClues) opts[3] = Object.assign({ isHidden: true }, level.hidden);
    return opts;
  }

  /** 處理特殊動作 */
  function doAct(s, act) {
    if (!act) return;
    const N = G.Net;
    const [type, arg] = act.split(':');
    if (type === 'seat') N.chooseSeat(s.net, s.rng, arg);
    else if (type === 'bond') N.bond(s.net, s.rng, arg);
    else if (type === 'mask') s.net.nodes[arg].masked = true;
    else if (type === 'home') N.sendHome(s.net, arg);
    else if (type === 'reveal') s.reveal[arg] = true;
    else if (type === 'isolate') s.isolated = true;
    else if (type === 'doctor') { s.diagnosed = true; if (s.infected) s.isolated = true; }
    else if (type === 'mission') s.mission = true;
  }

  /**
   * 玩家做出選擇：套用數值 → 特殊動作 → 網絡模擬一步 → 感染判定
   * 回傳 { delta, netDelta, expo }
   */
  function choose(s, opt) {
    const D = G.Data, R = D.RULES, level = currentLevel(s);
    const before = Object.assign({}, s.stats);
    s.justInfected = false;
    s.isolated = false;
    applyFx(s, opt);
    doAct(s, opt.act);

    // 網絡模擬：接觸到有傳染力的同學 → 風險上升、累積 Flu/Entero 點數
    const expo = G.Net.step(s.net, s.rng, ++s.step, level, {
      exp: opt.exp == null ? 1 : opt.exp, isolated: s.isolated, infected: s.infected, disease: s.disease
    });
    const netRisk = Math.round((expo.flu + expo.entero) * R.networkRisk * hygieneFactor(s.stats.h));
    if (netRisk > 0) s.stats.r = clamp(s.stats.r + netRisk);
    if (expo.flu >= 0.3) s.flu += 1;
    if (expo.entero >= 0.3) s.ent += 1;

    // 每回合狀態效果
    if (s.stats.v < R.fatigueBelow) { s.fatigue = true; s.stats.i = clamp(s.stats.i - R.fatiguePenalty); } else s.fatigue = false;
    if (s.infected) { s.stats.v = clamp(s.stats.v - 6); s.stats.m = clamp(s.stats.m - 3); }
    // 放學/晚上：免疫防禦讓風險自然下降（免疫 60 → -5）
    if (level.slot === '放學' && !s.infected) s.stats.r = clamp(s.stats.r - Math.round(s.stats.i / 12));

    s.maxRisk = Math.max(s.maxRisk, s.stats.r);
    if (!s.infected && s.stats.r >= R.infectAt) {
      s.infected = true; s.justInfected = true; s.infectedAt = level.id;
      s.disease = s.ent > s.flu ? 'entero' : 'flu';
      const src = expo.sources.filter((x) => x.disease === s.disease).sort((a, b) => b.w - a.w)[0];
      const P = s.net.nodes.P;
      P.everInfected = true; P.infectedStep = s.step; P.infectedBy = src ? src.id : null;
      if (src) s.net.transmissions.push({ from: src.id, to: 'P', step: s.step, disease: s.disease });
    }

    const delta = {};
    STAT_KEYS.forEach((k) => { delta[k] = s.stats[k] - before[k]; });
    s.log.push({ level: level.id, title: level.title, choice: opt.t, hidden: !!opt.isHidden });
    if (level.slot === '放學') snapshotDay(s, level.day);
    return { delta, netRisk, expo };
  }

  /** 進入下一關；回傳是否要先跳出隨機事件 */
  function advance(s) {
    const id = currentLevel(s).id;
    s.levelIdx++;
    return G.Data.RULES.eventAfter.includes(id);
  }

  function drawEvent(s) {
    const pool = G.Data.EVENTS.map((e, i) => i).filter((i) => !s.usedEvents.includes(i));
    const idx = s.rng.pick(pool);
    s.usedEvents.push(idx);
    return G.Data.EVENTS[idx];
  }

  function chooseEvent(s, opt) {
    const d = applyFx(s, opt);
    s.maxRisk = Math.max(s.maxRisk, s.stats.r);
    return d;
  }

  function snapshotDay(s, day) {
    const c = G.Net.counts(s.net);
    s.daily.push({ day, now: c.totalNow + (s.infected ? 1 : 0), classNow: c.classNow, classEver: c.classEver, totalEver: c.totalEver, absent: c.absent, cluster: c.cluster });
  }

  /** 結局判定：依序檢查，符合就回傳 */
  function decideEnding(s) {
    const R = G.Data.RULES, st = s.stats, c = G.Net.counts(s.net);
    if (s.infected) return s.ent > s.flu ? 'gut' : 'sickLeave';
    if (s.cold >= R.waveCold || c.cluster >= R.waveCluster) return 'wave';
    if (s.clues.length >= R.expertClues && s.mission) return 'expert';
    if (['v', 'h', 'i', 'm'].every((k) => st[k] >= R.perfectAt)) return 'perfect';
    if (s.maxRisk > R.keeperPeak && st.r < R.keeperPeak) return 'keeper';
    if (st.v <= R.tiredAt || st.m <= R.tiredAt) return 'tired';
    return 'safe';
  }

  /** 第 11 關的症狀描述 */
  function symptomText(s) {
    if (s.infected) return s.disease === 'entero' ? '肚子絞痛、想吐，喉嚨還長了小水泡' : '喉嚨好痛、全身痠痛，額頭燙燙的';
    if (s.stats.r >= 50) return '有點鼻塞、頭昏昏的';
    return '有點累，可能是這週太忙了';
  }

  /** 代入文字中的標記 */
  function fill(s, text) {
    if (!text) return '';
    const c = G.Net.counts(s.net);
    const hubs = G.Net.degreeRank(s.net).filter((x) => x.id !== 'P').slice(0, 2).map((x) => x.name).join('、');
    return text.replace(/\{club\}/g, s.net.club).replace(/\{absent\}/g, Math.max(c.absent, 1))
      .replace(/\{symptom\}/g, symptomText(s)).replace(/\{morning\}/g, s.morning.t)
      .replace(/\{disease\}/g, s.disease ? G.Net.DISEASE[s.disease].name : '').replace(/\{hubs\}/g, hubs);
  }

  G.Engine = { newGame, currentLevel, optionsFor, choose, advance, drawEvent, chooseEvent, decideEnding, fill, hygieneFactor };
})(typeof window !== 'undefined' ? (window.CHG = window.CHG || {}) : (globalThis.CHG = globalThis.CHG || {}));

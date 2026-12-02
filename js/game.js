/* =========================================================
 * game.js — 畫面與互動（首頁、關卡、彈跳事件、網絡圖、結局）
 * ========================================================= */
(function (G) {
  'use strict';
  const { Engine: E, Net: N, Data: D } = G;
  const DAYS = ['', '週一', '週二', '週三', '週四', '週五', '週六', '週日'];
  const STAT_META = [
    { k: 'v', name: '身體活力', icon: '⚡', color: 'var(--v)', hint: '< 20 過度疲勞' },
    { k: 'h', name: '衛生防護', icon: '🧼', color: 'var(--h)', hint: '越高，風險漲越慢' },
    { k: 'i', name: '免疫防禦', icon: '🛡️', color: 'var(--i)', hint: '每晚讓風險自然下降' },
    { k: 'm', name: '心理狀態', icon: '💗', color: 'var(--m)', hint: '孤立自己會下降' },
    { k: 'r', name: '感染風險', icon: '⚠️', color: 'var(--r)', hint: '≥ 80 判定感染' }
  ];
  const FX_LABEL = { v: '活力', h: '衛生', i: '免疫', m: '心理', r: '風險', flu: 'Flu', ent: 'Entero' };
  const $ = (s) => document.querySelector(s);
  let S = null, cy = null, layoutMode = 'seat', timerId = null, t0 = 0, lastPlayed = null;
  const teach = () => $('#opt-teach').checked;

  // ---------- 小工具 ----------
  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    window.scrollTo(0, 0);
  }
  function store(key, val) {
    try { if (val === undefined) return JSON.parse(localStorage.getItem(key) || 'null'); localStorage.setItem(key, JSON.stringify(val)); } catch (e) { return null; }
  }
  function fmtTime(ms) { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function fxChips(o) {
    const out = [];
    ['v', 'h', 'i', 'm', 'r', 'flu', 'ent'].forEach((k) => { if (o[k]) out.push(FX_LABEL[k] + (o[k] > 0 ? '+' : '') + o[k]); });
    if (o.exp != null && o.exp !== 1) out.push('接觸×' + o.exp);
    if (o.cls) out.push('班級傳播×' + o.cls);
    if (o.cold) out.push('冷漠旁觀');
    if (o.clue) out.push('🔍線索');
    return out.join('　');
  }
  function deltaChips(d) {
    return STAT_META.map(({ k, name }) => {
      const x = d[k]; if (!x) return '';
      return `<span class="delta ${k === 'r' ? 'risk ' : ''}${x > 0 ? 'up' : 'down'}">${name} ${x > 0 ? '+' : ''}${x}</span>`;
    }).join('');
  }

  // ---------- 首頁 ----------
  function initTitle() {
    $('#btn-start').addEventListener('click', () => startGame());
    $('#csv-file').addEventListener('change', onImport);
    $('#btn-dl-levels').addEventListener('click', () => download('關卡題庫.csv', G.CSV.levelsToCSV(D.LEVELS)));
    $('#btn-dl-events').addEventListener('click', () => download('隨機事件.csv', G.CSV.eventsToCSV(D.EVENTS)));
    document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
      layoutMode = b.dataset.layout;
      document.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
      runLayout(cy, true);
    }));
    renderGallery();
  }
  function renderGallery() {
    const got = store('chg-endings') || {};
    $('#gallery').innerHTML = Object.entries(D.ENDINGS).map(([k, e]) =>
      `<div class="g ${got[k] ? 'got' : ''}"><b>${got[k] ? e.icon : '❔'}</b>${got[k] ? e.name : '尚未解鎖'}</div>`).join('');
  }
  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function onImport(ev) {
    const f = ev.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const r = G.CSV.importText(rd.result);
        if (r.type === 'levels') D.LEVELS.splice(0, D.LEVELS.length, ...r.data);
        else D.EVENTS.splice(0, D.EVENTS.length, ...r.data);
        $('#csv-msg').textContent = `✅ 已匯入 ${r.type === 'levels' ? r.data.length + ' 個關卡' : r.data.length + ' 個隨機事件'}（只在這次開啟頁面有效），按「開始遊戲」試玩。`;
      } catch (e) { $('#csv-msg').textContent = '❌ 匯入失敗：' + e.message; }
      ev.target.value = '';
    };
    rd.readAsText(f, 'utf-8');
  }

  // ---------- 開始 ----------
  function startGame(seed) {
    const typed = parseInt($('#seed-input').value, 10);
    seed = seed || (Number.isFinite(typed) ? typed : Math.floor(Math.random() * 1e8));
    S = E.newGame(seed);
    lastPlayed = null;
    show('screen-game');
    buildProgress();
    initCy();
    t0 = Date.now(); clearInterval(timerId);
    timerId = setInterval(() => { $('#timer').textContent = fmtTime(Date.now() - t0); }, 500);
    renderStats(); renderClues(); renderNet(); renderChart();
    renderLevel();
  }

  function buildProgress() {
    $('#progress').innerHTML = D.LEVELS.map((l, k) => `<i class="${k % 2 === 1 ? 'gap' : ''}" title="第 ${l.id} 關 ${l.title}"></i>`).join('');
  }
  function updateProgress() {
    document.querySelectorAll('#progress i').forEach((el, k) => {
      el.classList.toggle('done', k < S.levelIdx);
      el.classList.toggle('now', k === S.levelIdx);
    });
  }

  // ---------- 關卡 ----------
  function renderLevel() {
    const lv = E.currentLevel(S);
    $('#day-label').textContent = `Day ${lv.day} ${DAYS[lv.day] || ''}`;
    $('#slot-label').textContent = lv.slot === '白天' ? '☀️ 白天校園' : '🌙 放學／居家';
    $('#level-label').textContent = `第 ${String(lv.id).padStart(2, '0')} / ${D.LEVELS.length} 關`;
    updateProgress();
    const intro = E.fill(S, S.infected && lv.introSick ? lv.introSick : lv.intro);
    const opts = E.optionsFor(S, lv);
    $('#scene').innerHTML = `
      <div class="scene-head"><div class="scene-icon">${lv.icon || '📍'}</div>
        <div><h2>${lv.title}</h2><p>📍 ${E.fill(S, lv.place || '')}</p></div></div>
      <p class="intro">${intro}</p>
      <div class="options">${opts.map((o, k) => `
        <button class="opt ${o.isHidden ? 'hidden-opt' : ''}" data-k="${k}">
          <span class="key">${o.isHidden ? '★' : 'ABCD'[k]}</span>
          <span>${E.fill(S, o.t)}${teach() && fxChips(o) ? `<span class="fx">${fxChips(o)}</span>` : ''}</span>
        </button>`).join('')}</div>`;
    $('#scene').querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => onChoose(opts[+b.dataset.k])));
    highlightContext(lv);
  }

  function onChoose(opt) {
    if (opt.act === 'quiz') return showQuiz(opt);
    finalize(opt);
  }

  function finalize(opt) {
    const lv = E.currentLevel(S);
    const before = N.counts(S.net).totalNow;
    const r = E.choose(S, opt);
    const after = N.counts(S.net).totalNow;
    const res = E.fill(S, S.infected && opt.resSick ? opt.resSick : opt.res);
    const notes = [];
    if (r.netRisk > 0) notes.push(`🕸️ 你在網絡中接觸到有傳染力的同學，感染風險額外 +${r.netRisk}`);
    if (after > before) notes.push(`📈 全網生病人數 ${before} → ${after}`);
    if (S.fatigue) notes.push('😵 身體活力低於 20：過度疲勞，免疫防禦 -5');
    $('#scene').innerHTML = `
      <div class="result">
        <div class="scene-head"><div class="scene-icon">${lv.icon || '📍'}</div><div><h2>${lv.title}</h2><p>你的選擇</p></div></div>
        <p class="your-choice">${opt.isHidden ? '★ ' : ''}${E.fill(S, opt.t)}</p>
        <p class="res-text">${res}</p>
        <div class="deltas">${deltaChips(r.delta) || '<span class="delta">數值沒有變化</span>'}</div>
        ${notes.map((n) => `<p class="net-note">${n}</p>`).join('')}
        <div class="tip"><b>💡 健康小知識</b><br>${lv.tip}</div>
        <div class="next-row"><button class="btn primary" id="btn-next">${S.levelIdx === D.LEVELS.length - 1 ? '查看結局 →' : '下一關 →'}</button></div>
      </div>`;
    $('#btn-next').addEventListener('click', next);
    $('#btn-next').focus();
    renderStats(r.delta); renderClues(); renderNet(); renderChart();
    if (S.justInfected) showInfection();
  }

  function next() {
    const hasEvent = E.advance(S);
    if (S.levelIdx >= D.LEVELS.length) return showEnding();
    if (hasEvent && D.EVENTS.length > S.usedEvents.length) showEvent();
    else renderLevel();
  }

  // ---------- 彈跳視窗 ----------
  function modal(html, cls) {
    const card = $('#modal-card');
    card.className = 'modal-card ' + (cls || '');
    card.innerHTML = html;
    $('#modal').hidden = false;
    const f = card.querySelector('button'); if (f) f.focus();
    return card;
  }
  function closeModal() { $('#modal').hidden = true; }

  function showEvent() {
    const ev = E.drawEvent(S);
    const lv = E.currentLevel(S);
    const card = modal(`
      <span class="tag">換日隨機事件・進入 Day ${lv.day}</span>
      <div class="m-icon">${ev.icon || '🎲'}</div><h3>${ev.title}</h3><p>${ev.text}</p>
      <div class="m-opts">${ev.options.map((o, k) => `<button class="opt" data-k="${k}"><span class="key">${k + 1}</span><span>${o.t}${teach() ? `<span class="fx">${fxChips(o)}</span>` : ''}</span></button>`).join('')}</div>`);
    card.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => {
      const o = ev.options[+b.dataset.k];
      const d = E.chooseEvent(S, o);
      renderStats(d);
      modal(`<div class="m-icon">${ev.icon || '🎲'}</div><h3>${o.t}</h3><p>${o.res || ''}</p>
        <div class="deltas">${deltaChips(d)}</div>
        <div class="m-opts"><button class="btn primary" id="m-ok">繼續 →</button></div>`);
      $('#m-ok').addEventListener('click', () => { closeModal(); renderLevel(); });
    }));
  }

  function showQuiz(opt) {
    const q = S.rng.pick(D.QUIZ);
    const card = modal(`
      <span class="tag">健康知識搶答</span><h3>${q.q}</h3>
      <div class="m-opts">${q.a.map((a, k) => `<button class="opt" data-k="${k}"><span class="key">${'ABCD'[k]}</span><span>${a}</span></button>`).join('')}</div>`);
    card.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => {
      const ok = +b.dataset.k === q.c;
      S.quizOk = ok;
      modal(`<div class="m-icon">${ok ? '🎉' : '🤔'}</div><h3>${ok ? '答對了！' : '答錯了'}</h3>
        <p>正確答案：<b>${q.a[q.c]}</b><br>${q.ex}</p>
        <div class="m-opts"><button class="btn primary" id="m-ok">繼續 →</button></div>`);
      $('#m-ok').addEventListener('click', () => {
        closeModal();
        finalize(Object.assign({}, opt, ok
          ? { t: '參加健康知識搶答（答對）', h: 5, m: 8, res: '你答對了，幫班級拿到一點！' }
          : { t: '參加健康知識搶答（答錯）', m: -3, res: '可惜答錯了，不過你記住了正確答案。' }));
      });
    }));
  }

  function showInfection() {
    const dz = N.DISEASE[S.disease];
    const src = S.net.nodes.P.infectedBy ? S.net.nodes[S.net.nodes.P.infectedBy].name : null;
    modal(`<div class="m-icon">${S.disease === 'entero' ? '🤢' : '🤒'}</div>
      <h3>感染風險突破 ${D.RULES.infectAt}！</h3>
      <p>你被<b>${dz.name}</b>感染了${src ? `（最可能的來源：${src}）` : ''}。<br>
      系統依你的 Flu 點數（${S.flu}）與 Entero 點數（${S.ent}）判定病種。結局已鎖定負向路線，
      但接下來的選擇仍會決定<b>你會不會再傳染給更多同學</b>。</p>
      <div class="m-opts"><button class="btn primary" id="m-ok">我知道了</button></div>`, 'danger');
    $('#m-ok').addEventListener('click', closeModal);
  }

  // ---------- 側欄：數值與線索 ----------
  function renderStats(delta) {
    $('#stats').innerHTML = STAT_META.map(({ k, name, icon, color, hint }) => {
      const v = S.stats[k];
      const marks = k === 'r' ? `<span class="mark" style="left:${D.RULES.infectAt}%"></span><span class="mark" style="left:${D.RULES.keeperPeak}%;opacity:.25"></span>`
        : k === 'v' ? `<span class="mark" style="left:${D.RULES.fatigueBelow}%"></span>` : '';
      return `<div class="stat ${delta && delta[k] ? 'flash' : ''}">
        <div class="stat-top"><span>${icon} ${name}</span><b>${v}</b></div>
        <div class="bar"><i style="width:${v}%;background:${color}"></i>${marks}</div>
        <div class="hint">${hint}</div></div>`;
    }).join('');
    const chips = [];
    if (S.infected) chips.push(`<span class="chip bad">已感染：${N.DISEASE[S.disease].name}</span>`);
    else if (S.stats.r >= 60) chips.push('<span class="chip warn">高風險！</span>');
    else chips.push('<span class="chip good">尚未感染</span>');
    if (S.fatigue) chips.push('<span class="chip warn">過度疲勞</span>');
    if (S.isolated) chips.push('<span class="chip">在家休養</span>');
    if (S.mission) chips.push('<span class="chip good">隱藏任務完成</span>');
    if (S.cold) chips.push(`<span class="chip">冷漠旁觀 ×${S.cold}</span>`);
    $('#status-chips').innerHTML = chips.join('');
  }
  function renderClues() {
    const ids = Object.keys(D.CLUES);
    $('#clue-count').textContent = `${S.clues.length} / ${ids.length}`;
    $('#clues').innerHTML = ids.map((id) => {
      const c = D.CLUES[id], got = S.clues.includes(id);
      return `<div class="clue ${got ? 'got' : ''}" title="${got ? c.name : '尚未發現'}">${got ? c.icon : '?'}</div>`;
    }).join('');
  }

  // ---------- 網絡圖（Cytoscape） ----------
  const EDGE_COLOR = { seat: '#8fa9a0', friend: '#ff7aa2', club: '#5b9bff', cram: '#f4a261' };
  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }

  function nodeClass(n) {
    if (n.isPlayer) return S.infected ? S.disease : 'healthy';
    if (n.state === 'I') return n.disease;
    if (n.state === 'H') return 'absent';
    if (n.state === 'R') return 'rec';
    return 'healthy';
  }

  // 座位圖：教室 5×6 在上，社團（外班）一排、補習班（外校）一排在下
  function seatPos(n, net) {
    const W = 56;
    if (n.seat) return { x: n.seat[1] * W, y: n.seat[0] * W };
    const list = net.order.filter((id) => net.nodes[id].group === n.group);
    const k = list.indexOf(n.id), gap = (5 * W) / (list.length - 1);
    return { x: k * gap, y: n.group === 'club' ? 5 * W + 40 : 5 * W + 120 };
  }

  function makeCy(container, net, opts) {
    if (typeof cytoscape === 'undefined') { container.innerHTML = '<p class="muted cy-fallback">⚠️ 找不到 Cytoscape（lib/cytoscape.min.js），網絡圖無法顯示，但遊戲仍可正常進行。</p>'; return null; }
    container.innerHTML = '';
    const ink = cssVar('--ink') || '#1d2b28';
    const c = cytoscape({
      container, minZoom: 0.3, maxZoom: 3, wheelSensitivity: 0.2, boxSelectionEnabled: false, autoungrabify: false,
      style: [
        { selector: 'node', style: { 'background-color': cssVar('--healthy'), label: 'data(label)', 'font-size': 9, color: ink, 'text-valign': 'bottom', 'text-margin-y': 2, width: 16, height: 16, 'border-width': 0, 'font-family': 'Noto Sans TC, sans-serif' } },
        { selector: 'node.flu', style: { 'background-color': cssVar('--flu') } },
        { selector: 'node.entero', style: { 'background-color': cssVar('--entero') } },
        { selector: 'node.absent', style: { 'background-color': cssVar('--absent'), 'border-width': 2, 'border-style': 'dashed', 'border-color': ink, opacity: 0.7 } },
        { selector: 'node.rec', style: { 'background-color': cssVar('--rec') } },
        { selector: 'node.npc', style: { width: 22, height: 22, 'border-width': 2, 'border-color': ink, 'font-weight': 'bold', 'font-size': 11 } },
        { selector: 'node.player', style: { shape: 'star', width: 30, height: 30, 'border-width': 2, 'border-color': ink, 'font-weight': 'bold', 'font-size': 12 } },
        { selector: 'node.hub', style: { 'underlay-color': '#ffd166', 'underlay-opacity': 0.8, 'underlay-padding': 6, 'underlay-shape': 'ellipse' } },
        { selector: 'node.zero', style: { 'border-width': 3, 'border-color': '#d1495b', 'border-style': 'double' } },
        { selector: 'node.grp', style: { 'background-opacity': 0, label: 'data(label)', 'font-size': 11, color: cssVar('--muted'), 'text-valign': 'center', width: 1, height: 1, events: 'no' } },
        { selector: 'edge', style: { width: 'mapData(w, 0, 1, 0.5, 3.5)', 'line-color': 'data(color)', opacity: 0.18, 'curve-style': 'haystack' } },
        { selector: 'edge.active', style: { opacity: 0.75 } },
        { selector: 'edge.trans', style: { 'line-color': '#d1495b', 'line-style': 'dashed', width: 2.5, opacity: 0.95, 'curve-style': 'bezier', 'target-arrow-shape': 'triangle', 'target-arrow-color': '#d1495b', 'arrow-scale': 0.8 } }
      ]
    });
    c.add([{ group: 'nodes', data: { id: 'g-class', label: '8 年 3 班（講台在上）' }, classes: 'grp' },
      { group: 'nodes', data: { id: 'g-club', label: net.club + '（外班）' }, classes: 'grp' },
      { group: 'nodes', data: { id: 'g-cram', label: '補習班（外校）' }, classes: 'grp' }]);
    c.add(net.order.map((id) => {
      const n = net.nodes[id];
      return { group: 'nodes', data: { id, label: n.isPlayer ? '你' : n.name }, classes: (n.isPlayer ? 'player ' : '') + (n.npc ? 'npc ' : '') };
    }));
    c._opts = opts || {};
    return c;
  }

  function syncCy(c, net, ctxActive, revealChain, revealHubs) {
    if (!c) return;
    c.batch(() => {
      // 節點狀態
      net.order.forEach((id) => {
        const n = net.nodes[id], el = c.getElementById(id);
        el.removeClass('healthy flu entero absent rec zero hub');
        el.addClass(nodeClass(n));
        if (revealChain && n.zero) el.addClass('zero');
      });
      if (revealHubs) N.degreeRank(net).filter((x) => x.id !== 'P').slice(0, 3).forEach((x) => c.getElementById(x.id).addClass('hub'));
      // 連線（座位改變時會新增/刪除）
      const keep = new Set();
      Object.entries(net.edges).forEach(([k, e]) => {
        const id = 'e-' + k; keep.add(id);
        const ctxs = Object.keys(e.ctx);
        const act = ctxs.filter((x) => ctxActive && ctxActive[x]);
        const main = (act.length ? act : ctxs).sort((a, b) => e.ctx[b] - e.ctx[a])[0];
        let el = c.getElementById(id);
        if (el.empty()) el = c.add({ group: 'edges', data: { id, source: e.a, target: e.b, w: e.ctx[main], color: EDGE_COLOR[main] } });
        el.data({ w: e.ctx[main], color: EDGE_COLOR[main] });
        el.toggleClass('active', act.length > 0);
      });
      c.edges('[id ^= "e-"]').forEach((el) => { if (!keep.has(el.id())) el.remove(); });
      // 傳播鏈
      c.edges('.trans').remove();
      if (revealChain) net.transmissions.forEach((t, k) => {
        c.add({ group: 'edges', data: { id: 't-' + k, source: t.from, target: t.to }, classes: 'trans' });
      });
    });
  }

  function runLayout(c, animate) {
    if (!c) return;
    const net = S.net;
    if (layoutMode === 'seat') {
      c.nodes().not('.grp').forEach((el) => el.position(seatPos(net.nodes[el.id()], net)));
      c.getElementById('g-class').position({ x: 140, y: -26 });
      c.getElementById('g-club').position({ x: 140, y: 5 * 56 + 16 });
      c.getElementById('g-cram').position({ x: 140, y: 5 * 56 + 96 });
      c.getElementById('g-club').style('display', 'element'); c.getElementById('g-class').style('display', 'element'); c.getElementById('g-cram').style('display', 'element');
      c.fit(undefined, 14);
    } else {
      c.nodes('.grp').style('display', 'none');
      c.layout({ name: 'cose', animate: !!animate, animationDuration: 500, nodeRepulsion: () => 9000, idealEdgeLength: () => 45, padding: 14, randomize: true, eles: c.elements().not('.grp') }).run();
    }
  }

  function initCy() {
    cy = makeCy($('#cy'), S.net);
    if (!cy) return;
    let info = document.getElementById('net-info');
    if (!info) { info = document.createElement('p'); info.id = 'net-info'; info.className = 'muted small'; $('#cy').after(info); }
    info.textContent = '點選節點可查看同學資訊。';
    cy.on('tap', 'node', (ev) => {
      const n = S.net.nodes[ev.target.id()]; if (!n) return;
      const st = { healthy: '未發病', flu: '流感症狀', entero: '腸病毒症狀', absent: '請假在家', rec: '已康復' }[nodeClass(n)];
      const deg = N.neighbors(S.net, n.id).length;
      const grp = n.group === 'class' ? '8 年 3 班' : n.group === 'club' ? `${S.net.club}・${n.klass}` : '補習班（外校）';
      info.innerHTML = `<b>${n.isPlayer ? '你' : n.name}</b>｜${grp}${n.npc ? '｜' + n.npc : ''}｜${st}｜接觸 ${deg} 人`;
    });
    syncCy(cy, S.net, E.currentLevel(S).ctx, false, false);
    runLayout(cy);
  }

  function highlightContext(lv) {
    if (!cy) return;
    syncCy(cy, S.net, lv.ctx, S.reveal.chain, S.reveal.hubs);
  }

  function renderNet() {
    const lv = D.LEVELS[Math.min(S.levelIdx, D.LEVELS.length - 1)];
    if (cy) {
      const seatChanged = S.log.length === 1;
      syncCy(cy, S.net, lv.ctx, S.reveal.chain, S.reveal.hubs);
      if (seatChanged && layoutMode === 'seat') runLayout(cy, false);
    }
    const c = N.counts(S.net);
    $('#cluster').textContent = c.cluster + '%';
    $('.cluster-row').classList.toggle('hot', c.cluster >= 35);
  }

  // ---------- 每日生病人數圖 ----------
  function renderChart() {
    const data = S.daily;
    const W = 320, H = 130, pad = 22, bw = (W - pad * 2) / 8;
    const max = Math.max(4, ...data.map((d) => d.now));
    const y = (v) => H - pad - (v / max) * (H - pad * 2);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="每日生病人數長條圖">`;
    svg += `<line x1="${pad}" x2="${W - pad}" y1="${H - pad}" y2="${H - pad}" stroke="currentColor" opacity=".2"/>`;
    for (let d = 0; d <= 7; d++) {
      const x = pad + d * bw + bw * 0.18, w = bw * 0.64;
      const rec = data.find((r) => r.day === d);
      svg += `<text x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${d === 0 ? '開局' : 'D' + d}</text>`;
      if (!rec) continue;
      svg += `<rect x="${x}" y="${y(rec.now)}" width="${w}" height="${H - pad - y(rec.now)}" rx="3" fill="${cssVar('--flu')}" opacity=".85"><title>${d === 0 ? '開局' : 'Day ' + d}：全網生病 ${rec.now} 人，班上 ${rec.classNow} 人，累計班級感染 ${rec.classEver} 人</title></rect>`;
      if (rec.classNow) svg += `<rect x="${x}" y="${y(rec.classNow)}" width="${w}" height="${H - pad - y(rec.classNow)}" rx="3" fill="${cssVar('--danger')}"/>`;
      svg += `<text class="val" x="${x + w / 2}" y="${y(rec.now) - 4}" text-anchor="middle">${rec.now}</text>`;
    }
    svg += '</svg>';
    $('#chart').innerHTML = svg + `<div class="legend"><span><i class="dot" style="background:var(--flu)"></i>全網生病（含外班、外校）</span><span><i class="dot" style="background:var(--danger)"></i>其中 8 年 3 班</span></div>`;
  }

  // ---------- 結局 ----------
  function reasons(key) {
    const R = D.RULES, st = S.stats, c = N.counts(S.net), out = [];
    if (S.infected) out.push(`感染風險在第 ${S.infectedAt} 關突破 ${R.infectAt}，Flu 點數 ${S.flu}、Entero 點數 ${S.ent} → 判定為${N.DISEASE[S.disease].name}`);
    else out.push(`感染風險最高 ${S.maxRisk}，始終沒有突破 ${R.infectAt}`);
    if (key === 'wave') out.push(S.cold >= R.waveCold ? `你選了 ${S.cold} 次冷漠旁觀的選項（≥ ${R.waveCold}）` : `班級群聚指標達 ${c.cluster}%（≥ ${R.waveCluster}%）`);
    if (key === 'expert') out.push(`蒐集 ${S.clues.length} 條線索，並完成週五的隱藏任務`);
    if (key === 'perfect') out.push(`活力、衛生、免疫、心理全部 ≥ ${R.perfectAt}`);
    if (key === 'keeper') out.push(`風險曾衝到 ${S.maxRisk}（> ${R.keeperPeak}），最後拉回到 ${st.r}`);
    if (key === 'tired') out.push(`身體活力 ${st.v}、心理狀態 ${st.m}，有一項 ≤ ${R.tiredAt}`);
    if (!S.infected && key !== 'expert' && S.clues.length >= R.expertClues && !S.mission) out.push('你已經集滿線索，但週五沒有選擇隱藏任務，差一點就是「防疫小達人」！');
    out.push(`8 年 3 班共有 ${c.classEver} 人曾被感染（群聚指標 ${c.cluster}%），全網累計 ${c.totalEver + (S.infected ? 1 : 0)} 人`);
    return out;
  }

  function showEnding() {
    clearInterval(timerId);
    const key = E.decideEnding(S), e = D.ENDINGS[key];
    const got = store('chg-endings') || {}; got[key] = (got[key] || 0) + 1; store('chg-endings', got);
    const zeros = Object.values(S.net.nodes).filter((n) => n.zero).map((n) => `${n.name}（${N.DISEASE[n.disease].name}${n.group === 'club' ? '，' + S.net.club + '外班' : ''}）`);
    const hubs = N.degreeRank(S.net).filter((x) => x.id !== 'P').slice(0, 3).map((x) => x.name).join('、');
    const unlocked = Object.keys(got).length;
    $('#ending').innerHTML = `
      <div class="end-hero" style="background:linear-gradient(135deg, ${e.color}, color-mix(in srgb, ${e.color} 55%, #000))">
        <span class="tone">${e.tone}結局・用時 ${fmtTime(Date.now() - t0)}</span>
        <h1>${e.name}</h1><p>${e.desc}</p><div class="big-icon">${e.icon}</div>
      </div>
      <div class="end-grid">
        <div class="panel">
          <h2>最終健康數值</h2>
          <div class="facts">${STAT_META.map(({ k, name, icon }) => `<div class="fact"><small>${icon} ${name}</small><b>${S.stats[k]}</b></div>`).join('')}
            <div class="fact"><small>🔍 線索</small><b>${S.clues.length} / ${Object.keys(D.CLUES).length}</b></div></div>
          <h3>為什麼是這個結局？</h3>
          <ul class="why">${reasons(key).map((r) => `<li>${r}</li>`).join('')}</ul>
          <h3>真相揭曉</h3>
          <ul class="why"><li>這一局的零號病人：${zeros.join('、') || '無'}</li><li>接觸最多的人（度中心性前三）：${hubs}</li></ul>
        </div>
        <div class="panel">
          <h2>完整傳播鏈</h2>
          <div id="cy-end" class="cy"></div>
          <p class="muted small">紅色虛線箭頭＝誰傳給誰；雙框＝零號病人；黃色光暈＝接觸最多的人。</p>
        </div>
        <div class="panel">
          <h2>你的七天</h2>
          <ol class="timeline">${S.log.map((l) => `<li><span>第 ${l.level} 關</span>${l.hidden ? '★ ' : ''}${l.choice}</li>`).join('')}</ol>
        </div>
        <div class="panel">
          <h2>每日生病人數</h2>
          <div id="chart-end" class="chart"></div>
          <p class="muted small">結局圖鑑：已解鎖 ${unlocked} / 8 種。</p>
        </div>
      </div>
      <div class="end-actions">
        <button class="btn primary big" id="btn-again">再玩一次（新的隨機班級）</button>
        <button class="btn" id="btn-same">同一個班級再挑戰（種子 ${S.seed}）</button>
        <button class="btn ghost" id="btn-home">回首頁</button>
      </div>`;
    show('screen-end');
    $('#chart-end').innerHTML = $('#chart').innerHTML;
    const c2 = makeCy($('#cy-end'), S.net);
    if (c2) {
      syncCy(c2, S.net, {}, true, true);
      const saved = layoutMode; layoutMode = 'seat'; runLayout(c2); layoutMode = saved;
    }
    $('#btn-again').addEventListener('click', () => { $('#seed-input').value = ''; startGame(); });
    $('#btn-same').addEventListener('click', () => startGame(S.seed));
    $('#btn-home').addEventListener('click', () => { renderGallery(); show('screen-title'); });
  }

  // 鍵盤快捷鍵：A–D / 1–4 選擇，Enter 下一步
  document.addEventListener('keydown', (ev) => {
    if (ev.target.tagName === 'INPUT') return;
    const k = ev.key.toUpperCase();
    const scope = !$('#modal').hidden ? $('#modal-card') : $('#screen-game.active #scene');
    if (!scope) return;
    const idx = 'ABCD'.indexOf(k) >= 0 ? 'ABCD'.indexOf(k) : '1234'.indexOf(k);
    const btns = scope.querySelectorAll('.opt');
    if (idx >= 0 && btns[idx]) { ev.preventDefault(); btns[idx].click(); }
  });

  initTitle();
  G.UI = { startGame, get state() { return S; } };
})(window.CHG);

/* =========================================================
 * ui.js — 畫面流程
 *  首頁 → 抽取身分 → 14 關（每日兩關）→ 結局總覽（單一頁面）
 *  每一頁都有「上一頁」：回到上一個畫面當下的完整狀態（作答也會一併復原）
 *  每次角色出場都顯示角色卡（設定＋敘述；小宇顯示當天的成長階段）
 * ========================================================= */
import { createGame, begin, getQuestion, choose, next, continueTransition, getEnding, getTransition, npcCard, yuJourney, RULES } from './engine.js';
import { toElements, render as renderNetwork, aggregate, WEIGHT_LABEL, WEIGHT_COLOR } from './network.js';

const app = document.getElementById('app');
const STATS = [
  { k: 'V', name: '身體活力', icon: '⚡', color: 'var(--c-v)' },
  { k: 'H', name: '衛生防護', icon: '🧼', color: 'var(--c-h)' },
  { k: 'I', name: '免疫防禦', icon: '🛡️', color: 'var(--c-i)' },
  { k: 'M', name: '心理狀態', icon: '💗', color: 'var(--c-m)' },
  { k: 'R', name: '感染風險', icon: '⚠️', color: 'var(--c-r)' }
];
const PROTECTION = { none: '無防護', mask: '口罩', hygiene: '洗手', ventilation: '通風', distance: '保持距離', separate: '不共用', 'health-check': '健康時再見' };
const DISCLAIMER = '本遊戲為教育用途的模擬，數值與症狀皆為劇本設定，不代表實際感染機率或醫療診斷。';
const PLAY_VIEWS = ['question', 'feedback', 'transition'];

let data = null, S = null;
let stack = [], current = null;           // 上一頁用的畫面歷史
let elapsed = 0, tick = null, tickFrom = 0, autoTimer = null;

// ---------- 小工具 ----------
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (ms) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const clone = (o) => (o == null ? o : structuredClone(o));
const dayOf = () => Math.floor((S.levelIndex - 1) / 2) + 1;
function paint(html, cls = '') {
  app.className = cls; app.innerHTML = html; window.scrollTo(0, 0);
  const b = app.querySelector('.back'); if (b) b.onclick = back;
  const f = app.querySelector('[data-focus]'); if (f) f.focus({ preventScroll: true });
}
const backBtn = () => (stack.length ? '<button class="btn ghost back" aria-label="回到上一頁">← 上一頁</button>' : '');

// ---------- 導覽（含上一頁） ----------
function go(view, extra = {}) {
  if (current) stack.push(current);
  current = { view, snap: clone(S), extra };
  show();
}
function back() {
  if (!stack.length) return;
  current = stack.pop();
  S = clone(current.snap);
  current.extra = Object.assign({}, current.extra, { restored: true });
  show();
}
function show() {
  clearTimeout(autoTimer);
  PLAY_VIEWS.includes(current.view) ? startClock() : stopClock();
  ({ home, profile, question, feedback, transition, ending })[current.view](current.extra);
}
function startClock() {
  if (tick) return;
  tickFrom = Date.now();
  tick = setInterval(() => { const el = document.getElementById('timer'); const t = elapsed + Date.now() - tickFrom; if (el) { el.textContent = fmt(t); el.classList.toggle('over', t > 300000); } }, 500);
}
function stopClock() { if (tick) { elapsed += Date.now() - tickFrom; clearInterval(tick); tick = null; } }
const now = () => elapsed + (tick ? Date.now() - tickFrom : 0);

// ---------- 載入 ----------
async function load() {
  const get = async (f) => { const r = await fetch('data/' + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };
  try {
    const [profiles, npcs, levels, endings] = await Promise.all(['profiles.json', 'npcs.json', 'levels.json', 'endings.json'].map(get));
    data = { profiles, npcs, levels, endings };
    go('home');
  } catch (e) {
    app.innerHTML = `<div class="wrap narrow"><h1>無法載入遊戲資料</h1>
      <p>這個遊戲使用 ES modules 與 JSON 資料檔，需要透過網頁伺服器開啟（直接雙擊 index.html 會被瀏覽器擋下）。</p>
      <p>在專案資料夾執行 <code>python3 -m http.server 8000</code>，再打開 <code>http://localhost:8000</code>；或部署到 GitHub Pages。</p>
      <p class="muted small">錯誤訊息：${esc(e.message)}</p></div>`;
  }
}

// ---------- 首頁 ----------
function home() {
  S = null;
  paint(`<div class="wrap narrow home">
      ${backBtn()}
      <p class="eyebrow">國中生園遊會・SDG 3 良好健康與福祉</p>
      <h1>校園健康生存戰<span>七日防疫大作戰</span></h1>
      <p class="lead">${esc(data.levels.intro)}</p>
      <ul class="rules">
        <li><b>14 關</b>，每天兩關，每關四選一，約 3–5 分鐘</li>
        <li>注意五項數值：<b>感染風險 ≥ 80</b> 就會被判定感染</li>
        <li>結局包含<b>健康稱號</b>、<b>死黨的轉變</b>與<b>曖昧彩蛋</b></li>
      </ul>
      <button class="btn primary big" id="start" data-focus>開始遊戲</button>
      <p class="disclaimer">※ ${DISCLAIMER}</p>
    </div>`, 'is-home');
  document.getElementById('start').onclick = newRun;
}
function newRun() {
  S = createGame(data); // 唯一的亂數：等機率抽模板
  elapsed = 0; stopClock(); elapsed = 0;
  go('profile', { spin: true });
}

// ---------- 抽取身分 ----------
function profile({ spin, restored }) {
  const p = data.profiles.find((x) => x.id === S.profileId);
  const animate = spin && !restored;
  paint(`<div class="wrap narrow center">
      <div class="left">${backBtn()}</div>
      <p class="eyebrow">抽取你的身分</p>
      <div class="profile-card ${animate ? 'spinning' : ''}"><div class="p-icon" id="picon">${animate ? '❔' : p.icon}</div><h2 id="pname">${animate ? '抽取中…' : `${p.id} ${esc(p.name)}`}</h2></div>
      <div id="pdetail" ${animate ? 'hidden' : ''}>
        <p class="lead">${esc(p.desc)}</p>
        <div class="mini-stats">${STATS.map(({ k, name, icon }) => `<div><small>${icon} ${name}</small><b>${S.stats[k]}</b></div>`).join('')}</div>
        <button class="btn primary big" id="go">開始星期一 →</button>
      </div>
    </div>`);
  document.getElementById('go').onclick = () => { begin(S, data); go('question'); };
  if (!animate) return document.getElementById('go').focus();
  let k = 0;
  const spinT = setInterval(() => { const el = document.getElementById('picon'); if (el) el.textContent = data.profiles[k++ % 6].icon; }, 90);
  autoTimer = setTimeout(() => {
    clearInterval(spinT);
    app.querySelector('.profile-card').classList.remove('spinning');
    document.getElementById('picon').textContent = p.icon;
    document.getElementById('pname').textContent = `${p.id} ${p.name}`;
    document.getElementById('pdetail').hidden = false;
    document.getElementById('go').focus();
  }, 900);
}

// ---------- 共用元件 ----------
function topbar(day, levelId, done) {
  return `<header class="topbar">
    ${backBtn()}
    <div class="day"><b>Day ${day}</b><span>${data.levels.weekdays[day]}｜${data.levels.days[day]}</span></div>
    <div class="progress" aria-label="第 ${levelId} / 14 關">${data.levels.levels.map((l) => `<i class="${l.id < levelId || (l.id === levelId && done) ? 'done' : l.id === levelId ? 'now' : ''}${l.id % 2 === 0 ? ' gap' : ''}"></i>`).join('')}</div>
    <div class="timer">⏱️ <span id="timer">${fmt(now())}</span><small> / 5:00</small></div>
  </header>`;
}
function statsPanel(delta) {
  const clues = S.clueIds.map((id) => { const c = data.levels.clues[id]; return `<span class="chip clue">${c.icon} ${esc(c.name)}</span>`; }).join('');
  return `<aside class="stats">
    ${STATS.map(({ k, name, icon, color }) => {
      const v = S.stats[k], d = delta && delta[k];
      return `<div class="stat">
        <div class="s-top"><span>${icon} ${name}</span><b>${v}${d ? `<em class="${(k === 'R' ? -d : d) > 0 ? 'good' : 'bad'}">${d > 0 ? '+' : ''}${d}</em>` : ''}</b></div>
        <div class="bar"><i style="width:${v}%;background:${color}"></i>${k === 'R' ? `<span class="mark" style="left:${RULES.infectAt}%"></span>` : ''}${k === 'V' ? `<span class="mark" style="left:${RULES.fatigueBelow}%"></span>` : ''}</div>
      </div>`;
    }).join('')}
    <div class="chips">
      ${S.infected ? `<span class="chip bad">已感染：${S.infectionType === 'Ent' ? '腸病毒' : '流感'}（遊戲判定）</span>` : S.stats.R >= 60 ? '<span class="chip warn">風險偏高</span>' : ''}
      ${S.stats.V < RULES.fatigueBelow ? '<span class="chip warn">過度疲勞</span>' : ''}
      ${clues || '<span class="chip">防疫線索 0</span>'}
    </div>
  </aside>`;
}
function castCards(ids, day) {
  return `<div class="cast">${ids.map((id) => {
    const c = npcCard(S, data, id, day);
    return `<article class="npc-card ${id === 'yu' ? 'is-yu' : ''}">
      <div class="npc-ava">${c.icon}</div>
      <div class="npc-body">
        <p class="npc-name"><b>${esc(c.name)}</b><span class="tag-rel">${esc(c.relationship)}</span></p>
        <p class="npc-role">${esc(c.role)}</p>
        <p class="npc-desc">${esc(c.desc)}</p>
        ${c.stage ? `<p class="npc-stage"><b>${esc(c.stage.label)}</b> ${esc(c.stage.text)}</p>` : ''}
      </div>
    </article>`;
  }).join('')}</div>`;
}
function sceneHTML(q, pickedId) {
  return `<p class="lv">第 ${String(q.id).padStart(2, '0')} 關｜📍 ${esc(q.scene)}</p>
    <h2>${esc(q.title)}</h2>
    ${castCards(q.npcIds, q.day)}
    <div class="bubble">${esc(q.prompt).split('\n').map((p) => `<p class="para">${p}</p>`).join('')}${q.addons.map((a) => `<p class="addon">${esc(a)}</p>`).join('')}</div>
    ${q.ask ? `<p class="ask">${esc(q.ask)}</p>` : ''}
    <div class="options">${q.options.map((o, k) => `<button class="opt ${o.id === pickedId ? 'picked' : ''}" data-id="${o.id}" ${pickedId ? 'disabled' : ''} ${!pickedId && k === 0 ? 'data-focus' : ''}><span class="key">${'ABCD'[k]}</span>${esc(o.text)}</button>`).join('')}</div>`;
}

// ---------- 關卡 ----------
function question() {
  const q = getQuestion(S, data);
  paint(`${topbar(q.day, q.id, false)}
    <main class="play">${statsPanel()}<section class="card scene">${sceneHTML(q)}</section></main>`, 'is-play');
  app.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => answer(b.dataset.id, q)));
}
function answer(id, q) {
  app.querySelectorAll('.opt').forEach((b) => { b.disabled = true; }); // 連按保護（引擎也會拒絕重複結算）
  const r = choose(S, data, id);
  if (!r.ok) return;
  go('feedback', { q, result: r.result });
}
function feedback({ q, result: res }) {
  const chips = STATS.map(({ k, name }) => {
    const d = res.visibleDelta[k]; if (!d) return '';
    return `<span class="delta ${(k === 'R' ? -d : d) > 0 ? 'good' : 'bad'}">${name} ${d > 0 ? '+' : ''}${d}</span>`;
  }).join('');
  const notes = [];
  if (res.reaction) notes.push(`💬 ${esc(res.reaction)}`);
  if (res.clueGained) { const c = data.levels.clues[res.clueGained]; notes.push(`🔍 獲得防疫線索：${c.icon} ${esc(c.name)}`); }
  if (res.fatigue) notes.push('😵 身體活力低於 20：過度疲勞，免疫防禦額外 −5');
  if (res.daily < 0) notes.push(`🌙 今日結算：衛生 ≥ 70 且免疫 ≥ 60，感染風險 ${res.daily}`);
  if (res.daily > 0) notes.push(`🌙 今日結算：身體活力不足 30，感染風險 +${res.daily}`);
  if (res.infectedNow) notes.push(`<b class="alert">⚠️ 感染風險達到 80，遊戲判定你已感染${S.infectionType === 'Ent' ? '腸病毒' : '流感'}。之後分數下降也不會解除。</b>`);
  const last = S.levelIndex >= 14;
  paint(`${topbar(q.day, q.id, true)}
    <main class="play">${statsPanel(res.visibleDelta)}
      <section class="card scene">${sceneHTML(q, res.optionId)}
        <div class="fb">
          <p class="fb-text">💡 ${esc(res.feedback)}</p>
          <div class="deltas">${chips || '<span class="delta">五項數值沒有變化</span>'}</div>
          ${notes.map((n) => `<p class="note">${n}</p>`).join('')}
          <button class="btn primary" id="next" data-focus>${last ? '查看結局 →' : '下一關 →'}</button>
        </div>
      </section></main>`, 'is-play');
  document.getElementById('next').onclick = (ev) => {
    ev.target.disabled = true;
    if (!next(S, data)) return;
    go(S.phase === 'transition' ? 'transition' : S.phase === 'ending' ? 'ending' : 'question');
  };
}

// ---------- 固定轉場（第 4、8、12 關後） ----------
function transition({ restored }) {
  const t = getTransition(S, data);
  const nd = t.day + 1;
  paint(`${topbar(t.day, S.levelIndex, true)}
    <div class="wrap narrow center transition">
      <p class="eyebrow">${esc(t.title)}</p>
      ${t.npcIds.length ? castCards(t.npcIds, t.day) : ''}
      <p class="lead">${esc(t.text)}</p>
      <h2>Day ${nd}｜${data.levels.days[nd]}</h2>
      <button class="btn primary" id="cont" data-focus>繼續 →</button>
      ${restored ? '' : '<div class="tbar"><i></i></div>'}
    </div>`, 'is-transition');
  const goOn = () => { clearTimeout(autoTimer); if (continueTransition(S, data)) go('question'); };
  document.getElementById('cont').onclick = goOn;
  if (!restored) autoTimer = setTimeout(goOn, t.npcIds.length ? 3500 : 2000); // 有角色訊息時多留一點閱讀時間
}

// ---------- 結局總覽（一頁顯示全部資訊） ----------
function ending() {
  const e = getEnding(S);
  const h = data.endings.health[e.health], g = data.endings.eggs[e.egg], f = data.endings.friend[e.friend.key];
  const pairs = aggregate(S.contacts).sort((a, b) => b.totalWeight - a.totalWeight);
  const nameOf = (id) => (id === 'player' ? '你' : data.npcs.npcs.find((n) => n.id === id).name);
  const usedHealth = [...new Set(Object.values(S.npcStates))];
  const journey = yuJourney(S, data);
  paint(`<div class="wrap">
      ${backBtn()}
      <div class="hero" style="--tone:${h.color}">
        <span class="tag">${h.tone}結局・用時 ${fmt(now())}</span>
        <h1>${h.icon} ${esc(h.name)}</h1>
        <p>${esc(h.desc)}</p>
      </div>

      <div class="end-row">
        <section class="card friend">
          <span class="tag soft">死黨主線</span>
          <h2>${f.icon} ${esc(f.name)}</h2>
          <blockquote>小宇：${esc(f.quote)}</blockquote>
          <p>${esc(f.desc)}</p>
          ${e.friend.rift ? `<p class="muted">${esc(data.endings.friend.rift)}</p>` : ''}
        </section>
        <section class="card egg">
          <span class="tag soft">曖昧彩蛋</span>
          <h2>${g.icon} ${esc(g.name)}</h2>
          <p>${esc(g.desc)}</p>
        </section>
      </div>

      <section class="card">
        <h3>最終五項數值</h3>
        <div class="mini-stats">${STATS.map(({ k, name, icon }) => `<div><small>${icon} ${name}</small><b>${S.stats[k]}</b></div>`).join('')}</div>
        <p class="muted small">身分：${esc(data.profiles.find((p) => p.id === S.profileId).name)}｜防疫線索 ${S.clueIds.length} 個${S.mission ? '（完成防疫任務）' : ''}｜最高感染風險 ${S.peakR}${S.infected ? `｜第 ${S.infectedAtLevel} 關判定感染` : ''}</p>
      </section>

      <section class="card">
        <h3>小宇的七天</h3>
        <ol class="journey">${journey.map((st) => `<li><b>${esc(st.label)}</b><span>${esc(st.text)}</span></li>`).join('')}</ol>
      </section>

      <div class="review-grid">
        <section class="card">
          <h3>這一週的實體接觸網絡</h3>
          <div id="cy" class="cy"></div>
          <p id="cy-info" class="muted small">點選節點或連線查看細節。線上與手機互動不計入實體接觸。</p>
          <div class="legend">${[1, 2, 3].map((w) => `<span><i class="line" style="background:${WEIGHT_COLOR[w]};height:${w + 1}px"></i>${WEIGHT_LABEL[w]}（${w}）</span>`).join('')}</div>
          <div class="legend">
            ${usedHealth.map((x) => `<span><i class="dot" style="background:${data.npcs.healthLabels[x].color}"></i>${esc(data.npcs.healthLabels[x].label)}</span>`).join('')}
            <span><i class="dot" style="background:${S.infected ? (S.infectionType === 'Ent' ? '#9b5de5' : '#e8782a') : '#3a86ff'}"></i>你${S.infected ? '（遊戲判定感染）' : ''}</span>
          </div>
          <p class="muted small">節點顏色是劇本設定的情境，不代表現實確診；連線粗細＝累計接觸權重。</p>
          <table class="pairs"><thead><tr><th>接觸對象</th><th>次數</th><th>累計權重</th><th>關卡</th></tr></thead><tbody>
            ${pairs.map((p) => `<tr><td>${nameOf(p.source)} — ${nameOf(p.target)}</td><td>${p.count}</td><td><i class="dot" style="background:${WEIGHT_COLOR[p.maxWeight]}"></i>${p.totalWeight}</td><td>${p.levels.join('、')}</td></tr>`).join('') || '<tr><td colspan="4">這週沒有實體接觸紀錄</td></tr>'}
          </tbody></table>
        </section>
        <section class="card">
          <h3>衛教回顧</h3>
          <ol class="recap">${S.history.map((x) => {
            const lv = data.levels.levels[x.levelId - 1];
            return `<li><span class="n">${String(x.levelId).padStart(2, '0')}</span><div><b>${esc(lv.title)}</b>｜你選了「${esc(x.text)}」${x.infectedNow ? ' <em class="alert">← 判定感染</em>' : ''}<br><span class="muted">💡 ${esc(x.feedback)}</span></div></li>`;
          }).join('')}</ol>
        </section>
      </div>

      <div class="actions">
        <button class="btn primary big" id="again" data-focus>重新開始</button>
        <button class="btn ghost" id="home">回首頁</button>
      </div>
      <p class="disclaimer">※ ${DISCLAIMER}</p>
    </div>`, 'is-end');

  const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
  const info = document.getElementById('cy-info');
  const cy = renderNetwork(document.getElementById('cy'), toElements(S, data.npcs), {
    ink,
    onTap: (el) => {
      if (el.isNode()) {
        if (el.id() === 'player') { info.textContent = `你｜${S.infected ? '遊戲判定感染' : '未判定感染'}｜最高風險 ${S.peakR}`; return; }
        const n = data.npcs.npcs.find((x) => x.id === el.id());
        info.textContent = `${n.name}｜${n.role}｜${data.npcs.healthLabels[S.npcStates[n.id]].label}｜${n.desc}`;
      } else {
        const d = el.data();
        const recs = S.contacts.filter((c) => [c.source, c.target].sort().join() === [d.source, d.target].sort().join());
        info.textContent = `${nameOf(d.source)} — ${nameOf(d.target)}：${recs.map((c) => `第${c.levelId}關 ${WEIGHT_LABEL[c.riskWeight]}（${PROTECTION[c.protection] || c.protection}）`).join('；')}`;
      }
    }
  });
  if (cy) cy.fit(undefined, 30);
  document.getElementById('again').onclick = () => { stack = []; current = null; go('home'); newRun(); };
  document.getElementById('home').onclick = () => { stack = []; current = null; go('home'); };
}

// ---------- 鍵盤：A–D 作答、Backspace 上一頁 ----------
document.addEventListener('keydown', (ev) => {
  if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
  if (ev.key === 'Backspace' && stack.length) { ev.preventDefault(); back(); return; }
  const i = 'abcd'.indexOf(ev.key.toLowerCase());
  if (i >= 0 && current && current.view === 'question') {
    const b = app.querySelectorAll('.opt')[i];
    if (b && !b.disabled) { ev.preventDefault(); b.click(); }
  }
});

load();

/* =========================================================
 * ui.js — 畫面流程（規格書 v1.0 §01）
 *  首頁 → 抽取身分 → 14 關（每日兩關）→ 健康結局＋曖昧彩蛋
 *  → 接觸網絡與衛教回顧 → 重新開始
 * ========================================================= */
import { createGame, begin, getQuestion, choose, next, continueTransition, getEnding, RULES } from './engine.js';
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

let data = null, S = null, timer = null, t0 = 0, transitionTimer = null;

// ---------- 載入資料 ----------
async function load() {
  const get = async (f) => { const r = await fetch('data/' + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };
  try {
    const [profiles, npcs, levels, endings] = await Promise.all(['profiles.json', 'npcs.json', 'levels.json', 'endings.json'].map(get));
    data = { profiles, npcs, levels, endings };
    home();
  } catch (e) {
    app.innerHTML = `<div class="wrap narrow"><h1>無法載入遊戲資料</h1>
      <p>這個遊戲使用 ES modules 與 JSON 資料檔，需要透過網頁伺服器開啟（直接雙擊 index.html 會被瀏覽器擋下）。</p>
      <p>在專案資料夾執行 <code>python3 -m http.server 8000</code>，再打開 <code>http://localhost:8000</code>；或部署到 GitHub Pages。</p>
      <p class="muted small">錯誤訊息：${esc(e.message)}</p></div>`;
  }
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const npc = (id) => data.npcs.npcs.find((n) => n.id === id);
const fmt = (ms) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function screen(html, cls = '') { app.className = cls; app.innerHTML = html; window.scrollTo(0, 0); const f = app.querySelector('[data-focus]'); if (f) f.focus(); }

// ---------- 首頁 ----------
function home() {
  stopTimer();
  screen(`
    <div class="wrap narrow home">
      <p class="eyebrow">國中生園遊會・SDG 3 良好健康與福祉</p>
      <h1>校園健康生存戰<span>七日防疫大作戰</span></h1>
      <p class="lead">青葉國中八年三班，流感與腸病毒正在悄悄擴散。從星期一到星期日，你會遇到心動的小晴、咳嗽的同桌、補習班的宵夜邀約……每個選擇都會影響你的健康。</p>
      <ul class="rules">
        <li><b>14 關</b>，每天兩關，每關四選一</li>
        <li>注意五項數值：<b>感染風險 ≥ 80</b> 就會被判定感染</li>
        <li>大約 <b>3–5 分鐘</b>玩完，結局有健康稱號＋曖昧彩蛋</li>
      </ul>
      <button class="btn primary big" id="start" data-focus>開始遊戲</button>
      <p class="disclaimer">※ ${DISCLAIMER}</p>
    </div>`, 'is-home');
  document.getElementById('start').onclick = drawProfile;
}

// ---------- 抽取身分 ----------
function drawProfile() {
  S = createGame(data); // 唯一亂數：等機率抽模板
  const p = data.profiles.find((x) => x.id === S.profileId);
  screen(`
    <div class="wrap narrow center">
      <p class="eyebrow">抽取你的身分</p>
      <div class="profile-card spinning" id="pcard"><div class="p-icon" id="picon">❔</div><h2 id="pname">抽取中…</h2></div>
      <div id="pdetail" hidden>
        <p class="lead">${esc(p.desc)}</p>
        <div class="mini-stats">${STATS.map(({ k, name, icon }) => `<div><small>${icon} ${name}</small><b>${S.stats[k]}</b></div>`).join('')}</div>
        <button class="btn primary big" id="go">開始星期一 →</button>
      </div>
    </div>`);
  let k = 0;
  const spin = setInterval(() => { document.getElementById('picon').textContent = data.profiles[k++ % 6].icon; }, 90);
  setTimeout(() => {
    clearInterval(spin);
    document.getElementById('pcard').classList.remove('spinning');
    document.getElementById('picon').textContent = p.icon;
    document.getElementById('pname').textContent = `${p.id} ${p.name}`;
    document.getElementById('pdetail').hidden = false;
    const go = document.getElementById('go');
    go.focus();
    go.onclick = () => { begin(S, data); startTimer(); level(); };
  }, 900);
}

// ---------- 計時（只顯示，不自動代選） ----------
function startTimer() {
  t0 = Date.now(); stopTimer();
  timer = setInterval(() => { S.elapsedMs = Date.now() - t0; const el = document.getElementById('timer'); if (el) { el.textContent = fmt(S.elapsedMs); el.classList.toggle('over', S.elapsedMs > 300000); } }, 500);
}
function stopTimer() { clearInterval(timer); timer = null; }

// ---------- 共用：頂欄與數值 ----------
function topbar(lv) {
  const day = lv.day;
  return `<header class="topbar">
    <div class="day"><b>Day ${day}</b><span>${data.levels.weekdays[day]}｜${data.levels.days[day]}</span></div>
    <div class="progress" aria-label="第 ${lv.id} / 14 關">${data.levels.levels.map((l) => `<i class="${l.id < S.levelIndex || (l.id === S.levelIndex && S.phase === 'feedback') ? 'done' : l.id === S.levelIndex ? 'now' : ''}${l.id % 2 === 0 ? ' gap' : ''}"></i>`).join('')}</div>
    <div class="timer">⏱️ <span id="timer">${fmt(S.elapsedMs)}</span><small> / 5:00</small></div>
  </header>`;
}
function statsPanel(delta) {
  const clues = S.clueIds.map((id) => { const c = data.levels.clues[id]; return `<span class="chip clue" title="${esc(c.name)}">${c.icon} ${esc(c.name)}</span>`; }).join('');
  return `<aside class="stats">
    ${STATS.map(({ k, name, icon, color }) => {
      const v = S.stats[k], d = delta && delta[k];
      return `<div class="stat">
        <div class="s-top"><span>${icon} ${name}</span><b>${v}${d ? `<em class="${(k === 'R' ? -d : d) > 0 ? 'good' : 'bad'}">${d > 0 ? '+' : ''}${d}</em>` : ''}</b></div>
        <div class="bar"><i style="width:${v}%;background:${color}"></i>${k === 'R' ? `<span class="mark" style="left:${RULES.infectAt}%" title="80 感染門檻"></span>` : ''}${k === 'V' ? `<span class="mark" style="left:${RULES.fatigueBelow}%" title="20 過度疲勞"></span>` : ''}</div>
      </div>`;
    }).join('')}
    <div class="chips">
      ${S.infected ? `<span class="chip bad">已感染：${S.infectionType === 'Ent' ? '腸病毒' : '流感'}（遊戲判定）</span>` : S.stats.R >= 60 ? '<span class="chip warn">風險偏高</span>' : ''}
      ${S.stats.V < RULES.fatigueBelow ? '<span class="chip warn">過度疲勞</span>' : ''}
      ${clues || '<span class="chip muted">防疫線索 0</span>'}
    </div>
  </aside>`;
}

// ---------- 關卡 ----------
function level() {
  const q = getQuestion(S, data);
  screen(`${topbar(q)}
    <main class="play">
      ${statsPanel()}
      <section class="card scene">
        <p class="lv">第 ${String(q.id).padStart(2, '0')} 關｜📍 ${esc(q.scene)}</p>
        <h2>${esc(q.title)}</h2>
        <div class="cast">${q.npcIds.map((id) => { const n = npc(id); return `<span class="avatar"><i>${n.icon}</i>${esc(n.name)}</span>`; }).join('')}</div>
        <div class="bubble">${esc(q.prompt)}${q.addons.map((a) => `<p class="addon">${esc(a)}</p>`).join('')}</div>
        <div class="options" id="opts">${q.options.map((o, k) => `<button class="opt" data-id="${o.id}" ${k === 0 ? 'data-focus' : ''}><span class="key">${'ABCD'[k]}</span>${esc(o.text)}</button>`).join('')}</div>
        <div id="feedback"></div>
      </section>
    </main>`, 'is-play');
  app.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => answer(b.dataset.id)));
}

function answer(id) {
  // 先鎖定按鈕，再交給引擎（引擎本身也會拒絕重複結算）
  app.querySelectorAll('.opt').forEach((b) => { b.disabled = true; b.classList.toggle('picked', b.dataset.id === id); });
  const r = choose(S, data, id);
  if (!r.ok) return;
  const res = r.result;
  const lv = data.levels.levels[S.levelIndex - 1];
  app.querySelector('.stats').outerHTML = statsPanel(res.visibleDelta);
  app.querySelector('.topbar').outerHTML = topbar(lv);
  const chips = STATS.map(({ k, name }) => {
    const d = res.visibleDelta[k]; if (!d) return '';
    return `<span class="delta ${(k === 'R' ? -d : d) > 0 ? 'good' : 'bad'}">${name} ${d > 0 ? '+' : ''}${d}</span>`;
  }).join('');
  const notes = [];
  if (res.clueGained) { const c = data.levels.clues[res.clueGained]; notes.push(`🔍 獲得防疫線索：${c.icon} ${esc(c.name)}`); }
  if (res.fatigue) notes.push('😵 身體活力低於 20：過度疲勞，免疫防禦額外 −5');
  if (res.daily < 0) notes.push(`🌙 今日結算：衛生 ≥ 70 且免疫 ≥ 60，感染風險 ${res.daily}`);
  if (res.daily > 0) notes.push(`🌙 今日結算：身體活力不足 30，感染風險 +${res.daily}`);
  if (res.infectedNow) notes.push(`<b class="alert">⚠️ 感染風險達到 80，遊戲判定你已感染${S.infectionType === 'Ent' ? '腸病毒' : '流感'}（Flu ${S.Flu}／Ent ${S.Ent}）。之後分數下降也不會解除。</b>`);
  const last = S.levelIndex >= 14;
  document.getElementById('feedback').innerHTML = `
    <div class="fb">
      <p class="fb-text">💡 ${esc(res.feedback)}</p>
      <div class="deltas">${chips || '<span class="delta">五項數值沒有變化</span>'}</div>
      ${notes.map((n) => `<p class="note">${n}</p>`).join('')}
      <button class="btn primary" id="next">${last ? '查看結局 →' : '下一關 →'}</button>
    </div>`;
  const nb = document.getElementById('next');
  nb.focus();
  nb.onclick = () => {
    nb.disabled = true;
    if (!next(S, data)) return;
    if (S.phase === 'transition') transition();
    else if (S.phase === 'ending') ending();
    else level();
  };
}

// ---------- 固定轉場（第 4、8、12 關後，約 2 秒） ----------
function transition() {
  const t = data.levels.transitions[String(S.levelIndex)];
  const nd = S.levelIndex / 2 + 1;
  screen(`<div class="wrap narrow center transition">
      <p class="eyebrow">${esc(t.title)}</p>
      <p class="lead">${esc(t.text)}</p>
      <h2>Day ${nd}｜${data.levels.days[nd]}</h2>
      <button class="btn" id="cont" data-focus>繼續 →</button>
      <div class="tbar"><i></i></div>
    </div>`, 'is-transition');
  const go = () => { clearTimeout(transitionTimer); if (continueTransition(S, data)) level(); };
  document.getElementById('cont').onclick = go;
  transitionTimer = setTimeout(go, 2000);
}

// ---------- 結局 ----------
function ending() {
  stopTimer();
  const e = getEnding(S);
  const h = data.endings.health[e.health], g = data.endings.eggs[e.egg];
  screen(`<div class="wrap">
      <div class="hero" style="--tone:${h.color}">
        <span class="tag">${h.tone}結局・用時 ${fmt(S.elapsedMs)}</span>
        <h1>${h.icon} ${esc(h.name)}</h1>
        <p>${esc(h.desc)}</p>
      </div>
      <div class="egg card">
        <span class="tag soft">曖昧彩蛋</span>
        <h2>${g.icon} ${esc(g.name)}</h2>
        <p>${esc(g.desc)}</p>
      </div>
      <div class="card">
        <h3>最終五項數值</h3>
        <div class="mini-stats">${STATS.map(({ k, name, icon }) => `<div><small>${icon} ${name}</small><b>${S.stats[k]}</b></div>`).join('')}</div>
        <p class="muted small">身分：${esc(data.profiles.find((p) => p.id === S.profileId).name)}｜防疫線索 ${S.clueIds.length} 個｜最高感染風險 ${S.peakR}</p>
      </div>
      <div class="actions">
        <button class="btn primary big" id="review" data-focus>接觸網絡與衛教回顧 →</button>
        <button class="btn" id="again">重新開始</button>
      </div>
      <p class="disclaimer">※ ${DISCLAIMER}</p>
    </div>`, 'is-end');
  document.getElementById('review').onclick = review;
  document.getElementById('again').onclick = drawProfile;
}

// ---------- 接觸網絡與衛教回顧 ----------
function review() {
  const pairs = aggregate(S.contacts).sort((a, b) => b.totalWeight - a.totalWeight);
  const nameOf = (id) => (id === 'player' ? '你' : npc(id).name);
  const usedHealth = [...new Set(Object.values(S.npcStates))];
  screen(`<div class="wrap">
      <h1 class="page-title">接觸網絡與衛教回顧</h1>
      <div class="review-grid">
        <section class="card">
          <h3>這一週的實體接觸網絡</h3>
          <div id="cy" class="cy"></div>
          <p id="cy-info" class="muted small">點選節點或連線查看細節。線上與手機互動不計入實體接觸。</p>
          <div class="legend">
            ${[1, 2, 3].map((w) => `<span><i class="line" style="background:${WEIGHT_COLOR[w]};height:${w + 1}px"></i>${WEIGHT_LABEL[w]}（${w}）</span>`).join('')}
          </div>
          <div class="legend">
            ${usedHealth.map((h) => `<span><i class="dot" style="background:${data.npcs.healthLabels[h].color}"></i>${esc(data.npcs.healthLabels[h].label)}</span>`).join('')}
            <span><i class="dot" style="background:${S.infected ? (S.infectionType === 'Ent' ? '#9b5de5' : '#e8782a') : '#3a86ff'}"></i>你${S.infected ? '（遊戲判定感染）' : ''}</span>
          </div>
          <p class="muted small">節點顏色是劇本設定的情境，不代表現實確診；連線粗細＝累計接觸權重。</p>
          <table class="pairs"><thead><tr><th>接觸對象</th><th>次數</th><th>累計權重</th><th>關卡</th></tr></thead><tbody>
            ${pairs.map((p) => `<tr><td>${nameOf(p.source)} — ${nameOf(p.target)}</td><td>${p.count}</td><td><i class="dot" style="background:${WEIGHT_COLOR[p.maxWeight]}"></i>${p.totalWeight}</td><td>${p.levels.join('、')}</td></tr>`).join('') || '<tr><td colspan="4">這週沒有實體接觸紀錄</td></tr>'}
          </tbody></table>
        </section>
        <section class="card">
          <h3>衛教回顧</h3>
          <ol class="recap">${S.history.map((h) => {
            const lv = data.levels.levels[h.levelId - 1];
            return `<li><span class="n">${String(h.levelId).padStart(2, '0')}</span><div><b>${esc(lv.title)}</b>｜你選了「${esc(h.text)}」${h.infectedNow ? ' <em class="alert">← 判定感染</em>' : ''}<br><span class="muted">💡 ${esc(h.feedback)}</span></div></li>`;
          }).join('')}</ol>
        </section>
      </div>
      <div class="actions"><button class="btn primary big" id="again" data-focus>重新開始</button><button class="btn ghost" id="home">回首頁</button></div>
    </div>`, 'is-review');
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
  const info = document.getElementById('cy-info');
  const cy = renderNetwork(document.getElementById('cy'), toElements(S, data.npcs), {
    ink,
    onTap: (el) => {
      if (el.isNode()) {
        if (el.id() === 'player') { info.textContent = `你｜${S.infected ? '遊戲判定感染' : '未判定感染'}｜最高風險 ${S.peakR}`; return; }
        const n = npc(el.id());
        info.textContent = `${n.name}｜${n.relationship}｜${data.npcs.healthLabels[S.npcStates[n.id]].label}｜${n.role}`;
      } else {
        const d = el.data();
        const recs = S.contacts.filter((c) => [c.source, c.target].sort().join() === [d.source, d.target].sort().join());
        info.textContent = `${nameOf(d.source)} — ${nameOf(d.target)}：${recs.map((c) => `第${c.levelId}關 ${WEIGHT_LABEL[c.riskWeight]}（${PROTECTION[c.protection] || c.protection}）`).join('；')}`;
      }
    }
  });
  if (cy) cy.fit(undefined, 30);
  document.getElementById('again').onclick = drawProfile;
  document.getElementById('home').onclick = home;
}

// ---------- 鍵盤：A–D 作答、Enter 下一步 ----------
document.addEventListener('keydown', (ev) => {
  if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
  const i = 'abcd'.indexOf(ev.key.toLowerCase());
  if (i >= 0 && S && S.phase === 'question') {
    const b = app.querySelectorAll('.opt')[i];
    if (b && !b.disabled) { ev.preventDefault(); b.click(); }
  }
});

load();

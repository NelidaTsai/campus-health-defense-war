/* 自動模擬測試：用不同策略各玩 N 局，檢查遊戲能跑完並統計結局分布
 * 執行：node tests/simulate.js [局數]
 */
'use strict';
require('../js/network.js');
require('../js/data.js');
require('../js/engine.js');
const G = globalThis.CHG;
const E = G.Engine;
const N = +process.argv[2] || 2000;

const score = {
  random: () => Math.random(),
  reckless: (o) => (o.r || 0) + (o.exp || 1) * 5 + (o.cold || 0) * 10,
  careful: (o) => -(o.r || 0) + (o.h || 0) + (o.i || 0) + (o.v || 0) * 0.5 + (o.m || 0) * 0.5 + (o.clue ? 8 : 0) + (o.act === 'mission' ? 30 : 0) - (o.cold || 0) * 20,
  hermit: (o) => -(o.exp == null ? 1 : o.exp) * 10 - (o.r || 0),
  balanced: (o) => (o.m || 0) + (o.v || 0) + (o.i || 0) * 0.8 + (o.h || 0) * 0.6 - (o.r || 0) * 0.8 - (o.cold || 0) * 15 + (o.clue ? 6 : 0) + (o.act === 'mission' ? 20 : 0)
};

function play(strategy, seed) {
  const s = E.newGame(seed);
  while (s.levelIdx < G.Data.LEVELS.length) {
    const lv = E.currentLevel(s);
    const opts = E.optionsFor(s, lv);
    let best = opts[0], bs = -Infinity;
    opts.forEach((o) => { const v = score[strategy](o) + Math.random() * 3; if (v > bs) { bs = v; best = o; } });
    if (best.act === 'quiz') {
      const ok = Math.random() < 0.7;
      best = Object.assign({}, best, ok ? { h: 5, m: 5 } : { m: -3 });
    }
    E.choose(s, best);
    if (E.advance(s)) {
      const ev = E.drawEvent(s);
      const eo = strategy === 'reckless' ? ev.options[0] : strategy === 'random' ? ev.options[Math.random() < 0.5 ? 0 : 1] : ev.options.slice().sort((a, b) => score[strategy](b) - score[strategy](a))[0];
      E.chooseEvent(s, eo);
    }
  }
  return { ending: E.decideEnding(s), s };
}

let failures = 0;
Object.keys(score).forEach((st) => {
  const dist = {}; let cl = 0, inf = 0;
  for (let k = 0; k < N; k++) {
    const { ending, s } = play(st, 1000 + k);
    dist[ending] = (dist[ending] || 0) + 1;
    cl += G.Net.counts(s.net).cluster;
    if (s.infected) inf++;
    if (s.log.length !== 14) { failures++; console.error('關卡數不正確', st, s.log.length); }
  }
  const pct = Object.entries(dist).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${G.Data.ENDINGS[k].name} ${(v / N * 100).toFixed(1)}%`).join('｜');
  console.log(`[${st}] 感染率 ${(inf / N * 100).toFixed(1)}%  平均群聚指標 ${(cl / N).toFixed(1)}%\n   ${pct}`);
});

// 確認同一種子可重現
const a = play('careful', 42).s.net, b = play('careful', 42).s.net;
const sameStart = JSON.stringify(Object.keys(a.nodes).map((k) => a.nodes[k].name)) === JSON.stringify(Object.keys(b.nodes).map((k) => b.nodes[k].name));
if (!sameStart) { failures++; console.error('同一種子無法重現'); }
console.log(failures ? `❌ ${failures} 個錯誤` : '✅ 全部通過');
process.exit(failures ? 1 : 0);

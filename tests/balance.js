// 平衡與可達性分析：npm run balance [每個模板局數] [long|short]
//  每個模板各隨機作答 N 局（4^14 條路線太多，無法窮舉），統計結局分布與「健康結局 × 曖昧彩蛋」組合覆蓋率。
//  隨機抽樣找不到的組合不一定不可能，但代表一般玩家幾乎玩不到。
import { data } from './load.js';
import { createGame, begin, choose, next, continueTransition, eggEnding, healthEnding, friendEnding } from '../js/engine.js';

const N = +process.argv[2] || 50000;
const MODE = process.argv[3] || 'long'; // long＝完整版、short＝精簡版
const H = Object.keys(data.endings.health), E = Object.keys(data.endings.eggs);
const name = (k) => (data.endings.health[k] || data.endings.eggs[k] || data.endings.friend[k]).name;

function step(s, id) {
  choose(s, data, id); next(s, data);
  if (s.phase === 'transition') continueTransition(s, data);
}

// 依定義就不可能的組合：心動不染疫需未感染、隔離不了的心意需已感染
const impossible = (h, e) => (e === 'heartSafe' && ['entero', 'sickLeave'].includes(h)) || (e === 'heartIsolated' && !['entero', 'sickLeave'].includes(h));

// 隨機作答
console.log(`=== ${MODE === 'short' ? '精簡版' : '完整版'}：隨機作答（每個模板 ${N} 局）===`);
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const tot = {}, egg = {}, fr = {}; let inf = 0, cnt = 0, rift = 0;
const seen = new Set(), byProfile = {};
data.profiles.forEach((p) => {
  byProfile[p.id] = new Set();
  for (let k = 0; k < N; k++) {
    const s = createGame(data, { profileId: p.id, mode: MODE }); begin(s, data);
    s.route.slice().forEach((lv) => step(s, String(lv).padStart(2, '0') + 'ABCD'[Math.floor(rnd() * 4)]));
    const h = healthEnding(s), e = eggEnding(s);
    const f = friendEnding(s); fr[f.key] = (fr[f.key] || 0) + 1; if (f.rift) rift++;
    seen.add(h + '|' + e); byProfile[p.id].add(h); tot[h] = (tot[h] || 0) + 1; egg[e] = (egg[e] || 0) + 1; if (s.infected) inf++; cnt++;
  }
});
const pct = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${name(k)} ${(v / cnt * 100).toFixed(1)}%`).join('｜');
console.log(`感染率 ${(inf / cnt * 100).toFixed(1)}%`);
console.log('健康結局：' + pct(tot));
console.log('曖昧彩蛋：' + pct(egg));
console.log('死黨主線：' + pct(fr) + `（友情裂痕 F<40：${(rift / cnt * 100).toFixed(1)}%）`);

const combos = new Set(seen);
const possible = [];
H.forEach((h) => E.forEach((e) => { if (!impossible(h, e)) possible.push(h + '|' + e); }));
console.log(`\n=== 組合覆蓋（健康 8 × 彩蛋 6 = 48；依定義不可能 ${48 - possible.length} 種，其餘 ${possible.length} 種）===`);
console.log(`隨機抽樣中出現：${possible.filter((k) => combos.has(k)).length} / ${possible.length}`);
const miss = possible.filter((k) => !combos.has(k)).map((k) => k.split('|').map(name).join('＋'));
console.log('未出現的組合：' + (miss.join('、') || '無'));
console.log('\n各模板可達的健康結局：');
data.profiles.forEach((p) => {
  const hs = H.filter((h) => byProfile[p.id].has(h));
  console.log(`  ${p.id} ${p.name}：${hs.length}/8${hs.length < 8 ? '（未出現：' + H.filter((h) => !hs.includes(h)).map(name).join('、') + '）' : ''}`);
});

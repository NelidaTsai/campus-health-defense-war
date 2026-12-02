// 規格書 v1.0 §10 驗收測試：npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { data } from './load.js';
import { createGame, begin, choose, next, continueTransition, getEnding, eggEnding, healthEnding, CONDITIONS, RULES } from '../js/engine.js';
import { aggregate } from '../js/network.js';

/** 依序作答（遇到轉場自動繼續） */
function play(profileId, picks) {
  const s = createGame(data, { profileId });
  begin(s, data);
  picks.forEach((letter, k) => {
    const id = String(k + 1).padStart(2, '0') + letter;
    const r = choose(s, data, id);
    assert.ok(r.ok, `第 ${k + 1} 關選項 ${id} 應可作答`);
    next(s, data);
    if (s.phase === 'transition') continueTransition(s, data);
  });
  return s;
}
const strip = (s) => { const c = JSON.parse(JSON.stringify(s)); delete c.elapsedMs; return c; };

test('資料一致性：14 關、每關 4 個選項、ID 唯一、ruleId 都存在', () => {
  const lv = data.levels.levels;
  assert.equal(lv.length, 14);
  const ids = new Set();
  lv.forEach((l, k) => {
    assert.equal(l.id, k + 1);
    assert.equal(l.day, Math.floor(k / 2) + 1);
    assert.equal(l.options.length, 4, `第 ${l.id} 關`);
    l.options.forEach((o, j) => {
      assert.equal(o.id, String(l.id).padStart(2, '0') + 'ABCD'[j]);
      assert.ok(!ids.has(o.id)); ids.add(o.id);
      [...(o.conditional || []), ...(o.textVariants || []), ...(o.contactsVariants || [])].forEach((c) => assert.ok(CONDITIONS[c.when], c.when));
      (o.contacts || []).forEach((c) => assert.ok([1, 2, 3].includes(c.riskWeight)));
    });
    [...(l.promptVariants || []), ...(l.promptAddons || [])].forEach((c) => assert.ok(CONDITIONS[c.when], c.when));
  });
  assert.equal(data.profiles.length, 6);
  assert.equal(data.npcs.npcs.length, 8);
});

test('相同模板＋相同 14 個選擇 → 數值、旗標、結局、網絡完全一致', () => {
  const picks = 'ABCDABCDABCDAB'.split('');
  data.profiles.forEach((p) => {
    const a = play(p.id, picks), b = play(p.id, picks);
    assert.deepEqual(strip(a), strip(b));
    assert.deepEqual(getEnding(a), getEnding(b));
    assert.deepEqual(aggregate(a.contacts), aggregate(b.contacts));
  });
});

test('連按選項只結算一次', () => {
  const s = createGame(data, { profileId: 'P6' }); begin(s, data);
  assert.ok(choose(s, data, '01A').ok);
  const after = strip(s);
  const r2 = choose(s, data, '01A'), r3 = choose(s, data, '01B');
  assert.equal(r2.ok, false); assert.equal(r3.ok, false);
  assert.deepEqual(strip(s), after);
  assert.equal(s.history.length, 1);
});

test('不在作答階段或不存在的選項會被拒絕', () => {
  const s = createGame(data, { profileId: 'P6' });
  assert.equal(choose(s, data, '01A').ok, false); // 還在抽身分
  begin(s, data);
  assert.equal(choose(s, data, '02A').ok, false); // 不屬於本關
  assert.equal(choose(s, data, '01Z').ok, false);
});

test('R ≥ 80 首次鎖定感染；之後 R 下降也不解除，類型依當時 Flu/Ent', () => {
  // P2：01A 02A 03A 04A 05A 06A → R 在第 6 關突破 80；Flu 2、Ent 3 → 腸病毒
  const s = play('P2', ['A', 'A', 'A', 'A', 'A', 'A']);
  assert.equal(s.infected, true);
  assert.equal(s.infectedAtLevel, 6);
  assert.equal(s.infectionType, 'Ent');
  s.stats.R = 10; // 模擬分數下降
  assert.equal(s.infected, true);
  assert.equal(healthEnding(s), 'entero');
  assert.equal(eggEnding(s) === 'heartSafe', false);
});

test('Flu 與 Ent 同分時鎖定為流感', () => {
  const s = createGame(data, { profileId: 'P6' }); begin(s, data);
  s.Flu = 2; s.Ent = 2; s.stats.R = 75;
  choose(s, data, '01A'); // R +8 → 83
  assert.equal(s.infected, true);
  assert.equal(s.infectionType, 'Flu');
});

test('第 9 關 D：K=1 不完成任務、K=2 才完成', () => {
  const k1 = play('P6', ['B', 'C', 'C', 'C', 'C', 'B', 'C', 'C', 'D']); // 只有 K1
  assert.deepEqual(k1.clueIds, ['K1']);
  assert.equal(k1.mission, false);
  const k2 = play('P6', ['B', 'C', 'C', 'C', 'C', 'B', 'B', 'C', 'D']); // K1＋K2
  assert.deepEqual(k2.clueIds, ['K1', 'K2']);
  assert.equal(k2.mission, true);
});

test('曖昧彩蛋邊界 L=20/21/39/40/69/70/84/85 無重疊、無缺口', () => {
  const s = createGame(data, { profileId: 'P6' });
  const expect = { 20: 'readNoReply', 21: 'distance', 39: 'distance', 40: 'friends', 69: 'friends', 70: 'almost', 84: 'almost', 85: 'heartSafe' };
  Object.entries(expect).forEach(([L, k]) => { s.stats.L = +L; assert.equal(eggEnding(s), k, 'L=' + L); });
  s.stats.L = 85; s.infected = true; assert.equal(eggEnding(s), 'heartIsolated');
  for (let L = 0; L <= 100; L++) { s.stats.L = L; assert.ok(data.endings.eggs[eggEnding(s)]); }
});

test('重玩會清空所有舊狀態', () => {
  const old = play('P1', 'AAAAAAAAAAAAAA'.split(''));
  assert.ok(old.history.length === 14);
  const fresh = createGame(data, { profileId: 'P1' });
  assert.equal(fresh.history.length, 0);
  assert.equal(fresh.contacts.length, 0);
  assert.equal(fresh.infected, false);
  assert.deepEqual(fresh.clueIds, []);
  assert.deepEqual(fresh.stats, { V: 80, H: 60, I: 75, M: 60, R: 10, L: 50, F: 60, G: 10 });
  assert.equal(fresh.npcStates.qing, 'healthy');
});

test('模板抽取等機率且只用一次亂數', () => {
  const cnt = {};
  for (let k = 0; k < 6; k++) {
    let calls = 0;
    const s = createGame(data, { rng: () => { calls++; return k / 6 + 0.01; } });
    cnt[s.profileId] = (cnt[s.profileId] || 0) + 1;
    assert.equal(calls, 1);
  }
  assert.equal(Object.keys(cnt).length, 6);
});

test('轉場只出現在第 4、8、12 關後；第 14 關後進入結局', () => {
  const s = createGame(data, { profileId: 'P6' }); begin(s, data);
  const seen = [];
  for (let k = 1; k <= 14; k++) {
    choose(s, data, String(k).padStart(2, '0') + 'B');
    next(s, data);
    if (s.phase === 'transition') { seen.push(k); continueTransition(s, data); }
  }
  assert.deepEqual(seen, RULES.transitionsAfter);
  assert.equal(s.phase, 'ending');
});

test('條件變體：小晴暴露與休養、第 11 關線上不建邊、第 7 關 A 改 Ent', () => {
  const s = play('P6', ['B', 'C', 'B', 'B', 'A', 'B', 'A']); // 05A 暴露 → 07A Flu 改 Ent
  assert.equal(s.flags.qingExposure, true);
  assert.equal(s.Flu, 0);
  assert.equal(s.Ent, 4);
  assert.equal(s.npcStates.qing, 'unwell');
  const r = play('P6', ['B', 'C', 'B', 'B', 'B', 'B', 'B', 'C', 'B', 'C', 'C']); // 07B 休養 → 11C 線上聊天
  assert.equal(r.flags.qingRest, true);
  assert.equal(r.history[10].text, '線上聊天');
  assert.equal(r.contacts.filter((c) => c.levelId === 11).length, 0);
  const n = play('P6', ['B', 'C', 'B', 'B', 'B', 'B', 'D', 'C', 'B', 'D', 'C']); // 未休養 → 11C 通風活動
  assert.equal(n.history[10].text, '通風活動');
  assert.equal(n.contacts.filter((c) => c.levelId === 11).length, 1);
});

test('第 5 關 C 額外記錄小雅—小晴防護接觸', () => {
  const s = play('P6', ['B', 'C', 'B', 'B', 'C']);
  const e = s.contacts.find((c) => c.source === 'ya' && c.target === 'qing');
  assert.ok(e); assert.equal(e.riskWeight, 1);
});

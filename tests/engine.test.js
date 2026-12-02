// 規格書 v1.0 §10 驗收測試：npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { data } from './load.js';
import { createGame, begin, choose, next, continueTransition, getEnding, eggEnding, healthEnding, friendEnding, getQuestion, getTransition, npcCard, yuJourney, CONDITIONS, RULES } from '../js/engine.js';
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
  // P2 AAAAA：第 5 關 R 達到 80；Flu 3（03A、04A）< Ent 4（01A、04A、05A）→ 腸病毒
  const s = play('P2', ['A', 'A', 'A', 'A', 'A']);
  assert.equal(s.infected, true);
  assert.equal(s.infectedAtLevel, 5);
  assert.equal(s.infectionType, 'Ent');
  s.stats.R = 10; // 模擬分數下降
  assert.equal(s.infected, true);
  assert.equal(healthEnding(s), 'entero');
  // P2 AAADAD：第 6 關判定；Flu 4 > Ent 3 → 流感
  const f = play('P2', ['A', 'A', 'A', 'D', 'A', 'D']);
  assert.equal(f.infectedAtLevel, 6);
  assert.equal(f.infectionType, 'Flu');
  assert.equal(healthEnding(f), 'sickLeave');
});

test('Flu 與 Ent 同分時鎖定為流感', () => {
  const s = createGame(data, { profileId: 'P6' }); begin(s, data);
  s.Flu = 3; s.Ent = 2; s.stats.R = 75;
  choose(s, data, '01A'); // R +15、Ent +1 → Flu 3 = Ent 3
  assert.equal(s.infected, true);
  assert.equal(s.infectionType, 'Flu');
});

test('第 9 關 D：K=1 不完成任務、K=2 才完成', () => {
  const k1 = play('P6', ['C', 'C', 'C', 'C', 'C', 'C', 'C', 'B', 'D']); // 只有 K1
  assert.deepEqual(k1.clueIds, ['K1']);
  assert.equal(k1.mission, false);
  const k2 = play('P6', ['C', 'C', 'C', 'C', 'C', 'C', 'B', 'B', 'D']); // K1＋K2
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
  assert.deepEqual(fresh.stats, { V: 80, H: 60, I: 75, M: 60, R: 10, L: 50, F: 60, G: 10, Y: 20 });
  assert.equal(fresh.npcStates.qing, 'healthy');
  assert.equal(fresh.npcStates.yu, 'healthy');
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

test('出場安排符合劇本：小宇 8 關（含第 5、12 關）、小晴 2 關', () => {
  const lv = data.levels.levels;
  assert.deepEqual(lv.filter((l) => l.npcIds.includes('yu')).map((l) => l.id), [1, 2, 5, 7, 8, 10, 12, 14]);
  assert.deepEqual(lv.filter((l) => l.npcIds.includes('qing')).map((l) => l.id), [4, 11]);
});

test('小宇防疫意識 Y：玩家的選擇會改變他的行為與對話', () => {
  const good = play('P6', ['C', 'C', 'B', 'C', 'C', 'C']); // Y = 20+10+5+10 = 45 → 第 7 關未戴口罩
  assert.equal(good.stats.Y, 45);
  assert.ok(getQuestion(good, data).addons.some((t) => t.includes('沒戴口罩')));
  assert.ok(getQuestion(good, data).prompt.includes('球鞋只綁好一隻'));
  const better = play('P6', ['C', 'C', 'B', 'C', 'C', 'C']);
  better.stats.Y = 50;
  assert.ok(getQuestion(better, data).addons.some((t) => t.includes('我有帶口罩')));
  choose(better, data, '07A'); // Y ≥ 50：小宇有戴口罩，07A 風險少 10
  const worse = play('P6', ['C', 'C', 'B', 'C', 'C', 'C']);
  choose(worse, data, '07A');
  assert.equal(worse.stats.R - better.stats.R, 10);
});

test('第 14 關與第 12 關後轉場依 Y 呈現不同的小宇', () => {
  const s = play('P6', 'CCBCCCBBDCCCB'.split(''));
  const yAt = s.stats.Y;
  assert.ok(yAt >= 60);
  assert.ok(getQuestion(s, data).addons.some((t) => t.includes('一人一杯')));
  const low = play('P6', 'AABAAAAAAAAAA'.split(''));
  assert.ok(low.stats.Y < 35);
  assert.ok(getQuestion(low, data).addons.some((t) => t.includes('照樣打球')));
  const t = createGame(data, { profileId: 'P6' });
  t.levelIndex = 12; t.stats.Y = 40;
  assert.ok(getTransition(t, data).text.includes('沒那麼麻煩'));
  assert.deepEqual(getTransition(t, data).npcIds, ['yu']);
});

test('死黨結局邊界 Y=34/35/59/60 與友情裂痕', () => {
  const s = createGame(data, { profileId: 'P6' });
  const expect = { 34: 'careless', 35: 'wavering', 59: 'wavering', 60: 'changed' };
  Object.entries(expect).forEach(([Y, k]) => { s.stats.Y = +Y; assert.equal(friendEnding(s).key, k); });
  s.stats.F = 39; assert.equal(friendEnding(s).rift, true);
  s.stats.F = 40; assert.equal(friendEnding(s).rift, false);
  assert.ok(getEnding(s).friend);
});

test('角色卡：每位 NPC 都有設定與敘述；小宇每天都有成長階段', () => {
  const s = createGame(data, { profileId: 'P6' });
  data.npcs.npcs.forEach((n) => { const c = npcCard(s, data, n.id, 1); assert.ok(c.role && c.desc); });
  [1, 2, 3, 4, 5, 6, 7].forEach((d) => [10, 40, 70].forEach((Y) => { s.stats.Y = Y; assert.ok(npcCard(s, data, 'yu', d).stage, `Day ${d} Y=${Y}`); }));
  assert.equal(yuJourney(s, data).length, 7);
});

test('條件變體：第 13 關無不適時改文字、第 10 關 A 額外記錄小宇—小雅接觸', () => {
  const s = play('P1', 'CCBCCCBBDCCC'.split(''));
  assert.equal(getQuestion(s, data).options[0].text, '沒仔細想，全部隨便勾一勾');
  const a = play('P6', 'CCBCCCCBDA'.split(''));
  assert.ok(a.contacts.find((c) => c.source === 'yu' && c.target === 'ya' && c.levelId === 10));
});

test('劇本條件：第 10 關依第 7 關的選擇改變小宇；第 12 關承接第 2 關作息', () => {
  const cared = play('P6', 'CCBCCCB'.split('').concat(['B', 'D']));
  assert.ok(getQuestion(cared, data).addons.some((t) => t.includes('要不要改期')));
  const hid = play('P6', 'CCBCCCA'.split('').concat(['B', 'D']));
  assert.ok(getQuestion(hid, data).addons.some((t) => t.includes('還有誰能到')));
  const outed = play('P6', 'CCBCCCD'.split('').concat(['B', 'D']));
  assert.equal(getQuestion(outed, data).addons.length, 0);
  const late = play('P1', 'BABCBCCBDCC'.split(''));
  assert.ok(!late.infected && late.stats.R < 60);
  assert.ok(getQuestion(late, data).addons.some((t) => t.includes('熬夜')));
  const rested = play('P1', 'BCBCBCCBDCC'.split(''));
  assert.ok(getQuestion(rested, data).addons.some((t) => t.includes('一整週下來有點累')));
  [1, 7, 14].forEach((id) => assert.ok(data.levels.levels[id - 1].ask));
});

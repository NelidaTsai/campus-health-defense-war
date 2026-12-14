// 驗收測試（規格書 v1.0 §10＋七天十四關劇本）：npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { data, dataM, raw } from './load.js';
import {
  createGame, begin, choose, next, continueTransition, getEnding, eggEnding, healthEnding, friendEnding,
  getQuestion, getTransition, npcCard, yuJourney, CONDITIONS, RULES
} from '../js/engine.js';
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
const P = (str) => str.split('');
const strip = (s) => { const c = JSON.parse(JSON.stringify(s)); delete c.elapsedMs; return c; };
const optText = (s, k) => getQuestion(s, data).options[k].text;

test('資料一致性：14 關、每關 4 個選項、ID 唯一、ruleId 與角色都存在', () => {
  const lv = data.levels.levels;
  assert.equal(lv.length, 14);
  const npcIds = new Set(data.npcs.npcs.map((n) => n.id));
  const ids = new Set();
  lv.forEach((l, k) => {
    assert.equal(l.id, k + 1);
    assert.equal(l.day, Math.floor(k / 2) + 1);
    assert.equal(l.options.length, 4, `第 ${l.id} 關`);
    l.npcIds.forEach((id) => assert.ok(npcIds.has(id), id));
    l.options.forEach((o, j) => {
      assert.equal(o.id, String(l.id).padStart(2, '0') + 'ABCD'[j]);
      assert.ok(!ids.has(o.id)); ids.add(o.id);
      [...(o.conditional || []), ...(o.textVariants || []), ...(o.contactsVariants || [])].forEach((c) => assert.ok(CONDITIONS[c.when], c.when));
      [...(o.contacts || []), ...(o.contactsVariants || []).flatMap((v) => v.contacts)].forEach((c) => {
        assert.ok([1, 2, 3].includes(c.riskWeight));
        assert.ok(npcIds.has(c.target) && (!c.source || npcIds.has(c.source)));
      });
    });
    [...(l.promptVariants || []), ...(l.promptAddons || [])].forEach((c) => assert.ok(CONDITIONS[c.when], c.when));
  });
  assert.equal(data.profiles.length, 6);
  assert.equal(data.npcs.npcs.length, 8);
});

test('出場安排符合劇本：小雅在熱音社（5、10）、班導當面互動（3、9）、數學老師發考卷（9）', () => {
  const lv = data.levels.levels;
  const at = (id) => lv.filter((l) => l.npcIds.includes(id)).map((l) => l.id);
  assert.deepEqual(at('ya'), [5, 10]);
  assert.deepEqual(at('teacher'), [3, 9, 13]);
  assert.deepEqual(at('math'), [9]);
  assert.deepEqual(at('qing'), [4, 11]);
  assert.deepEqual(at('yu'), [1, 2, 5, 7, 8, 10, 12, 14]);
  assert.ok(lv[4].scene.includes('熱音社'));
});

test('相同模板＋相同 14 個選擇 → 數值、旗標、結局、網絡完全一致', () => {
  const picks = P('ABCDABCDABCDAB');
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
  assert.equal(choose(s, data, '01A').ok, false);
  assert.equal(choose(s, data, '01B').ok, false);
  assert.deepEqual(strip(s), after);
  assert.equal(s.history.length, 1);
});

test('不在作答階段或不存在的選項會被拒絕', () => {
  const s = createGame(data, { profileId: 'P6' });
  assert.equal(choose(s, data, '01A').ok, false);
  begin(s, data);
  assert.equal(choose(s, data, '02A').ok, false);
  assert.equal(choose(s, data, '01Z').ok, false);
});

test('R ≥ 80 首次鎖定感染；之後 R 下降也不解除，類型依當時 Flu/Ent', () => {
  const s = play('P2', P('AAAAA')); // 第 5 關 R 達到 80；Flu 4 > Ent 3 → 流感
  assert.equal(s.infected, true);
  assert.equal(s.infectedAtLevel, 5);
  assert.equal(s.infectionType, 'Flu');
  s.stats.R = 10;
  assert.equal(s.infected, true);
  assert.equal(healthEnding(s), 'sickLeave');
  const e = play('P2', P('AABCABBBCA')); // 共飲、共食、傳考卷、聚餐 → 第 10 關判定腸病毒
  assert.equal(e.infectedAtLevel, 10);
  assert.equal(e.infectionType, 'Ent');
  assert.equal(healthEnding(e), 'entero');
});

test('Flu 與 Ent 同分時鎖定為流感', () => {
  const s = createGame(data, { profileId: 'P6' }); begin(s, data);
  s.Flu = 3; s.Ent = 2; s.stats.R = 75;
  choose(s, data, '01A'); // R +15、Ent +1 → Flu 3 = Ent 3
  assert.equal(s.infected, true);
  assert.equal(s.infectionType, 'Flu');
});

test('第 9 關 D：線索 K=1 不完成任務、K=2 才完成', () => {
  const k1 = play('P6', P('CCBCCBBBD')); // 只有 K2
  assert.deepEqual(k1.clueIds, ['K2']);
  assert.equal(k1.mission, false);
  const k2 = play('P6', P('CCCCCBBBD')); // K1＋K2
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
  const old = play('P1', P('AAAAAAAAAAAAAA'));
  assert.equal(old.history.length, 14);
  const fresh = createGame(data, { profileId: 'P1' });
  assert.equal(fresh.history.length, 0);
  assert.equal(fresh.contacts.length, 0);
  assert.equal(fresh.infected, false);
  assert.deepEqual(fresh.clueIds, []);
  assert.deepEqual(fresh.flags, {});
  assert.deepEqual(fresh.stats, { V: 80, H: 60, I: 75, M: 60, R: 10, L: 50, F: 60, G: 10, Y: 20 });
  assert.equal(fresh.npcStates.yu, 'healthy');
});

test('模板抽取等機率且只用一次亂數', () => {
  const seen = new Set();
  for (let k = 0; k < 6; k++) {
    let calls = 0;
    const s = createGame(data, { rng: () => { calls++; return k / 6 + 0.01; } });
    seen.add(s.profileId);
    assert.equal(calls, 1);
  }
  assert.equal(seen.size, 6);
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

test('情境變化：第 10 關依第 7 關切換旁白與四個按鈕', () => {
  ['B', 'D'].forEach((k7) => {
    const s = play('P6', P('CCBCCB' + k7 + 'BB'));
    const q = getQuestion(s, data);
    assert.ok(q.addons[0].includes('主動問大家能不能改期'));
    assert.equal(q.options[0].text, '照原計畫赴約，跟小雅確認自己會到。');
    assert.equal(q.options[3].text, '提議今晚先在線上挑下一首練團曲，改天再吃。');
  });
  ['A', 'C'].forEach((k7) => {
    const s = play('P6', P('CCBCCB' + k7 + 'BB'));
    const q = getQuestion(s, data);
    assert.ok(q.addons[0].includes('想保留原本的聚餐'));
    assert.equal(q.options[1].text, '私訊小宇，問他願不願意一起跟小雅提議改期。');
    assert.equal(q.options[2].text, '私下跟小雅說自己不去，請她先不用算你的位置。');
  });
});

test('情境變化：第 11 關依第 4 關（C）切換小晴的邀約與 D 選項', () => {
  const c = play('P6', P('CCBCCBBBBB'));
  let q = getQuestion(c, data);
  assert.ok(q.addons[0].includes('改天再見面也可以'));
  assert.equal(q.options[3].text, '直接和她另約時間。');
  const o = play('P6', P('CCBACBBBBB'));
  q = getQuestion(o, data);
  assert.ok(q.addons[0].includes('直接問你要不要一起去看表演'));
  assert.equal(q.options[3].text, '先跟她說今天想休息，再問她下次何時有空。');
  choose(c, data, '11D'); choose(o, data, '11D');
  assert.ok(c.stats.L > o.stats.L); // 小晴先提改天時，另約時間不會失分
});

test('情境變化：第 12 關依主角是否不適切換四個按鈕；沒有不適時承接第 2 關作息', () => {
  const ok = play('P1', P('CCBCCBBBBBC'));
  assert.ok(!ok.infected && ok.stats.R < 60);
  assert.equal(optText(ok, 0), '答應小宇，和他確認明天打球的時間。');
  assert.equal(optText(ok, 3), '告訴小宇明天想在家休息，改天再一起打球。');
  assert.ok(getQuestion(ok, data).addons.some((t) => t.includes('一整週下來有點累')));
  const late = play('P1', P('CABCCBBBBBC'));
  assert.ok(getQuestion(late, data).addons.some((t) => t.includes('熬夜')));
  const sick = play('P2', P('AAAAAAAAAAA'));
  assert.ok(sick.infected);
  assert.equal(optText(sick, 0), '先答應小宇打球，明早再看狀況。');
  assert.equal(optText(sick, 1), '把不舒服的情況告訴家人，請家人陪你處理。');
  choose(sick, data, '12A');
  assert.ok(sick.contacts.some((c) => c.levelId === 12 && c.target === 'family' && c.riskWeight === 3));
  choose(ok, data, '12A');
  assert.ok(!ok.contacts.some((c) => c.levelId === 12));
});

test('情境變化：第 14 關依第 1 關（C 一人一杯）切換照片與四個按鈕', () => {
  const two = play('P6', P('CCBCCBBBBBCBB'));
  let q = getQuestion(two, data);
  assert.ok(q.addons[0].includes('照片裡有兩杯'));
  assert.equal(q.options[2].text, '回他還記得一人一杯的約定，下次一起去買。');
  const one = play('P6', P('DCBCCBBBBBCBB'));
  q = getQuestion(one, data);
  assert.ok(q.addons[0].includes('照片裡有一杯'));
  assert.equal(q.options[2].text, '提議下次挑兩種口味，一人買一杯。');
});

test('第 13 關：身體不適卻勾「一切正常」，群聚風險上升更多', () => {
  const ok = play('P1', P('CCBCCBBBBBCB'));
  const sick = play('P2', P('AAAAAAAAAAAA'));
  const g0 = ok.stats.G, g1 = sick.stats.G;
  choose(ok, data, '13A'); choose(sick, data, '13A');
  assert.equal(ok.stats.G - g0, 5);
  assert.equal(sick.stats.G - g1, Math.min(25, 100 - g1));
});

test('第 12 關後轉場依 Y 呈現小宇的反思；死黨結局邊界', () => {
  const t = createGame(data, { profileId: 'P6' });
  t.levelIndex = 12; t.stats.Y = 40;
  assert.ok(getTransition(t, data).text.includes('沒那麼麻煩'));
  assert.deepEqual(getTransition(t, data).npcIds, ['yu']);
  const expect = { 34: 'careless', 35: 'wavering', 59: 'wavering', 60: 'changed' };
  Object.entries(expect).forEach(([Y, k]) => { t.stats.Y = +Y; assert.equal(friendEnding(t).key, k); });
  t.stats.F = 39; assert.equal(friendEnding(t).rift, true);
});

test('角色卡：每位 NPC 都有設定與敘述；小宇每天都有成長階段', () => {
  const s = createGame(data, { profileId: 'P6' });
  data.npcs.npcs.forEach((n) => { const c = npcCard(s, data, n.id, 1); assert.ok(c.role && c.desc); });
  [1, 2, 3, 4, 5, 6, 7].forEach((d) => [10, 40, 70].forEach((Y) => { s.stats.Y = Y; assert.ok(npcCard(s, data, 'yu', d).stage); }));
  assert.equal(yuJourney(s, data).length, 7);
});

test('網絡：第 5 關 C 記錄小雅、小宇的防護接觸；第 10 關 A 另記小宇—小雅；線上選項不建邊', () => {
  const s = play('P6', P('CCBCC'));
  assert.equal(s.contacts.filter((c) => c.levelId === 5).length, 2);
  assert.ok(s.contacts.filter((c) => c.levelId === 5).every((c) => c.riskWeight === 1));
  const a = play('P6', P('CCBCCBABBA'));
  assert.ok(a.contacts.find((c) => c.source === 'yu' && c.target === 'ya' && c.levelId === 10));
  const d = play('P6', P('CCBCCBBBBD'));
  assert.equal(d.contacts.filter((c) => c.levelId === 10).length, 0);
});

// ---------- 精簡版／插圖 ----------
function playMode(mode, profileId, picks) {
  const s = createGame(data, { profileId, mode });
  begin(s, data);
  const seenT = [];
  picks.forEach((letter) => {
    const id = String(s.levelIndex).padStart(2, '0') + letter;
    assert.ok(choose(s, data, id).ok, id);
    next(s, data);
    if (s.phase === 'transition') { seenT.push(s.levelIndex); continueTransition(s, data); }
  });
  return { s, seenT };
}

test('精簡版：5 關（1、4、5、7、14），轉場在第 4、7 關後，第 5 關作答後進入結局', () => {
  const { s, seenT } = playMode('short', 'P6', P('CCCBC'));
  assert.deepEqual(s.history.map((h) => h.levelId), [1, 4, 5, 7, 14]);
  assert.deepEqual(seenT, [4, 7]);
  assert.equal(s.phase, 'ending');
  const t = createGame(data, { profileId: 'P6', mode: 'short' });
  t.levelIndex = 7;
  const tr = getTransition(t, data);
  assert.equal(tr.nextDay, 7);
  assert.deepEqual(tr.npcIds, ['yu']);
});

test('精簡版：數值變化加倍；完整版不變', () => {
  const long = playMode('long', 'P6', P('A')).s, short = playMode('short', 'P6', P('A')).s;
  assert.equal(long.stats.R - 10, 15);
  assert.equal(short.stats.R - 10, 30);
});

test('精簡版：揪小宇洗手（05C）＋陪他求助（07B／D）才完成防疫任務', () => {
  assert.equal(playMode('short', 'P6', P('CCCB')).s.mission, true);
  assert.equal(playMode('short', 'P6', P('CCCD')).s.mission, true);
  assert.equal(playMode('short', 'P6', P('CCBB')).s.mission, false);
  assert.equal(playMode('long', 'P6', P('CCBCCCB')).s.mission, false); // 完整版要到第 9 關
});

test('精簡版：相同模板＋相同選擇結果一致', () => {
  const a = playMode('short', 'P3', P('ABCDA')).s, b = playMode('short', 'P3', P('ABCDA')).s;
  assert.deepEqual(strip(a), strip(b));
  assert.deepEqual(getEnding(a), getEnding(b));
});

test('每一關都有插圖檔，第 14 關依一人一杯切換兩杯／一杯', async () => {
  const { existsSync } = await import('node:fs');
  data.levels.levels.forEach((l) => {
    assert.ok(l.image, `第 ${l.id} 關沒有插圖`);
    [l.image, ...(l.imageVariants || []).map((v) => v.image)].forEach((src) => assert.ok(existsSync(new URL('../' + src, import.meta.url)), src));
  });
  const two = play('P6', P('CCBCCBBBBBCBB'));
  assert.ok(getQuestion(two, data).image.endsWith('14-two.svg'));
  const one = play('P6', P('DCBCCBBBBBCBB'));
  assert.ok(getQuestion(one, data).image.endsWith('14-one.svg'));
});

test('精簡版使用較短的旁白（每關 ≤ 50 字），完整版維持原劇本', () => {
  const { modeOf } = { modeOf: (m) => data.levels.modes[m] };
  modeOf('short').levels.forEach((id) => {
    const l = data.levels.levels.find((x) => x.id === id);
    assert.ok(l.promptShort && [...l.promptShort].length <= 50, `第 ${id} 關`);
    assert.ok([...l.promptShort].length < [...l.prompt].length);
  });
  const sh = createGame(data, { profileId: 'P6', mode: 'short' }); begin(sh, data);
  assert.equal(getQuestion(sh, data).prompt, data.levels.levels[0].promptShort);
  const lg = createGame(data, { profileId: 'P6' }); begin(lg, data);
  assert.equal(getQuestion(lg, data).prompt, data.levels.levels[0].prompt);
});

test('曖昧對象性別：選男生時名字、代名詞、角色卡、插圖、彩蛋全部換成男生版', async () => {
  const { existsSync } = await import('node:fs');
  // 兩種版本都不能留下沒替換的標記
  [data, dataM].forEach((d) => assert.ok(!/\{(crush|ta|crushKind|crushIcon|crushImg)\}/.test(JSON.stringify(d))));
  const l4 = dataM.levels.levels[3];
  assert.ok(l4.prompt.includes('小陽') && !l4.prompt.includes('小晴'));
  assert.ok(l4.prompt.includes('他拉近椅子') && !l4.prompt.includes('她'));
  assert.equal(l4.options[2].text, '問他喉嚨還好嗎，提議剩下的題目回家再一起解。');
  assert.ok(dataM.levels.levels[10].options[3].textVariants[0].text.includes('和他另約時間'));
  assert.ok(dataM.levels.intro.includes('隔壁班的小陽'));
  assert.ok(dataM.endings.eggs.heartIsolated.desc.includes('小陽'));
  // 其他角色的「她」（小雅、班導）不受影響
  assert.ok(dataM.levels.levels[4].prompt.includes('她宣布休息'));
  assert.ok(dataM.levels.levels[8].prompt.includes('她見你'));
  // 角色卡與插圖
  const s = createGame(dataM, { profileId: 'P6' });
  assert.equal(s.crush, 'm');
  const card = npcCard(s, dataM, 'qing', 2);
  assert.equal(card.name, '小陽');
  assert.ok(card.desc.includes('男生'));
  [4, 11].forEach((id) => {
    const img = dataM.levels.levels[id - 1].image;
    assert.ok(img.endsWith('-m.svg'), img);
    assert.ok(existsSync(new URL('../' + img, import.meta.url)), img);
    assert.ok(!data.levels.levels[id - 1].image.endsWith('-m.svg'));
  });
  // 女生版維持原本的小晴
  assert.equal(npcCard(createGame(data, { profileId: 'P6' }), data, 'qing', 2).name, '小晴');
  // 遊戲規則與性別無關：同樣的選擇得到同樣的數值與結局
  const pick = 'CCBCCBBBBBCBBB'.split('');
  const run = (d) => { const g = createGame(d, { profileId: 'P3' }); begin(g, d); pick.forEach((L, k) => { choose(g, d, String(k + 1).padStart(2, '0') + L); next(g, d); if (g.phase === 'transition') continueTransition(g, d); }); return g; };
  const a = run(data), b = run(dataM);
  assert.deepEqual(a.stats, b.stats);
  assert.deepEqual(getEnding(a), getEnding(b));
  assert.ok(raw.levels.crush.f && raw.levels.crush.m);
});

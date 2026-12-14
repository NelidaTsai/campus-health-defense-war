/* =========================================================
 * engine.js — 狀態引擎與結局判定（規格書 v1.0 §03、§05、§07、§08）
 *  純邏輯、不碰畫面；瀏覽器與 Node 測試共用。
 *  唯一亂數：開局抽取玩家模板。同模板＋同選擇序列 → 結果完全相同。
 * ========================================================= */

export const STAT_KEYS = ['V', 'H', 'I', 'M', 'R', 'L', 'F', 'G', 'Y'];
export const VISIBLE_KEYS = ['V', 'H', 'I', 'M', 'R'];

export const RULES = Object.freeze({
  infectAt: 80,          // R ≥ 80 首次鎖定感染
  fatigueBelow: 20,      // V < 20 → I 額外 −5
  fatiguePenalty: 5,
  dailyDrop: 8,          // 每日第二關後：未鎖定且 H≥70、I≥60 → R −8
  dailyDropH: 70,
  dailyDropI: 60,
  dailyRiseBelowV: 30,   // 否則未鎖定且 V<30 → R +5
  dailyRise: 5,
  transitionsAfter: [4, 8, 12],
  missionClues: 2,
  init: { L: 50, F: 60, G: 10, Y: 20 }   // Y＝小宇防疫意識（隱藏）
});

/** 條件式變體的固定 ruleId（JSON 只能引用這裡的 ID，不能執行任意程式碼） */
export const CONDITIONS = Object.freeze({
  ALWAYS: () => true,
  L_GE_75: (s) => s.stats.L >= 75,
  L_40_74: (s) => s.stats.L >= 40 && s.stats.L <= 74,
  L_LT_40: (s) => s.stats.L < 40,
  Y_GE_60: (s) => s.stats.Y >= 60,
  Y_35_59: (s) => s.stats.Y >= 35 && s.stats.Y <= 59,
  Y_LT_35: (s) => s.stats.Y < 35,
  Y_GE_50: (s) => s.stats.Y >= 50,
  Y_LT_50: (s) => s.stats.Y < 50,
  F_LT_40: (s) => s.stats.F < 40,
  YU_CARED: (s) => !!s.flags.yuCared,          // 第 7 關陪小宇求助（B／D）
  NOT_YU_CARED: (s) => !s.flags.yuCared,       // 第 7 關先保密或等他決定（A／C）
  YU_HID: (s) => !!s.flags.yuHid,
  QING_CAREFUL: (s) => !!s.flags.qingCareful,  // 第 4 關問小晴喉嚨、改回家再解（C）
  NOT_QING_CAREFUL: (s) => !s.flags.qingCareful,
  CUP_EACH: (s) => !!s.flags.cupEach,          // 第 1 關提議一人一杯（C）
  NOT_CUP_EACH: (s) => !s.flags.cupEach,
  NO_DISCOMFORT_STAYED_UP: (s) => !(s.infected || s.stats.R >= 60) && !!s.flags.stayedUp,
  NO_DISCOMFORT_RESTED: (s) => !(s.infected || s.stats.R >= 60) && !s.flags.stayedUp,
  F_GE_75: (s) => s.stats.F >= 75,
  K_GE_2: (s) => s.clueIds.length >= RULES.missionClues,
  INFECTED_FLU: (s) => s.infected && s.infectionType === 'Flu',
  INFECTED_ENT: (s) => s.infected && s.infectionType === 'Ent',
  R_GE_60: (s) => !s.infected && s.stats.R >= 60,
  DISCOMFORT: (s) => s.infected || s.stats.R >= 60,
  NO_DISCOMFORT: (s) => !(s.infected || s.stats.R >= 60)
});

export function cond(id, s) {
  const f = CONDITIONS[id];
  if (!f) throw new Error('未知的 ruleId：' + id);
  return !!f(s);
}

const clamp = (x) => Math.max(0, Math.min(100, x));
const clone = (o) => JSON.parse(JSON.stringify(o));

/** 建立新局。data = { profiles, npcs, levels }；rng 只用來抽模板 */
/**
 * 曖昧對象的性別：把資料裡的 {crush}（名字）、{ta}（她／他）、{crushKind}（女生／男生）、
 * {crushIcon}、{crushImg}（插圖檔名後綴）換成玩家選的版本，回傳一份新的資料。
 */
export function localize(raw, crush = 'f') {
  const c = (raw.levels.crush || {})[crush];
  if (!c) throw new Error('找不到曖昧對象設定：' + crush);
  const map = { '{crush}': c.name, '{ta}': c.ta, '{crushKind}': c.kind, '{crushIcon}': c.icon, '{crushImg}': c.img };
  const text = JSON.stringify(raw).replace(/\{(crush|ta|crushKind|crushIcon|crushImg)\}/g, (m) => map[m]);
  return Object.assign(JSON.parse(text), { crushKey: crush });
}

/** 版本設定：完整版 long（14 關）／精簡版 short（5 關）；資料在 levels.json 的 modes */
export function modeOf(data, mode = 'long') {
  const m = (data.levels.modes || {})[mode];
  if (m) return m;
  if (mode !== 'long') throw new Error('找不到版本：' + mode);
  return { name: '完整版', levels: data.levels.levels.map((l) => l.id), transitionsAfter: RULES.transitionsAfter, scale: 1 };
}

export function createGame(data, { rng = Math.random, profileId, mode = 'long' } = {}) {
  const m = modeOf(data, mode);
  const profiles = data.profiles;
  const profile = profileId ? profiles.find((p) => p.id === profileId) : profiles[Math.floor(rng() * profiles.length)];
  if (!profile) throw new Error('找不到模板：' + profileId);
  const npcStates = {};
  data.npcs.npcs.forEach((n) => { npcStates[n.id] = n.health; });
  const s = {
    profileId: profile.id,
    crush: data.crushKey || 'f',      // 曖昧對象性別（f 女生／m 男生）
    stats: { V: profile.V, H: profile.H, I: profile.I, M: profile.M, R: profile.R, ...RULES.init },
    Flu: 0, Ent: 0,
    clueIds: [],
    flags: {},
    infected: false, infectionType: null, infectedAtLevel: null,
    peakR: profile.R,
    mission: false,
    mode,
    route: m.levels.slice(),          // 這個版本要玩的關卡 id
    scale: m.scale || 1,              // 精簡版每個選擇代表好幾天，數值變化加倍
    missionOptions: m.missionOptions || [], // 精簡版沒有第 9 關，改由這些選項完成防疫任務
    missionRequires: m.missionRequires || null,
    waveG: m.waveG || 80,             // 全班請假潮門檻
    levelIndex: m.levels[0],          // 目前關卡 id
    phase: 'profile',
    history: [],
    contacts: [],
    npcStates
  };
  return s;
}

/** 從「抽取身分」進入第 1 關 */
export function begin(s, data) {
  if (s.phase !== 'profile') return false;
  s.phase = 'question';
  enterLevel(s, data);
  return true;
}

function levelOf(s, data) { return data.levels.levels.find((l) => l.id === s.levelIndex); }

function enterLevel(s, data) {
  const lv = levelOf(s, data);
  if (lv && lv.npcState) Object.assign(s.npcStates, lv.npcState);
}

function pickVariant(list, s) {
  return (list || []).find((v) => cond(v.when, s)) || null;
}

/** 目前關卡要顯示的內容（依選前狀態套用條件變體） */
export function getQuestion(s, data) {
  const lv = levelOf(s, data);
  const pv = pickVariant(lv.promptVariants, s);
  const addons = (lv.promptAddons || []).filter((a) => cond(a.when, s)).map((a) => a.text);
  return {
    id: lv.id, day: lv.day, title: lv.title,
    scene: (pv && pv.scene) || lv.scene,
    npcIds: lv.npcIds,
    prompt: pv ? pv.text : (s.mode === 'short' && lv.promptShort) ? lv.promptShort : lv.prompt, // 精簡版用短旁白
    addons,
    ask: lv.ask || '',
    image: (pickVariant(lv.imageVariants, s) || {}).image || lv.image || null,
    imageAlt: lv.imageAlt || lv.title,
    options: lv.options.map((o) => {
      const tv = pickVariant(o.textVariants, s);
      return { id: o.id, text: tv ? tv.text : o.text };
    })
  };
}

function lockCheck(s, levelId) {
  if (!s.infected && s.stats.R >= RULES.infectAt) {
    s.infected = true;
    s.infectionType = s.Flu >= s.Ent ? 'Flu' : 'Ent'; // 同分為流感
    s.infectedAtLevel = levelId;
    return true;
  }
  return false;
}

/**
 * 作答（§05 每次選擇的處理順序）
 * 回傳 { ok, reason?, result? }；非 question 階段或選項不存在時 ok=false、狀態不變
 */
export function choose(s, data, optionId) {
  if (s.phase !== 'question') return { ok: false, reason: 'phase' };
  const lv = levelOf(s, data);
  const opt = lv && lv.options.find((o) => o.id === optionId);
  if (!opt) return { ok: false, reason: 'option' };
  s.phase = 'feedback'; // 鎖定，連按只結算一次

  const pre = clone({ stats: s.stats, flags: s.flags, clueIds: s.clueIds, infected: s.infected, infectionType: s.infectionType, Flu: s.Flu, Ent: s.Ent });
  const preState = Object.assign({}, s, pre); // 條件一律讀選前狀態

  // 1) 差值與旗標（含條件修正）
  const delta = Object.assign({}, opt.delta);
  const flags = (opt.flags || []).slice();
  (opt.conditional || []).forEach((c) => {
    if (!cond(c.when, preState)) return;
    Object.entries(c.delta || {}).forEach(([k, v]) => { delta[k] = (delta[k] || 0) + v; });
    (c.flags || []).forEach((f) => flags.push(f));
  });
  if (s.scale !== 1) STAT_KEYS.forEach((k) => { if (delta[k]) delta[k] = Math.round(delta[k] * s.scale); });
  STAT_KEYS.forEach((k) => { if (delta[k]) s.stats[k] += delta[k]; });
  if (delta.Flu) s.Flu = Math.max(0, s.Flu + delta.Flu);
  if (delta.Ent) s.Ent = Math.max(0, s.Ent + delta.Ent);
  if ((s.missionOptions || []).includes(opt.id) && (!s.missionRequires || preState.flags[s.missionRequires])) flags.push('mission');
  flags.forEach((f) => { if (f === 'mission') s.mission = true; else s.flags[f] = true; });
  let clueGained = null;
  if (opt.clueId && !s.clueIds.includes(opt.clueId)) { s.clueIds.push(opt.clueId); clueGained = opt.clueId; }

  // 2) 疲勞 → 3) 限制範圍 → 4) peakR → 5) 感染鎖定
  const fatigue = s.stats.V < RULES.fatigueBelow;
  if (fatigue) s.stats.I -= RULES.fatiguePenalty;
  STAT_KEYS.forEach((k) => { s.stats[k] = clamp(s.stats[k]); });
  s.peakR = Math.max(s.peakR, s.stats.R);
  let infectedNow = lockCheck(s, lv.id);

  // 6) 網絡接觸紀錄（線上互動不建邊）
  const cv = pickVariant(opt.contactsVariants, preState);
  const contacts = cv ? cv.contacts : (opt.contacts || []);
  const rel = (id) => { const n = data.npcs.npcs.find((x) => x.id === id); return n ? n.relationship : ''; };
  contacts.forEach((c) => {
    const source = c.source || 'player';
    s.contacts.push({
      source, target: c.target, levelId: lv.id,
      relationship: source === 'player' ? rel(c.target) : rel(source) + '—' + rel(c.target),
      durationClass: c.durationClass, distanceClass: c.distanceClass, protection: c.protection, riskWeight: c.riskWeight
    });
  });

  // 7) 每日第二關後的風險管理
  let daily = null;
  if (lv.id % 2 === 0 && !s.infected) {
    if (s.stats.H >= RULES.dailyDropH && s.stats.I >= RULES.dailyDropI) { s.stats.R = clamp(s.stats.R - RULES.dailyDrop); daily = -RULES.dailyDrop; }
    else if (s.stats.V < RULES.dailyRiseBelowV) { s.stats.R = clamp(s.stats.R + RULES.dailyRise); daily = RULES.dailyRise; }
    s.peakR = Math.max(s.peakR, s.stats.R);
    if (lockCheck(s, lv.id)) infectedNow = true;
  }

  const visibleDelta = {};
  VISIBLE_KEYS.forEach((k) => { visibleDelta[k] = s.stats[k] - pre.stats[k]; });
  const optText = getOptionText(opt, preState);
  const reaction = opt.reaction || null;
  s.history.push({ levelId: lv.id, optionId: opt.id, text: optText, feedback: opt.feedback || lv.feedback, reaction, clueGained, infectedNow, daily, Y: s.stats.Y });

  return { ok: true, result: { optionId: opt.id, text: optText, visibleDelta, feedback: opt.feedback || lv.feedback, reaction, clueGained, infectedNow, fatigue, daily } };
}

function getOptionText(opt, s) {
  const tv = pickVariant(opt.textVariants, s);
  return tv ? tv.text : opt.text;
}

/** 回饋後按「下一關」：第 4、8、12 關後進入固定轉場；第 14 關後進入結局 */
export function next(s, data) {
  if (s.phase !== 'feedback') return false;
  const pos = s.route.indexOf(s.levelIndex);
  if (pos >= s.route.length - 1) { s.phase = 'ending'; return true; }
  if (modeOf(data, s.mode).transitionsAfter.includes(s.levelIndex)) { s.phase = 'transition'; return true; }
  s.levelIndex = s.route[pos + 1]; s.phase = 'question'; enterLevel(s, data);
  return true;
}

export function continueTransition(s, data) {
  if (s.phase !== 'transition') return false;
  s.levelIndex = s.route[s.route.indexOf(s.levelIndex) + 1]; s.phase = 'question'; enterLevel(s, data);
  return true;
}

/** §07 健康結局（由上而下首個符合） */
export function healthEnding(s) {
  const { V, H, I, M, R, G } = s.stats;
  if (s.infected && s.infectionType === 'Ent') return 'entero';
  if (s.infected && s.infectionType === 'Flu') return 'sickLeave';
  if (G >= (s.waveG || 80)) return 'wave';
  if (s.mission && G < 50) return 'expert';
  if (V >= 75 && H >= 75 && I >= 75 && M >= 75) return 'perfect';
  if (s.peakR >= 60 && R < 60) return 'keeper';
  if (V <= 30 || M <= 30) return 'tired';
  return 'safe';
}

/** §07 曖昧彩蛋（區間不重疊、無缺口） */
export function eggEnding(s) {
  const L = s.stats.L;
  if (L >= 85) return s.infected ? 'heartIsolated' : 'heartSafe';
  if (L >= 70) return 'almost';
  if (L >= 40) return 'friends';
  if (L >= 21) return 'distance';
  return 'readNoReply';
}

/** 死黨主線：依小宇防疫意識 Y 決定第七天的轉變 */
export function friendEnding(s) {
  const Y = s.stats.Y;
  return { key: Y >= 60 ? 'changed' : Y >= 35 ? 'wavering' : 'careless', rift: s.stats.F < 40 };
}

export function getEnding(s) {
  return { health: healthEnding(s), egg: eggEnding(s), friend: friendEnding(s) };
}

/** 轉場內容（第 4、8、12 關後；第 12 關後依 Y 呈現小宇的反思） */
export function getTransition(s, data) {
  const own = modeOf(data, s.mode).transitions || {};
  const t = own[String(s.levelIndex)] || data.levels.transitions[String(s.levelIndex)];
  const v = pickVariant(t.variants, s);
  const dayOfId = (id) => data.levels.levels.find((l) => l.id === id).day;
  const nextId = s.route[s.route.indexOf(s.levelIndex) + 1];
  return { title: t.title, text: v ? v.text : t.text, npcIds: t.npcIds || [], day: dayOfId(s.levelIndex), nextDay: dayOfId(nextId) };
}

/** 角色卡：設定＋敘述；小宇會依天數與 Y 顯示成長階段 */
export function npcCard(s, data, id, day) {
  const n = data.npcs.npcs.find((x) => x.id === id);
  let stage = null;
  if (n.stages) stage = n.stages.find((st) => st.day === day && (!st.when || cond(st.when, s))) || null;
  return { id: n.id, name: n.name, icon: n.icon, relationship: n.relationship, role: n.role, desc: n.desc, stage, health: s.npcStates[n.id] };
}

/** 小宇七天的成長軌跡（結局頁用） */
export function yuJourney(s, data) {
  const n = data.npcs.npcs.find((x) => x.id === 'yu');
  return [1, 2, 3, 4, 5, 6, 7].map((d) => n.stages.find((st) => st.day === d && (!st.when || cond(st.when, s))));
}

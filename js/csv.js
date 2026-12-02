/* =========================================================
 * csv.js — 題庫模板（CSV / Excel）匯入匯出
 *  企劃組員可以：下載目前題庫 CSV → 用 Excel 編輯 → 在遊戲首頁匯入，立即試玩。
 *  每個「選項」一列；同一關的關卡欄位可只填在 A 列，其餘列留白會自動沿用。
 * ========================================================= */
(function (G) {
  'use strict';

  const LEVEL_COLS = [
    ['關卡編號', 'id'], ['天', 'day'], ['時段', 'slot'], ['標題', 'title'], ['地點', 'place'], ['圖示', 'icon'],
    ['接觸情境', 'ctx'], ['腸病毒加成', 'enteroBoost'], ['情境文字', 'intro'], ['情境文字_已感染', 'introSick'], ['小知識', 'tip']
  ];
  const OPT_COLS = [
    ['選項', 'key'], ['選項文字', 't'], ['活力', 'v'], ['衛生', 'h'], ['免疫', 'i'], ['心理', 'm'], ['風險', 'r'],
    ['Flu點', 'flu'], ['Entero點', 'ent'], ['接觸倍率', 'exp'], ['班級傳播倍率', 'cls'], ['冷漠旁觀', 'cold'],
    ['線索', 'clue'], ['特殊動作', 'act'], ['結果文字', 'res'], ['結果文字_已感染', 'resSick']
  ];
  const EVENT_COLS = [
    ['事件', 'eid'], ['圖示', 'icon'], ['標題', 'title'], ['情境文字', 'text'], ['選項', 'key'], ['選項文字', 't'],
    ['活力', 'v'], ['衛生', 'h'], ['免疫', 'i'], ['心理', 'm'], ['風險', 'r'], ['Flu點', 'flu'], ['Entero點', 'ent'],
    ['班級傳播倍率', 'cls'], ['結果文字', 'res']
  ];
  const NUM = new Set(['id', 'day', 'enteroBoost', 'v', 'h', 'i', 'm', 'r', 'flu', 'ent', 'exp', 'cls', 'cold']);

  // ---------- CSV 解析（支援引號、逗號、換行） ----------
  function parse(text) {
    text = text.replace(/^﻿/, '');
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); cur = '';
        if (row.some((x) => x.trim() !== '')) rows.push(row);
        row = [];
      } else cur += ch;
    }
    row.push(cur);
    if (row.some((x) => x.trim() !== '')) rows.push(row);
    return rows;
  }

  const esc = (v) => {
    if (v == null) return '';
    const s = String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const ctxToStr = (ctx) => Object.entries(ctx || {}).map(([k, v]) => k + ':' + v).join(' ');
  const strToCtx = (s) => {
    const o = {};
    String(s || '').split(/[\s;；、]+/).filter(Boolean).forEach((p) => { const [k, v] = p.split(/[:：]/); if (k) o[k.trim()] = v == null ? 1 : +v; });
    return o;
  };

  function toObjects(rows, cols) {
    const head = rows[0].map((h) => h.trim());
    const idx = cols.map(([zh]) => head.indexOf(zh));
    const missing = cols.filter((c, k) => idx[k] < 0 && !['情境文字_已感染', '結果文字_已感染', '腸病毒加成'].includes(c[0])).map((c) => c[0]);
    if (missing.length) throw new Error('缺少欄位：' + missing.join('、'));
    return rows.slice(1).map((r) => {
      const o = {};
      cols.forEach(([, key], k) => {
        if (idx[k] < 0) return;
        const raw = (r[idx[k]] || '').trim();
        if (raw === '') return;
        o[key] = NUM.has(key) ? +raw : raw;
      });
      return o;
    });
  }

  // ---------- 匯入：關卡 ----------
  function rowsToLevels(rows) {
    const objs = toObjects(rows, LEVEL_COLS.concat(OPT_COLS));
    const levels = []; let lv = null;
    objs.forEach((o, n) => {
      if (o.id != null && (!lv || lv.id !== o.id)) {
        lv = { id: o.id, options: [] };
        levels.push(lv);
      }
      if (!lv) throw new Error('第 ' + (n + 2) + ' 列沒有關卡編號');
      LEVEL_COLS.forEach(([, k]) => { if (o[k] != null && k !== 'id') lv[k] = k === 'ctx' ? strToCtx(o[k]) : o[k]; });
      const opt = {};
      OPT_COLS.forEach(([, k]) => { if (o[k] != null && k !== 'key') opt[k] = o[k]; });
      if (!opt.t) return;
      const key = String(o.key || '').toUpperCase();
      if (key === '隱藏' || key === 'HIDDEN') lv.hidden = opt; else lv.options.push(opt);
    });
    levels.forEach((l) => {
      if (!l.ctx) l.ctx = {};
      if (l.options.length !== 4) throw new Error('第 ' + l.id + ' 關需要剛好 4 個選項（目前 ' + l.options.length + ' 個）');
      ['day', 'slot', 'title', 'intro'].forEach((k) => { if (l[k] == null) throw new Error('第 ' + l.id + ' 關缺少「' + LEVEL_COLS.find((c) => c[1] === k)[0] + '」'); });
    });
    if (!levels.length) throw new Error('沒有讀到任何關卡');
    return levels;
  }

  // ---------- 匯入：隨機事件 ----------
  function rowsToEvents(rows) {
    const objs = toObjects(rows, EVENT_COLS);
    const evs = []; let ev = null;
    objs.forEach((o) => {
      if (o.eid != null && (!ev || ev.eid !== o.eid)) { ev = { eid: o.eid, options: [] }; evs.push(ev); }
      if (!ev) return;
      ['icon', 'title', 'text'].forEach((k) => { if (o[k] != null) ev[k] = o[k]; });
      const opt = {};
      EVENT_COLS.slice(5).forEach(([, k]) => { if (o[k] != null) opt[k] = o[k]; });
      opt.t = o.t;
      if (opt.t) ev.options.push(opt);
    });
    evs.forEach((e) => { if (e.options.length !== 2) throw new Error('事件「' + (e.title || e.eid) + '」需要 2 個選項'); });
    return evs;
  }

  /** 自動判斷是關卡表還是事件表，回傳 { type, data } */
  function importText(text) {
    const rows = parse(text);
    if (rows.length < 2) throw new Error('檔案是空的');
    const head = rows[0].map((h) => h.trim().replace(/^﻿/, ''));
    if (head.includes('關卡編號')) return { type: 'levels', data: rowsToLevels(rows) };
    if (head.includes('事件')) return { type: 'events', data: rowsToEvents(rows) };
    throw new Error('看不懂這個檔案：第一列需要「關卡編號」或「事件」欄位');
  }

  // ---------- 匯出 ----------
  function levelsToCSV(levels) {
    const head = LEVEL_COLS.concat(OPT_COLS).map((c) => c[0]);
    const lines = [head.join(',')];
    levels.forEach((l) => {
      const opts = l.options.map((o, k) => Object.assign({ key: 'ABCD'[k] }, o));
      if (l.hidden) opts.push(Object.assign({ key: '隱藏' }, l.hidden));
      opts.forEach((o, k) => {
        const lvCells = LEVEL_COLS.map(([, key]) => (k === 0 ? (key === 'ctx' ? ctxToStr(l.ctx) : l[key]) : (key === 'id' ? l.id : '')));
        const opCells = OPT_COLS.map(([, key]) => o[key]);
        lines.push(lvCells.concat(opCells).map(esc).join(','));
      });
    });
    return '﻿' + lines.join('\r\n') + '\r\n';
  }

  function eventsToCSV(events) {
    const lines = [EVENT_COLS.map((c) => c[0]).join(',')];
    events.forEach((e, n) => {
      e.options.forEach((o, k) => {
        const row = EVENT_COLS.map(([, key]) => {
          if (key === 'eid') return n + 1;
          if (['icon', 'title', 'text'].includes(key)) return k === 0 ? e[key] : '';
          if (key === 'key') return k + 1;
          return o[key];
        });
        lines.push(row.map(esc).join(','));
      });
    });
    return '﻿' + lines.join('\r\n') + '\r\n';
  }

  G.CSV = { parse, importText, rowsToLevels, rowsToEvents, levelsToCSV, eventsToCSV, LEVEL_COLS, OPT_COLS, EVENT_COLS };
})(typeof window !== 'undefined' ? (window.CHG = window.CHG || {}) : (globalThis.CHG = globalThis.CHG || {}));

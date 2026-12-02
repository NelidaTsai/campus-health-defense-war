/* 由 js/data.js 產生 Excel 可開啟的題庫模板 CSV
 * 執行：node tools/export-templates.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
require('../js/network.js');
require('../js/data.js');
require('../js/csv.js');
const G = globalThis.CHG;
const out = path.join(__dirname, '..', 'templates');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, '關卡題庫模板.csv'), G.CSV.levelsToCSV(G.Data.LEVELS));
fs.writeFileSync(path.join(out, '隨機事件模板.csv'), G.CSV.eventsToCSV(G.Data.EVENTS));

// 往返測試：匯出再匯入，內容需一致
const back = G.CSV.importText(fs.readFileSync(path.join(out, '關卡題庫模板.csv'), 'utf8'));
const ev = G.CSV.importText(fs.readFileSync(path.join(out, '隨機事件模板.csv'), 'utf8'));
const norm = (l) => JSON.stringify(l.map((x) => ({ id: x.id, n: x.options.length, intro: x.intro, ctx: x.ctx, opts: x.options.map((o) => [o.t, o.r || 0, o.act || '']), hidden: x.hidden && x.hidden.t })));
if (norm(back.data) !== norm(G.Data.LEVELS) || ev.data.length !== G.Data.EVENTS.length) { console.error('❌ 匯出／匯入結果不一致'); process.exit(1); }
console.log('✅ 已輸出 templates/關卡題庫模板.csv（' + back.data.length + ' 關）與 templates/隨機事件模板.csv（' + ev.data.length + ' 個事件），往返測試通過');

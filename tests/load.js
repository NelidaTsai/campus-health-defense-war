// 測試用：從 data/ 讀取 JSON（瀏覽器版由 ui.js 用 fetch 讀取同一批檔案）
import { readFileSync } from 'node:fs';
import { localize } from '../js/engine.js';
const read = (f) => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
export const raw = { profiles: read('profiles.json'), npcs: read('npcs.json'), levels: read('levels.json'), endings: read('endings.json') };
export const data = localize(raw, 'f');      // 預設：曖昧對象是女生（小晴）
export const dataM = localize(raw, 'm');     // 曖昧對象是男生（小陽）

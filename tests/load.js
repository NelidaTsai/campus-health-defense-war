// 測試用：從 data/ 讀取 JSON（瀏覽器版由 ui.js 用 fetch 讀取同一批檔案）
import { readFileSync } from 'node:fs';
const read = (f) => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
export const data = { profiles: read('profiles.json'), npcs: read('npcs.json'), levels: read('levels.json'), endings: read('endings.json') };

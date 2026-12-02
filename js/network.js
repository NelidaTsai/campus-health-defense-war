/* =========================================================
 * network.js — 接觸網絡（規格書 v1.0 §09）
 *  固定 9 個節點：player＋8 位 NPC。
 *  權重分級：0 無實體接觸（不建邊）、1 防護接觸、2 一般接觸、3 高暴露。
 *  接觸權重與感染分數分開，節點顏色只代表「劇本設定」，不代表確診。
 * ========================================================= */

export const WEIGHT_LABEL = { 1: '防護接觸', 2: '一般接觸', 3: '高暴露' };
export const WEIGHT_COLOR = { 1: '#4caf8a', 2: '#e6a23c', 3: '#d9534f' };

/** 同一對節點累加接觸次數及權重 */
export function aggregate(contacts) {
  const pairs = {};
  contacts.forEach((c) => {
    if (!c.riskWeight) return;
    const key = [c.source, c.target].sort().join('|');
    const p = pairs[key] || (pairs[key] = { source: c.source, target: c.target, count: 0, totalWeight: 0, maxWeight: 0, levels: [], relationship: c.relationship });
    p.count++;
    p.totalWeight += c.riskWeight;
    p.maxWeight = Math.max(p.maxWeight, c.riskWeight);
    p.levels.push(c.levelId);
  });
  return Object.values(pairs);
}

/** 轉成 Cytoscape elements（玩家置中，NPC 排成一圈） */
export function toElements(state, npcData) {
  const npcs = npcData.npcs;
  const R = 150;
  const playerColor = state.infected ? (state.infectionType === 'Ent' ? '#9b5de5' : '#e8782a') : '#3a86ff';
  const nodes = [{ data: { id: 'player', label: '你', color: playerColor, kind: 'player' }, position: { x: 0, y: 0 } }]
    .concat(npcs.map((n, k) => {
      const a = -Math.PI / 2 + (k / npcs.length) * Math.PI * 2;
      const h = state.npcStates[n.id];
      return {
        data: { id: n.id, label: n.name, color: (npcData.healthLabels[h] || {}).color || '#ccc', kind: 'npc', health: h },
        position: { x: Math.round(Math.cos(a) * R), y: Math.round(Math.sin(a) * R) }
      };
    }));
  const edges = aggregate(state.contacts).map((p) => ({
    data: {
      id: 'e-' + p.source + '-' + p.target, source: p.source, target: p.target,
      width: 1.5 + p.totalWeight * 1.2, color: WEIGHT_COLOR[p.maxWeight],
      label: '×' + p.count, count: p.count, totalWeight: p.totalWeight, maxWeight: p.maxWeight, levels: p.levels.join(',')
    }
  }));
  return { nodes, edges };
}

/** 用 Cytoscape 畫出網絡（需先載入 lib/cytoscape.min.js） */
export function render(container, elements, { ink = '#1d2b28', onTap } = {}) {
  const cytoscape = globalThis.cytoscape;
  if (!cytoscape) {
    container.innerHTML = '<p class="muted pad">⚠️ 找不到 Cytoscape，網絡圖無法顯示。</p>';
    return null;
  }
  container.innerHTML = '';
  const cy = cytoscape({
    container,
    elements: elements.nodes.concat(elements.edges),
    layout: { name: 'preset', padding: 24 },
    minZoom: 0.4, maxZoom: 2.5, wheelSensitivity: 0.2, boxSelectionEnabled: false,
    style: [
      { selector: 'node', style: { 'background-color': 'data(color)', label: 'data(label)', color: ink, 'font-size': 13, 'text-valign': 'bottom', 'text-margin-y': 4, width: 34, height: 34, 'border-width': 2, 'border-color': ink, 'font-family': 'Noto Sans TC, sans-serif', 'font-weight': 700 } },
      { selector: 'node[kind = "player"]', style: { shape: 'star', width: 46, height: 46 } },
      { selector: 'edge', style: { width: 'data(width)', 'line-color': 'data(color)', label: 'data(label)', 'font-size': 11, color: ink, 'text-background-color': '#ffffff', 'text-background-opacity': 0.85, 'text-background-padding': 2, 'curve-style': 'bezier', opacity: 0.9 } }
    ]
  });
  if (onTap) cy.on('tap', 'node, edge', (ev) => onTap(ev.target));
  return cy;
}

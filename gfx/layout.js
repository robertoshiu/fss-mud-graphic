// 區域排版：用出口方向把每個區域的房間排到格點上（圖形地圖用）。純函式，不碰 DOM。
//
// 規則：從區域第一個房間廣度優先展開，八個平面方向照向量擺；上下、進出這類沒有平面方向的出口，
// 依偏好位置找第一個空格。位置被占用時，往外一圈一圈找最近的空格。互不相連的房間群往右另起一塊。

export const VEC = {
  north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0],
  northeast: [1, -1], northwest: [-1, -1], southeast: [1, 1], southwest: [-1, 1],
};

// 沒有平面方向的出口，優先擺放的相對位置
const PREFER = {
  up: [[0, -1], [1, -1], [-1, -1], [1, 0], [-1, 0]],
  down: [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]],
  enter: [[1, -1], [1, 0], [0, -1], [-1, -1]],
  out: [[-1, 1], [-1, 0], [0, 1], [1, 1]],
};

const key = (x, y) => `${x},${y}`;

function nearestFree(occ, x, y) {
  if (!occ.has(key(x, y))) return [x, y];
  for (let k = 1; k < 50; k++) {
    let best = null;
    for (let dx = -k; dx <= k; dx++) {
      for (let dy = -k; dy <= k; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== k || occ.has(key(x + dx, y + dy))) continue;
        const d = dx * dx + dy * dy;
        if (!best || d < best[2]) best = [x + dx, y + dy, d];
      }
    }
    if (best) return [best[0], best[1]];
  }
  return [x + 50, y];
}

// rooms：[{ id, exits: { dir: targetId } }]，依內容檔順序。回傳 { pos: Map(id → {x,y}), edges, bounds }
export function layoutRooms(rooms) {
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const pos = new Map();
  const occ = new Map();
  const place = (id, x, y) => {
    pos.set(id, { x, y });
    occ.set(key(x, y), id);
  };
  let maxX = -Infinity;
  for (const root of rooms) {
    if (pos.has(root.id)) continue;
    const ox = pos.size ? maxX + 2 : 0;
    place(root.id, ox, 0);
    maxX = Math.max(maxX, ox);
    const queue = [root.id];
    while (queue.length) {
      const id = queue.shift();
      const { x, y } = pos.get(id);
      for (const [dir, to] of Object.entries(byId.get(id).exits || {})) {
        if (!byId.has(to) || pos.has(to)) continue;
        let spot;
        if (VEC[dir]) spot = nearestFree(occ, x + VEC[dir][0], y + VEC[dir][1]);
        else {
          const pref = (PREFER[dir] || PREFER.enter).map(([dx, dy]) => [x + dx, y + dy]).find(([a, b]) => !occ.has(key(a, b)));
          spot = pref || nearestFree(occ, x + 1, y);
        }
        place(to, spot[0], spot[1]);
        maxX = Math.max(maxX, spot[0]);
        queue.push(to);
      }
    }
  }
  // 平移到左上角從 0 開始
  let minX = Infinity;
  let minY = Infinity;
  let mx = -Infinity;
  let my = -Infinity;
  for (const p of pos.values()) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
  }
  for (const p of pos.values()) {
    p.x -= minX;
    p.y -= minY;
    mx = Math.max(mx, p.x);
    my = Math.max(my, p.y);
  }
  // 連線：同一對房間只畫一次；kind = flat（平面方向且位置相符）、bend（位置對不上）、vertical（上下進出）
  const edges = [];
  const seen = new Set();
  for (const r of rooms) {
    for (const [dir, to] of Object.entries(r.exits || {})) {
      if (!byId.has(to)) continue;
      const pair = [r.id, to].sort().join('|');
      if (seen.has(pair)) continue;
      seen.add(pair);
      const a = pos.get(r.id);
      const b = pos.get(to);
      let kind = 'vertical';
      if (VEC[dir]) kind = b.x - a.x === VEC[dir][0] && b.y - a.y === VEC[dir][1] ? 'flat' : 'bend';
      edges.push({ from: r.id, to, dir, kind });
    }
  }
  return { pos, edges, bounds: { w: rooms.length ? mx + 1 : 0, h: rooms.length ? my + 1 : 0 } };
}

// 世界裡某個區域的排版（有快取）
const cache = new WeakMap();
export function layoutZone(world, zoneId) {
  let per = cache.get(world);
  if (!per) cache.set(world, (per = new Map()));
  if (per.has(zoneId)) return per.get(zoneId);
  const zone = world.zones.get(zoneId);
  const rooms = (zone?.rooms || []).map((r) => ({ id: r.id, exits: r.exits }));
  const lay = layoutRooms(rooms);
  // 通往別區的出口：記下方向，地圖在格子邊緣畫箭頭
  lay.outs = [];
  for (const r of zone?.rooms || []) {
    for (const [dir, to] of Object.entries(r.exits)) {
      const t = world.room(to);
      if (t && t.zone !== zoneId) lay.outs.push({ from: r.id, to, dir, zone: t.zone });
    }
  }
  per.set(zoneId, lay);
  return lay;
}

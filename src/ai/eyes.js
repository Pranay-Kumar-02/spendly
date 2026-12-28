// Turns what the two picture models give into lines of text. The first model marks where writing is, the second
// one reads a strip of it. Only sums here, no model and no picture, so all of it can be tested alone.

const HULL = (points) => { // the outline of a cloud of points, by Andrew's method
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && cross(h.at(-2), h.at(-1), q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
};

/** The smallest rectangle around the points: middle, width along the writing, height and angle. */
export function around(points) {
  const hull = HULL(points);
  let best = null;
  for (let i = 0; i < hull.length; i++) {
    const [a, b] = [hull[i], hull[(i + 1) % hull.length]];
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of hull) { const u = x * c + y * s; const v = y * c - x * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) { const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2]; best = { area, x: u * c - v * s, y: u * s + v * c, w: u1 - u0, h: v1 - v0, angle }; }
  }
  if (!best) return null;
  let { x, y, w, h, angle } = best;
  // Between -45 and 45 degrees, so the width runs along level writing.
  while (angle > Math.PI / 4) { angle -= Math.PI / 2; [w, h] = [h, w]; }
  while (angle <= -Math.PI / 4) { angle += Math.PI / 2; [w, h] = [h, w]; }
  return { x, y, w, h, angle };
}

/** Finds the strips of writing in the map of the first model. The settings are the ones that came with it. */
export function strips(map, width, height, { bar = 0.2, sure = 0.4, grow = 1.4 } = {}) {
  const seen = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  const found = [];
  for (let start = 0; start < map.length; start++) {
    if (seen[start] || map[start] <= bar) continue;
    let top = 0;
    let sum = 0;
    let count = 0;
    const edge = new Map(); // the first and the last point of every row are enough for the outline
    stack[top++] = start;
    seen[start] = 1;
    while (top) {
      const at = stack[--top];
      const x = at % width;
      const y = (at - x) / width;
      sum += map[at];
      count++;
      const row = edge.get(y);
      if (!row) edge.set(y, [x, x + 1]); else { if (x < row[0]) row[0] = x; if (x + 1 > row[1]) row[1] = x + 1; }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const [nx, ny] = [x + dx, y + dy];
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const next = ny * width + nx;
        if (!seen[next] && map[next] > bar) { seen[next] = 1; stack[top++] = next; }
      }
    }
    if (count < 12 || sum / count < sure) continue;
    const box = around([...edge].flatMap(([y, [a, b]]) => [[a, y], [b, y], [a, y + 1], [b, y + 1]]));
    if (!box || Math.min(box.w, box.h) < 3) continue;
    const more = (box.w * box.h * grow) / (2 * (box.w + box.h)); // the model marks a strip thinner than it is
    found.push({ ...box, w: box.w + 2 * more, h: box.h + 2 * more });
  }
  return found;
}

/** The most likely letters of a strip, and how sure the model is. The first of its classes means "no new letter". */
export function letters(data, steps, classes, alphabet) {
  let text = "";
  let sum = 0;
  let count = 0;
  let last = 0;
  for (let i = 0; i < steps; i++) {
    let best = 0;
    for (let c = 1; c < classes; c++) if (data[i * classes + c] > data[i * classes + best]) best = c;
    if (best && best !== last) { text += alphabet[best - 1] ?? " "; sum += data[i * classes + best]; count++; }
    last = best;
  }
  return { text: text.trim(), sure: count ? sum / count : 0 };
}

/** Puts the strips that stand next to each other into rows, from top to bottom, also when the picture is tilted. */
export function rowsOf(list) {
  if (!list.length) return [];
  const angles = list.filter((b) => b.w > b.h * 2).map((b) => b.angle).sort((a, b) => a - b);
  const tilt = angles.length ? angles[angles.length >> 1] : 0;
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  const items = list.map((b) => ({ ...b, u: b.x * c + b.y * s, v: b.y * c - b.x * s })).sort((a, b) => a.v - b.v);
  const rows = [];
  for (const item of items) {
    const row = rows.findLast((r) => Math.abs(r.v - item.v) < Math.min(r.h, item.h) * 0.5 && !r.items.some((o) => Math.abs(o.u - item.u) < (o.w + item.w) * 0.4));
    if (row) { row.items.push(item); row.v = row.items.reduce((sum, x) => sum + x.v, 0) / row.items.length; row.h = Math.max(row.h, item.h); } else rows.push({ v: item.v, h: item.h, items: [item] });
  }
  return rows.sort((a, b) => a.v - b.v).map((r) => {
    const parts = r.items.sort((a, b) => a.u - b.u);
    return { text: parts.map((x) => x.text).join("  "), parts: parts.map((x) => ({ text: x.text, sure: x.sure, left: x.u - x.w / 2, right: x.u + x.w / 2 })), y: r.v, height: r.h };
  });
}

// Fine line drawings for the themes, in the manner of the engraving on a banknote. They are drawn from
// formulas and copy nothing from a real note. Each one hints at the place its note shows.
// Every function gives the lines of a drawing in a square of 200 by 200.
const TAU = Math.PI * 2;
const path = (points, closed) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}${closed ? "Z" : ""}`;
const along = (steps, at) => Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
const many = (count, at) => Array.from({ length: count }, (_, k) => at(k, k / (count - 1)));
const round = (steps, radius, cx = 100, cy = 100) => path(along(steps, (u) => { const r = radius(u * TAU); return [cx + r * Math.sin(u * TAU), cy - r * Math.cos(u * TAU)]; }).slice(0, -1), true);

const DRAWINGS = {
  // Rani ki Vav, a stepwell seen from above: squares inside squares, with stairs on every side
  lavender: () => many(15, (k) => {
    const half = 10 + k * 6;
    const steps = 2 + k;
    const side = along(steps * 2, (u) => [(u * 2 - 1) * half, -half - (Math.round(u * steps * 2) % 2 ? 4.5 : 0)]);
    return path([0, 1, 2, 3].flatMap((turn) => side.slice(0, -1).map(([x, y]) => { const a = (turn * TAU) / 4; return [100 + x * Math.cos(a) - y * Math.sin(a), 100 + x * Math.sin(a) + y * Math.cos(a)]; })), true);
  }),
  // Hampi, the wheel of the stone chariot: petals that turn a little from ring to ring
  blue: () => [...many(18, (k, u) => round(240, (a) => 14 + u * 78 + (2 + u * 8) * Math.cos(8 * a + k * 0.32))), round(60, () => 9), round(60, () => 5)],
  // Sanchi, the dome of the stupa and its railing
  orange: () => [
    ...many(17, (_, u) => path(along(90, (v) => { const a = Math.PI * v; const r = 12 + u * 76 + 1.6 * Math.cos(a * 22) * u; return [100 - r * Math.cos(a), 140 - r * 0.98 * Math.sin(a)]; }))),
    ...many(5, (k) => path([[8, 145 + k * 6], [192, 145 + k * 6]])),
    ...many(24, (k) => path([[8 + k * 8, 145], [8 + k * 8, 169]])),
    ...many(3, (k) => path([[100 - 13 + k * 4, 34 - k * 7], [100 + 13 - k * 4, 34 - k * 7]])), path([[100, 52], [100, 12]]),
  ],
  // Red Fort, scalloped arches one inside the other
  grey: () => many(16, (_, u) => {
    const r = 18 + u * 70;
    const arch = along(180, (v) => { const a = Math.PI * v; const s = r * (0.93 + 0.1 * Math.abs(Math.cos((a - Math.PI / 2) * 4))); return [100 - s * Math.cos(a), 96 - s * 0.95 * Math.sin(a) - (6 + u * 6) * Math.max(0, 1 - Math.abs(v - 0.5) * 14)]; });
    return path([[100 - r * 1.03, 186], ...arch, [100 + r * 1.03, 186]]);
  }),
  // Ellora, the pillars of a rock-cut hall
  green: () => [40, 100, 160].flatMap((cx) => [
    ...many(11, (_, u) => path(along(70, (v) => {
      const y = 14 + v * 172;
      const cushion = 9 * Math.exp(-(((v - 0.27) / 0.075) ** 2));
      const ends = 9 * (Math.exp(-((v / 0.07) ** 2)) + Math.exp(-(((1 - v) / 0.07) ** 2)));
      return [cx + (u * 2 - 1) * (15 + cushion + ends), y];
    }))),
    ...[14, 20, 48, 53, 60, 66, 73, 180, 186].map((y) => path([[cx - (y < 22 || y > 178 ? 23 : 21), y], [cx + (y < 22 || y > 178 ? 23 : 21), y]])),
  ]),
  // Konark, the great wheel of the sun temple
  brown: () => [
    ...[92, 89, 80, 77, 26, 23, 12, 9].map((r) => round(120, () => r)),
    ...[84.5].map((r) => round(480, (a) => r + 3 * Math.cos(48 * a))),
    ...many(16, (k) => k).flatMap((k) => [-1, -0.55, 0, 0.55, 1].map((w) => path(along(24, (v) => { const a = (k * TAU) / 16; const r = 26 + v * 51; const off = w * (k % 2 ? 2.4 : 5.2) * Math.sin(Math.PI * v) ** 0.8; return [100 + r * Math.sin(a) + off * Math.cos(a), 100 - r * Math.cos(a) + off * Math.sin(a)]; })))),
  ],
  // Mangalyaan, orbits around Mars
  pink: () => [
    ...many(26, (k) => path(along(120, (v) => { const a = v * TAU; const turn = (k * TAU) / 26; const r = 71 * (1 - 0.62 ** 2) / (1 + 0.62 * Math.cos(a)); return [100 + r * Math.cos(a + turn) * 0.8, 100 + r * Math.sin(a + turn) * 0.8]; }).slice(0, -1), true)),
    ...many(5, (k) => round(60, () => 3 + k * 2.6)),
  ],
  // A ploughed field, with its furrows running to the hills
  leaf: () => [
    ...many(25, (k) => { const u = k / 12 - 1; return path(along(40, (v) => { const near = v ** 1.8; return [100 + u * (34 + near * 170) + 7 * Math.sin(v * 5 + 0.6) * near, 88 + near * 104]; })); }),
    ...many(9, (_, u) => path(along(100, (v) => [v * 200, 88 - u * 34 * (0.55 + 0.45 * Math.sin(v * 6.5 + 0.7)) - u * 8 * Math.sin(v * 13)]))),
    ...many(8, (k) => path(along(40, (v) => { const a = Math.PI * v; const r = 9 + k * 4; return [138 - r * Math.cos(a), 60 - r * Math.sin(a)]; }))),
  ],
};

const drawn = new Map();
/** The whole drawing of a theme as one path. */
export function engraving(theme) {
  if (!drawn.has(theme)) drawn.set(theme, (DRAWINGS[theme] || DRAWINGS.lavender)().join(""));
  return drawn.get(theme);
}

// The circuit: a closed Catmull-Rom spline through hand-placed control points,
// sampled once into a centreline every other system reads — physics asks it for
// the surface under a kart, the AI aims at it, the race clock measures progress
// along it, and the renderer paints the road from it.

import { WORLD, ROAD_HALF, KERB, makeRng } from './config.js';

// Sunpetal Circuit, clockwise from the start straight along the south meadow.
// A fast sweeper east, a climb to the orchard hairpin, a dip through the
// willows, then the long run home. The dirt shortcut cuts the orchard hairpin.
const CONTROL = [
  [700, 1620], [1320, 1640], [1880, 1570], [2260, 1390], [2400, 1060],
  [2210, 770], [2360, 470], [2110, 255], [1660, 295], [1410, 525],
  [1060, 435], [770, 235], [435, 330], [330, 655], [525, 925],
  [385, 1210], [455, 1490]
];

const SAMPLES_PER_SEGMENT = 90;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
  ];
}

export function buildTrack() {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
      pts.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }
  const count = pts.length;
  const samples = pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % count];
    const [px, py] = pts[(i - 1 + count) % count];
    let tx = nx - px, ty = ny - py;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len; ty /= len;
    return { x, y, tx, ty, nx: -ty, ny: tx, angle: Math.atan2(ty, tx), curve: 0, dist: 0 };
  });
  // Arc length and curvature (heading change over the next stretch of road):
  // the AI brakes by curvature, the renderer dashes the centre line by distance.
  let total = 0;
  for (let i = 0; i < count; i++) {
    const a = samples[i], b = samples[(i + 1) % count];
    total += Math.hypot(b.x - a.x, b.y - a.y);
    b.dist = total;
  }
  for (let i = 0; i < count; i++) {
    const ahead = samples[(i + 46) % count];
    let d = ahead.angle - samples[i].angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    samples[i].curve = d;
  }

  const at = (frac, offset = 0) => {
    const s = samples[Math.floor(frac * count) % count];
    return { x: s.x + s.nx * offset, y: s.y + s.ny * offset, angle: s.angle, index: Math.floor(frac * count) % count };
  };

  // The shortcut: a dirt chord across the orchard hairpin (control points 8-10),
  // shorter than the road but slower per metre, with a boost pad at its exit so
  // a clean run through it is a real, learnable gain.
  const cutA = at(0.505), cutB = at(0.60);
  const shortcut = { ax: cutA.x, ay: cutA.y, bx: cutB.x, by: cutB.y, half: 58 };

  // Item boxes in rows across the road, coins in arcs on and off the racing
  // line, boost pads on the exits of the two slowest corners.
  const itemBoxes = [];
  for (const frac of [0.10, 0.30, 0.47, 0.66, 0.84]) {
    for (const off of [-52, 0, 52]) {
      const p = at(frac, off);
      itemBoxes.push({ x: p.x, y: p.y, active: true, respawn: 0, phase: frac * 40 + off });
    }
  }
  const coins = [];
  const rng = makeRng(20261223);
  for (const [frac, off] of [[0.16, -40], [0.24, 38], [0.40, 0], [0.55, -44], [0.72, 42], [0.90, -30], [0.965, 34]]) {
    for (let k = 0; k < 5; k++) {
      const p = at(frac + k * 0.0045, off + Math.sin(k * 1.2) * 14);
      coins.push({ x: p.x, y: p.y, taken: false, respawn: 0, phase: rng() * 6.28 });
    }
  }
  const boostPads = [at(0.335, 0), at(0.625, -18), at(0.905, 22)].map(p => ({ x: p.x, y: p.y, angle: p.angle }));

  // Start grid: two columns behind the line (sample 0), player in slot 4 so the
  // first corner is a fight, not a procession.
  const grid = [];
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2), col = slot % 2;
    const back = 70 + row * 86;
    const idx = ((count - Math.round(back / (total / count))) % count + count) % count;
    const s = samples[idx];
    const off = col === 0 ? -44 : 44;
    grid.push({ x: s.x + s.nx * off, y: s.y + s.ny * off, angle: s.angle, index: idx });
  }

  const decorations = scatterDecorations(samples, shortcut);
  return { samples, count, length: total, shortcut, itemBoxes, coins, boostPads, grid, decorations, at };
}

// Trees, flower drifts, tents and a pond, kept clear of the road and shortcut.
function scatterDecorations(samples, shortcut) {
  const rng = makeRng(987654);
  const clearOfRoad = (x, y, pad) => {
    for (let i = 0; i < samples.length; i += 6) {
      const s = samples[i];
      const dx = s.x - x, dy = s.y - y;
      if (dx * dx + dy * dy < (ROAD_HALF + pad) * (ROAD_HALF + pad)) return false;
    }
    return distToSegment(x, y, shortcut) > shortcut.half + pad;
  };
  const trees = [], flowers = [], tents = [];
  for (let tries = 0; tries < 900 && trees.length < 150; tries++) {
    const x = 60 + rng() * (WORLD.w - 120), y = 60 + rng() * (WORLD.h - 120);
    if (clearOfRoad(x, y, 46)) trees.push({ x, y, r: 26 + rng() * 30, hue: rng() });
  }
  for (let tries = 0; tries < 700 && flowers.length < 90; tries++) {
    const x = 40 + rng() * (WORLD.w - 80), y = 40 + rng() * (WORLD.h - 80);
    if (clearOfRoad(x, y, 16)) flowers.push({ x, y, r: 12 + rng() * 22, hue: rng() });
  }
  for (const [x, y] of [[1050, 1450], [1180, 1470], [2050, 1150], [700, 700], [1750, 620]]) {
    if (clearOfRoad(x, y, 60)) tents.push({ x, y, hue: rng() });
  }
  return { trees, flowers, tents, pond: { x: 1520, y: 1050, rx: 300, ry: 190 } };
}

export function distToSegment(x, y, seg) {
  const vx = seg.bx - seg.ax, vy = seg.by - seg.ay;
  const t = Math.max(0, Math.min(1, ((x - seg.ax) * vx + (y - seg.ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - (seg.ax + vx * t), y - (seg.ay + vy * t));
}

// Nearest centreline sample to (x, y), searching a window around the kart's last
// known index so progress unwraps cleanly lap after lap.
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  let best = hint, bestD = Infinity;
  for (let k = -70; k <= 70; k++) {
    const i = ((hint + k) % count + count) % count;
    const dx = samples[i].x - x, dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// What is under the wheels: 'road', 'kerb', 'dirt' (shortcut) or 'grass'.
export function surfaceAt(track, x, y, centreDist) {
  if (centreDist <= ROAD_HALF) return 'road';
  if (distToSegment(x, y, track.shortcut) <= track.shortcut.half) return 'dirt';
  if (centreDist <= ROAD_HALF + KERB) return 'kerb';
  return 'grass';
}

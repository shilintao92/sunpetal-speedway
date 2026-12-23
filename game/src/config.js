// Sunpetal Speedway — shared constants, the kart roster and the item catalogue.
// Everything tunable lives here so the physics, AI and HUD agree on one set of numbers.

export const WORLD = { w: 2800, h: 2000 };
export const LAPS = 3;
export const ROAD_HALF = 96;          // half the asphalt width, in world pixels
export const KERB = 20;               // red/white kerb band outside the asphalt
export const COUNTDOWN = 3.6;         // seconds of 3-2-1-GO before karts may move

export const PHYSICS = {
  topSpeed: 438,        // px/s on asphalt at full throttle
  accel: 340,           // px/s^2 engine push toward the nose
  brake: 560,
  reverseTop: 150,
  steerRate: 2.55,      // rad/s of heading change at racing speed
  grip: 9.5,            // lateral velocity killed per second, normal driving
  driftGrip: 2.1,       // ...while drifting: the kart slides and charges a mini-turbo
  driftSteer: 3.35,
  grassTopFactor: 0.44, // off-road is a bog: this share of top speed, plus heavy drag
  dirtTopFactor: 0.8,   // the shortcut's dirt is quicker than grass, slower than asphalt
  boostFactor: 1.52,
  coinSpeedBonus: 0.006 // each coin (max 10) adds this share of top speed
};

// The grid: you plus seven rivals, each a colour, a name and a driving temperament.
// skill scales AI top speed and cornering; nerve is how late they brake and how
// eagerly they drift; line is their preferred offset from the centre of the road.
export const ROSTER = [
  // The player's skill/nerve/line are only used when the AI drives the kart
  // for screenshot scenes; a human at the keys overrides all three.
  { name: 'YOU',    body: '#f5b921', trim: '#7a4a00', helmet: '#fff3d6', player: true, skill: 0.998, nerve: 0.8, line: 0 },
  { name: 'POPPY',  body: '#e6455a', trim: '#6e1220', helmet: '#ffd9de', skill: 1.0,   nerve: 0.9,  line: -34 },
  { name: 'BASIL',  body: '#3fae5a', trim: '#14532a', helmet: '#dcffe4', skill: 0.985, nerve: 0.55, line: 30 },
  { name: 'IRIS',   body: '#7b5cd6', trim: '#35206e', helmet: '#e6dcff', skill: 0.995, nerve: 0.75, line: -12 },
  { name: 'COCOA',  body: '#9a5a33', trim: '#4a2a12', helmet: '#ffe8d2', skill: 0.97,  nerve: 0.4,  line: 44 },
  { name: 'SKYE',   body: '#2fa8d8', trim: '#0e4a63', helmet: '#d8f4ff', skill: 1.005, nerve: 0.85, line: 8 },
  { name: 'MANGO',  body: '#f2762e', trim: '#74330a', helmet: '#ffe9d2', skill: 0.975, nerve: 0.65, line: -46 },
  { name: 'WILLOW', body: '#58b8a6', trim: '#17594c', helmet: '#dcfff6', skill: 0.99,  nerve: 0.5,  line: 20 }
];

// Items are drawn from a box on the track; the table is weighted by race position
// in items.js, so the leader gets defensive tools and the tail gets comebacks.
export const ITEMS = {
  turbo:  { label: 'TURBO PEPPER', icon: '🌶', blurb: 'A fiery burst of speed' },
  acorn:  { label: 'ACORN',        icon: '🌰', blurb: 'Homes in on the kart ahead' },
  peel:   { label: 'PEEL',         icon: '🍌', blurb: 'Drop it behind you; spinners beware' },
  shield: { label: 'BUBBLE',       icon: '🫧', blurb: 'Blocks one hit' },
  comet:  { label: 'COMET',        icon: '☄',  blurb: 'Invincible, fast, and rude to touch' }
};

export const CONTROLS = [
  ['↑ / W', 'accelerate'], ['↓ / S', 'brake / reverse'],
  ['← → / A D', 'steer'], ['SHIFT / SPACE', 'drift; release for mini-turbo'],
  ['E / CTRL', 'use item'], ['hold mouse', 'steer toward the pointer'],
  ['P', 'pause'], ['M', 'mute'], ['R', 'restart race']
];

// Small deterministic RNG (mulberry32) so screenshot scenes and item draws can be
// reproduced exactly from a seed; live races seed it from the clock.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function formatTime(sec) {
  if (!isFinite(sec) || sec == null) return '--:--.---';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return m + ':' + s.toFixed(3).padStart(6, '0');
}
export function ordinal(n) {
  return n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] || 'th');
}

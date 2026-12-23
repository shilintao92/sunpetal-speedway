// Items: the comeback engine. Boxes on the track start a short roulette; the
// draw is weighted by position so the leader mostly gets a peel or a bubble to
// defend with, while the back of the pack pulls turbos and comets. Acorns hunt
// along the road, peels wait where they fell, and every hit spins exactly once.

import { clamp, angleWrap } from './config.js';
import { nearestSample } from './track.js';

// Weights per item by position band: [1st, 2nd-3rd, 4th-6th, 7th-8th].
const TABLE = {
  turbo:  [8, 26, 34, 30],
  acorn:  [22, 34, 26, 12],
  peel:   [42, 20, 8, 4],
  shield: [28, 16, 10, 8],
  comet:  [0, 4, 22, 46]
};

export function drawItem(position, rng) {
  const band = position <= 1 ? 0 : position <= 3 ? 1 : position <= 6 ? 2 : 3;
  let total = 0;
  for (const key in TABLE) total += TABLE[key][band];
  let roll = rng() * total;
  for (const key in TABLE) {
    roll -= TABLE[key][band];
    if (roll <= 0) return key;
  }
  return 'turbo';
}

// Fire the held item. Projectiles and hazards are pushed onto the race state;
// instant effects apply to the kart. Returns true if something was used.
export function useItem(race, kart, events) {
  const item = kart.item;
  if (!item || kart.roulette > 0 || kart.spinTime > 0) return false;
  kart.item = null;
  if (item === 'turbo') {
    kart.boostTime = Math.max(kart.boostTime, 1.7);
    events.push({ type: 'boost', kart });
  } else if (item === 'shield') {
    kart.shieldTime = 14;
    events.push({ type: 'shieldUp', kart });
  } else if (item === 'comet') {
    kart.cometTime = 5.2;
    kart.boostTime = Math.max(kart.boostTime, 5.2);
    events.push({ type: 'comet', kart });
  } else if (item === 'peel') {
    const back = 40;
    race.hazards.push({
      kind: 'peel',
      x: kart.x - Math.cos(kart.heading) * back,
      y: kart.y - Math.sin(kart.heading) * back,
      owner: kart, age: 0, life: 26
    });
    events.push({ type: 'peelDrop', kart });
  } else if (item === 'acorn') {
    race.projectiles.push({
      kind: 'acorn',
      x: kart.x + Math.cos(kart.heading) * 34,
      y: kart.y + Math.sin(kart.heading) * 34,
      heading: kart.heading,
      speed: Math.max(kart.speed, 300) + 190,
      owner: kart, age: 0, life: 7,
      sampleIndex: kart.sampleIndex
    });
    events.push({ type: 'acornLaunch', kart });
  }
  return true;
}

export function updateProjectiles(race, dt, events) {
  const track = race.track;
  for (const p of race.projectiles) {
    p.age += dt;
    // Hunt: steer toward the nearest rival ahead on the road, else follow the
    // centreline so the acorn corners with the track instead of leaving it.
    let target = null, bestGap = Infinity;
    for (const other of race.karts) {
      if (other === p.owner || other.finished) continue;
      const gap = other.progress - p.owner.progress;
      if (gap > 0 && gap < bestGap && Math.hypot(other.x - p.x, other.y - p.y) < 640) {
        bestGap = gap; target = other;
      }
    }
    let want;
    if (target) {
      want = Math.atan2(target.y - p.y, target.x - p.x);
    } else {
      const near = nearestSample(track, p.x, p.y, p.sampleIndex);
      p.sampleIndex = near.index;
      const s = track.samples[(near.index + 34) % track.count];
      want = Math.atan2(s.y - p.y, s.x - p.x);
    }
    const turn = clamp(angleWrap(want - p.heading), -2.6 * dt, 2.6 * dt);
    p.heading += turn;
    p.speed = Math.min(p.speed + 260 * dt, 640);
    p.x += Math.cos(p.heading) * p.speed * dt;
    p.y += Math.sin(p.heading) * p.speed * dt;

    for (const other of race.karts) {
      if (other === p.owner && p.age < 0.45) continue;
      if (Math.hypot(other.x - p.x, other.y - p.y) < 34) {
        if (other.takeHit(events, p.owner)) p.life = 0;
        else if (other.invincible) p.life = 0;
      }
    }
  }
  race.projectiles = race.projectiles.filter(p => p.age < p.life);
}

export function updateHazards(race, dt, events) {
  for (const hz of race.hazards) {
    hz.age += dt;
    for (const kart of race.karts) {
      if (kart === hz.owner && hz.age < 1.2) continue;
      if (Math.hypot(kart.x - hz.x, kart.y - hz.y) < 30) {
        if (kart.takeHit(events, hz.owner)) hz.life = 0;
        else if (kart.invincible) hz.life = 0;
      }
    }
  }
  race.hazards = race.hazards.filter(hz => hz.age < hz.life);
}

// Pickups: item boxes (roulette starts, box respawns), coins (top-speed drip),
// boost pads (a shove along the road). Roulette resolution lives in race.js.
export function updatePickups(race, dt, events) {
  for (const box of race.track.itemBoxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
      continue;
    }
    for (const kart of race.karts) {
      if (kart.finished || kart.item || kart.roulette > 0) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
        box.active = false;
        box.respawn = 6;
        kart.roulette = 0.95;
        events.push({ type: 'itemBox', kart, x: box.x, y: box.y });
        break;
      }
    }
  }
  for (const coin of race.track.coins) {
    if (coin.taken) {
      coin.respawn -= dt;
      if (coin.respawn <= 0) coin.taken = false;
      continue;
    }
    for (const kart of race.karts) {
      if (kart.finished) continue;
      if (Math.hypot(kart.x - coin.x, kart.y - coin.y) < 34) {
        coin.taken = true;
        coin.respawn = 14;
        if (kart.coins < 10) kart.coins += 1;
        events.push({ type: 'coin', kart, x: coin.x, y: coin.y });
        break;
      }
    }
  }
  for (const pad of race.track.boostPads) {
    for (const kart of race.karts) {
      if (kart.finished || kart.spinTime > 0) continue;
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 52 &&
          Math.abs(angleWrap(kart.heading - pad.angle)) < 1.2) {
        if (kart.boostTime < 0.85) {
          kart.boostTime = 0.95;
          events.push({ type: 'boostPad', kart, x: pad.x, y: pad.y });
        }
      }
    }
  }
}

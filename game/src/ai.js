// Rival drivers. Each aims at a point up the centreline, offset to its own
// racing line, brakes by the curvature it can see ahead, drifts the hairpins
// when its nerve allows, dodges peels it notices, and spends items after a
// human-ish delay. Mild rubber-banding keeps the pack honest but beatable:
// the tail gains at most 4% top speed, the leader sheds at most 3%.

import { PHYSICS, clamp, angleWrap } from './config.js';

export class AiDriver {
  constructor(kart, rng) {
    this.kart = kart;
    this.rng = rng;
    this.lineWander = 0;
    this.wanderTimer = rng() * 4;
    this.itemTimer = 0;
    this.driftHold = 0;
    this.reaction = 0.12 + rng() * 0.2; // seconds of steering lag, per driver
    this.steerSmooth = 0;
  }

  control(dt, race) {
    const kart = this.kart, track = race.track;
    const def = kart.def;

    // Rubber band against the player, in centreline samples of gap.
    const gap = (race.player.progress - kart.progress) / track.count; // laps
    const band = clamp(gap * 0.55, -0.03, 0.04);

    // Wander the racing line slowly so the pack does not run on rails.
    this.wanderTimer -= dt;
    if (this.wanderTimer <= 0) {
      this.wanderTimer = 2.5 + this.rng() * 4;
      this.lineWander = (this.rng() - 0.5) * 56;
    }
    let offset = def.line + this.lineWander;

    // Dodge a peel dead ahead by shifting the aim point sideways.
    for (const hz of race.hazards) {
      const dx = hz.x - kart.x, dy = hz.y - kart.y;
      const ahead = dx * Math.cos(kart.heading) + dy * Math.sin(kart.heading);
      const side = -dx * Math.sin(kart.heading) + dy * Math.cos(kart.heading);
      if (ahead > 30 && ahead < 190 && Math.abs(side) < 46 && this.rng() < 0.92) {
        offset += side > 0 ? -62 : 62;
      }
    }
    offset = clamp(offset, -64, 64);

    // Aim further up the road the faster we go.
    const lookSamples = Math.round(26 + kart.speed * 0.16);
    const idx = ((kart.sampleIndex + lookSamples) % track.count + track.count) % track.count;
    const s = track.samples[idx];
    const aimX = s.x + s.nx * offset, aimY = s.y + s.ny * offset;
    const want = Math.atan2(aimY - kart.y, aimX - kart.x);
    const err = angleWrap(want - kart.heading);
    const steerTarget = clamp(err * 2.1, -1, 1);
    this.steerSmooth += (steerTarget - this.steerSmooth) * Math.min(1, dt / this.reaction);
    const steer = this.steerSmooth;

    // Corner speed from curvature ahead: sharp bend, lower target speed.
    const curve = Math.abs(track.samples[(kart.sampleIndex + 30) % track.count].curve);
    const curve2 = Math.abs(track.samples[(kart.sampleIndex + 70) % track.count].curve);
    const sharp = Math.max(curve, curve2 * 0.85);
    const cornerTop = PHYSICS.topSpeed * def.skill * (1 + band) *
      clamp(1.12 - sharp * (0.62 - def.nerve * 0.16), 0.34, 1.05);
    let throttle = 1;
    if (kart.forwardSpeed > cornerTop + 26) throttle = -0.85;
    else if (kart.forwardSpeed > cornerTop) throttle = 0.15;
    if (kart.surface === 'grass' && Math.abs(err) > 0.5) throttle = 0.8;
    // Turned around by a hit: drive a tight arc back toward the aim point
    // rather than reversing down the road, which never recovers.
    let steerOut = steer;
    if (Math.abs(err) > 1.85 && kart.speed < 170) {
      throttle = 0.62;
      steerOut = Math.sign(err);
    }
    // Genuinely stuck (fence, pack pile-up): a short reverse with opposite
    // lock, then back to racing.
    if (kart.speed < 26 && race.phase === 'racing') this.stuckTime = (this.stuckTime || 0) + dt;
    else this.stuckTime = 0;
    if (this.stuckTime > 1.1) {
      this.reverseTime = 0.65;
      this.stuckTime = 0;
    }
    if (this.reverseTime > 0) {
      this.reverseTime -= dt;
      throttle = -0.8;
      steerOut = -Math.sign(err || 1);
    }

    // Drift the genuinely sharp corners, hold it, release for the mini-turbo.
    let drift = false;
    if (this.driftHold > 0) {
      this.driftHold -= dt;
      drift = Math.abs(steer) > 0.3;
      if (!drift) this.driftHold = 0;
    } else if (sharp > 0.85 && kart.forwardSpeed > 265 && Math.abs(steer) > 0.55 &&
               def.nerve > 0.45 && kart.surface === 'road') {
      this.driftHold = 0.7 + def.nerve * 0.9;
      drift = true;
    }

    // Spend items after a delay; acorns only with someone in range ahead,
    // peels on straights, everything else promptly.
    let useItem = false;
    if (kart.item && kart.roulette <= 0) {
      this.itemTimer += dt;
      const wait = kart.item === 'acorn' ? 0.4 : 0.8 + def.nerve;
      if (this.itemTimer > wait) {
        if (kart.item === 'acorn') {
          const target = race.karts.some(other =>
            other !== kart && !other.finished &&
            other.progress > kart.progress && other.progress - kart.progress < track.count * 0.16);
          useItem = target || this.itemTimer > 6;
        } else if (kart.item === 'peel') {
          useItem = sharp < 0.4 || this.itemTimer > 7;
        } else {
          useItem = true;
        }
      }
    } else {
      this.itemTimer = 0;
    }
    if (useItem) this.itemTimer = 0;

    // Skill and band are applied as a throttle-side speed trim via boostTime
    // bookkeeping in race.js; here they shape cornerTop only. The straight-line
    // trim lives on the kart so physics stays the single source of truth.
    kart.aiSpeedTrim = def.skill * (1 + band);

    return { throttle, steer: steerOut, drift, useItem };
  }
}

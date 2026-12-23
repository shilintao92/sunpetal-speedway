// One kart: arcade physics with a grip model. Velocity is split into forward
// and lateral parts every step; grip bleeds the lateral part away, so the kart
// goes where its nose points — unless the driver drifts, grip drops, the kart
// slides sideways and charges a mini-turbo that fires on release.

import { PHYSICS, WORLD, clamp, angleWrap } from './config.js';
import { nearestSample, surfaceAt } from './track.js';

export class Kart {
  constructor(def, slot, gridSpot) {
    this.def = def;
    this.slot = slot;
    this.reset(gridSpot);
  }

  reset(gridSpot) {
    this.x = gridSpot.x; this.y = gridSpot.y;
    this.heading = gridSpot.angle;
    this.vx = 0; this.vy = 0;
    this.sampleIndex = gridSpot.index;
    this.progress = 0;            // unwrapped centreline samples travelled
    this.lap = 1;
    this.lapStart = 0;
    this.lapTimes = [];
    this.finished = false;
    this.finishTime = null;
    this.position = this.slot + 1;
    this.surface = 'road';
    this.centreDist = 0;
    this.drifting = false;
    this.driftCharge = 0;         // seconds of drift banked toward a mini-turbo
    this.driftDir = 0;
    this.boostTime = 0;           // seconds of boost remaining (item, pad, mini-turbo)
    this.spinTime = 0;            // seconds of uncontrolled spin after a hit
    this.shieldTime = 0;
    this.cometTime = 0;
    this.item = null;             // held item key, or null
    this.roulette = 0;            // seconds until the item box draw lands
    this.coins = 0;
    this.wrongWay = false;
    this.steerVisual = 0;         // smoothed steering for the front wheels
    this.hitFlash = 0;
  }

  get speed() { return Math.hypot(this.vx, this.vy); }
  get forwardSpeed() {
    return this.vx * Math.cos(this.heading) + this.vy * Math.sin(this.heading);
  }
  get invincible() { return this.cometTime > 0; }

  topSpeed() {
    // aiSpeedTrim carries a rival's skill and rubber-band factor (ai.js);
    // the player's kart never sets it and runs at the full number.
    let top = PHYSICS.topSpeed * (this.aiSpeedTrim || 1) *
      (1 + this.coins * PHYSICS.coinSpeedBonus);
    if (this.surface === 'grass') top *= PHYSICS.grassTopFactor;
    else if (this.surface === 'dirt') top *= PHYSICS.dirtTopFactor;
    if (this.boostTime > 0 || this.cometTime > 0) top *= PHYSICS.boostFactor;
    return top;
  }

  // control: { throttle -1..1, steer -1..1, drift bool, useItem bool }
  step(dt, control, track, events) {
    const P = PHYSICS;
    this.boostTime = Math.max(0, this.boostTime - dt);
    this.shieldTime = Math.max(0, this.shieldTime - dt);
    this.cometTime = Math.max(0, this.cometTime - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);

    if (this.spinTime > 0) {
      // A hit spins the kart exactly once: no drive, heading whirls, speed dies.
      this.spinTime -= dt;
      // 13.2 rad/s for the 0.95 s spin is two full turns: the kart ends
      // facing the way it was hit, having lost speed and dignity, not direction.
      this.heading += dt * 13.2;
      this.vx *= Math.exp(-2.6 * dt);
      this.vy *= Math.exp(-2.6 * dt);
      this.drifting = false;
      this.driftCharge = 0;
    } else {
      const fwd = this.forwardSpeed;
      const steerAuthority = clamp(Math.abs(fwd) / 190, 0, 1) * (fwd < -4 ? -1 : 1);

      // Drift entry: steering hard at speed with the drift key held. The drift
      // locks a direction; counter-steering trims the slide but keeps charging.
      const wantDrift = control.drift && Math.abs(control.steer) > 0.25 && fwd > 185 && this.surface !== 'grass';
      if (wantDrift && !this.drifting) {
        this.drifting = true;
        this.driftDir = Math.sign(control.steer);
        this.driftCharge = 0;
      }
      if (this.drifting) {
        if (!control.drift || fwd < 120) {
          // Release: banked charge becomes a mini-turbo, tiered by drift length.
          if (this.driftCharge > 0.55) {
            const tier = this.driftCharge > 1.5 ? 1.15 : this.driftCharge > 0.95 ? 0.8 : 0.45;
            this.boostTime = Math.max(this.boostTime, tier);
            events.push({ type: 'miniturbo', kart: this, tier });
          }
          this.drifting = false;
          this.driftCharge = 0;
        } else {
          this.driftCharge += dt * (0.75 + 0.45 * Math.abs(control.steer));
          const turn = this.driftDir * P.driftSteer * (0.72 + 0.38 * control.steer * this.driftDir);
          this.heading += turn * dt * steerAuthority;
        }
      }
      if (!this.drifting) {
        this.heading += control.steer * P.steerRate * steerAuthority * dt;
      }
      this.steerVisual += (control.steer - this.steerVisual) * Math.min(1, dt * 10);

      // Engine, brake and reverse along the nose.
      const hx = Math.cos(this.heading), hy = Math.sin(this.heading);
      const top = this.topSpeed();
      if (control.throttle > 0) {
        const push = P.accel * control.throttle * clamp(1 - fwd / (top * 1.12), 0, 1);
        this.vx += hx * push * dt;
        this.vy += hy * push * dt;
      } else if (control.throttle < 0) {
        if (fwd > 12) {
          this.vx -= hx * P.brake * dt;
          this.vy -= hy * P.brake * dt;
        } else if (fwd > -P.reverseTop) {
          this.vx += hx * P.accel * 0.55 * control.throttle * dt;
          this.vy += hy * P.accel * 0.55 * control.throttle * dt;
        }
      }
      if (this.boostTime > 0 || this.cometTime > 0) {
        this.vx += hx * 520 * dt;
        this.vy += hy * 520 * dt;
      }

      // Grip: kill lateral velocity. Drifting keeps the slide; grass is greasy.
      const fx = this.vx * hx + this.vy * hy;
      let lx = this.vx - fx * hx, ly = this.vy - fx * hy;
      let grip = this.drifting ? P.driftGrip : P.grip;
      if (this.surface === 'grass') grip *= 0.55;
      const keep = Math.exp(-grip * dt);
      lx *= keep; ly *= keep;
      this.vx = fx * hx + lx;
      this.vy = fx * hy + ly;

      // Drag and the surface speed cap (soft, so boosts can overshoot briefly).
      const drag = this.surface === 'grass' ? 1.15 : this.surface === 'dirt' ? 0.32 : 0.12;
      const damp = Math.exp(-drag * dt);
      this.vx *= damp; this.vy *= damp;
      const sp = this.speed, cap = top * 1.06;
      if (sp > cap) {
        const over = Math.exp(-2.2 * dt);
        const target = cap + (sp - cap) * over;
        this.vx *= target / sp; this.vy *= target / sp;
      }
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // The meadow fence: soft walls at the world edge.
    if (this.x < 46) { this.x = 46; this.vx = Math.abs(this.vx) * 0.4; }
    if (this.x > WORLD.w - 46) { this.x = WORLD.w - 46; this.vx = -Math.abs(this.vx) * 0.4; }
    if (this.y < 46) { this.y = 46; this.vy = Math.abs(this.vy) * 0.4; }
    if (this.y > WORLD.h - 46) { this.y = WORLD.h - 46; this.vy = -Math.abs(this.vy) * 0.4; }

    // Progress along the centreline, unwrapped so laps and positions are simple.
    const near = nearestSample(track, this.x, this.y, this.sampleIndex);
    let delta = near.index - this.sampleIndex;
    if (delta > track.count / 2) delta -= track.count;
    if (delta < -track.count / 2) delta += track.count;
    this.progress += delta;
    this.sampleIndex = near.index;
    this.centreDist = near.dist;
    this.surface = surfaceAt(track, this.x, this.y, near.dist);
    const sample = track.samples[near.index];
    this.wrongWay = this.forwardSpeed > 60 &&
      Math.abs(angleWrap(this.heading - sample.angle)) > 2.35;
  }

  // Take a hit: bubble eats it, comet ignores it, otherwise spin and drop coins.
  takeHit(events, source) {
    if (this.invincible || this.spinTime > 0) return false;
    if (this.shieldTime > 0) {
      this.shieldTime = 0;
      this.hitFlash = 0.25;
      events.push({ type: 'shieldPop', kart: this, source });
      return true;
    }
    this.spinTime = 0.95;
    this.boostTime = 0;
    this.coins = Math.max(0, this.coins - 3);
    this.hitFlash = 0.3;
    events.push({ type: 'spin', kart: this, source });
    return true;
  }
}

// Kart-to-kart contact: a soft shove apart, and a comet kart spins whoever it
// touches. Returns nothing; pushes events for sound and particles.
export function collideKarts(karts, events) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = 44;
      if (d2 > min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (min - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        const impulse = -rel * 0.62;
        a.vx -= ux * impulse; a.vy -= uy * impulse;
        b.vx += ux * impulse; b.vy += uy * impulse;
        events.push({ type: 'bump', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
      if (a.invincible && !b.invincible) b.takeHit(events, a);
      if (b.invincible && !a.invincible) a.takeHit(events, b);
    }
  }
}

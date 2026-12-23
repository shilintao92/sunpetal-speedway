// The race itself: grid, countdown, three laps, positions, lap timing, the
// finish and the results table. Rendering and sound only read this state and
// the events it emits; every rule of the contest lives here.

import { ROSTER, LAPS, COUNTDOWN, makeRng } from './config.js';
import { buildTrack } from './track.js';
import { Kart, collideKarts } from './kart.js';
import { AiDriver } from './ai.js';
import { drawItem, useItem, updateProjectiles, updateHazards, updatePickups } from './items.js';

export class Race {
  constructor(seed = (Date.now() % 2147483647)) {
    this.track = buildTrack();
    this.rng = makeRng(seed);
    this.seed = seed;
    // Player starts 4th on the grid; rivals fill the other slots in roster order.
    const order = [1, 2, 3, 0, 4, 5, 6, 7];
    this.karts = order.map((rosterIdx, slot) =>
      new Kart(ROSTER[rosterIdx], slot, this.track.grid[slot]));
    this.player = this.karts.find(k => k.def.player);
    this.drivers = new Map();
    for (const kart of this.karts) {
      if (!kart.def.player) this.drivers.set(kart, new AiDriver(kart, this.rng));
    }
    this.projectiles = [];
    this.hazards = [];
    this.particles = [];
    this.phase = 'title';        // title -> countdown -> racing -> finished
    this.phaseTime = 0;
    this.time = 0;               // race clock, starts at GO
    this.countdownShown = 4;
    this.banner = null;          // { text, until } centre-screen announcements
    this.events = [];
    this.standings = [...this.karts];
    this.playerBestLap = null;
    this.updateStandings();
  }

  startCountdown() {
    this.phase = 'countdown';
    this.phaseTime = 0;
    this.countdownShown = 4;
    this.events.push({ type: 'countdownStart' });
  }

  restart(seed) {
    const fresh = new Race(seed ?? this.seed + 1);
    Object.assign(this, fresh);
    this.startCountdown();
  }

  // playerControl comes from input.js; in screenshot scenes an AI drives the
  // player kart too, so the same code path produces the cover art.
  step(dt, playerControl, playerIsAi = false) {
    const events = this.events;
    this.phaseTime += dt;

    if (this.phase === 'countdown') {
      const remain = COUNTDOWN - this.phaseTime;
      const shown = remain > 2.7 ? 3 : remain > 1.8 ? 2 : remain > 0.9 ? 1 : 0;
      if (shown !== this.countdownShown) {
        this.countdownShown = shown;
        events.push({ type: shown === 0 ? 'go' : 'countBeep', n: shown });
      }
      // Karts may rev but not move; a held throttle at GO earns a small launch.
      if (remain <= 0) {
        this.phase = 'racing';
        this.phaseTime = 0;
        this.time = 0;
        for (const kart of this.karts) kart.lapStart = 0;
        if (playerControl.throttle > 0) this.player.boostTime = 0.55;
        this.banner = { text: 'GO!', until: 0.9 };
      }
      this.updateParticles(dt);
      return;
    }
    if (this.phase !== 'racing' && this.phase !== 'finished') {
      this.updateParticles(dt);
      return;
    }

    this.time += dt;
    for (const kart of this.karts) {
      let control;
      if (kart.def.player && !playerIsAi) {
        control = playerControl;
      } else if (kart.finished) {
        control = { throttle: 0.55, steer: 0, drift: false, useItem: false };
        control = this.driveAi(kart, dt);
        control.throttle = Math.min(control.throttle, 0.6);
      } else {
        control = this.driveAi(kart, dt);
      }
      if (control.useItem) useItem(this, kart, events);
      kart.step(dt, control, this.track, events);
      this.trackLap(kart);
      if (kart.roulette > 0) {
        kart.roulette -= dt;
        if (kart.roulette <= 0) {
          kart.item = drawItem(kart.position, this.rng);
          events.push({ type: 'itemDrawn', kart, item: kart.item });
        }
      }
    }
    collideKarts(this.karts, events);
    updateProjectiles(this, dt, events);
    updateHazards(this, dt, events);
    updatePickups(this, dt, events);
    this.updateStandings();
    this.updateParticles(dt);
    this.spawnFxFromEvents();

    if (this.phase === 'racing' && this.player.finished) {
      this.phase = 'finished';
      this.phaseTime = 0;
      this.banner = { text: 'FINISH!', until: this.time + 2.2 };
      events.push({ type: 'playerFinished', position: this.player.position });
    }
  }

  driveAi(kart, dt) {
    let driver = this.drivers.get(kart);
    if (!driver) {
      driver = new AiDriver(kart, this.rng);
      this.drivers.set(kart, driver);
    }
    return driver.control(dt, this);
  }

  trackLap(kart) {
    const lapLength = this.track.count;
    const lapNow = Math.floor(Math.max(0, kart.progress) / lapLength) + 1;
    if (lapNow > kart.lap && !kart.finished) {
      const lapTime = this.time - kart.lapStart;
      kart.lapTimes.push(lapTime);
      kart.lapStart = this.time;
      kart.lap = lapNow;
      if (kart.def.player) {
        if (this.playerBestLap == null || lapTime < this.playerBestLap) {
          this.playerBestLap = lapTime;
        }
        if (lapNow === LAPS) this.banner = { text: 'FINAL LAP!', until: this.time + 2.4 };
        else if (lapNow < LAPS) this.banner = { text: 'LAP ' + lapNow + ' / ' + LAPS, until: this.time + 1.8 };
      }
      this.events.push({ type: 'lap', kart, lap: lapNow, lapTime });
      if (lapNow > LAPS) {
        kart.finished = true;
        kart.finishTime = this.time;
        this.events.push({ type: 'kartFinished', kart });
      }
    }
  }

  updateStandings() {
    const sorted = [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((kart, i) => { kart.position = i + 1; });
    this.standings = sorted;
  }

  // Final table: finishers by time, the rest projected from their pace so the
  // results screen is complete the moment the player crosses the line.
  results() {
    return this.standings.map(kart => {
      let time = kart.finishTime;
      if (time == null) {
        const remaining = LAPS * this.track.count - kart.progress;
        const pace = Math.max(1, kart.progress) / Math.max(1, this.time);
        time = this.time + remaining / Math.max(pace, this.track.count / 75);
      }
      return { kart, position: kart.position, time, projected: kart.finishTime == null };
    });
  }

  spawnFxFromEvents() {
    for (const e of this.events) {
      if (e.type === 'spin' || e.type === 'shieldPop') {
        this.burst(e.kart.x, e.kart.y, e.type === 'spin' ? '#ffd94d' : '#bfe9ff', 16, 190);
      } else if (e.type === 'coin' || e.type === 'itemBox') {
        this.burst(e.x, e.y, e.type === 'coin' ? '#ffe066' : '#ffffff', 10, 130);
      } else if (e.type === 'bump') {
        this.burst(e.x, e.y, '#e8e8e8', 5, 90);
      }
    }
    // Drift sparks and boost flames stream from the wheels every frame.
    for (const kart of this.karts) {
      if (kart.drifting && kart.speed > 160) {
        const tier = kart.driftCharge > 1.5 ? '#ff9f2e' : kart.driftCharge > 0.95 ? '#4dc3ff' : '#cfe8ff';
        this.particles.push({
          x: kart.x - Math.cos(kart.heading) * 20, y: kart.y - Math.sin(kart.heading) * 20,
          vx: -kart.vx * 0.25 + (this.rng() - 0.5) * 90,
          vy: -kart.vy * 0.25 + (this.rng() - 0.5) * 90,
          life: 0.34, age: 0, size: 4.5, color: tier, gravity: 0
        });
      }
      if ((kart.boostTime > 0 || kart.cometTime > 0) && kart.speed > 120) {
        this.particles.push({
          x: kart.x - Math.cos(kart.heading) * 26, y: kart.y - Math.sin(kart.heading) * 26,
          vx: -Math.cos(kart.heading) * 260 + (this.rng() - 0.5) * 60,
          vy: -Math.sin(kart.heading) * 260 + (this.rng() - 0.5) * 60,
          life: 0.3, age: 0, size: 9, color: kart.cometTime > 0 ? '#ffe066' : '#ff7a2e', gravity: 0
        });
      }
    }
    if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
  }

  burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2, v = speed * (0.35 + this.rng() * 0.8);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.45 + this.rng() * 0.3, age: 0, size: 3 + this.rng() * 4,
        color, gravity: 260
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity || 0) * dt;
    }
    this.particles = this.particles.filter(p => p.age < p.life);
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }
}

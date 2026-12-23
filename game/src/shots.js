// Deterministic screenshot scenes: ?shot=grid|play|items|finish&seed=1 builds a
// race, drives every kart (the player's included) with the rival AI at a fixed
// 60 Hz, and freezes on a composed moment — the grid under the countdown, a
// mid-race fight, items in flight on lap two, and the results table. The
// screenshots in screenshots/ are real browser renders of these scenes.

const IDLE = { throttle: 0, steer: 0, drift: false, useItem: false };

function simulate(race, seconds) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    race.step(dt, IDLE, true);
    race.drainEvents();
  }
}

export function setupShot(race, kind) {
  race.startCountdown();
  if (kind === 'grid') {
    simulate(race, 1.25); // countdown shows 2 over the full grid
  } else if (kind === 'play') {
    simulate(race, 3.7 + 31);
    // Compose the moment: player mid-pack, turbo in hand, boost lit.
    race.player.item = 'turbo';
    race.player.roulette = 0;
    race.player.boostTime = Math.max(race.player.boostTime, 0.8);
    race.banner = null;
  } else if (kind === 'items') {
    simulate(race, 3.7 + 27); // lap two, pack still fighting
    const p = race.player;
    p.item = 'acorn';
    p.roulette = 0;
    p.shieldTime = 9;
    race.hazards.push({
      kind: 'peel',
      x: p.x + Math.cos(p.heading) * 150 - Math.sin(p.heading) * 46,
      y: p.y + Math.sin(p.heading) * 150 + Math.cos(p.heading) * 46,
      owner: race.karts[1], age: 2, life: 26
    });
    race.projectiles.push({
      kind: 'acorn',
      x: p.x + Math.cos(p.heading) * 210,
      y: p.y + Math.sin(p.heading) * 210,
      heading: p.heading, speed: 520,
      owner: race.karts[2], age: 1, life: 7, sampleIndex: p.sampleIndex
    });
    const rivalAhead = race.standings.find(k => !k.def.player && k.position < p.position) || race.karts[1];
    rivalAhead.cometTime = 3.5;
    race.banner = null;
  } else if (kind === 'finish') {
    simulate(race, 3.7);
    let guard = 0;
    while (!race.player.finished && guard < 60 * 420) {
      race.step(1 / 60, IDLE, true);
      race.drainEvents();
      guard++;
    }
    simulate(race, 2.4); // let the results table take the stage
    race.banner = null;
  }
  return race;
}

export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const kind = params.get('shot');
  if (!kind) return null;
  return { kind, seed: Number(params.get('seed') || 1) };
}

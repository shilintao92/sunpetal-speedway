// Sunpetal Speedway — boot and main loop. A kart grand prix in the browser:
// eight karts, three laps of a meadow circuit, drift-charged mini-turbos,
// position-weighted items and a dirt shortcut through the orchard hairpin.
// This file only wires the parts together: race.js holds the rules, render.js
// and hud.js draw, input.js reads keys and mouse, audio.js synthesises sound.

import { Race } from './race.js';
import { Renderer } from './render.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { setupShot, shotFromUrl } from './shots.js';
import { ordinal } from './config.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const shot = shotFromUrl();
const race = new Race(shot ? shot.seed : undefined);
const renderer = new Renderer(canvas, race.track);
const hud = new Hud();
const input = new Input(canvas);
const audio = new GameAudio();
let paused = false;

window.addEventListener('resize', () => renderer.resize());

function announce(text) { status.textContent = text; }

if (shot) {
  // Screenshot scene: simulate to the composed moment and render one frame.
  setupShot(race, shot.kind);
  renderer.updateCamera(race, 10);
  renderer.draw(race, 12.34);
  hud.draw(renderer.ctx, race, { w: renderer.camera.viewW, h: renderer.camera.viewH }, 12.34, false, false);
  window.__shotReady = true;
} else {
  let last = performance.now();
  let accumulator = 0;
  const STEP = 1 / 120; // physics substeps: stable collisions at any refresh rate

  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000;
    let dt = Math.min(0.1, (nowMs - last) / 1000);
    last = nowMs;

    handleKeys();
    if (!paused) {
      accumulator += dt;
      while (accumulator >= STEP) {
        const control = input.control(race.player, renderer.camera);
        race.step(STEP, control);
        accumulator -= STEP;
      }
      for (const event of race.drainEvents()) {
        audio.play(event, race);
        if (event.type === 'lap' && event.kart.def.player) {
          announce('Lap ' + Math.min(event.lap, 3) + ' of 3, position ' + ordinal(race.player.position));
        }
        if (event.type === 'itemDrawn' && event.kart.def.player) {
          announce('Item drawn: ' + event.item + '. Press E to use it.');
        }
        if (event.type === 'playerFinished') {
          announce('Finished ' + ordinal(event.position) + ' of ' + race.karts.length);
        }
      }
      audio.update(dt, race);
      renderer.updateCamera(race, dt);
    }
    renderer.draw(race, now);
    hud.draw(renderer.ctx, race,
      { w: renderer.camera.viewW, h: renderer.camera.viewH }, now, paused, audio.muted);
    input.clearPressed();
  }
  requestAnimationFrame(frame);
}

function handleKeys() {
  if (input.wasPressed('m')) {
    audio.ensure();
    announce(audio.toggleMute() ? 'Sound muted' : 'Sound on');
  }
  if (input.wasPressed('p') && (race.phase === 'racing' || race.phase === 'countdown')) {
    paused = !paused;
  }
  const startPressed = input.wasPressed('enter', ' ') || clickedButton('start');
  if (race.phase === 'title' && startPressed) {
    audio.ensure();
    race.startCountdown();
    announce('Countdown started. Three laps, eight karts.');
  }
  const againPressed = input.wasPressed('r') || clickedButton('again');
  if (againPressed && race.phase !== 'title') {
    audio.ensure();
    paused = false;
    race.restart();
    announce('New race. Countdown started.');
  }
  if (input.mouse.clicked) audio.ensure();
}

function clickedButton(id) {
  if (!input.mouse.clicked) return false;
  return hud.buttons.some(b => b.id === id &&
    input.mouse.x >= b.x && input.mouse.x <= b.x + b.w &&
    input.mouse.y >= b.y && input.mouse.y <= b.y + b.h);
}

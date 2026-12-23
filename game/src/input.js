// Keyboard and mouse, folded into one control object the race reads each step.
// Arrows or WASD drive, Shift/Space drifts, E or Ctrl spends the item, and
// holding the mouse steers the kart toward the pointer for mouse-first players.

import { clamp, angleWrap } from './config.js';

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.pressed = new Set(); // one-shot keys, cleared by the main loop
    window.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointermove', e => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });
    canvas.addEventListener('pointerdown', e => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.down = true;
      this.mouse.clicked = true;
    });
    window.addEventListener('pointerup', () => { this.mouse.down = false; });
  }

  down(...names) { return names.some(n => this.keys.has(n)); }
  wasPressed(...names) { return names.some(n => this.pressed.has(n)); }
  clearPressed() { this.pressed.clear(); this.mouse.clicked = false; }

  // camera maps screen to world so mouse steering can aim at a world point.
  control(player, camera) {
    let throttle = 0, steer = 0;
    if (this.down('arrowup', 'w')) throttle += 1;
    if (this.down('arrowdown', 's')) throttle -= 1;
    if (this.down('arrowleft', 'a')) steer -= 1;
    if (this.down('arrowright', 'd')) steer += 1;
    if (this.mouse.down && camera) {
      const wx = camera.x + (this.mouse.x - camera.viewW / 2) / camera.zoom;
      const wy = camera.y + (this.mouse.y - camera.viewH / 2) / camera.zoom;
      const want = Math.atan2(wy - player.y, wx - player.x);
      const err = angleWrap(want - player.heading);
      steer = clamp(err * 1.9, -1, 1);
      if (throttle === 0 && Math.hypot(wx - player.x, wy - player.y) > 90) throttle = 1;
    }
    return {
      throttle,
      steer,
      drift: this.down('shift', ' '),
      useItem: this.wasPressed('e', 'control')
    };
  }
}

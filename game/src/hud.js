// Everything drawn over the world: the race HUD (position, lap counter, item
// slot, minimap, drift charge), the title screen with its controls, countdown
// numerals, banners, and the results table. Buttons report their rectangles so
// main.js can route mouse clicks to them.

import { LAPS, ITEMS, CONTROLS, WORLD, clamp, formatTime, ordinal } from './config.js';
import { roundRect } from './render.js';

const INK = '#14231a';
const PAPER = 'rgba(255,251,238,0.94)';

export class Hud {
  constructor() {
    this.buttons = [];
  }

  draw(ctx, race, view, now, paused, muted) {
    this.buttons = [];
    if (race.phase === 'title') {
      this.drawTitle(ctx, race, view, now);
      return;
    }
    this.drawRaceHud(ctx, race, view, now);
    if (race.phase === 'countdown') this.drawCountdown(ctx, race, view);
    if (race.banner && race.time < race.banner.until) {
      this.drawBanner(ctx, view, race.banner.text);
    }
    if (race.phase === 'finished' && race.phaseTime > 1.1) {
      this.drawResults(ctx, race, view);
    }
    if (paused) this.drawPaused(ctx, view);
    if (muted) {
      ctx.fillStyle = 'rgba(16,24,18,0.7)';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('MUTED (M)', view.w - 18, view.h - 16);
    }
  }

  panel(ctx, x, y, w, h, r = 16) {
    ctx.fillStyle = PAPER;
    ctx.strokeStyle = 'rgba(20,35,26,0.18)';
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.stroke();
  }

  button(ctx, id, x, y, w, h, label, primary = false) {
    ctx.fillStyle = primary ? '#f5b921' : '#2e6b34';
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = primary ? '#3a2700' : '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    this.buttons.push({ id, x, y, w, h });
  }

  drawRaceHud(ctx, race, view, now) {
    const player = race.player;
    // Position, big and unmissable, top-left.
    this.panel(ctx, 16, 16, 150, 92);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.fillText(ordinal(player.position), 30, 74);
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(20,35,26,0.62)';
    ctx.fillText('/ ' + race.karts.length, 108, 74);
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(player.def.name, 31, 98);

    // Lap counter and clocks, top-centre.
    this.panel(ctx, view.w / 2 - 150, 16, 300, 74);
    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.font = '900 30px system-ui, sans-serif';
    const lapShown = clamp(player.lap, 1, LAPS);
    ctx.fillText('LAP ' + lapShown + ' / ' + LAPS, view.w / 2, 52);
    ctx.font = 'bold 15px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(20,35,26,0.72)';
    ctx.fillText(formatTime(race.time) + '   best ' + formatTime(race.playerBestLap), view.w / 2, 78);

    // Item slot, top-right: roulette spins the catalogue, then settles.
    this.panel(ctx, view.w - 196, 16, 180, 92);
    ctx.textAlign = 'center';
    if (player.roulette > 0) {
      const keys = Object.keys(ITEMS);
      drawItemIcon(ctx, keys[Math.floor(now * 11) % keys.length], view.w - 106, 52, 21);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(20,35,26,0.6)';
      ctx.fillText('DRAWING…', view.w - 106, 94);
    } else if (player.item) {
      const item = ITEMS[player.item];
      drawItemIcon(ctx, player.item, view.w - 106, 52, 21);
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.fillStyle = INK;
      ctx.fillText(item.label, view.w - 106, 94);
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(20,35,26,0.55)';
      ctx.fillText('press E', view.w - 106, 108);
    } else {
      ctx.font = '34px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(20,35,26,0.28)';
      ctx.fillText('?', view.w - 106, 64);
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText('ITEM BOXES AHEAD', view.w - 106, 94);
    }

    // Coins and speed, bottom-left; drift charge fills toward the mini-turbo.
    this.panel(ctx, 16, view.h - 104, 232, 88);
    ctx.textAlign = 'left';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText('🪙 ' + player.coins + ' / 10', 32, view.h - 72);
    const kmh = Math.round(player.speed * 0.36);
    ctx.textAlign = 'right';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.fillText(kmh + '', 196, view.h - 66);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(20,35,26,0.6)';
    ctx.fillText('km/h', 234, view.h - 66);
    ctx.textAlign = 'left';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText(player.drifting ? 'DRIFT CHARGE — RELEASE FOR MINI-TURBO' : 'DRIFT: HOLD SHIFT IN CORNERS', 32, view.h - 44);
    ctx.fillStyle = 'rgba(20,35,26,0.14)';
    roundRect(ctx, 32, view.h - 38, 200, 12, 6);
    ctx.fill();
    const charge = clamp(player.driftCharge / 1.5, 0, 1);
    if (charge > 0) {
      ctx.fillStyle = player.driftCharge > 1.5 ? '#ff9f2e' : player.driftCharge > 0.95 ? '#2fa8d8' : '#9fd8f0';
      roundRect(ctx, 32, view.h - 38, 200 * charge, 12, 6);
      ctx.fill();
    }

    this.drawMinimap(ctx, race, view);
    this.drawStandingsStrip(ctx, race, view);

    if (player.wrongWay && race.phase === 'racing') {
      ctx.textAlign = 'center';
      ctx.font = '900 40px system-ui, sans-serif';
      ctx.fillStyle = '#e6455a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      const msg = '⚠ WRONG WAY';
      ctx.strokeText(msg, view.w / 2, 150);
      ctx.fillText(msg, view.w / 2, 150);
    }
    if (player.surface === 'grass' && race.phase === 'racing' && player.speed > 60) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,251,238,0.92)';
      ctx.fillText('off-road! the meadow is slow — the dirt shortcut is quicker', view.w / 2, view.h - 26);
    }
  }

  drawMinimap(ctx, race, view) {
    const w = 238, h = 172, x = view.w - w - 16, y = view.h - h - 16;
    ctx.fillStyle = 'rgba(18,42,24,0.78)';
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    const sx = v => x + 14 + (v / WORLD.w) * (w - 28);
    const sy = v => y + 12 + (v / WORLD.h) * (h - 24);
    ctx.strokeStyle = 'rgba(255,251,238,0.85)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    race.track.samples.forEach((s, i) => {
      if (i === 0) ctx.moveTo(sx(s.x), sy(s.y)); else ctx.lineTo(sx(s.x), sy(s.y));
    });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(245,185,33,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx(race.track.shortcut.ax), sy(race.track.shortcut.ay));
    ctx.lineTo(sx(race.track.shortcut.bx), sy(race.track.shortcut.by));
    ctx.stroke();
    for (const kart of race.karts) {
      ctx.fillStyle = kart.def.body;
      ctx.strokeStyle = kart.def.player ? '#ffffff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = kart.def.player ? 2.5 : 1.2;
      ctx.beginPath();
      ctx.arc(sx(kart.x), sy(kart.y), kart.def.player ? 6 : 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  drawStandingsStrip(ctx, race, view) {
    // A slim tower of the running order under the position panel.
    const x = 16, y = 118, w = 150, rowH = 24;
    ctx.fillStyle = 'rgba(18,42,24,0.66)';
    roundRect(ctx, x, y, w, rowH * race.karts.length + 10, 12);
    ctx.fill();
    race.standings.forEach((kart, i) => {
      const ry = y + 6 + i * rowH;
      ctx.fillStyle = kart.def.body;
      roundRect(ctx, x + 8, ry + 3, 14, 14, 4);
      ctx.fill();
      ctx.font = kart.def.player ? '900 14px system-ui, sans-serif' : 'bold 13px system-ui, sans-serif';
      ctx.fillStyle = kart.def.player ? '#ffd94d' : '#f2f5ee';
      ctx.textAlign = 'left';
      ctx.fillText((i + 1) + '. ' + kart.def.name, x + 30, ry + 16);
      if (kart.finished) {
        ctx.textAlign = 'right';
        ctx.fillText('🏁', x + w - 8, ry + 16);
      }
    });
  }

  drawCountdown(ctx, race, view) {
    const n = race.countdownShown;
    const label = n === 0 ? 'GO!' : String(n);
    const frac = 1 - ((COUNTDOWN_FRAC(race)) % 0.9) / 0.9;
    const scale = 1 + frac * 0.35;
    ctx.save();
    ctx.translate(view.w / 2, view.h / 2 - 60);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.font = '900 118px system-ui, sans-serif';
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(16,32,20,0.85)';
    ctx.strokeText(label, 0, 40);
    ctx.fillStyle = n === 0 ? '#58d158' : '#ffd94d';
    ctx.fillText(label, 0, 40);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,251,238,0.95)';
    ctx.fillText('3 laps · 8 karts · first across the line wins', view.w / 2, view.h - 120);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('hold ↑ for a launch boost at GO', view.w / 2, view.h - 94);
  }

  drawBanner(ctx, view, text) {
    ctx.textAlign = 'center';
    ctx.font = '900 56px system-ui, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(16,32,20,0.85)';
    ctx.strokeText(text, view.w / 2, 168);
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(text, view.w / 2, 168);
  }

  drawTitle(ctx, race, view, now) {
    ctx.fillStyle = 'rgba(10,26,14,0.42)';
    ctx.fillRect(0, 0, view.w, view.h);
    const w = Math.min(680, view.w - 48), h = Math.min(600, view.h - 40);
    const x = (view.w - w) / 2, y = (view.h - h) / 2;
    this.panel(ctx, x, y, w, h, 26);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8890c';
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.fillText('🌻  THE MEADOW GRAND PRIX  🌻', view.w / 2, y + 48);
    ctx.fillStyle = INK;
    ctx.font = '900 62px system-ui, sans-serif';
    ctx.fillText('SUNPETAL', view.w / 2, y + 112);
    ctx.fillText('SPEEDWAY', view.w / 2, y + 174);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(20,35,26,0.78)';
    ctx.fillText('Eight karts, three laps, one orchard hairpin with a dirt shortcut.', view.w / 2, y + 208);
    ctx.fillText('Drift the corners, spend your items well, and cross the line first.', view.w / 2, y + 232);

    // The roster as colour chips.
    race.karts.forEach((kart, i) => {
      const cx = view.w / 2 - 252 + i * 72, cy = y + 272;
      ctx.fillStyle = kart.def.body;
      roundRect(ctx, cx - 26, cy - 17, 52, 34, 10);
      ctx.fill();
      ctx.fillStyle = kart.def.helmet;
      ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.fill();
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillStyle = INK;
      ctx.fillText(kart.def.name, cx, cy + 34);
    });

    // Controls in two columns.
    ctx.font = 'bold 14px system-ui, sans-serif';
    CONTROLS.forEach(([key, what], i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const cx = view.w / 2 - 300 + col * 318, cy = y + 348 + row * 27;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#2e6b34';
      ctx.fillText(key, cx + 118, cy);
      ctx.textAlign = 'left';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(20,35,26,0.8)';
      ctx.fillText(what, cx + 130, cy);
      ctx.font = 'bold 14px system-ui, sans-serif';
    });
    ctx.textAlign = 'center';
    const pulse = 1 + Math.sin(now * 3.2) * 0.02;
    ctx.save();
    ctx.translate(view.w / 2, y + h - 52);
    ctx.scale(pulse, pulse);
    ctx.translate(-view.w / 2, -(y + h - 52));
    this.button(ctx, 'start', view.w / 2 - 150, y + h - 80, 300, 56, '🏁  START RACE', true);
    ctx.restore();
  }

  drawResults(ctx, race, view) {
    ctx.fillStyle = 'rgba(10,26,14,0.45)';
    ctx.fillRect(0, 0, view.w, view.h);
    const w = 560, h = 520;
    const x = (view.w - w) / 2, y = (view.h - h) / 2;
    this.panel(ctx, x, y, w, h, 26);
    const place = race.player.position;
    ctx.textAlign = 'center';
    ctx.font = '52px system-ui, sans-serif';
    ctx.fillText(place === 1 ? '🏆' : place <= 3 ? '🥈' : '🏁', view.w / 2, y + 68);
    ctx.fillStyle = INK;
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText(place === 1 ? 'YOU WIN THE GRAND PRIX!' : 'YOU FINISH ' + ordinal(place).toUpperCase(), view.w / 2, y + 118);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(20,35,26,0.7)';
    ctx.fillText('your laps: ' + race.player.lapTimes.map(formatTime).join('  ·  ') +
      '   best ' + formatTime(race.playerBestLap), view.w / 2, y + 146);

    race.results().forEach((row, i) => {
      const ry = y + 176 + i * 36;
      if (row.kart.def.player) {
        ctx.fillStyle = 'rgba(245,185,33,0.32)';
        roundRect(ctx, x + 34, ry - 24, w - 68, 34, 10);
        ctx.fill();
      }
      ctx.fillStyle = row.kart.def.body;
      roundRect(ctx, x + 52, ry - 19, 24, 24, 6);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.font = row.kart.def.player ? '900 19px system-ui, sans-serif' : 'bold 18px system-ui, sans-serif';
      ctx.fillStyle = INK;
      ctx.fillText(ordinal(row.position) + '   ' + row.kart.def.name, x + 90, ry);
      ctx.textAlign = 'right';
      ctx.font = '16px ui-monospace, monospace';
      ctx.fillText(formatTime(row.time) + (row.projected ? ' *' : ''), x + w - 52, ry);
    });
    ctx.textAlign = 'center';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(20,35,26,0.55)';
    ctx.fillText('* projected from race pace', view.w / 2, y + h - 84);
    this.button(ctx, 'again', view.w / 2 - 140, y + h - 68, 280, 52, '↻  RACE AGAIN (R)', true);
  }

  drawPaused(ctx, view) {
    ctx.fillStyle = 'rgba(10,26,14,0.5)';
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fffbee';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillText('PAUSED', view.w / 2, view.h / 2 - 8);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('P to resume · R to restart · M to mute', view.w / 2, view.h / 2 + 32);
  }
}

function COUNTDOWN_FRAC(race) {
  return Math.max(0, 3.6 - race.phaseTime);
}

// Item icons drawn as shapes, not emoji: they render identically on every
// system and read at a glance in the slot.
export function drawItemIcon(ctx, key, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  if (key === 'turbo') {           // chilli pepper with a green stalk
    ctx.fillStyle = '#e63b2e';
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, -r * 0.75);
    ctx.quadraticCurveTo(r * 1.05, -r * 0.35, r * 0.55, r * 0.55);
    ctx.quadraticCurveTo(r * 0.25, r * 1.05, -r * 0.55, r * 0.95);
    ctx.quadraticCurveTo(r * 0.15, r * 0.35, -r * 0.45, -r * 0.35);
    ctx.quadraticCurveTo(-r * 0.6, -r * 0.7, -r * 0.2, -r * 0.75);
    ctx.fill();
    ctx.strokeStyle = '#2e8b3a';
    ctx.lineWidth = r * 0.24;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.25, -r * 0.7);
    ctx.quadraticCurveTo(-r * 0.1, -r * 1.15, r * 0.35, -r * 1.05);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(r * 0.28, -r * 0.15, r * 0.16, r * 0.34, 0.5, 0, Math.PI * 2); ctx.fill();
  } else if (key === 'acorn') {
    ctx.fillStyle = '#b07a3f';
    ctx.beginPath(); ctx.ellipse(0, r * 0.22, r * 0.72, r * 0.82, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6e451a';
    ctx.beginPath(); ctx.ellipse(0, -r * 0.42, r * 0.82, r * 0.42, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-r * 0.82, -r * 0.46, r * 1.64, r * 0.16);
    ctx.strokeStyle = '#4a2c0e';
    ctx.lineWidth = r * 0.16;
    ctx.beginPath(); ctx.moveTo(0, -r * 0.8); ctx.quadraticCurveTo(r * 0.15, -r * 1.1, r * 0.42, -r * 1.08); ctx.stroke();
  } else if (key === 'peel') {
    ctx.fillStyle = '#ffd94d';
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate(i * Math.PI / 2 + 0.4);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(r * 0.85, -r * 0.4, r * 1.05, r * 0.2);
      ctx.quadraticCurveTo(r * 0.5, r * 0.25, 0, r * 0.18);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#8a6d1f';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2); ctx.fill();
  } else if (key === 'shield') {
    ctx.fillStyle = 'rgba(140,220,255,0.35)';
    ctx.strokeStyle = '#57b6e0';
    ctx.lineWidth = r * 0.14;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(-r * 0.36, -r * 0.42, r * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.3, r * 0.38, r * 0.11, 0, Math.PI * 2); ctx.fill();
  } else if (key === 'comet') {
    ctx.strokeStyle = '#ffb02e';
    ctx.lineWidth = r * 0.2;
    ctx.lineCap = 'round';
    for (const [dx, dy] of [[-0.95, -0.55], [-1.05, 0], [-0.95, 0.55]]) {
      ctx.beginPath();
      ctx.moveTo(dx * r, dy * r);
      ctx.lineTo(-r * 0.25, dy * r * 0.4);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rad = i % 2 === 0 ? r * 0.78 : r * 0.36;
      const px = r * 0.28 + Math.cos(a) * rad, py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8890c';
    ctx.lineWidth = r * 0.09;
    ctx.stroke();
  }
  ctx.restore();
}

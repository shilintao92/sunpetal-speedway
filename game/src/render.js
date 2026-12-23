// Rendering: the meadow, road and scenery are painted once onto an offscreen
// canvas the size of the world; each frame blits the camera's slice of it and
// draws the living things — karts with shadows and drivers, spinning item
// boxes and coins, peels, acorns, drift sparks and boost flames — on top.

import { WORLD, ROAD_HALF, KERB, clamp, makeRng } from './config.js';

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.ground = paintGround(track);
    this.camera = { x: WORLD.w / 2, y: WORLD.h / 2, zoom: 0.5, viewW: 1280, viewH: 720 };
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.dpr = dpr;
    this.camera.viewW = window.innerWidth;
    this.camera.viewH = window.innerHeight;
  }

  // Camera: title shows the whole circuit; racing follows the player with
  // velocity lookahead and a slight zoom-out as speed builds.
  updateCamera(race, dt) {
    const cam = this.camera;
    let tx, ty, tz;
    if (race.phase === 'title') {
      tx = WORLD.w / 2; ty = WORLD.h / 2;
      tz = Math.min(cam.viewW / (WORLD.w + 160), cam.viewH / (WORLD.h + 160));
    } else {
      const p = race.player;
      tx = p.x + p.vx * 0.42;
      ty = p.y + p.vy * 0.42;
      const base = Math.min(cam.viewW / 1180, cam.viewH / 740);
      tz = base * clamp(1.12 - p.speed / 2600, 0.92, 1.12);
      if (race.phase === 'countdown') tz = base * 0.86;
    }
    const k = Math.min(1, dt * 4.2);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    cam.zoom += (tz - cam.zoom) * Math.min(1, dt * 2.4);
    const halfW = cam.viewW / 2 / cam.zoom, halfH = cam.viewH / 2 / cam.zoom;
    if (halfW < WORLD.w / 2) cam.x = clamp(cam.x, halfW - 60, WORLD.w - halfW + 60);
    if (halfH < WORLD.h / 2) cam.y = clamp(cam.y, halfH - 60, WORLD.h - halfH + 60);
  }

  draw(race, now) {
    const { ctx, camera: cam } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#2e6b34';
    ctx.fillRect(0, 0, cam.viewW, cam.viewH);
    ctx.translate(cam.viewW / 2, cam.viewH / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    ctx.drawImage(this.ground, 0, 0);
    this.drawPickups(race, now);
    for (const hz of race.hazards) drawPeel(ctx, hz.x, hz.y, hz.age);
    for (const p of race.projectiles) drawAcorn(ctx, p);
    // Karts sorted by y so lower karts overlap higher ones like a real scene.
    const sorted = [...race.karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) drawKart(ctx, kart, now);
    for (const p of race.particles) {
      const a = 1 - p.age / p.life;
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  drawPickups(race, now) {
    const ctx = this.ctx;
    for (const coin of race.track.coins) {
      if (coin.taken) continue;
      const squash = Math.abs(Math.sin(now * 3.4 + coin.phase));
      ctx.save();
      ctx.translate(coin.x, coin.y + Math.sin(now * 2.6 + coin.phase) * 2.5);
      ctx.scale(0.35 + squash * 0.65, 1);
      ctx.fillStyle = '#f7c948';
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe9a3';
      ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    for (const box of race.track.itemBoxes) {
      if (!box.active) continue;
      const bob = Math.sin(now * 2.8 + box.phase) * 4;
      const hue = (now * 140 + box.phase * 30) % 360;
      ctx.save();
      ctx.translate(box.x, box.y + bob);
      ctx.rotate(Math.sin(now * 1.7 + box.phase) * 0.22);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(0, 20 - bob, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
      const grad = ctx.createLinearGradient(-17, -17, 17, 17);
      grad.addColorStop(0, `hsl(${hue} 90% 68%)`);
      grad.addColorStop(1, `hsl(${(hue + 90) % 360} 90% 52%)`);
      ctx.fillStyle = grad;
      roundRect(ctx, -17, -17, 34, 34, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 1.5);
      ctx.restore();
    }
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawKart(ctx, kart, now) {
  const def = kart.def;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow first, offset from the body so the kart sits above the road.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(4, 9, 27, 15, kart.heading, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(kart.heading);
  if (kart.hitFlash > 0 && Math.floor(now * 18) % 2 === 0) ctx.globalAlpha = 0.55;

  // Wheels: front pair steers with the driver.
  ctx.fillStyle = '#1c1c22';
  for (const [wx, wy, front] of [[15, -17, 1], [15, 17, 1], [-16, -18, 0], [-16, 18, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVisual * 0.42);
    roundRect(ctx, -8, -5, 16, 10, 4);
    ctx.fill();
    ctx.fillStyle = '#4a4a55';
    ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1c22';
    ctx.restore();
  }
  // Body: nose cone, side pods, seat and rear wing in the kart's colours.
  ctx.fillStyle = def.body;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(28, -13, 12, -15);
  ctx.lineTo(-14, -16);
  ctx.quadraticCurveTo(-26, -15, -26, -6);
  ctx.lineTo(-26, 6);
  ctx.quadraticCurveTo(-26, 15, -14, 16);
  ctx.lineTo(12, 15);
  ctx.quadraticCurveTo(28, 13, 30, 0);
  ctx.fill();
  ctx.fillStyle = def.trim;
  roundRect(ctx, -30, -19, 9, 38, 3); ctx.fill();          // rear wing
  roundRect(ctx, -6, -17, 16, 6, 3); ctx.fill();           // side pods
  roundRect(ctx, -6, 11, 16, 6, 3); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, 12, -4.5, 15, 9, 4); ctx.fill();          // nose stripe
  ctx.fillStyle = '#26262e';
  roundRect(ctx, -17, -10, 17, 20, 6); ctx.fill();         // seat
  // Driver: shoulders, helmet with visor, little steering wheel.
  ctx.fillStyle = def.trim;
  ctx.beginPath(); ctx.arc(-6, 0, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = def.helmet;
  ctx.beginPath(); ctx.arc(-4, 0, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = def.body;
  ctx.beginPath(); ctx.arc(-4, 0, 9, -0.7, 0.7); ctx.lineTo(-4, 0); ctx.fill();
  ctx.fillStyle = '#20242e';
  ctx.beginPath(); ctx.arc(0.5, 0, 5.4, -0.85, 0.85); ctx.lineTo(0.5, 0); ctx.fill();
  ctx.strokeStyle = '#15151a';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(7, 0, 6, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  // Bubble shield and comet aura ride above the body.
  if (kart.shieldTime > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.fillStyle = 'rgba(140,220,255,0.20)';
    ctx.strokeStyle = 'rgba(190,240,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 37 + Math.sin(now * 5) * 2, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(-13, -15, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (kart.cometTime > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.strokeStyle = 'rgba(255,214,64,0.8)';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, 34 + Math.sin(now * 9) * 3, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  // Name plate; the player's is gold with a bouncing marker.
  ctx.save();
  ctx.translate(kart.x, kart.y - 40);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = def.name;
  const w = ctx.measureText(label).width + 14;
  ctx.fillStyle = def.player ? 'rgba(245,185,33,0.94)' : 'rgba(16,24,18,0.62)';
  roundRect(ctx, -w / 2, -11, w, 20, 9);
  ctx.fill();
  ctx.fillStyle = def.player ? '#3a2700' : '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0);
  if (def.player) {
    const bob = Math.sin(now * 5) * 3;
    ctx.fillStyle = '#f5b921';
    ctx.beginPath();
    ctx.moveTo(-8, -20 + bob); ctx.lineTo(8, -20 + bob); ctx.lineTo(0, -11 + bob);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawPeel(ctx, x, y, age) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(age * 0.4);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(2, 5, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd94d';
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI / 2 + 0.4);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(16, -7, 21, 3);
    ctx.quadraticCurveTo(10, 4, 0, 3);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#8a6d1f';
  ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawAcorn(ctx, p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.heading);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(2, 6, 15, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b07a3f';
  ctx.beginPath(); ctx.ellipse(2, 0, 15, 10.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6e451a';
  ctx.beginPath(); ctx.ellipse(-8, 0, 8, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a2c0e';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-20, -5); ctx.stroke();
  ctx.fillStyle = '#e8c890';
  ctx.beginPath(); ctx.arc(8, -3.5, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ---- The static world, painted once -------------------------------------------

function paintGround(track) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.w;
  canvas.height = WORLD.h;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(424242);

  // Meadow: layered greens, mowing stripes, speckle.
  const grad = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h);
  grad.addColorStop(0, '#3f8f46');
  grad.addColorStop(0.55, '#357c3c');
  grad.addColorStop(1, '#2c6b34');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  ctx.save();
  ctx.rotate(-0.32);
  for (let x = -WORLD.h; x < WORLD.w + WORLD.h; x += 170) {
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fillRect(x, -WORLD.h, 85, WORLD.h * 3);
  }
  ctx.restore();
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(0,60,10,0.16)' : 'rgba(190,255,170,0.10)';
    ctx.fillRect(rng() * WORLD.w, rng() * WORLD.h, 3 + rng() * 5, 2 + rng() * 3);
  }

  // Pond with a sandy rim, flower drifts.
  const pond = track.decorations.pond;
  ctx.fillStyle = '#d9c48f';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx + 22, pond.ry + 22, 0.2, 0, Math.PI * 2); ctx.fill();
  const water = ctx.createRadialGradient(pond.x - 60, pond.y - 40, 40, pond.x, pond.y, pond.rx);
  water.addColorStop(0, '#7fd4e8');
  water.addColorStop(1, '#2e8fb8');
  ctx.fillStyle = water;
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(pond.x - 140 + i * 44, pond.y - 60 + (i % 3) * 52, 30, 7, 0.15, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const f of track.decorations.flowers) {
    const hues = ['#ffb7d5', '#ffe066', '#ffffff', '#c39bff'];
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = hues[Math.floor(rng() * hues.length)];
      const a = rng() * Math.PI * 2, r = rng() * f.r;
      ctx.beginPath();
      ctx.arc(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.7, 2.6 + rng() * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Dirt shortcut under the road so its mouths blend into the asphalt.
  const cut = track.shortcut;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#a87c4f';
  ctx.lineWidth = cut.half * 2 + 16;
  ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by); ctx.stroke();
  ctx.strokeStyle = '#bd8f5c';
  ctx.lineWidth = cut.half * 2;
  ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by); ctx.stroke();
  for (let i = 0; i < 260; i++) {
    const t = rng();
    const x = cut.ax + (cut.bx - cut.ax) * t + (rng() - 0.5) * cut.half * 1.7;
    const y = cut.ay + (cut.by - cut.ay) * t + (rng() - 0.5) * cut.half * 1.7;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(90,58,28,0.35)' : 'rgba(240,214,170,0.4)';
    ctx.beginPath(); ctx.arc(x, y, 2 + rng() * 4, 0, Math.PI * 2); ctx.fill();
  }

  // Road: kerb band (red, then white dashes), asphalt, edge lines, centre dashes.
  const path = () => {
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    });
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  path();
  ctx.strokeStyle = '#c73e3e';
  ctx.lineWidth = (ROAD_HALF + KERB) * 2;
  ctx.stroke();
  path();
  ctx.strokeStyle = '#f4f1e8';
  ctx.lineWidth = (ROAD_HALF + KERB) * 2;
  ctx.setLineDash([46, 46]);
  ctx.stroke();
  ctx.setLineDash([]);
  path();
  const asphalt = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h);
  asphalt.addColorStop(0, '#4b4f57');
  asphalt.addColorStop(1, '#3c4048');
  ctx.strokeStyle = asphalt;
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();
  // Asphalt grain and tyre polish along the racing line.
  for (let i = 0; i < track.samples.length; i += 3) {
    const s = track.samples[i];
    const off = (rng() - 0.5) * ROAD_HALF * 1.7;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.13)';
    ctx.fillRect(s.x + s.nx * off, s.y + s.ny * off, 4, 3);
  }
  path();
  ctx.strokeStyle = 'rgba(20,20,24,0.20)';
  ctx.lineWidth = ROAD_HALF * 1.25;
  ctx.stroke();
  path();
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 40]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish checker band across the road at sample 0.
  const s0 = track.samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  const cell = 16, rows = 2, cols = Math.floor((ROAD_HALF * 2) / cell);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#16161c' : '#f6f6f6';
      ctx.fillRect(-cell, -ROAD_HALF + c * cell, cell, cell);
      ctx.fillRect(0, -ROAD_HALF + c * cell, cell, cell);
    }
  }
  ctx.restore();

  // Boost pads: glowing chevrons pointing up the road.
  for (const pad of track.boostPads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = 'rgba(255,122,46,0.30)';
    roundRect(ctx, -46, -42, 92, 84, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffb02e';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (const dx of [-26, 2, 30]) {
      ctx.beginPath();
      ctx.moveTo(dx - 12, -26);
      ctx.lineTo(dx + 12, 0);
      ctx.lineTo(dx - 12, 26);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Grandstand tents and trees with soft shadows.
  for (const tent of track.decorations.tents) {
    ctx.save();
    ctx.translate(tent.x, tent.y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(6, 26, 58, 14, 0, 0, Math.PI * 2); ctx.fill();
    const stripes = ['#e6455a', '#ffffff', '#2fa8d8', '#ffffff'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = stripes[i];
      ctx.beginPath();
      ctx.moveTo(-56 + i * 28, 24);
      ctx.lineTo(0, -34);
      ctx.lineTo(-28 + i * 28, 24);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#7a4a21';
    ctx.fillRect(-2, -52, 4, 20);
    ctx.fillStyle = '#f5b921';
    ctx.beginPath(); ctx.moveTo(2, -52); ctx.lineTo(24, -46); ctx.lineTo(2, -40); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  const trees = [...track.decorations.trees].sort((a, b) => a.y - b.y);
  for (const tree of trees) {
    ctx.fillStyle = 'rgba(0,40,8,0.28)';
    ctx.beginPath(); ctx.ellipse(tree.x + 9, tree.y + tree.r * 0.55, tree.r * 0.95, tree.r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6e451a';
    ctx.fillRect(tree.x - 4, tree.y + tree.r * 0.2, 8, tree.r * 0.55);
    const greens = ['#2f7d3a', '#37934a', '#43a855', '#2a6e33'];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + tree.hue * 6;
      const cx = tree.x + Math.cos(a) * tree.r * 0.42;
      const cy = tree.y + Math.sin(a) * tree.r * 0.34 - tree.r * 0.18;
      ctx.fillStyle = greens[Math.floor(tree.hue * 4 + i) % 4];
      ctx.beginPath(); ctx.arc(cx, cy, tree.r * 0.58, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,220,0.20)';
    ctx.beginPath(); ctx.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.45, tree.r * 0.34, 0, Math.PI * 2); ctx.fill();
    if (tree.hue > 0.72) { // orchard trees carry fruit
      ctx.fillStyle = '#e6455a';
      for (let i = 0; i < 7; i++) {
        const a = rng() * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(tree.x + Math.cos(a) * tree.r * 0.62, tree.y + Math.sin(a) * tree.r * 0.5 - 6, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Meadow fence around the world edge.
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 10;
  ctx.strokeRect(26, 26, WORLD.w - 52, WORLD.h - 52);
  ctx.fillStyle = '#a8743a';
  for (let x = 26; x <= WORLD.w - 26; x += 92) {
    ctx.fillRect(x - 5, 16, 10, 22);
    ctx.fillRect(x - 5, WORLD.h - 38, 10, 22);
  }
  for (let y = 26; y <= WORLD.h - 26; y += 92) {
    ctx.fillRect(16, y - 5, 22, 10);
    ctx.fillRect(WORLD.w - 38, y - 5, 22, 10);
  }
  return canvas;
}

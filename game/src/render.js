// render.js — draws the world: the pre-painted circuit (grass, sand, asphalt, kerbs, tyre walls,
// chequered line, lake, grandstands, trees), skid marks, cars with shadows and headlights,
// particles, the start gantry, speed streaks, the dusk colour grade and the minimap.

import { COLORS, FONT, TRACK, VIEW, WORLD } from './config.js';
import { mulberry32, between } from './random.js';
import { pointAt } from './track.js';

const SCALE = 2; // static layers are painted at 2x so the zoomed race camera stays crisp
const PLAY_TOP = VIEW.hud;
const PLAY_H = VIEW.height - VIEW.hud;

function layer(w, h) {
  const c = document.createElement('canvas');
  c.width = w * SCALE;
  c.height = h * SCALE;
  const g = c.getContext('2d');
  g.scale(SCALE, SCALE);
  return { canvas: c, g };
}

/** Traces the polyline at lateral offset `off` (number or per-sample function) from s=from to s=to. */
function traceOffset(g, track, from, to, off, move = true) {
  let span = to - from;
  if (span < 0) span += track.length;
  const steps = Math.max(2, Math.ceil(span / 4));
  for (let k = 0; k <= steps; k++) {
    const s = from + (span * k) / steps;
    const p = pointAt(track, s);
    const o = typeof off === 'function' ? off(s) : off;
    const x = p.x + p.nx * o;
    const y = p.y + p.ny * o;
    if (k === 0 && move) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
}

function closedCentreline(g, track) {
  g.beginPath();
  track.points.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
  g.closePath();
}

function paintGround(g, rng) {
  const grad = g.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  grad.addColorStop(0, COLORS.grassLight);
  grad.addColorStop(1, COLORS.grassDark);
  g.fillStyle = grad;
  g.fillRect(0, 0, WORLD.width, WORLD.height);
  // Mowing stripes.
  g.save();
  g.globalAlpha = 0.06;
  g.fillStyle = '#e8ffb0';
  for (let x = -WORLD.height; x < WORLD.width; x += 56) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 28, 0);
    g.lineTo(x + 28 + WORLD.height * 0.5, WORLD.height);
    g.lineTo(x + WORLD.height * 0.5, WORLD.height);
    g.fill();
  }
  g.restore();
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(20,35,15,0.25)' : 'rgba(190,220,120,0.12)';
    g.fillRect(between(rng, 0, WORLD.width), between(rng, 0, WORLD.height), 1.5, 1.5);
  }
}

function paintSand(g, track, rng) {
  for (const z of track.sand) {
    g.save();
    g.beginPath();
    traceOffset(g, track, z.from, z.to, z.side * (track.halfWidth + z.width / 2));
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = COLORS.sandDark;
    g.lineWidth = z.width + 4;
    g.stroke();
    g.strokeStyle = COLORS.sand;
    g.lineWidth = z.width;
    g.stroke();
    g.restore();
    let span = z.to - z.from;
    if (span < 0) span += track.length;
    for (let i = 0; i < span * 0.9; i++) {
      const p = pointAt(track, z.from + rng() * span);
      const o = z.side * (track.halfWidth + rng() * z.width);
      g.fillStyle = rng() < 0.5 ? 'rgba(120,80,40,0.25)' : 'rgba(255,240,200,0.3)';
      g.fillRect(p.x + p.nx * o, p.y + p.ny * o, 1.4, 1.4);
    }
  }
}

function paintRoad(g, track, rng) {
  g.save();
  g.lineJoin = 'round';
  closedCentreline(g, track);
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = track.halfWidth * 2 + 14;
  g.stroke();
  g.strokeStyle = COLORS.asphaltEdge;
  g.lineWidth = track.halfWidth * 2 + 4;
  g.stroke();
  g.strokeStyle = COLORS.asphalt;
  g.lineWidth = track.halfWidth * 2;
  g.stroke();
  // Rubbered-in racing line.
  g.beginPath();
  traceOffset(g, track, 0, track.length - 0.01, (s) => sampleLine(track, s));
  g.closePath();
  g.strokeStyle = 'rgba(10,8,14,0.32)';
  g.lineWidth = 11;
  g.stroke();
  g.restore();
  for (let i = 0; i < track.length * 2.2; i++) {
    const p = pointAt(track, rng() * track.length);
    const o = between(rng, -track.halfWidth, track.halfWidth);
    g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.18)';
    g.fillRect(p.x + p.nx * o, p.y + p.ny * o, 1.3, 1.3);
  }
  for (const side of [-1, 1]) {
    g.beginPath();
    traceOffset(g, track, 0, track.length - 0.01, side * (track.halfWidth - 3));
    g.closePath();
    g.strokeStyle = COLORS.line;
    g.lineWidth = 1.6;
    g.stroke();
  }
}

function sampleLine(track, s) {
  const f = s / track.step;
  const i = Math.floor(f) % track.count;
  return track.racingLine[i];
}

function quad(g, track, s0, s1, o0, o1) {
  const a = pointAt(track, s0);
  const b = pointAt(track, s1);
  g.beginPath();
  g.moveTo(a.x + a.nx * o0, a.y + a.ny * o0);
  g.lineTo(b.x + b.nx * o0, b.y + b.ny * o0);
  g.lineTo(b.x + b.nx * o1, b.y + b.ny * o1);
  g.lineTo(a.x + a.nx * o1, a.y + a.ny * o1);
  g.closePath();
  g.fill();
}

function paintKerbs(g, track) {
  const h = track.halfWidth;
  const w = TRACK.kerbWidth;
  for (const k of track.kerbs) {
    let span = k.to - k.from;
    if (span < 0) span += track.length;
    for (const side of [-1, 1]) {
      let n = 0;
      for (let d = 0; d < span; d += 9, n++) {
        g.fillStyle = n % 2 ? COLORS.kerbWhite : COLORS.kerbRed;
        const s0 = k.from + d;
        const s1 = k.from + Math.min(span, d + 9);
        quad(g, track, s0, s1, side * (h - 2), side * (h + w));
      }
    }
  }
}

function paintWalls(g, track) {
  for (const wall of track.walls) {
    let span = wall.to - wall.from;
    if (span < 0) span += track.length;
    let n = 0;
    for (let d = 0; d <= span; d += 6.5, n++) {
      const p = pointAt(track, wall.from + d);
      const o = wall.side * (track.halfWidth + wall.dist);
      const x = p.x + p.nx * o;
      const y = p.y + p.ny * o;
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath();
      g.arc(x + 2, y + 2.5, 3.6, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#16141a';
      g.beginPath();
      g.arc(x, y, 3.6, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = n % 2 ? COLORS.kerbWhite : COLORS.kerbRed;
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(x, y, 2.2, 0, Math.PI * 2);
      g.stroke();
    }
  }
}

function paintStartLine(g, track) {
  const p = pointAt(track, 0);
  const cell = 5.5;
  const across = Math.ceil((track.halfWidth * 2) / cell);
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.angle);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < across; c++) {
      g.fillStyle = (r + c) % 2 ? '#111' : '#f4f0ea';
      g.fillRect(-cell * 1.5 + r * cell, -track.halfWidth + c * cell, cell, Math.min(cell, track.halfWidth * 2 - c * cell));
    }
  }
  g.restore();
  // Grid boxes.
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = 1.5;
  for (const slot of TRACK.grid) {
    const q = pointAt(track, slot.s + 14);
    g.save();
    g.translate(q.x + q.nx * slot.lateral, q.y + q.ny * slot.lateral);
    g.rotate(q.angle);
    g.beginPath();
    g.moveTo(-2, -9);
    g.lineTo(4, -9);
    g.lineTo(4, 9);
    g.lineTo(-2, 9);
    g.stroke();
    g.restore();
  }
}

function paintCheckpointPosts(g, track) {
  track.checkpoints.forEach((s) => {
    const p = pointAt(track, s);
    for (const side of [-1, 1]) {
      const o = side * (track.halfWidth + 9);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(p.x + p.nx * o - 1, p.y + p.ny * o, 5, 5);
      g.fillStyle = COLORS.ember;
      g.beginPath();
      g.arc(p.x + p.nx * o, p.y + p.ny * o, 3, 0, Math.PI * 2);
      g.fill();
    }
  });
}

function paintLake(g, lake) {
  g.save();
  g.fillStyle = COLORS.sand;
  g.beginPath();
  g.ellipse(lake.x, lake.y, lake.rx + 7, lake.ry + 7, 0, 0, Math.PI * 2);
  g.fill();
  const water = g.createRadialGradient(lake.x - 10, lake.y - 20, 6, lake.x, lake.y, Math.max(lake.rx, lake.ry));
  water.addColorStop(0, '#5a6fa8');
  water.addColorStop(0.6, COLORS.water);
  water.addColorStop(1, '#1c2c4c');
  g.fillStyle = water;
  g.beginPath();
  g.ellipse(lake.x, lake.y, lake.rx, lake.ry, 0, 0, Math.PI * 2);
  g.fill();
  g.clip();
  // The setting sun reflected on the water.
  const glow = g.createLinearGradient(lake.x - lake.rx, lake.y, lake.x + lake.rx, lake.y);
  glow.addColorStop(0, 'rgba(240,138,75,0)');
  glow.addColorStop(0.5, 'rgba(255,160,90,0.55)');
  glow.addColorStop(1, 'rgba(240,138,75,0)');
  g.fillStyle = glow;
  for (let i = 0; i < 9; i++) {
    const y = lake.y - lake.ry * 0.7 + i * lake.ry * 0.16;
    const w = lake.rx * (0.9 - Math.abs(i - 4) * 0.12);
    g.fillRect(lake.x - w, y, w * 2, 2.4);
  }
  g.restore();
}

function paintStand(g, st, rng) {
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(st.x + 6, st.y + 7, st.w, st.h);
  g.fillStyle = '#3b2f3f';
  g.fillRect(st.x, st.y, st.w, st.h);
  const crowd = ['#ffcf6b', '#ff6b4a', '#f4f0ea', '#8fd3ff', '#c792ff', '#ff9a3c', '#7be0a0'];
  const rows = Math.floor((st.h - 14) / 6);
  for (let r = 0; r < rows; r++) {
    const y = st.facing < 0 ? st.y + 4 + r * 6 : st.y + st.h - 8 - r * 6;
    g.fillStyle = r % 2 ? '#4a3c4e' : '#55465a';
    g.fillRect(st.x + 4, y - 1, st.w - 8, 5);
    for (let x = st.x + 7; x < st.x + st.w - 6; x += 4.5) {
      if (rng() < 0.82) {
        g.fillStyle = crowd[Math.floor(rng() * crowd.length)];
        g.fillRect(x, y, 2.6, 2.6);
      }
    }
  }
  const roofY = st.facing < 0 ? st.y + st.h - 10 : st.y;
  const roof = g.createLinearGradient(0, roofY, 0, roofY + 10);
  roof.addColorStop(0, '#c7462d');
  roof.addColorStop(1, '#7a2420');
  g.fillStyle = roof;
  g.fillRect(st.x - 3, roofY, st.w + 6, 10);
  g.fillStyle = COLORS.text;
  g.font = `700 8px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(`${st.label}  ·  EMBER CIRCUIT GP  ·  ${st.label}`, st.x + st.w / 2, roofY + 5.5);
}

function paintTrees(g, trees) {
  for (const t of trees) {
    g.fillStyle = 'rgba(10,5,20,0.38)';
    g.beginPath();
    g.ellipse(t.x + t.r * 0.7, t.y + t.r * 0.8, t.r * 1.05, t.r * 0.85, 0.5, 0, Math.PI * 2);
    g.fill();
  }
  for (const t of trees) {
    const dark = t.hue < 0.3 ? '#2e3a1c' : t.hue < 0.75 ? COLORS.treeDark : '#3d2a1e';
    const light = t.hue < 0.3 ? '#6b7a2e' : t.hue < 0.75 ? COLORS.treeLight : '#9a5a2a';
    g.fillStyle = dark;
    g.beginPath();
    g.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = light;
    g.beginPath();
    g.arc(t.x - t.r * 0.25, t.y - t.r * 0.3, t.r * 0.62, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,190,120,0.35)';
    g.beginPath();
    g.arc(t.x - t.r * 0.4, t.y - t.r * 0.45, t.r * 0.28, 0, Math.PI * 2);
    g.fill();
  }
}

/** Paints the static circuit once and keeps an empty layer for skid marks. */
export function createRenderer(canvas, track, scenery) {
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(99);
  const ground = layer(WORLD.width, WORLD.height);
  const g = ground.g;
  paintGround(g, rng);
  paintSand(g, track, rng);
  paintRoad(g, track, rng);
  paintKerbs(g, track);
  paintWalls(g, track);
  paintStartLine(g, track);
  paintCheckpointPosts(g, track);
  paintLake(g, scenery.lake);
  for (const st of scenery.stands) paintStand(g, st, rng);
  paintTrees(g, scenery.trees);
  const skids = layer(WORLD.width, WORLD.height);
  return { canvas, ctx, track, scenery, ground: ground.canvas, skids, streakRng: mulberry32(5) };
}

/** Clears painted skid marks (new race). */
export function clearSkids(r) {
  r.skids.g.clearRect(0, 0, WORLD.width, WORLD.height);
}

/** Camera that fits the whole circuit (title, results). */
export function overviewCamera() {
  return { x: WORLD.width / 2, y: WORLD.height / 2, zoom: 1 };
}

/** Race camera: follows the player, zooms out a little with speed, stays inside the world. */
export function chaseCamera(prev, car, speedFrac, dt) {
  const zoom = 1.75 - 0.3 * speedFrac;
  const leadX = car.x + car.vx * 0.28;
  const leadY = car.y + car.vy * 0.28;
  const k = prev ? Math.min(1, dt * 5) : 1;
  const cam = prev ? { ...prev } : { x: leadX, y: leadY, zoom };
  cam.x += (leadX - cam.x) * k;
  cam.y += (leadY - cam.y) * k;
  cam.zoom += (zoom - cam.zoom) * Math.min(1, dt * 2);
  const halfW = VIEW.width / 2 / cam.zoom;
  const halfH = PLAY_H / 2 / cam.zoom;
  cam.x = Math.max(halfW, Math.min(WORLD.width - halfW, cam.x));
  cam.y = Math.max(halfH, Math.min(WORLD.height - halfH, cam.y));
  return cam;
}

export function toScreen(cam, x, y) {
  return { x: (x - cam.x) * cam.zoom + VIEW.width / 2, y: (y - cam.y) * cam.zoom + PLAY_TOP + PLAY_H / 2 };
}

function applyCamera(ctx, cam, shake) {
  ctx.setTransform(cam.zoom, 0, 0, cam.zoom, VIEW.width / 2 - cam.x * cam.zoom + shake.x, PLAY_TOP + PLAY_H / 2 - cam.y * cam.zoom + shake.y);
}

function flushSkids(r, fx) {
  const g = r.skids.g;
  g.lineCap = 'round';
  for (const k of fx.skids) {
    g.strokeStyle = `rgba(12,8,10,${k.alpha})`;
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(k.x1, k.y1);
    g.lineTo(k.x2, k.y2);
    g.stroke();
  }
  fx.skids.length = 0;
}

/** Car outline per silhouette, nose along +x. */
function bodyPath(ctx, shape) {
  ctx.beginPath();
  switch (shape) {
    case 'dart': // long and needle-nosed
      ctx.moveTo(17, 0);
      ctx.lineTo(8, -4);
      ctx.lineTo(-4, -5.5);
      ctx.lineTo(-13, -5);
      ctx.lineTo(-13, 5);
      ctx.lineTo(-4, 5.5);
      ctx.lineTo(8, 4);
      break;
    case 'wide': // boxy with flared arches
      ctx.moveTo(12.5, -5.5);
      ctx.lineTo(9, -8);
      ctx.lineTo(-9, -8);
      ctx.lineTo(-12.5, -6.5);
      ctx.lineTo(-12.5, 6.5);
      ctx.lineTo(-9, 8);
      ctx.lineTo(9, 8);
      ctx.lineTo(12.5, 5.5);
      break;
    case 'stub': // short with a huge rear wing
      ctx.moveTo(11, -3.5);
      ctx.quadraticCurveTo(11, -6.5, 6, -6.5);
      ctx.lineTo(-9, -6.5);
      ctx.lineTo(-9, 6.5);
      ctx.lineTo(6, 6.5);
      ctx.quadraticCurveTo(11, 6.5, 11, 3.5);
      break;
    default: // wedge
      ctx.moveTo(14, -3);
      ctx.lineTo(4, -6.5);
      ctx.lineTo(-12, -6.5);
      ctx.lineTo(-13, -4);
      ctx.lineTo(-13, 4);
      ctx.lineTo(-12, 6.5);
      ctx.lineTo(4, 6.5);
      ctx.lineTo(14, 3);
  }
  ctx.closePath();
}

const WHEELS = {
  wedge: { fx: 8, rx: -8.5, w: 7 },
  dart: { fx: 9, rx: -9, w: 6 },
  wide: { fx: 7.5, rx: -7.5, w: 8.5 },
  stub: { fx: 6, rx: -5.5, w: 7 },
};

function drawCarShape(ctx, car) {
  const d = car.driver;
  const wh = WHEELS[d.shape];
  ctx.fillStyle = '#0d0b10';
  for (const [x, front] of [[wh.fx, true], [wh.rx, false]]) {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(x, side * wh.w);
      if (front) ctx.rotate(car.steer * 0.45);
      ctx.fillRect(-3.2, -1.8, 6.4, 3.6);
      ctx.restore();
    }
  }
  bodyPath(ctx, d.shape);
  const paint = ctx.createLinearGradient(0, -8, 0, 8);
  paint.addColorStop(0, d.accent);
  paint.addColorStop(0.35, d.color);
  paint.addColorStop(1, d.dark);
  ctx.fillStyle = paint;
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,6,12,0.85)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // Racing stripe.
  ctx.fillStyle = d.accent;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(-11, -1, d.shape === 'dart' ? 26 : 22, 2);
  ctx.globalAlpha = 1;
  // Cockpit.
  ctx.fillStyle = '#16121c';
  ctx.beginPath();
  ctx.ellipse(d.shape === 'stub' ? 0 : -1, 0, 4.2, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,220,180,0.45)';
  ctx.beginPath();
  ctx.ellipse(0.5, -1, 1.8, 1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Rear wing.
  const wing = d.shape === 'stub' ? 10.5 : d.shape === 'wide' ? 8.5 : 7.5;
  const wingX = d.shape === 'stub' ? -11 : d.shape === 'dart' ? -15 : -14.5;
  ctx.fillStyle = d.dark;
  ctx.fillRect(wingX, -wing, 3, wing * 2);
  ctx.fillStyle = d.accent;
  ctx.fillRect(wingX + 0.6, -wing, 1, wing * 2);
  // Tail lights glow under braking.
  ctx.fillStyle = car.braking ? '#ff2a2a' : '#6b1414';
  ctx.fillRect(wingX + 2.4, -wing * 0.55, 1.6, 2.2);
  ctx.fillRect(wingX + 2.4, wing * 0.55 - 2.2, 1.6, 2.2);
  if (car.braking) {
    ctx.fillStyle = 'rgba(255,40,40,0.25)';
    ctx.beginPath();
    ctx.arc(wingX + 1, 0, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCars(ctx, cars) {
  // Long dusk shadows first, then headlight beams, then bodies.
  for (const car of cars) {
    ctx.save();
    ctx.translate(car.x + 4, car.y + 5);
    ctx.rotate(car.angle);
    ctx.fillStyle = 'rgba(8,4,14,0.42)';
    bodyPath(ctx, car.driver.shape);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const car of cars) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    const beam = ctx.createLinearGradient(10, 0, 62, 0);
    beam.addColorStop(0, 'rgba(255,230,170,0.22)');
    beam.addColorStop(1, 'rgba(255,230,170,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(10, -4);
    ctx.lineTo(62, -16);
    ctx.lineTo(62, 16);
    ctx.lineTo(10, 4);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  for (const car of cars) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    drawCarShape(ctx, car);
    ctx.restore();
  }
}

function drawParticles(ctx, fx) {
  for (const p of fx.particles) {
    const t = p.life / p.max;
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(215,205,215,${0.4 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'sand' || p.kind === 'grass') {
      ctx.fillStyle = p.kind === 'sand' ? `rgba(225,185,125,${0.8 * (1 - t)})` : `rgba(120,160,70,${0.8 * (1 - t)})`;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of fx.particles) {
    const t = p.life / p.max;
    if (p.kind === 'nitro' || p.kind === 'nitroCore') {
      ctx.fillStyle = p.kind === 'nitro' ? `rgba(255,${140 - t * 80},40,${0.9 * (1 - t)})` : `rgba(120,190,255,${0.9 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 - t * 0.5), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.strokeStyle = `rgba(255,220,120,${1 - t})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** The start/finish gantry spanning the road, drawn over the cars. */
function drawGantry(ctx, track, lightsOn) {
  const p = pointAt(track, 0);
  const span = track.halfWidth + 14;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.fillStyle = 'rgba(8,4,14,0.35)';
  ctx.fillRect(4, -span + 6, 7, span * 2);
  ctx.fillStyle = '#26202c';
  ctx.fillRect(-3, -span, 7, span * 2);
  ctx.fillStyle = COLORS.ember;
  ctx.fillRect(-3, -span, 7, 3);
  ctx.fillRect(-3, span - 3, 7, 3);
  for (let i = 0; i < 5; i++) {
    const y = -12 + i * 6;
    ctx.fillStyle = lightsOn === 'red' ? '#ff3b30' : lightsOn === 'green' ? '#3dff7a' : '#3a2f35';
    ctx.beginPath();
    ctx.arc(0.5, y, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#4a4050';
    ctx.fillRect(-5, side * span - 3, 11, 6);
  }
  ctx.restore();
}

/** Glowing dashed gate across the road at the player's next checkpoint (or the line). */
function drawNextGate(ctx, track, s, time) {
  const p = pointAt(track, s);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.globalAlpha = 0.55 + 0.35 * Math.sin(time * 6);
  ctx.strokeStyle = COLORS.emberSoft;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(0, -track.halfWidth);
  ctx.lineTo(0, track.halfWidth);
  ctx.stroke();
  ctx.restore();
}

function drawNameTags(ctx, cam, cars, playerIndex) {
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const car of cars) {
    const sp = toScreen(cam, car.x, car.y);
    const y = sp.y - 15 * cam.zoom - 6;
    const label = car.index === playerIndex ? 'YOU' : car.driver.name;
    const w = ctx.measureText(label).width + 10;
    ctx.fillStyle = 'rgba(16,10,22,0.78)';
    ctx.fillRect(sp.x - w / 2, y - 8, w, 15);
    ctx.fillStyle = car.driver.color;
    ctx.fillRect(sp.x - w / 2, y + 6, w, 2);
    ctx.fillStyle = COLORS.text;
    ctx.fillText(label, sp.x, y);
  }
}

function drawFloatTexts(ctx, cam, fx) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 17px ${FONT}`;
  for (const t of fx.texts) {
    const sp = toScreen(cam, t.x, t.y);
    const a = 1 - t.life / t.max;
    ctx.globalAlpha = a;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,8,24,0.85)';
    ctx.strokeText(t.text, sp.x, sp.y - 26);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, sp.x, sp.y - 26);
  }
  ctx.globalAlpha = 1;
}

/** Streaks rushing past the screen edges once the car is fast. */
function drawSpeedStreaks(ctx, r, car, speedFrac) {
  if (speedFrac < 0.55) return;
  const a = Math.min(1, (speedFrac - 0.55) / 0.4);
  const ang = Math.atan2(car.vy, car.vx);
  const dx = -Math.cos(ang);
  const dy = -Math.sin(ang);
  const rng = r.streakRng;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const edge = rng();
    let x;
    let y;
    if (edge < 0.5) {
      x = rng() < 0.5 ? rng() * 220 : VIEW.width - rng() * 220;
      y = PLAY_TOP + rng() * PLAY_H;
    } else {
      x = rng() * VIEW.width;
      y = rng() < 0.5 ? PLAY_TOP + rng() * 150 : VIEW.height - rng() * 150;
    }
    const len = 30 + rng() * 70 * a;
    ctx.strokeStyle = `rgba(255,236,210,${0.1 + 0.18 * a * rng()})`;
    ctx.lineWidth = 1 + rng() * 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx * len, y + dy * len);
    ctx.stroke();
  }
  ctx.restore();
}

/** Warm sun from the top-left, violet dusk in the far corner, darkened edges. */
function drawDuskGrade(ctx) {
  ctx.save();
  const sun = ctx.createRadialGradient(140, PLAY_TOP + 40, 20, 140, PLAY_TOP + 40, 900);
  sun.addColorStop(0, 'rgba(255,150,60,0.28)');
  sun.addColorStop(0.5, 'rgba(255,110,60,0.08)');
  sun.addColorStop(1, 'rgba(90,40,120,0.22)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, PLAY_TOP, VIEW.width, PLAY_H);
  const vignette = ctx.createRadialGradient(VIEW.width / 2, PLAY_TOP + PLAY_H / 2, PLAY_H * 0.45, VIEW.width / 2, PLAY_TOP + PLAY_H / 2, VIEW.width * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(20,6,30,0.45)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, PLAY_TOP, VIEW.width, PLAY_H);
  ctx.restore();
}

/**
 * Draws the world for one frame. view = { cam, race, fx, time, showGate, lights, streaks, tags, shake }.
 */
export function drawWorld(r, view) {
  const { ctx, track } = r;
  const { cam, race, fx } = view;
  flushSkids(r, fx);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, PLAY_TOP, VIEW.width, PLAY_H);
  ctx.clip();
  const shake = { x: fx.shake ? Math.sin(view.time * 91) * fx.shake : 0, y: fx.shake ? Math.cos(view.time * 77) * fx.shake : 0 };
  applyCamera(ctx, cam, shake);
  ctx.drawImage(r.ground, 0, 0, WORLD.width, WORLD.height);
  ctx.drawImage(r.skids.canvas, 0, 0, WORLD.width, WORLD.height);
  if (view.showGate) drawNextGate(ctx, track, view.gateS, view.time);
  drawCars(ctx, race.cars);
  drawParticles(ctx, fx);
  drawGantry(ctx, track, view.lights);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawDuskGrade(ctx);
  if (view.streaks) drawSpeedStreaks(ctx, r, race.player, view.speedFrac);
  if (view.tags) drawNameTags(ctx, cam, race.cars, 0);
  drawFloatTexts(ctx, cam, fx);
  ctx.restore();
}

/** Whole-circuit map in the bottom-right corner with every car as a dot. */
export function drawMinimap(r, race) {
  const { ctx, track } = r;
  const w = 220;
  const h = Math.round((w * WORLD.height) / WORLD.width);
  const x0 = VIEW.width - w - 16;
  const y0 = VIEW.height - h - 16;
  const k = (w - 16) / WORLD.width;
  ctx.save();
  ctx.fillStyle = 'rgba(18,10,26,0.8)';
  ctx.strokeStyle = 'rgba(255,170,100,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.translate(x0 + 8, y0 + 6);
  ctx.scale(k, k);
  closedCentreline(ctx, track);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,240,225,0.25)';
  ctx.lineWidth = track.halfWidth * 2 + 10;
  ctx.stroke();
  ctx.strokeStyle = '#4a4252';
  ctx.lineWidth = track.halfWidth * 2;
  ctx.stroke();
  const line = pointAt(track, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(line.x - line.nx * 40, line.y - line.ny * 40);
  ctx.lineTo(line.x + line.nx * 40, line.y + line.ny * 40);
  ctx.stroke();
  ctx.fillStyle = COLORS.water;
  ctx.beginPath();
  ctx.ellipse(r.scenery.lake.x, r.scenery.lake.y, r.scenery.lake.rx, r.scenery.lake.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const car of [...race.cars].reverse()) {
    ctx.fillStyle = car.driver.color;
    ctx.strokeStyle = car.driver.ai ? '#111' : '#fff';
    ctx.lineWidth = car.driver.ai ? 6 : 10;
    ctx.beginPath();
    ctx.arc(car.x, car.y, car.driver.ai ? 22 : 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

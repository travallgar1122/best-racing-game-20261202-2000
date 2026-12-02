// fx.js — short-lived effects state: tyre smoke, nitro flames, sparks, dust, skid marks waiting
// to be painted, floating world text and centre-screen banners. Drawing lives in render.js / hud.js.

import { between } from './random.js';

export function createFx(rng) {
  return { rng, particles: [], skids: [], texts: [], banners: [], shake: 0 };
}

function add(fx, p) {
  if (fx.particles.length > 700) fx.particles.shift();
  fx.particles.push(p);
}

/** Grey tyre smoke rolling off a sliding car. */
export function emitSmoke(fx, x, y, vx, vy) {
  const r = fx.rng;
  add(fx, { kind: 'smoke', x: x + between(r, -3, 3), y: y + between(r, -3, 3), vx: vx * 0.15 + between(r, -12, 12), vy: vy * 0.15 + between(r, -12, 12), life: 0, max: between(r, 0.6, 1.1), size: between(r, 4, 7) });
}

/** Flame and blue core spitting from the exhaust while nitro burns. */
export function emitNitro(fx, x, y, angle) {
  const r = fx.rng;
  const back = angle + Math.PI + between(r, -0.25, 0.25);
  const speed = between(r, 80, 170);
  add(fx, { kind: r() < 0.35 ? 'nitroCore' : 'nitro', x, y, vx: Math.cos(back) * speed, vy: Math.sin(back) * speed, life: 0, max: between(r, 0.16, 0.32), size: between(r, 2.5, 5) });
}

/** Sparks from a wall hit or a door-to-door bump. */
export function emitSparks(fx, x, y, count) {
  const r = fx.rng;
  for (let i = 0; i < count; i++) {
    const a = between(r, 0, Math.PI * 2);
    const speed = between(r, 60, 220);
    add(fx, { kind: 'spark', x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 0, max: between(r, 0.2, 0.45), size: 1.5 });
  }
}

/** Grass clippings or sand thrown up off the road. */
export function emitDust(fx, x, y, vx, vy, sand) {
  const r = fx.rng;
  add(fx, { kind: sand ? 'sand' : 'grass', x, y, vx: -vx * 0.1 + between(r, -20, 20), vy: -vy * 0.1 + between(r, -20, 20), life: 0, max: between(r, 0.4, 0.8), size: between(r, 2, 4.5) });
}

/** A rubber streak between two points, painted onto the skid layer by the renderer. */
export function addSkid(fx, x1, y1, x2, y2, alpha) {
  fx.skids.push({ x1, y1, x2, y2, alpha });
}

/** Text that rises from a point in the world ("CHECKPOINT 2/5"). */
export function floatText(fx, text, x, y, color) {
  fx.texts.push({ text, x, y, color, life: 0, max: 1.4 });
}

/** A big centred message ("LAP 2", "BEST LAP!", "GO!"). */
export function banner(fx, text, color, sub = '') {
  fx.banners.push({ text, sub, color, life: 0, max: 1.6 });
  if (fx.banners.length > 2) fx.banners.shift();
}

export function updateFx(fx, dt) {
  for (const p of fx.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const damp = p.kind === 'smoke' ? 1.6 : p.kind === 'spark' ? 2.5 : 3;
    p.vx *= Math.exp(-damp * dt);
    p.vy *= Math.exp(-damp * dt);
    if (p.kind === 'smoke') p.size += dt * 9;
  }
  fx.particles = fx.particles.filter((p) => p.life < p.max);
  for (const t of fx.texts) {
    t.life += dt;
    t.y -= dt * 22;
  }
  fx.texts = fx.texts.filter((t) => t.life < t.max);
  for (const b of fx.banners) b.life += dt;
  fx.banners = fx.banners.filter((b) => b.life < b.max);
  fx.shake = Math.max(0, fx.shake - dt * 18);
}

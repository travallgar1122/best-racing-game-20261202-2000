// track.js — the circuit: centreline spline, kerbs, run-off, walls, checkpoints, scenery,
// and the queries the cars need (where am I along the lap, how far off the road, on what surface).

import { TRACK, WORLD } from './config.js';
import { between } from './random.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return { x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) };
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Circular box blur of a numeric array, `passes` times. */
function smoothLoop(values, radius, passes) {
  let src = Float32Array.from(values);
  const n = src.length;
  for (let p = 0; p < passes; p++) {
    const dst = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += src[(i + k + n) % n];
      dst[i] = sum / (radius * 2 + 1);
    }
    src = dst;
  }
  return src;
}

/** Builds the closed circuit from TRACK.controlPoints, resampled every TRACK.spacing units. */
export function buildTrack() {
  const control = TRACK.controlPoints.map(([x, y]) => ({ x, y }));
  const n = control.length;
  const dense = [];
  const controlDense = [];
  for (let i = 0; i < n; i++) {
    controlDense.push(dense.length);
    for (let k = 0; k < 32; k++) {
      dense.push(catmullRom(control[(i - 1 + n) % n], control[i], control[(i + 1) % n], control[(i + 2) % n], k / 32));
    }
  }
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y));
  const last = dense[dense.length - 1];
  const length = cum[cum.length - 1] + Math.hypot(dense[0].x - last.x, dense[0].y - last.y);

  const count = Math.round(length / TRACK.spacing);
  const step = length / count;
  const points = [];
  let j = 0;
  for (let k = 0; k < count; k++) {
    const s = k * step;
    while (j < dense.length - 1 && cum[j + 1] <= s) j++;
    const a = dense[j];
    const b = dense[(j + 1) % dense.length];
    const segEnd = j + 1 < dense.length ? cum[j + 1] : length;
    const t = segEnd > cum[j] ? (s - cum[j]) / (segEnd - cum[j]) : 0;
    points.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, s });
  }
  const angles = [];
  for (let i = 0; i < count; i++) {
    const prev = points[(i - 1 + count) % count];
    const next = points[(i + 1) % count];
    const len = Math.hypot(next.x - prev.x, next.y - prev.y) || 1;
    const p = points[i];
    p.tx = (next.x - prev.x) / len;
    p.ty = (next.y - prev.y) / len;
    p.nx = -p.ty; // right-hand side of travel (screen y points down)
    p.ny = p.tx;
    p.angle = Math.atan2(p.ty, p.tx);
    angles.push(p.angle);
  }
  const rawCurv = angles.map((a, i) => wrapAngle(angles[(i + 1) % count] - angles[(i - 1 + count) % count]) / (2 * step));
  const curvature = smoothLoop(rawCurv, 2, 2);
  // Racing line: lean to the inside of each corner, blurred so the car sets up before the apex.
  const apex = curvature.map((k) => Math.max(-1, Math.min(1, k * TRACK.lineGain)) * TRACK.halfWidth * 0.62);
  const racingLine = smoothLoop(apex, 6, 3);

  const controlS = controlDense.map((d) => cum[d]);
  const rangeOf = (z) => ({ from: controlS[z.from % n], to: controlS[z.to % n] });
  const track = {
    points,
    count,
    step,
    length,
    halfWidth: TRACK.halfWidth,
    curvature,
    racingLine,
    controlS,
    checkpoints: TRACK.checkpoints.map((f) => f * length),
    sand: TRACK.sand.map((z) => ({ ...rangeOf(z), side: z.side, width: z.width })),
    walls: TRACK.walls.map((z) => ({ ...rangeOf(z), side: z.side, dist: z.dist })),
    kerbs: findKerbs(curvature, step),
    corners: TRACK.corners.map((c) => ({ name: c.name, s: controlS[c.at % n] })),
  };
  return track;
}

/** Contiguous stretches tighter than TRACK.kerbCurvature, padded a little either side. */
function findKerbs(curvature, step) {
  const n = curvature.length;
  const tight = Array.from(curvature, (k) => Math.abs(k) > TRACK.kerbCurvature);
  const pad = 4;
  const marked = tight.map((_, i) => {
    for (let k = -pad; k <= pad; k++) if (tight[(i + k + n) % n]) return true;
    return false;
  });
  const runs = [];
  let start = marked.indexOf(false);
  if (start < 0) return [{ from: 0, to: n * step, side: 0 }];
  for (let c = 0, i = start; c < n; c++, i = (i + 1) % n) {
    if (marked[i] && !marked[(i - 1 + n) % n]) runs.push({ fromIndex: i });
    if (marked[i] && !marked[(i + 1) % n]) runs[runs.length - 1].toIndex = i;
  }
  return runs.map((r) => {
    let sum = 0;
    for (let i = r.fromIndex; i !== (r.toIndex + 1) % n; i = (i + 1) % n) sum += curvature[i];
    return { from: r.fromIndex * step, to: r.toIndex * step, side: Math.sign(sum) };
  });
}

/** Wraps a lap distance into [0, length). */
export function wrapS(track, s) {
  const L = track.length;
  return ((s % L) + L) % L;
}

/** Shortest signed distance from a to b along the loop. */
export function deltaS(track, a, b) {
  const L = track.length;
  let d = (b - a) % L;
  if (d > L / 2) d -= L;
  if (d < -L / 2) d += L;
  return d;
}

/** True when lap distance s lies inside [from, to], allowing ranges that wrap past the line. */
export function inSpan(track, s, from, to) {
  s = wrapS(track, s);
  return from <= to ? s >= from && s <= to : s >= from || s <= to;
}

/** Centreline position, direction and right-hand normal at lap distance s (interpolated). */
export function pointAt(track, s) {
  const f = wrapS(track, s) / track.step;
  const i = Math.floor(f) % track.count;
  const t = f - Math.floor(f);
  const a = track.points[i];
  const b = track.points[(i + 1) % track.count];
  let tx = a.tx + (b.tx - a.tx) * t;
  let ty = a.ty + (b.ty - a.ty) * t;
  const len = Math.hypot(tx, ty) || 1;
  tx /= len;
  ty /= len;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx, ty, nx: -ty, ny: tx, angle: Math.atan2(ty, tx) };
}

/** Value of a per-sample array at lap distance s. */
export function sampleAt(track, values, s) {
  const f = wrapS(track, s) / track.step;
  const i = Math.floor(f) % track.count;
  const t = f - Math.floor(f);
  return values[i] + (values[(i + 1) % track.count] - values[i]) * t;
}

/** Nearest centreline point to (x, y): lap distance s and signed offset (+ = right of travel). */
export function project(track, x, y) {
  const P = track.points;
  const n = track.count;
  let best = Infinity;
  let bi = 0;
  let bt = 0;
  for (let i = 0; i < n; i++) {
    const a = P[i];
    const b = P[i + 1 === n ? 0 : i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    let t = ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = a.x + dx * t - x;
    const ey = a.y + dy * t - y;
    const d = ex * ex + ey * ey;
    if (d < best) {
      best = d;
      bi = i;
      bt = t;
    }
  }
  const s = wrapS(track, (bi + bt) * track.step);
  const c = pointAt(track, s);
  return { s, offset: (x - c.x) * c.nx + (y - c.y) * c.ny, nx: c.nx, ny: c.ny, tx: c.tx, ty: c.ty };
}

/** What the tyres are on, given a projection. */
export function surfaceAt(track, proj) {
  const off = Math.abs(proj.offset);
  const side = Math.sign(proj.offset);
  if (off <= track.halfWidth) return 'asphalt';
  if (off <= track.halfWidth + TRACK.kerbWidth && track.kerbs.some((k) => inSpan(track, proj.s, k.from, k.to))) return 'kerb';
  for (const z of track.sand) {
    if (z.side === side && off <= track.halfWidth + z.width && inSpan(track, proj.s, z.from, z.to)) return 'sand';
  }
  return 'grass';
}

/** The tyre wall (if any) guarding the outside at this point. */
export function wallAt(track, proj) {
  for (const w of track.walls) {
    if (Math.sign(proj.offset) === w.side && inSpan(track, proj.s, w.from, w.to)) return w;
  }
  return null;
}

function insideLake(lake, x, y, pad) {
  const dx = (x - lake.x) / (lake.rx + pad);
  const dy = (y - lake.y) / (lake.ry + pad);
  return dx * dx + dy * dy < 1;
}

function insideRect(r, x, y, pad) {
  return x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad;
}

/** Lake, grandstands and seeded trees placed clear of the road, run-off and each other. */
export function buildScenery(track, rng) {
  const lake = { ...TRACK.lake };
  const stands = TRACK.stands.map((s) => ({ ...s }));
  const trees = [];
  for (let tries = 0; tries < 4000 && trees.length < TRACK.treeCount; tries++) {
    const x = between(rng, 14, WORLD.width - 14);
    const y = between(rng, 14, WORLD.height - 14);
    const r = between(rng, 7, 13);
    const proj = project(track, x, y);
    const sand = track.sand.some((z) => inSpan(track, proj.s, z.from - 30, z.to + 30));
    if (Math.abs(proj.offset) < track.halfWidth + (sand ? 66 : 30) + r) continue;
    if (insideLake(lake, x, y, 16 + r)) continue;
    if (stands.some((st) => insideRect(st, x, y, 10 + r))) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.y - y) < t.r + r + 2)) continue;
    trees.push({ x, y, r, hue: rng() });
  }
  return { lake, stands, trees };
}

export { insideLake, insideRect };

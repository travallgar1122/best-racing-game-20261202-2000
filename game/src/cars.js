// cars.js — car physics (throttle, brakes, steering, lateral grip, brake-drift, surfaces, nitro),
// collisions with walls, scenery and each other, and the AI drivers that follow the racing line.

import { NITRO, PHYSICS, WORLD } from './config.js';
import { insideLake, pointAt, project, sampleAt, surfaceAt, wallAt, wrapAngle } from './track.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** A car parked in grid slot `slot` facing the direction of travel. */
export function createCar(driver, index, track, slot) {
  const p = pointAt(track, slot.s);
  return {
    driver,
    index,
    x: p.x + p.nx * slot.lateral,
    y: p.y + p.ny * slot.lateral,
    angle: p.angle,
    vx: 0,
    vy: 0,
    fwd: 0,
    lat: 0,
    steer: 0,
    s: slot.s,
    offset: slot.lateral,
    surface: 'asphalt',
    nitro: 1,
    nitroOn: false,
    braking: false,
    drifting: false,
    skidding: false,
    lap: 0,
    nextCp: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    finished: false,
    finishTime: null,
    progress: slot.s,
    position: index + 1,
    laneBias: slot.lateral * 0.35,
    pace: 1,
    rubber: 1,
    profile: null,
  };
}

/** Top speed of this car on its current surface. */
export function topSpeed(car) {
  return PHYSICS.maxSpeed * car.driver.top * car.rubber * (car.drafting ? PHYSICS.draftBoost : 1);
}

/** Slipstream: a car tucked in close behind another, in the same lane, punches a smaller hole in the air. */
export function updateDrafting(cars, track) {
  for (const car of cars) {
    car.drafting = false;
    if (car.fwd < 120) continue;
    for (const other of cars) {
      if (other === car) continue;
      let ahead = other.s - car.s;
      if (ahead < -track.length / 2) ahead += track.length;
      if (ahead > 16 && ahead < 95 && Math.abs(other.offset - car.offset) < 14) car.drafting = true;
    }
  }
}

/**
 * Advances one car by dt under controls {throttle, brake, steer (-1..1), nitro}.
 * Returns what happened this step: { hit: impact speed or 0, surface }.
 */
export function stepCar(car, controls, track, scenery, dt) {
  const d = car.driver;
  const surf = PHYSICS.surfaces[car.surface];
  const ca = Math.cos(car.angle);
  const sa = Math.sin(car.angle);
  let fwd = car.vx * ca + car.vy * sa;
  let lat = -car.vx * sa + car.vy * ca;

  car.nitroOn = !!controls.nitro && car.nitro > 0 && fwd > 20;
  if (car.nitroOn) car.nitro = Math.max(0, car.nitro - NITRO.drain * dt);
  const limit = topSpeed(car) * surf.top * (car.nitroOn ? NITRO.topBoost : 1);
  car.drifting = !!controls.brake && controls.steer !== 0 && fwd > PHYSICS.maxSpeed * 0.5;
  car.braking = !!controls.brake && fwd > 5;

  if (controls.throttle) {
    const r = clamp(fwd / limit, 0, 1);
    fwd += (PHYSICS.accel * d.accel + (car.nitroOn ? NITRO.accelBoost : 0)) * (1 - r * r) * dt;
  }
  if (controls.brake) {
    if (fwd > 5) fwd -= PHYSICS.brake * (car.drifting ? 0.45 : 1) * dt;
    else fwd = Math.max(-PHYSICS.reverseMax, fwd - PHYSICS.reverseAccel * dt);
  }
  if (!controls.throttle && !controls.brake) fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), PHYSICS.coast * dt);
  fwd -= fwd * surf.drag * dt;
  if (fwd > limit) fwd -= (fwd - limit) * 2.2 * dt;

  // Grip pulls the velocity towards the nose; a drift lets it slide.
  const grip = PHYSICS.grip * d.grip * surf.grip * (car.drifting ? PHYSICS.driftGrip : 1);
  lat *= Math.exp(-grip * dt);
  car.vx = ca * fwd - sa * lat;
  car.vy = sa * fwd + ca * lat;
  car.fwd = fwd;
  car.lat = lat;

  // Steering turns the nose; the velocity only follows through grip on the next step.
  car.steer += (controls.steer - car.steer) * Math.min(1, dt * 14);
  const speed = Math.abs(fwd);
  const turn = PHYSICS.turnRate * Math.min(1, speed / PHYSICS.turnLowSpeed) * (1 - PHYSICS.turnLoss * Math.min(1, speed / PHYSICS.maxSpeed));
  car.angle = wrapAngle(car.angle + car.steer * turn * (car.drifting ? PHYSICS.driftTurn : 1) * dt * (fwd >= 0 ? 1 : -1));

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  const hit = collideWorld(car, track, scenery);
  const proj = project(track, car.x, car.y);
  car.s = proj.s;
  car.offset = proj.offset;
  car.surface = surfaceAt(track, proj);
  car.skidding = Math.abs(lat) > PHYSICS.skidThreshold || car.drifting;
  return { hit, surface: car.surface };
}

/** Bounces the velocity off a surface with outward normal (nx, ny); returns the impact speed. */
function bounce(car, nx, ny) {
  const vn = car.vx * nx + car.vy * ny;
  if (vn >= 0) return 0;
  car.vx -= (1 + PHYSICS.wallBounce) * vn * nx;
  car.vy -= (1 + PHYSICS.wallBounce) * vn * ny;
  car.vx *= 0.82;
  car.vy *= 0.82;
  return -vn;
}

/** Keeps a car inside the world, out of the lake, the stands, the trees and the tyre walls. */
function collideWorld(car, track, scenery) {
  const r = PHYSICS.radius;
  let hit = 0;
  if (car.x < r) { car.x = r; hit = Math.max(hit, bounce(car, 1, 0)); }
  if (car.x > WORLD.width - r) { car.x = WORLD.width - r; hit = Math.max(hit, bounce(car, -1, 0)); }
  if (car.y < r) { car.y = r; hit = Math.max(hit, bounce(car, 0, 1)); }
  if (car.y > WORLD.height - r) { car.y = WORLD.height - r; hit = Math.max(hit, bounce(car, 0, -1)); }

  const lake = scenery.lake;
  if (insideLake(lake, car.x, car.y, r * 0.6)) {
    const gx = (car.x - lake.x) / (lake.rx * lake.rx);
    const gy = (car.y - lake.y) / (lake.ry * lake.ry);
    const g = Math.hypot(gx, gy) || 1;
    for (let i = 0; i < 20 && insideLake(lake, car.x, car.y, r * 0.6); i++) {
      car.x += (gx / g) * 1.5;
      car.y += (gy / g) * 1.5;
    }
    hit = Math.max(hit, bounce(car, gx / g, gy / g));
  }

  for (const st of scenery.stands) {
    const cx = clamp(car.x, st.x, st.x + st.w);
    const cy = clamp(car.y, st.y, st.y + st.h);
    const dx = car.x - cx;
    const dy = car.y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < r && dist > 0) {
      car.x = cx + (dx / dist) * r;
      car.y = cy + (dy / dist) * r;
      hit = Math.max(hit, bounce(car, dx / dist, dy / dist));
    }
  }

  for (const t of scenery.trees) {
    const dx = car.x - t.x;
    const dy = car.y - t.y;
    const min = r + t.r * 0.55;
    const dist = Math.hypot(dx, dy);
    if (dist < min && dist > 0) {
      car.x = t.x + (dx / dist) * min;
      car.y = t.y + (dy / dist) * min;
      hit = Math.max(hit, bounce(car, dx / dist, dy / dist));
    }
  }

  const proj = project(track, car.x, car.y);
  const wall = wallAt(track, proj);
  if (wall) {
    const limit = track.halfWidth + wall.dist - r;
    if (Math.abs(proj.offset) > limit) {
      const push = Math.abs(proj.offset) - limit;
      const inward = -Math.sign(proj.offset);
      car.x += proj.nx * inward * push;
      car.y += proj.ny * inward * push;
      hit = Math.max(hit, bounce(car, proj.nx * inward, proj.ny * inward));
    }
  }
  return hit;
}

/** Cars that overlap push each other apart gently and trade a little momentum. Returns contacts. */
export function collideCars(cars) {
  const contacts = [];
  const min = PHYSICS.radius * 2;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const overlap = (min - d) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rv < 0) {
        const impulse = -rv * 0.6;
        a.vx -= nx * impulse * 0.5;
        a.vy -= ny * impulse * 0.5;
        b.vx += nx * impulse * 0.5;
        b.vy += ny * impulse * 0.5;
        contacts.push({ a, b, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, speed: -rv });
      }
    }
  }
  return contacts;
}

/**
 * The fastest speed this driver can hold at each sample: the turn-rate limit of each corner, then a
 * backwards braking pass so the AI starts slowing before the corner, not in it.
 */
export function buildSpeedProfile(track, driver) {
  const n = track.count;
  const top = PHYSICS.maxSpeed * driver.top;
  const T = PHYSICS.turnRate * (0.6 + 0.22 * driver.grip); // grippy cars carry more speed through corners
  const loss = (T * PHYSICS.turnLoss) / PHYSICS.maxSpeed;
  const v = Array.from(track.curvature, (k) => Math.min(top, T / (Math.abs(k) + loss)));
  const decel = PHYSICS.brake * 0.62;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = n - 1; i >= 0; i--) {
      const next = v[(i + 1) % n];
      v[i] = Math.min(v[i], Math.sqrt(next * next + 2 * decel * track.step));
    }
  }
  return v;
}

/** AI controls: aim at a point on the racing line ahead and hold the speed profile. */
export function aiControls(car, track, ctx) {
  const speed = Math.max(0, car.fwd);
  const look = 30 + speed * 0.3;
  const aim = pointAt(track, car.s + look);
  let line = sampleAt(track, track.racingLine, car.s + look) * 0.9 + car.laneBias;
  // Traffic: a car just ahead in our lane means pick a side and go round it, easing off meanwhile.
  let blocked = 1;
  for (const other of ctx.cars ?? []) {
    if (other === car) continue;
    let ahead = other.s - car.s;
    if (ahead < -track.length / 2) ahead += track.length;
    if (ahead <= 0 || ahead > 70) continue;
    const side = other.offset - line;
    if (Math.abs(side) > 22) continue;
    const pass = other.offset > 0 ? -1 : 1;
    line = clamp(other.offset + pass * 26, -track.halfWidth + 8, track.halfWidth - 8);
    if (ahead < 30) blocked = Math.min(blocked, 0.975);
  }
  const tx = aim.x + aim.nx * line;
  const ty = aim.y + aim.ny * line;
  const diff = wrapAngle(Math.atan2(ty - car.y, tx - car.x) - car.angle);
  const steer = clamp(diff * 3.4, -1, 1);
  const straight = sampleAt(track, car.profile, car.s + 160) >= PHYSICS.maxSpeed * car.driver.top * 0.98;
  const nitro = ctx.allowNitro && straight && car.nitro > 0.25 && car.fwd > 150 && ctx.roll < 0.6;
  let target = sampleAt(track, car.profile, car.s + speed * 0.12) * car.driver.skill * car.pace * car.rubber * blocked;
  if (nitro) target *= NITRO.topBoost;
  if (car.drafting && straight) target *= PHYSICS.draftBoost;
  const throttle = car.fwd < target - 3;
  const brake = car.fwd > target + 14;
  return { throttle, brake, steer, nitro };
}

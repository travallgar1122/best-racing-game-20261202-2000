// race.js — the race itself: grid, countdown, ordered checkpoints, valid laps, positions by total
// progress, light rubber-banding for the AI, lap and race times, and the final classification.

import { DRIVERS, GRID_ORDER, RACE, TRACK } from './config.js';
import { aiControls, buildSpeedProfile, collideCars, createCar, stepCar, updateDrafting } from './cars.js';
import { deltaS } from './track.js';
import { between } from './random.js';

/** A fresh race on the grid: four cars, lights not yet out. */
export function createRace(track, rng) {
  const cars = DRIVERS.map((driver, i) => {
    const car = createCar(driver, i, track, TRACK.grid[GRID_ORDER[i]]);
    if (driver.ai) {
      car.profile = buildSpeedProfile(track, driver);
      car.pace = between(rng, 0.97, 1.01);
    }
    return car;
  });
  const race = { cars, player: cars[0], time: 0, countdown: RACE.countdown, started: false, over: false, finishOrder: [], rng };
  rankCars(race, track);
  return race;
}

/** Lap progress used for positions: laps done plus distance, capped at the next checkpoint so a cut gains nothing. */
function progressOf(car, track) {
  const L = track.length;
  if (car.finished) return RACE.laps * L + 1e6 - car.finishTime;
  let local = car.s;
  if (car.nextCp === 0 && local > L / 2) local -= L; // still behind the line
  const cap = car.nextCp < track.checkpoints.length ? track.checkpoints[car.nextCp] + 120 : L + 120;
  return car.lap * L + Math.min(local, cap);
}

/** Sorts the field by progress and writes each car's 1-based position. */
export function rankCars(race, track) {
  for (const car of race.cars) car.progress = progressOf(car, track);
  const order = [...race.cars].sort((a, b) => b.progress - a.progress);
  order.forEach((car, i) => (car.position = i + 1));
  return order;
}

/**
 * Checks a car's move from prevS to car.s for checkpoints and the line. Pushes events:
 * {type:'checkpoint'|'lap'|'finish'|'missed', car, ...}.
 */
function trackLap(race, car, prevS, track, events) {
  const move = deltaS(track, prevS, car.s);
  if (move <= 0 || move > 60) return; // standing, reversing, or a projection jump across the infield
  const crossed = (mark) => {
    const ahead = deltaS(track, prevS, mark);
    return ahead > 0 && ahead <= move;
  };
  const cps = track.checkpoints;
  if (car.nextCp < cps.length && crossed(cps[car.nextCp])) {
    car.nextCp++;
    events.push({ type: 'checkpoint', car, index: car.nextCp, of: cps.length });
  }
  if (!crossed(0)) return;
  car.nitro = 1; // the line refills the nitro tank
  if (car.nextCp < cps.length) {
    events.push({ type: 'missed', car });
    return;
  }
  const lapTime = race.time - car.lapStart;
  car.lapTimes.push(lapTime);
  const best = car.bestLap === null || lapTime < car.bestLap;
  if (best) car.bestLap = lapTime;
  car.lap++;
  car.nextCp = 0;
  car.lapStart = race.time;
  if (car.lap >= RACE.laps) {
    car.finished = true;
    car.finishTime = race.time;
    race.finishOrder.push(car);
    events.push({ type: 'finish', car, lapTime, place: race.finishOrder.length });
  } else {
    events.push({ type: 'lap', car, lapTime, best });
  }
}

/** Rubber band: an AI far ahead eases off a touch, one far behind pushes a touch harder. */
function rubberFor(car, player) {
  const gap = car.progress - player.progress;
  if (gap > 0) return 1 - Math.min(0.08, gap / 3200);
  return 1 + Math.min(0.045, -gap / 3200);
}

/**
 * One fixed physics step of a running race. `playerControls` drives car 0; the AI drive the rest.
 * Returns the step's events (checkpoints, laps, finishes, wall hits, car contacts, skids).
 */
export function stepRace(race, track, scenery, playerControls, dt) {
  const events = [];
  if (!race.started) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.started = true;
      race.time = 0;
      events.push({ type: 'go' });
    }
    return events;
  }
  race.time += dt;
  updateDrafting(race.cars, track);
  for (const car of race.cars) {
    const prevS = car.s;
    let controls;
    if (car.driver.ai) {
      car.rubber = car.finished ? 0.8 : rubberFor(car, race.player);
      controls = aiControls(car, track, { cars: race.cars, allowNitro: !car.finished && (car.lap > 0 || race.time > 6), roll: race.rng() });
    } else if (car.finished) controls = { throttle: false, brake: car.fwd > 60, steer: 0, nitro: false };
    else controls = playerControls;
    const result = stepCar(car, controls, track, scenery, dt);
    if (result.hit > 25) events.push({ type: 'hit', car, speed: result.hit });
    if (!car.finished) trackLap(race, car, prevS, track, events);
  }
  for (const c of collideCars(race.cars)) if (c.speed > 12) events.push({ type: 'contact', ...c });
  for (const e of events) {
    if (e.type === 'lap' && e.car.driver.ai) e.car.pace = between(race.rng, 0.96, 1.01);
  }
  rankCars(race, track);
  return events;
}

/** Final classification: finishers by time, the rest by progress with an estimated time. */
export function classify(race, track) {
  const L = track.length;
  const ordered = rankCars(race, track);
  return ordered.map((car, i) => {
    let time = car.finishTime;
    let estimated = false;
    if (!car.finished) {
      const remaining = RACE.laps * L - (car.lap * L + Math.max(0, car.s));
      time = race.time + Math.max(0, remaining) / 190;
      estimated = true;
    }
    return { place: i + 1, car, name: car.driver.full, time, bestLap: car.bestLap, estimated, isPlayer: !car.driver.ai };
  });
}

export function ordinal(n) {
  return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
}

export function formatTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

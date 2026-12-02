// shots.js — frozen frames for the screenshots, chosen by ?shot=start|play|end. Each stages a
// state, draws it exactly once, never starts the loop, and sets window.__shotReady.

import { NITRO, RACE } from './config.js';
import { aiControls, buildSpeedProfile } from './cars.js';
import { pointAt } from './track.js';
import { rankCars } from './race.js';
import { addSkid, floatText, updateFx } from './fx.js';

const SHOTS = ['start', 'play', 'end'];

export function shotFromQuery(params) {
  const s = params.get('shot');
  return SHOTS.includes(s) ? s : null;
}

/** Old rubber through the corners, so mid-race looks raced on. */
function layRubber(fx, track) {
  for (const corner of track.kerbs) {
    let span = corner.to - corner.from;
    if (span < 0) span += track.length;
    for (let lane = 0; lane < 4; lane++) {
      let prev = null;
      for (let d = 0; d < span; d += 5) {
        const s = corner.from + d;
        const p = pointAt(track, s);
        const off = track.racingLine[Math.floor(s / track.step) % track.count] + (lane - 1.5) * 5 + Math.sin(d * 0.05 + lane) * 3;
        const pt = { x: p.x + p.nx * off, y: p.y + p.ny * off };
        if (prev) addSkid(fx, prev.x, prev.y, pt.x, pt.y, 0.12);
        prev = pt;
      }
    }
  }
}

/** Mid-race, lap 2 of 3, on the back straight with nitro lit, 2nd and closing on VEX. */
function stagePlay(h) {
  const { game, track } = h;
  h.newRace();
  const race = game.race;
  game.state = 'racing';
  race.started = true;
  race.countdown = 0;
  race.time = 27.84;
  game.time = 2.3;
  const L = track.length;
  const base = track.controlS[9] + 40;
  // [driver index, distance from the player, lateral offset, speed (units/s), last lap time]
  const layout = [
    [0, 0, 7, 250, 18.62],
    [1, 58, -11, 247, 18.41],
    [2, -74, 16, 241, 18.77],
    [3, -132, -9, 236, 18.95],
  ];
  layRubber(game.fx, track);
  const frames = 22;
  for (let f = frames; f >= 0; f--) {
    for (const [i, gap, lateral, speed, lapTime] of layout) {
      const car = race.cars[i];
      const s = base + gap - (speed * f) / 60;
      const p = pointAt(track, s);
      car.x = p.x + p.nx * lateral;
      car.y = p.y + p.ny * lateral;
      car.angle = p.angle;
      car.vx = p.tx * speed;
      car.vy = p.ty * speed;
      car.fwd = speed;
      car.lat = 0;
      car.s = ((s % L) + L) % L;
      car.offset = lateral;
      car.lap = 1;
      car.nextCp = track.checkpoints.filter((c) => c < car.s).length;
      car.lapTimes = [lapTime];
      car.bestLap = lapTime;
      car.lapStart = race.time - (car.s / L) * 18.6;
      car.nitro = i === 0 ? 0.55 : 0.8;
      car.nitroOn = i === 0;
      car.steer = i === 0 ? -0.15 : 0;
    }
    h.carEffects(1 / 60);
    updateFx(game.fx, 1 / 60);
  }
  rankCars(race, track);
  const player = race.player;
  player.fwd = 250;
  floatText(game.fx, `CHECKPOINT ${player.nextCp}/${track.checkpoints.length}`, player.x + 10, player.y + 44, '#ffd36b');
  game.fx.texts[game.fx.texts.length - 1].life = 0.35;
  h.renderFrame(0);
  return { position: player.position, kmh: Math.round(player.fwd * RACE.kmhPerUnit), nitro: NITRO.topBoost };
}

/** A whole race driven by an autopilot in the player's seat, then the results card. */
function stageEnd(h) {
  const { game, track } = h;
  h.newRace();
  const race = game.race;
  const player = race.player;
  game.state = 'racing';
  const autopilot = { ...player.driver, skill: 0.97 };
  player.profile = buildSpeedProfile(track, autopilot);
  for (let i = 0; i < 300 / RACE.step; i++) {
    const controls = aiControls({ ...player, driver: autopilot }, track, { cars: race.cars, allowNitro: true, roll: 0 });
    h.simulate(RACE.step, controls);
    game.time += RACE.step;
    if (i % 4 === 0) {
      h.carEffects(RACE.step * 4);
      updateFx(game.fx, RACE.step * 4);
    }
    if (game.state === 'finished' && game.time - game.finishedAt > RACE.resultsDelay) break;
  }
  h.finishResults();
  game.time = Math.PI / 8; // the "race again" prompt at full brightness
  h.renderFrame(0);
  return { place: game.results.find((r) => r.isPlayer).place };
}

function stageStart(h) {
  h.newRace();
  h.game.state = 'title';
  h.game.time = Math.PI / 8;
  h.renderFrame(0);
  return {};
}

/** Draws the requested still once and flags it ready for the screenshot tool. */
export function stageShot(mode, hooks) {
  const info = mode === 'play' ? stagePlay(hooks) : mode === 'end' ? stageEnd(hooks) : stageStart(hooks);
  window.__shotInfo = { mode, ...info };
  window.__shotReady = true;
}

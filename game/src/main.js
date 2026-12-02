// main.js — boots EMBER CIRCUIT GP: builds the circuit, runs the fixed-step game loop and the
// state machine (title -> racing -> paused / finished), turns race events into effects and
// sounds, keeps the local records, and hands over to shots.js when the URL asks for a still.

import { PHYSICS, RACE, VIEW } from './config.js';
import { mulberry32 } from './random.js';
import { buildScenery, buildTrack, pointAt } from './track.js';
import { classify, createRace, ordinal, stepRace, formatTime } from './race.js';
import { addSkid, banner, createFx, emitDust, emitNitro, emitSmoke, emitSparks, floatText, updateFx } from './fx.js';
import { chaseCamera, clearSkids, createRenderer, drawMinimap, drawWorld, overviewCamera } from './render.js';
import { drawBanners, drawPauseCard, drawResultsCard, drawSpeedDial, drawStartLights, drawTitleCard, drawTopBar, drawWarning, hitButton, hudButtons } from './hud.js';
import { createInput, readControls, takeInput } from './input.js';
import { createAudio, playSound, setMuted, silenceEngine, unlockAudio, updateEngine } from './audio.js';
import { shotFromQuery, stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = shotFromQuery(params);
const seed = Number(params.get('seed')) || 1;

const track = buildTrack();
const scenery = buildScenery(track, mulberry32(7));
const renderer = createRenderer(canvas, track, scenery);
const audio = createAudio();

const game = {
  state: 'title',
  race: null,
  fx: null,
  cam: overviewCamera(),
  time: 0,
  raceCount: 0,
  finishedAt: 0,
  results: null,
  summary: null,
  records: shot ? null : loadRecords(),
  hover: null,
  warning: '',
  warningUntil: 0,
  wrongWay: 0,
  lights: 0,
};

function loadRecords() {
  try {
    return JSON.parse(localStorage.getItem(RACE.storageKey) || 'null') || { bestTotal: null, bestLap: null };
  } catch {
    return { bestTotal: null, bestLap: null };
  }
}

function saveRecords(records) {
  try {
    localStorage.setItem(RACE.storageKey, JSON.stringify(records));
  } catch {
    // Private browsing: records just do not persist.
  }
}

function announce(message) {
  if (status) status.textContent = message;
}

/** Puts four cars back on the grid with a fresh seed for the AI's pace. */
function newRace() {
  game.raceCount++;
  game.race = createRace(track, mulberry32(seed * 7919 + game.raceCount));
  game.fx = createFx(mulberry32(seed + 1000 * game.raceCount));
  game.results = null;
  game.summary = null;
  game.cam = null;
  game.wrongWay = 0;
  game.warning = '';
  game.lights = 0;
  for (const car of game.race.cars) car.rear = null;
  clearSkids(renderer);
}

function startRace() {
  newRace();
  game.state = 'racing';
  announce('Lights are on. Get ready.');
}

function warn(message, seconds) {
  game.warning = message;
  game.warningUntil = game.time + seconds;
}

/** Turns one physics step's race events into banners, floating text, sparks and sounds. */
function handleEvents(events) {
  const { race, fx } = game;
  const player = race.player;
  for (const e of events) {
    const mine = e.car === player;
    switch (e.type) {
      case 'go':
        banner(fx, 'GO!', '#3dff7a');
        playSound(audio, 'go');
        announce('Go!');
        break;
      case 'checkpoint':
        if (mine) {
          floatText(fx, `CHECKPOINT ${e.index}/${e.of}`, player.x, player.y, '#ffd36b');
          playSound(audio, 'checkpoint');
        }
        break;
      case 'missed':
        if (mine) {
          warn('MISSED A CHECKPOINT — LAP NOT COUNTED', 3);
          playSound(audio, 'missed');
        }
        break;
      case 'lap':
        if (mine) {
          const final = player.lap === RACE.laps - 1;
          banner(fx, final ? 'FINAL LAP' : `LAP ${player.lap + 1}/${RACE.laps}`, final ? '#ff5a3c' : '#ffd36b', `${formatTime(e.lapTime)}${e.best ? '  ·  BEST LAP' : ''}`);
          playSound(audio, 'lap');
          announce(`Lap ${player.lap + 1} of ${RACE.laps}`);
        }
        break;
      case 'finish':
        if (mine) {
          banner(fx, 'FINISH!', '#ffd36b', `${ordinal(e.place)} place · ${formatTime(e.car.finishTime)}`);
          playSound(audio, 'fanfare');
          game.state = 'finished';
          game.finishedAt = game.time;
          announce(`Finished ${ordinal(e.place)}`);
        } else floatText(fx, `${e.car.driver.name} FINISHED`, e.car.x, e.car.y, e.car.driver.color);
        break;
      case 'hit':
        emitSparks(fx, e.car.x, e.car.y, 10);
        if (mine) {
          fx.shake = Math.min(6, e.speed / 20);
          playSound(audio, 'thud');
        }
        break;
      case 'contact':
        emitSparks(fx, e.x, e.y, 5);
        if (e.a === player || e.b === player) {
          fx.shake = Math.max(fx.shake, 2);
          playSound(audio, 'bump');
        }
        break;
      default:
        break;
    }
  }
}

/** One fixed physics step. `controls` defaults to the keyboard. */
function simulate(dt, controls) {
  const race = game.race;
  const before = race.countdown;
  const events = stepRace(race, track, scenery, controls ?? readControls(input), dt);
  if (!race.started) {
    const lit = Math.min(5, Math.floor(((RACE.countdown - race.countdown) / (RACE.countdown - 0.4)) * 5) + 1);
    if (lit !== game.lights && before > 0) {
      game.lights = lit;
      playSound(audio, 'beep');
    }
  }
  handleEvents(events);
}

/** Per-frame effects that depend on how each car is moving: smoke, skids, dust, nitro flame. */
function carEffects(dt) {
  const { race, fx } = game;
  for (const car of race.cars) {
    const ca = Math.cos(car.angle);
    const sa = Math.sin(car.angle);
    const rearX = car.x - ca * 9;
    const rearY = car.y - sa * 9;
    const wheels = [-1, 1].map((side) => ({ x: rearX - sa * 6 * side, y: rearY + ca * 6 * side }));
    if (car.skidding && car.rear) {
      wheels.forEach((w, i) => addSkid(fx, car.rear[i].x, car.rear[i].y, w.x, w.y, Math.min(0.45, 0.12 + Math.abs(car.lat) / 220)));
      if (fx.rng() < dt * 40) emitSmoke(fx, rearX, rearY, car.vx, car.vy);
    }
    car.rear = wheels;
    const speed = Math.hypot(car.vx, car.vy);
    if ((car.surface === 'grass' || car.surface === 'sand') && speed > 40 && fx.rng() < dt * 50) emitDust(fx, rearX, rearY, car.vx, car.vy, car.surface === 'sand');
    if (car.nitroOn) for (let i = 0; i < 3; i++) emitNitro(fx, car.x - ca * 15, car.y - sa * 15, car.angle);
  }
}

function playerHud() {
  const { race } = game;
  const p = race.player;
  return {
    lap: Math.min(RACE.laps, p.lap + 1),
    laps: RACE.laps,
    kmh: Math.abs(p.fwd) * RACE.kmhPerUnit,
    nitroOn: p.nitroOn,
    time: race.started ? (p.finished ? p.finishTime : race.time) : 0,
    position: p.position,
    field: race.cars.length,
    bestLap: p.bestLap,
    nitro: p.nitro,
    state: game.state,
    muted: audio.muted,
    hover: game.hover,
  };
}

/** Draws one complete frame from the current game state. */
function renderFrame(dt = 0) {
  const { race, fx } = game;
  const ctx = renderer.ctx;
  const player = race.player;
  const speedFrac = Math.max(0, Math.min(1.3, player.fwd / PHYSICS.maxSpeed));
  const overview = game.state === 'title' || (game.state === 'finished' && game.results);
  game.cam = overview ? overviewCamera() : chaseCamera(game.cam && game.cam.zoom !== 1 ? game.cam : null, player, speedFrac, dt);
  const racing = game.state === 'racing' || game.state === 'paused';
  const gateS = player.nextCp < track.checkpoints.length ? track.checkpoints[player.nextCp] : 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#140c1a';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawWorld(renderer, {
    cam: game.cam,
    race,
    fx,
    time: game.time,
    showGate: racing && race.started,
    gateS,
    lights: !race.started && game.state !== 'title' ? 'red' : race.started && race.time < 1.2 ? 'green' : 'off',
    streaks: racing && race.started,
    speedFrac,
    tags: !overview || game.state === 'title',
  });
  if (!overview) {
    drawMinimap(renderer, race);
    drawSpeedDial(ctx, Math.abs(player.fwd) * RACE.kmhPerUnit, player.nitro, player.nitroOn, player.drafting);
  }
  if (racing && (!race.started || race.time < 1)) drawStartLights(ctx, race.started ? 0 : race.countdown, RACE.countdown);
  drawBanners(ctx, fx.banners);
  if (racing) drawWarning(ctx, game.warningUntil > game.time ? game.warning : game.wrongWay > 1 ? 'WRONG WAY — TURN AROUND' : '');
  drawTopBar(ctx, playerHud());
  if (game.state === 'title') drawTitleCard(ctx, game.time, game.records);
  if (game.state === 'paused') drawPauseCard(ctx);
  if (game.state === 'finished' && game.results) drawResultsCard(ctx, game.results, game.summary, game.time);
}

/** Builds the results card data and updates the saved records. */
function finishResults() {
  const race = game.race;
  const player = race.player;
  game.results = classify(race, track);
  game.fx.texts.length = 0; // world labels would float over the overview
  const records = game.records ?? { bestTotal: null, bestLap: null };
  const newRecord = records.bestTotal === null || player.finishTime < records.bestTotal;
  const newBestLap = player.bestLap !== null && (records.bestLap === null || player.bestLap < records.bestLap);
  if (newRecord) records.bestTotal = player.finishTime;
  if (newBestLap) records.bestLap = player.bestLap;
  if (game.records) saveRecords(records);
  game.summary = { total: player.finishTime, bestLap: player.bestLap, recordTotal: records.bestTotal, newRecord, newBestLap };
}

function doAction(action) {
  unlockAudio(audio);
  if (action === 'mute') {
    setMuted(audio, !audio.muted);
    return;
  }
  playSound(audio, 'click');
  if (action === 'start' && game.state === 'title') startRace();
  else if (action === 'start' && game.state === 'finished' && game.results) startRace();
  else if (action === 'pause' && game.state === 'racing') {
    game.state = 'paused';
    silenceEngine(audio);
  } else if (action === 'pause' && game.state === 'paused') game.state = 'racing';
  else if (action === 'restart') startRace();
}

let input = null;
let last = 0;
let acc = 0;

function frame(now) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  game.time += dt;
  const { actions, clicks } = takeInput(input);
  for (const a of actions) doAction(a);
  const buttons = hudButtons(game.state, audio.muted);
  for (const c of clicks) {
    const b = hitButton(buttons, c);
    if (b) doAction(b.id);
    else if (game.state === 'title') doAction('start');
    else if (game.state === 'finished' && game.results) doAction('restart');
  }
  game.hover = hitButton(buttons, input.pointer);
  canvas.style.cursor = game.hover ? 'pointer' : 'default';

  const race = game.race;
  if (game.state === 'racing' || game.state === 'finished') {
    acc += dt;
    while (acc >= RACE.step) {
      simulate(RACE.step);
      acc -= RACE.step;
    }
    carEffects(dt);
    const p = race.player;
    const along = pointAt(track, p.s);
    game.wrongWay = race.started && p.vx * along.tx + p.vy * along.ty < -30 ? game.wrongWay + dt : 0;
    if (p.nitroOn && !game.nitroWas) playSound(audio, 'nitro');
    game.nitroWas = p.nitroOn;
    if (game.state === 'finished' && !game.results && game.time - game.finishedAt > RACE.resultsDelay) finishResults();
    if (game.state === 'racing') updateEngine(audio, Math.min(1.3, Math.abs(p.fwd) / PHYSICS.maxSpeed), readControls(input).throttle, Math.abs(p.lat), p.nitroOn);
    else silenceEngine(audio);
  } else acc = 0;
  if (game.state !== 'paused') updateFx(game.fx, dt);
  renderFrame(dt);
  requestAnimationFrame(frame);
}

newRace();

// A debug handle the smoke test reads; it changes nothing.
window.__ember = {
  get state() { return game.state; },
  get lap() { return game.race.player.lap + 1; },
  get speed() { return Math.round(Math.abs(game.race.player.fwd) * RACE.kmhPerUnit); },
  get position() { return game.race.player.position; },
  get checkpoint() { return game.race.player.nextCp; },
  get progress() { return Math.round(game.race.player.progress); },
  get time() { return game.race.time; },
};

if (shot) {
  stageShot(shot, { game, track, renderer, newRace, simulate, carEffects, finishResults, renderFrame });
} else {
  input = createInput(canvas, () => unlockAudio(audio));
  announce('Ember Circuit GP. Press Enter or click Start to race.');
  requestAnimationFrame(frame);
}

// tools/race-sim.mjs — runs a whole race headless in Node (no canvas) with an autopilot in the
// player's seat, to tune the AI and check that laps, checkpoints and finishes work.
// Usage: node tools/race-sim.mjs [seed]

import { buildTrack, buildScenery } from '../game/src/track.js';
import { createRace, stepRace, classify, formatTime } from '../game/src/race.js';
import { aiControls, buildSpeedProfile } from '../game/src/cars.js';
import { mulberry32 } from '../game/src/random.js';
import { RACE } from '../game/src/config.js';

const seed = Number(process.argv[2] ?? 1);
const track = buildTrack();
const scenery = buildScenery(track, mulberry32(7));
const race = createRace(track, mulberry32(seed));
const player = race.player;
player.profile = buildSpeedProfile(track, { ...player.driver, skill: 0.97 });
const autopilot = { ...player.driver, skill: Number(process.argv[3] ?? 0.97) };

console.log(`track length ${track.length.toFixed(0)}, samples ${track.count}, kerbs ${track.kerbs.length}, trees ${scenery.trees.length}`);
const offTrack = new Map(race.cars.map((c) => [c.driver.name, 0]));
const hits = new Map(race.cars.map((c) => [c.driver.name, 0]));
const counts = {};
let t = 0;
while (t < 240 && !race.cars.every((c) => c.finished)) {
  const pc = aiControls({ ...player, driver: autopilot }, track, { cars: race.cars, allowNitro: true, roll: 0 });
  const events = stepRace(race, track, scenery, pc, RACE.step);
  for (const e of events) {
    counts[e.type] = (counts[e.type] ?? 0) + 1;
    if (e.type === 'lap' || e.type === 'finish') console.log(`${race.time.toFixed(2).padStart(7)}s ${e.car.driver.name.padEnd(5)} ${e.type} ${formatTime(e.lapTime)}`);
    if (e.type === 'missed') console.log(`${race.time.toFixed(2)}s ${e.car.driver.name} MISSED a checkpoint`);
    if (e.type === 'hit') hits.set(e.car.driver.name, hits.get(e.car.driver.name) + 1);
  }
  for (const c of race.cars) if (c.surface !== 'asphalt' && c.surface !== 'kerb') offTrack.set(c.driver.name, offTrack.get(c.driver.name) + RACE.step);
  t += RACE.step;
}
console.log('events', counts);
for (const r of classify(race, track)) {
  console.log(`${r.place}. ${r.name.padEnd(9)} ${formatTime(r.time)}${r.estimated ? ' (est)' : ''} best ${formatTime(r.bestLap)} off-track ${offTrack.get(r.car.driver.name).toFixed(1)}s hits ${hits.get(r.car.driver.name)}`);
}

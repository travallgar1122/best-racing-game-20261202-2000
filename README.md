# EMBER CIRCUIT GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/travallgar1122/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/travallgar1122/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An original top-down racing game for the make.fun bounty
[best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000).

You race three laps of the Ember Circuit at sundown against three rivals: VEX (fast on the
straights, nervous in corners), NOVA (all grip) and KIP (best launch). The circuit has a sweeping
Turn 1, the Ember Hairpin, the Cinder S and the Lakeside bend. Kerbs, sand run-off and tyre walls
punish a late brake. A lap only counts once you pass all five checkpoints in order. Tuck in behind
a rival to slipstream, brake-drift through the hairpin, and save your nitro for the straights. The
tank refills every time you cross the line.

Everything is drawn with the 2D canvas and every sound is synthesised with WebAudio. It uses no
libraries, fonts, images or network requests.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W | throttle |
| ↓ / S | brake, reverse |
| ← → / A D | steer |
| ↓ + steer at speed | brake-drift |
| Space | nitro |
| P / Esc | pause |
| M | mute |
| R | restart |
| Enter / click | start, race again |

The START, PAUSE, RESTART and SOUND buttons in the top bar also work with the mouse.

## Run it locally

Requires Node.js 22.18 or later.

```sh
node serve.ts            # then open http://localhost:8080
```

Build the hand-in (copies `game/` and `screenshots/`, writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Tools:

- `node tools/race-sim.mjs [seed] [skill]` runs a full race headless to check AI balance, laps and checkpoints.
- `node tools/screenshots.mjs` takes `screenshots/` from the real game in Chromium (`?shot=start|play|end`) and smoke-tests live play.

## Layout

- `game/index.html` is the page; `game/src/` holds one ES module per job: `config`, `random`, `track`, `cars`, `race`, `fx`, `audio`, `input`, `render`, `hud`, `shots`, `main`.
- `main.ts` builds the hand-in, `serve.ts` is the local static server, and `vendor/makefun-game.ts` is the make.fun library (unchanged).

## License

MIT, see [LICENSE](LICENSE).

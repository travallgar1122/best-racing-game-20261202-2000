// config.js — every tunable number, colour and name of EMBER CIRCUIT GP in one place.

export const VIEW = { width: 1280, height: 800, hud: 64 };

/** The world is the whole circuit, drawn 1:1 below the HUD on the title and results screens. */
export const WORLD = { width: 1280, height: 736 };

export const RACE = {
  laps: 3,
  countdown: 3.4, // seconds of red lights before GO
  step: 1 / 120, // fixed physics step
  kmhPerUnit: 0.72, // world units per second -> km/h
  resultsDelay: 1.8, // seconds between crossing the line and the results card
  storageKey: 'ember-circuit-gp/records/v1',
};

export const TRACK = {
  halfWidth: 33,
  kerbWidth: 6,
  spacing: 6, // distance between centreline samples
  kerbCurvature: 0.0075, // corners tighter than ~133 units of radius get kerbs
  lineGain: 70, // how hard the racing line hugs an apex
  // Direction of travel follows this list: start straight along the bottom, sweeping Turn 1 up the
  // right side, the long back straight, the Ember Hairpin, the Cinder S, the Lakeside bend and home.
  controlPoints: [
    [250, 622], [520, 630], [800, 628], [1000, 610], [1118, 545],
    [1168, 430], [1160, 282], [1100, 152], [1000, 100], [820, 92],
    [600, 96], [430, 100], [330, 124], [276, 190], [326, 252],
    [440, 256], [560, 232], [660, 262], [742, 328], [850, 340],
    [916, 400], [896, 484], [790, 520], [620, 498], [470, 440],
    [330, 432], [192, 478], [124, 556], [152, 614],
  ],
  // Named corners shown as floating labels in the attract camera and on the minimap legend.
  corners: [
    { name: 'TURN 1', at: 5 },
    { name: 'EMBER HAIRPIN', at: 13 },
    { name: 'CINDER S', at: 18 },
    { name: 'LAKESIDE', at: 21 },
  ],
  // Sand run-off on the outside of the big corners: control point range, side (+1 right of travel).
  sand: [
    { from: 4, to: 7, side: 1, width: 42 },
    { from: 12, to: 15, side: 1, width: 46 },
    { from: 20, to: 23, side: -1, width: 34 },
    { from: 26, to: 29, side: 1, width: 36 },
  ],
  // Tyre walls behind the sand: hitting one bounces the car back towards the road.
  walls: [
    { from: 4, to: 7, side: 1, dist: 50 },
    { from: 12, to: 15, side: 1, dist: 54 },
  ],
  checkpoints: [0.16, 0.33, 0.5, 0.66, 0.83], // fractions of the lap, passed in order
  // Grid slots ahead of the line (s along the lap, lateral offset), pole first.
  grid: [
    { s: 168, lateral: -14 },
    { s: 138, lateral: 14 },
    { s: 104, lateral: -14 },
    { s: 74, lateral: 14 },
  ],
  lake: { x: 1030, y: 340, rx: 62, ry: 92 },
  stands: [
    { x: 330, y: 676, w: 560, h: 50, facing: -1, label: 'EMBER CIRCUIT' },
    { x: 470, y: 10, w: 470, h: 42, facing: 1, label: 'SUNSET STAND' },
  ],
  treeCount: 120,
};

export const PHYSICS = {
  accel: 185,
  brake: 410,
  reverseAccel: 120,
  reverseMax: 70,
  coast: 45,
  maxSpeed: 255,
  turnRate: 3.0,
  turnLowSpeed: 70, // below this the car cannot turn at full rate
  turnLoss: 0.38, // share of turn rate lost at top speed
  grip: 9,
  driftGrip: 0.3, // grip multiplier while brake-drifting
  driftTurn: 1.3,
  skidThreshold: 34,
  radius: 11,
  wallBounce: 0.35,
  draftBoost: 1.05, // top speed multiplier while slipstreaming
  surfaces: {
    asphalt: { top: 1, drag: 0, grip: 1 },
    kerb: { top: 0.97, drag: 0.05, grip: 0.95 },
    grass: { top: 0.5, drag: 1.0, grip: 0.7 },
    sand: { top: 0.36, drag: 2.2, grip: 0.6 },
  },
};

export const NITRO = { drain: 0.42, topBoost: 1.28, accelBoost: 220 };

/** The field: the player plus three AI rivals, each with its own silhouette and handling. */
export const DRIVERS = [
  { id: 'player', name: 'YOU', full: 'EMBER #7', color: '#ff7a1a', dark: '#a4410a', accent: '#ffe0a8', shape: 'wedge', top: 1, accel: 1, grip: 1, ai: false },
  { id: 'vex', name: 'VEX', full: 'VEX #3', color: '#3c8cff', dark: '#1b3f8a', accent: '#cfe6ff', shape: 'dart', top: 1.04, accel: 0.94, grip: 0.86, ai: true, skill: 0.905 },
  { id: 'nova', name: 'NOVA', full: 'NOVA #11', color: '#33d17c', dark: '#16704a', accent: '#d8ffe8', shape: 'wide', top: 0.97, accel: 1.0, grip: 1.18, ai: true, skill: 0.9 },
  { id: 'kip', name: 'KIP', full: 'KIP #24', color: '#b06cff', dark: '#5a2c9a', accent: '#efe0ff', shape: 'stub', top: 0.95, accel: 1.18, grip: 1.04, ai: true, skill: 0.905 },
];

/** Grid slot for each driver, by index into TRACK.grid: the player starts at the back. */
export const GRID_ORDER = [3, 2, 0, 1];

export const COLORS = {
  grassLight: '#566a33',
  grassDark: '#34452a',
  asphalt: '#2a2731',
  asphaltEdge: '#18161d',
  line: 'rgba(255,240,220,0.75)',
  kerbRed: '#e2322b',
  kerbWhite: '#f6efe6',
  sand: '#d9b27a',
  sandDark: '#b98c55',
  water: '#2c4f7a',
  waterGlow: '#f08a4b',
  treeDark: '#1f3a24',
  treeLight: '#3f6b35',
  ember: '#ff7a1a',
  emberSoft: '#ffb25e',
  dusk: '#5b2a6e',
  ink: '#140c1a',
  text: '#fff4e6',
  muted: '#d7a67c',
};

export const FONT = '"Trebuchet MS", "Segoe UI", "DejaVu Sans", Arial, sans-serif';

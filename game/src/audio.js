// audio.js — every sound is synthesised with WebAudio: an engine that climbs with speed, tyre
// squeal, nitro whoosh, checkpoint chime, start beeps, wall thuds and a finish fanfare.
// Nothing plays until the first key or click unlocks the AudioContext.

export function createAudio() {
  return { ctx: null, master: null, muted: false, engine: null, squeal: null, noise: null };
}

function noiseBuffer(ctx) {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    data[i] = (seed / 0x7fffffff) * 2 - 1;
  }
  return buf;
}

/** Creates the AudioContext and the always-on engine and squeal voices. Safe to call repeatedly. */
export function unlockAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return;
  }
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  const ctx = new AC();
  audio.ctx = ctx;
  audio.master = ctx.createGain();
  audio.master.gain.value = audio.muted ? 0 : 0.55;
  audio.master.connect(ctx.destination);
  audio.noise = noiseBuffer(ctx);

  const engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 600;
  const low = ctx.createOscillator();
  low.type = 'sawtooth';
  const high = ctx.createOscillator();
  high.type = 'square';
  const highGain = ctx.createGain();
  highGain.gain.value = 0.25;
  low.connect(filter);
  high.connect(highGain).connect(filter);
  filter.connect(engineGain).connect(audio.master);
  low.start();
  high.start();
  audio.engine = { low, high, filter, gain: engineGain };

  const squealSrc = ctx.createBufferSource();
  squealSrc.buffer = audio.noise;
  squealSrc.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1900;
  band.Q.value = 6;
  const squealGain = ctx.createGain();
  squealGain.gain.value = 0;
  squealSrc.connect(band).connect(squealGain).connect(audio.master);
  squealSrc.start();
  audio.squeal = { gain: squealGain, band };
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.setTargetAtTime(muted ? 0 : 0.55, audio.ctx.currentTime, 0.02);
}

/** Per-frame engine and tyre voice: pitch follows speed, volume follows throttle, squeal follows slip. */
export function updateEngine(audio, speedFrac, throttle, slip, nitro) {
  if (!audio.ctx || !audio.engine) return;
  const t = audio.ctx.currentTime;
  const base = 48 + speedFrac * 150 + (nitro ? 30 : 0);
  audio.engine.low.frequency.setTargetAtTime(base, t, 0.05);
  audio.engine.high.frequency.setTargetAtTime(base * 2.01, t, 0.05);
  audio.engine.filter.frequency.setTargetAtTime(400 + speedFrac * 1500 + (throttle ? 400 : 0), t, 0.08);
  audio.engine.gain.gain.setTargetAtTime(0.08 + (throttle ? 0.07 : 0.02) + speedFrac * 0.05, t, 0.08);
  audio.squeal.gain.gain.setTargetAtTime(Math.min(0.22, slip * 0.004), t, 0.04);
  audio.squeal.band.frequency.setTargetAtTime(1500 + slip * 8, t, 0.05);
}

export function silenceEngine(audio) {
  if (!audio.ctx || !audio.engine) return;
  const t = audio.ctx.currentTime;
  audio.engine.gain.gain.setTargetAtTime(0, t, 0.1);
  audio.squeal.gain.gain.setTargetAtTime(0, t, 0.05);
}

function tone(audio, freq, start, dur, type = 'sine', vol = 0.25) {
  const ctx = audio.ctx;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(audio.master);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

function burst(audio, start, dur, from, to, vol) {
  const ctx = audio.ctx;
  const src = ctx.createBufferSource();
  src.buffer = audio.noise;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 1.2;
  f.frequency.setValueAtTime(from, start);
  f.frequency.exponentialRampToValueAtTime(to, start + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f).connect(g).connect(audio.master);
  src.start(start);
  src.stop(start + dur + 0.05);
}

/** One-shot sounds by name. */
export function playSound(audio, name) {
  if (!audio.ctx) return;
  const t = audio.ctx.currentTime;
  switch (name) {
    case 'beep':
      tone(audio, 440, t, 0.25, 'square', 0.12);
      break;
    case 'go':
      tone(audio, 880, t, 0.5, 'square', 0.14);
      break;
    case 'checkpoint':
      tone(audio, 988, t, 0.14, 'triangle', 0.2);
      tone(audio, 1319, t + 0.08, 0.22, 'triangle', 0.2);
      break;
    case 'lap':
      [784, 988, 1175].forEach((f, i) => tone(audio, f, t + i * 0.09, 0.25, 'triangle', 0.2));
      break;
    case 'missed':
      tone(audio, 220, t, 0.3, 'sawtooth', 0.12);
      tone(audio, 196, t + 0.15, 0.35, 'sawtooth', 0.12);
      break;
    case 'nitro':
      burst(audio, t, 0.6, 400, 3200, 0.35);
      break;
    case 'thud':
      burst(audio, t, 0.18, 300, 90, 0.5);
      tone(audio, 70, t, 0.2, 'sine', 0.35);
      break;
    case 'bump':
      burst(audio, t, 0.1, 900, 300, 0.25);
      break;
    case 'fanfare':
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(audio, f, t + i * 0.13, i === 5 ? 0.7 : 0.2, 'square', 0.1));
      break;
    case 'click':
      tone(audio, 660, t, 0.06, 'triangle', 0.12);
      break;
    default:
      break;
  }
}

// input.js — keyboard and mouse state: held driving keys, one-shot actions (start, pause, mute,
// restart) and clicks mapped from the page into the 1280x800 canvas.

import { VIEW } from './config.js';

const HELD = {
  ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'nitro',
};

const ACTIONS = { Enter: 'start', KeyP: 'pause', Escape: 'pause', KeyM: 'mute', KeyR: 'restart' };

export function createInput(canvas, onFirstGesture) {
  const input = { held: new Set(), actions: [], clicks: [], pointer: { x: 0, y: 0 }, gestured: false };
  const gesture = () => {
    if (!input.gestured) input.gestured = true;
    onFirstGesture();
  };
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * VIEW.width, y: ((e.clientY - rect.top) / rect.height) * VIEW.height };
  };
  window.addEventListener('keydown', (e) => {
    const held = HELD[e.code];
    const action = ACTIONS[e.code];
    if (held || action) e.preventDefault();
    gesture();
    if (held) input.held.add(held);
    if (action && !e.repeat) input.actions.push(action);
  });
  window.addEventListener('keyup', (e) => {
    const held = HELD[e.code];
    if (held) input.held.delete(held);
  });
  window.addEventListener('blur', () => input.held.clear());
  canvas.addEventListener('pointerdown', (e) => {
    gesture();
    input.clicks.push(toCanvas(e));
  });
  canvas.addEventListener('pointermove', (e) => {
    input.pointer = toCanvas(e);
  });
  return input;
}

/** The player's driving controls right now. */
export function readControls(input) {
  const h = input.held;
  return {
    throttle: h.has('gas'),
    brake: h.has('brake'),
    steer: (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0),
    nitro: h.has('nitro'),
  };
}

/** Drains queued key actions and clicks since the last frame. */
export function takeInput(input) {
  const out = { actions: input.actions, clicks: input.clicks };
  input.actions = [];
  input.clicks = [];
  return out;
}

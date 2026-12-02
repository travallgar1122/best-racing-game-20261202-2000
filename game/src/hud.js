// hud.js — everything drawn over the world in screen space: the top bar (title, lap, speed, time,
// position, best lap, nitro, buttons), the speed dial, start lights, banners, the title card,
// the pause card and the results card.

import { COLORS, DRIVERS, FONT, RACE, VIEW } from './config.js';
import { formatTime, ordinal } from './race.js';

const font = (weight, size) => `${weight} ${size}px ${FONT}`;

function panel(ctx, x, y, w, h, alpha = 0.86) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 8, w, h, 16);
  ctx.fill();
  const bg = ctx.createLinearGradient(0, y, 0, y + h);
  bg.addColorStop(0, `rgba(42,18,48,${alpha})`);
  bg.addColorStop(1, `rgba(20,10,28,${alpha})`);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,150,80,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, f, color, align = 'left') {
  ctx.font = f;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** Small flame mark used in the logo. */
function flame(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  const g = ctx.createLinearGradient(0, -12, 0, 12);
  g.addColorStop(0, '#ffe08a');
  g.addColorStop(0.5, COLORS.ember);
  g.addColorStop(1, '#c2261b');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.bezierCurveTo(8, -4, 10, 4, 0, 12);
  ctx.bezierCurveTo(-10, 4, -7, -3, -2, -6);
  ctx.bezierCurveTo(-2, -2, 1, 0, 0, -13);
  ctx.fill();
  ctx.restore();
}

/** Buttons for the current state, in canvas pixels. */
export function hudButtons(state, muted) {
  const ids = state === 'title' ? ['start', 'mute'] : state === 'finished' ? ['restart', 'mute'] : ['pause', 'restart', 'mute'];
  const labels = { start: 'START', pause: state === 'paused' ? 'RESUME' : 'PAUSE', restart: state === 'finished' ? 'RACE AGAIN' : 'RESTART', mute: muted ? 'SOUND OFF' : 'SOUND ON' };
  const w = 82;
  const gap = 8;
  let x = VIEW.width - 12 - ids.length * w - (ids.length - 1) * gap;
  return ids.map((id) => {
    const b = { id, label: labels[id], x, y: 14, w, h: 36 };
    x += w + gap;
    return b;
  });
}

export function hitButton(buttons, p) {
  return buttons.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) ?? null;
}

function drawButtons(ctx, buttons, hover) {
  for (const b of buttons) {
    const hot = hover && hover.id === b.id;
    const primary = b.id === 'start' || b.label === 'RACE AGAIN';
    ctx.fillStyle = primary ? (hot ? '#ffa04a' : COLORS.ember) : hot ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.strokeStyle = primary ? '#ffd29a' : 'rgba(255,190,140,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, font(700, b.label.length > 8 ? 11 : 13), primary ? '#2a0f08' : COLORS.text, 'center');
  }
}

function cell(ctx, x, label, value, w, valueColor = COLORS.text, sub = '') {
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.beginPath();
  ctx.roundRect(x, 9, w, 46, 8);
  ctx.fill();
  text(ctx, label, x + 10, 21, font(700, 10), COLORS.muted);
  text(ctx, value, x + 10, 41, font(800, 22), valueColor);
  if (sub) {
    ctx.font = font(800, 22);
    const vw = ctx.measureText(value).width;
    text(ctx, sub, x + 14 + vw, 44, font(700, 12), COLORS.muted);
  }
}

/**
 * The 64px top bar. hud = { lap, laps, kmh, time, position, field, bestLap, nitro, state, muted, hover }.
 */
export function drawTopBar(ctx, hud) {
  ctx.save();
  const bg = ctx.createLinearGradient(0, 0, VIEW.width, 0);
  bg.addColorStop(0, '#2a0e1e');
  bg.addColorStop(0.45, '#1b0f26');
  bg.addColorStop(1, '#2b1430');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.hud);
  const glow = ctx.createLinearGradient(0, 0, VIEW.width, 0);
  glow.addColorStop(0, COLORS.ember);
  glow.addColorStop(0.6, '#d9467a');
  glow.addColorStop(1, COLORS.dusk);
  ctx.fillStyle = glow;
  ctx.fillRect(0, VIEW.hud - 3, VIEW.width, 3);

  flame(ctx, 26, 32, 1.2);
  text(ctx, 'EMBER CIRCUIT', 44, 26, font(800, 19), COLORS.text);
  ctx.font = font(800, 19);
  const tw = ctx.measureText('EMBER CIRCUIT').width;
  ctx.fillStyle = COLORS.ember;
  ctx.beginPath();
  ctx.roundRect(50 + tw, 15, 30, 22, 5);
  ctx.fill();
  text(ctx, 'GP', 65 + tw, 27, font(900, 14), '#2a0f08', 'center');
  text(ctx, 'SUNSET SERIES · 3 LAPS · 4 CARS', 45, 47, font(600, 10), COLORS.muted);

  let x = 262;
  cell(ctx, x, 'LAP', `${hud.lap}/${hud.laps}`, 82);
  x += 90;
  cell(ctx, x, 'SPEED', `${Math.round(hud.kmh)}`, 132, hud.nitroOn ? '#9fd4ff' : COLORS.text, 'km/h');
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x + 10, 51, 112, 2);
  ctx.fillStyle = hud.nitroOn ? '#7cc4ff' : COLORS.ember;
  ctx.fillRect(x + 10, 51, 112 * Math.min(1, hud.kmh / 240), 2);
  x += 140;
  cell(ctx, x, 'TIME', formatTime(hud.time), 112);
  x += 120;
  cell(ctx, x, 'POSITION', ordinal(hud.position), 100, hud.position === 1 ? '#ffd36b' : COLORS.text, `/${hud.field}`);
  x += 108;
  cell(ctx, x, 'BEST LAP', formatTime(hud.bestLap), 112);
  x += 120;
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.beginPath();
  ctx.roundRect(x, 9, 96, 46, 8);
  ctx.fill();
  text(ctx, 'NITRO  [SPACE]', x + 10, 21, font(700, 9), COLORS.muted);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.roundRect(x + 10, 33, 76, 12, 4);
  ctx.fill();
  const ng = ctx.createLinearGradient(x + 10, 0, x + 86, 0);
  ng.addColorStop(0, '#3d7dff');
  ng.addColorStop(1, '#9fe0ff');
  ctx.fillStyle = ng;
  ctx.beginPath();
  ctx.roundRect(x + 10, 33, Math.max(0.01, 76 * hud.nitro), 12, 4);
  ctx.fill();
  drawButtons(ctx, hudButtons(hud.state, hud.muted), hud.hover);
  ctx.restore();
}

/** Analogue speed dial, bottom-left, with the nitro arc around it. */
export function drawSpeedDial(ctx, kmh, nitro, nitroOn, drafting = false) {
  const cx = 96;
  const cy = VIEW.height - 92;
  const r = 66;
  ctx.save();
  ctx.fillStyle = 'rgba(18,10,26,0.82)';
  ctx.beginPath();
  ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,170,100,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const a0 = Math.PI * 0.75;
  const a1 = Math.PI * 2.25;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, a0, a1);
  ctx.stroke();
  const frac = Math.min(1, kmh / 260);
  const arc = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
  arc.addColorStop(0, '#ffcf6b');
  arc.addColorStop(1, nitroOn ? '#7cc4ff' : '#ff4a2a');
  ctx.strokeStyle = arc;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, a0, a0 + (a1 - a0) * frac);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(124,196,255,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, a0, a0 + (a1 - a0) * nitro);
  ctx.stroke();
  for (let v = 0; v <= 260; v += 20) {
    const a = a0 + ((a1 - a0) * v) / 260;
    ctx.strokeStyle = 'rgba(255,240,225,0.55)';
    ctx.lineWidth = v % 60 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 16), cy + Math.sin(a) * (r - 16));
    ctx.lineTo(cx + Math.cos(a) * (r - 21), cy + Math.sin(a) * (r - 21));
    ctx.stroke();
  }
  const na = a0 + (a1 - a0) * frac;
  ctx.strokeStyle = COLORS.emberSoft;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 18), cy + Math.sin(na) * (r - 18));
  ctx.stroke();
  text(ctx, `${Math.round(kmh)}`, cx, cy + 22, font(800, 26), COLORS.text, 'center');
  text(ctx, 'KM/H', cx, cy + 44, font(700, 10), COLORS.muted, 'center');
  if (nitroOn) text(ctx, 'NITRO', cx, cy - 22, font(800, 12), '#9fd4ff', 'center');
  else if (drafting) text(ctx, 'SLIPSTREAM', cx, cy - 22, font(800, 10), '#ffd36b', 'center');
  ctx.restore();
}

/** Five-light start sequence under the HUD; lights go out together for GO. */
export function drawStartLights(ctx, countdown, total) {
  const lit = Math.min(5, Math.floor(((total - countdown) / (total - 0.4)) * 5) + 1);
  const go = countdown <= 0;
  const w = 250;
  const x0 = VIEW.width / 2 - w / 2;
  const y0 = VIEW.hud + 18;
  ctx.save();
  ctx.fillStyle = 'rgba(14,8,18,0.9)';
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, 56, 12);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const on = go || i < lit;
    ctx.fillStyle = on ? (go ? '#3dff7a' : '#ff3b30') : '#3a2f35';
    ctx.shadowColor = on ? (go ? '#3dff7a' : '#ff3b30') : 'transparent';
    ctx.shadowBlur = on ? 16 : 0;
    ctx.beginPath();
    ctx.arc(x0 + 33 + i * 46, y0 + 28, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Centre-screen banners from fx.banners. */
export function drawBanners(ctx, banners) {
  for (const b of banners) {
    const t = b.life / b.max;
    const pop = t < 0.12 ? 0.6 + (t / 0.12) * 0.4 : 1;
    const alpha = t > 0.75 ? (1 - t) / 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(VIEW.width / 2, VIEW.hud + 150);
    ctx.scale(pop, pop);
    ctx.font = font(900, 54);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(20,6,26,0.85)';
    ctx.strokeText(b.text, 0, 0);
    ctx.fillStyle = b.color;
    ctx.fillText(b.text, 0, 0);
    if (b.sub) {
      ctx.font = font(700, 20);
      ctx.lineWidth = 5;
      ctx.strokeText(b.sub, 0, 42);
      ctx.fillStyle = COLORS.text;
      ctx.fillText(b.sub, 0, 42);
    }
    ctx.restore();
  }
}

/** Small persistent warning under the lights (missed checkpoint / wrong way). */
export function drawWarning(ctx, message) {
  if (!message) return;
  ctx.save();
  ctx.font = font(800, 18);
  const w = ctx.measureText(message).width + 40;
  ctx.fillStyle = 'rgba(160,20,30,0.88)';
  ctx.beginPath();
  ctx.roundRect(VIEW.width / 2 - w / 2, VIEW.height - 70, w, 38, 10);
  ctx.fill();
  text(ctx, message, VIEW.width / 2, VIEW.height - 50, font(800, 18), '#fff', 'center');
  ctx.restore();
}

function carIcon(ctx, x, y, driver) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = driver.color;
  const shapes = { wedge: [30, 14], dart: [34, 11], wide: [28, 17], stub: [24, 14] };
  const [l, w] = shapes[driver.shape];
  ctx.beginPath();
  ctx.roundRect(-l / 2, -w / 2, l, w, driver.shape === 'dart' ? 6 : 3);
  ctx.fill();
  ctx.fillStyle = '#16121c';
  ctx.fillRect(-3, -w / 2 + 3, 7, w - 6);
  ctx.restore();
}

/** Title card over the circuit: name, tagline, how to play, the field, and how to start. */
export function drawTitleCard(ctx, time, records) {
  const w = 540;
  const h = 300;
  const x = VIEW.width / 2 - w / 2 - 40;
  const y = 238;
  panel(ctx, x, y, w, h, 0.84);
  flame(ctx, x + 40, y + 46, 1.9);
  text(ctx, 'EMBER CIRCUIT GP', x + 66, y + 46, font(900, 38), COLORS.text);
  text(ctx, 'Three laps at sundown. Brake early, drift late, burn your nitro on the straights.', x + 30, y + 86, font(600, 13), COLORS.emberSoft);
  const rows = [
    ['↑ / W', 'throttle'],
    ['↓ / S', 'brake · reverse'],
    ['← → / A D', 'steer'],
    ['↓ + steer', 'brake-drift'],
    ['SPACE', 'nitro (refills at the line)'],
    ['P · M · R', 'pause · mute · restart'],
  ];
  rows.forEach(([k, v], i) => {
    const ry = y + 120 + i * 22;
    text(ctx, k, x + 30, ry, font(800, 13), COLORS.text);
    text(ctx, v, x + 128, ry, font(500, 13), '#e9d4c4');
  });
  text(ctx, 'THE FIELD', x + 330, y + 118, font(800, 11), COLORS.muted);
  DRIVERS.forEach((d, i) => {
    const ry = y + 142 + i * 26;
    carIcon(ctx, x + 350, ry, d);
    text(ctx, d.full, x + 374, ry, font(800, 12), d.color);
    const trait = { wedge: 'all-rounder', dart: 'top speed', wide: 'grip', stub: 'launch' }[d.shape];
    text(ctx, trait, x + 460, ry, font(500, 10), '#e9d4c4');
  });
  const pulse = 0.6 + 0.4 * Math.sin(time * 4);
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, 'PRESS ENTER  or  CLICK START', x + w / 2, y + h - 26, font(900, 20), COLORS.ember, 'center');
  ctx.restore();
  if (records && records.bestTotal) text(ctx, `RECORD ${formatTime(records.bestTotal)} · BEST LAP ${formatTime(records.bestLap)}`, x + w - 24, y + 22, font(700, 11), COLORS.muted, 'right');
}

export function drawPauseCard(ctx) {
  ctx.fillStyle = 'rgba(10,4,16,0.45)';
  ctx.fillRect(0, VIEW.hud, VIEW.width, VIEW.height - VIEW.hud);
  panel(ctx, VIEW.width / 2 - 170, 330, 340, 130);
  text(ctx, 'PAUSED', VIEW.width / 2, 375, font(900, 40), COLORS.text, 'center');
  text(ctx, 'P to resume · R to restart', VIEW.width / 2, 420, font(600, 15), COLORS.emberSoft, 'center');
}

/** Results: the classification, the player's total and best lap, the saved record. */
export function drawResultsCard(ctx, results, summary, time) {
  const w = 600;
  const h = 420;
  const x = VIEW.width / 2 - w / 2;
  const y = 150;
  ctx.fillStyle = 'rgba(10,4,16,0.4)';
  ctx.fillRect(0, VIEW.hud, VIEW.width, VIEW.height - VIEW.hud);
  panel(ctx, x, y, w, h, 0.9);
  const me = results.find((r) => r.isPlayer);
  const won = me.place === 1;
  // Chequered strip.
  for (let i = 0; i < 30; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#f4f0ea' : '#151018';
      ctx.fillRect(x + 20 + i * 18.7, y + 16 + j * 9, 18.7, 9);
    }
  }
  text(ctx, won ? 'VICTORY AT SUNDOWN' : 'CHEQUERED FLAG', x + w / 2, y + 62, font(900, 34), won ? '#ffd36b' : COLORS.text, 'center');
  text(ctx, `You finished ${ordinal(me.place)} of ${results.length}`, x + w / 2, y + 96, font(700, 17), COLORS.emberSoft, 'center');
  results.forEach((r, i) => {
    const ry = y + 136 + i * 40;
    ctx.fillStyle = r.isPlayer ? 'rgba(255,122,26,0.22)' : 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.roundRect(x + 24, ry - 16, w - 48, 34, 8);
    ctx.fill();
    const medal = ['#ffd36b', '#d9dde6', '#d08a52', '#6d6270'][i];
    ctx.fillStyle = medal;
    ctx.beginPath();
    ctx.arc(x + 48, ry + 1, 12, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `${r.place}`, x + 48, ry + 2, font(900, 14), '#1a0d14', 'center');
    carIcon(ctx, x + 88, ry + 1, r.car.driver);
    text(ctx, r.isPlayer ? `${r.name} (YOU)` : r.name, x + 116, ry + 1, font(800, 16), r.car.driver.color);
    text(ctx, `${r.estimated ? '~' : ''}${formatTime(r.time)}`, x + 420, ry + 1, font(800, 16), COLORS.text, 'right');
    text(ctx, `best ${formatTime(r.bestLap)}`, x + w - 40, ry + 1, font(600, 13), '#e9d4c4', 'right');
  });
  const sy = y + 312;
  const stat = (label, value, sx, color = COLORS.text) => {
    text(ctx, label, sx, sy, font(700, 10), COLORS.muted, 'center');
    text(ctx, value, sx, sy + 24, font(900, 22), color, 'center');
  };
  stat('TOTAL TIME', formatTime(summary.total), x + 110);
  stat('BEST LAP', formatTime(summary.bestLap), x + 250, summary.newBestLap ? '#ffd36b' : COLORS.text);
  stat('POSITION', ordinal(me.place), x + 370, won ? '#ffd36b' : COLORS.text);
  stat('RECORD', formatTime(summary.recordTotal), x + 490, summary.newRecord ? '#ffd36b' : COLORS.text);
  if (summary.newRecord) text(ctx, '★ NEW TRACK RECORD ★', x + w / 2, sy - 26, font(900, 14), '#ffd36b', 'center');
  const pulse = 0.6 + 0.4 * Math.sin(time * 4);
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, `PRESS R  or  CLICK RACE AGAIN  ·  ${RACE.laps} LAPS`, x + w / 2, y + h - 24, font(800, 15), COLORS.ember, 'center');
  ctx.restore();
}

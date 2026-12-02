// random.js — a tiny seeded generator (mulberry32) so scenery, AI pace and shot frames repeat exactly.

/** Returns a function producing floats in [0, 1) from a 32-bit seed. */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [lo, hi). */
export function between(rng, lo, hi) {
  return lo + (hi - lo) * rng();
}

/** Picks one element of a list. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length) % list.length];
}

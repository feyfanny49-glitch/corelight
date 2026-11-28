// rng.js — a seeded pseudo random generator (mulberry32) and the three draws the generator needs:
// a float, an integer in a range, and a pick from a list. Every island, star and core comes out of this,
// so `?seed=7` rebuilds exactly the same sky in every browser and in every screenshot.

export function makeRng(seed) {
  let state = (Number(seed) >>> 0) || 0x9e3779b9;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** A float in [lo, hi). */
    float: (lo = 0, hi = 1) => lo + next() * (hi - lo),
    /** A whole number in [lo, hi]. */
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    /** One element of a list. */
    pick: (list) => list[Math.floor(next() * list.length)],
    /** True with probability p. */
    chance: (p) => next() < p,
  };
}

/** Two independent-ish seeds from one: handy when a scene wants decor that differs from the terrain. */
export const forkSeed = (seed, salt = 1) => ((Number(seed) >>> 0) * 2654435761 + salt * 40503) >>> 0;

// rng.js — a seeded mulberry32 generator, the world's only source of randomness.
// CORELIGHT is a first-person voxel sandbox on floating islands, so a seed must always grow the same sky.
// The islands, their stone speckles and the shot scenes' debris all draw from streams seeded in world.js.
// Determinism is what lets ?shot=twist&seed=7 be the same frame every time the judge's sheet is rendered.

export function mulberry32(seed) {
  let a = (seed | 0) >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// math.js — the handful of numeric helpers the voxel code leans on: clamping, a frame-rate independent
// approach, eased curves for the HUD, and the cell key that turns an integer coordinate into one string.
// Keeping them here means the world, the player and the renderer agree on the same tiny vocabulary.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export const lerp = (a, b, t) => a + (b - a) * t;

export const smoothstep = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

/** Move `a` toward `b` at a rate that does not depend on the frame length. */
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));

export const sign = (v) => (v < 0 ? -1 : 1);

/** One string per voxel cell; the world is a sparse Map keyed by this. */
export const cellKey = (x, y, z) => `${x},${y},${z}`;

/** Split a cell key back into integers. */
export function parseKey(key) {
  const [x, y, z] = key.split(',');
  return { x: Number(x), y: Number(y), z: Number(z) };
}

/** A short angle difference, so yaw never drifts past ±π. */
export function wrapAngle(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/** Format seconds as m:ss, the way the HUD prints TIME. */
export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

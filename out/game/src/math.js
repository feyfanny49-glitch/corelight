// math.js — the small shared helpers: clamping, cell keys, a stable cell hash, look vectors and box overlap.
// CORELIGHT is a first-person voxel sandbox on floating islands, so almost every rule talks about a unit cell.
// A cell (x, y, z) is the cube from (x, y, z) to (x + 1, y + 1, z + 1); its centre is half a block further.
// Keeping key building, hashing and look vectors identical everywhere is what makes the shots reproducible.
// v4 pass: unchanged helpers. `cellKey`/`splitKey` are what the MINED tally rides on, since mining a cell and
// removing its key are the same act in world.js.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** The one spelling of a cell's address in the world's sparse map. */
export const cellKey = (x, y, z) => x + '|' + y + '|' + z;

export function splitKey(key) {
  const a = key.indexOf('|');
  const b = key.indexOf('|', a + 1);
  return [+key.slice(0, a), +key.slice(a + 1, b), +key.slice(b + 1)];
}

/** A stable 0..1 value for a cell: it shades blocks and scatters particles without storing extra state. */
export function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The unit vector a yaw/pitch looks along, matching a camera rotated YXZ (yaw 0 faces -Z). */
export function lookDirection(yaw, pitch) {
  const cp = Math.cos(pitch);
  return { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
}

/** Do two boxes (x0, y0, z0, x1, y1, z1) overlap? */
export function overlaps(a, b) {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0 && a.z0 < b.z1 && a.z1 > b.z0;
}

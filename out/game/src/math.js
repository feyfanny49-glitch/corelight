// math.js — clamping, voxel keys, a stable position hash, AABB overlap and look directions.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// These small helpers keep cell keys and collision boxes identical in the world, the player and the view.
// Nothing here knows about three.js, so every module can share it.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export const keyOf = (x, y, z) => x + ',' + y + ',' + z;

export function parseKey(key) {
  const a = key.indexOf(',');
  const b = key.indexOf(',', a + 1);
  return [+key.slice(0, a), +key.slice(a + 1, b), +key.slice(b + 1)];
}

/** A stable 0..1 value for a cell, used to shade blocks without storing extra state. */
export function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Unit vector for a first-person yaw/pitch, matching a camera rotated YXZ (yaw 0 looks down -Z). */
export function lookDirection(yaw, pitch) {
  const cp = Math.cos(pitch);
  return { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
}

/** True when two axis-aligned boxes (x0,y0,z0,x1,y1,z1) overlap with a little slack. */
export function overlaps(a, b, slack = 0) {
  return (
    a.x0 < b.x1 - slack && a.x1 > b.x0 + slack &&
    a.y0 < b.y1 - slack && a.y1 > b.y0 + slack &&
    a.z0 < b.z1 - slack && a.z1 > b.z0 + slack
  );
}

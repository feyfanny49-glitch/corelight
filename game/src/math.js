// Job: the small arithmetic every other module shares — a cell key, a clamp, a distance, a ray march through the
// voxel grid, and the two formatters the HUD prints (score with commas, time as m:ss). Keeping the ray here means
// mining, placing and the scanner all agree on what the crosshair is looking at.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
export const cellKey = (x, y, z) => x + ',' + y + ',' + z;
export const dist2 = (ax, ay, az, bx, by, bz) => {
  const dx = ax - bx, dy = ay - by, dz = az - bz;
  return dx * dx + dy * dy + dz * dz;
};
export const dist = (ax, ay, az, bx, by, bz) => Math.sqrt(dist2(ax, ay, az, bx, by, bz));

export function round1(v) {
  return Math.round(v * 10) / 10;
}

export function formatScore(n) {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * A manual voxel ray march from `origin` along a normalized direction. Returns the first solid cell's integer
 * coordinates and the empty cell just before it (where a new block would sit). Never a three.Raycaster.
 */
export function raycastVoxel(world, origin, dir, maxDist, step = 0.06) {
  let px = origin.x, py = origin.y, pz = origin.z;
  let last = { x: Math.floor(px), y: Math.floor(py), z: Math.floor(pz) };
  const travel = Math.floor(maxDist / step);
  for (let i = 0; i < travel; i++) {
    px += dir.x * step;
    py += dir.y * step;
    pz += dir.z * step;
    const cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
    if (cx === last.x && cy === last.y && cz === last.z) continue;
    last = { x: cx, y: cy, z: cz };
    if (world.isSolid(cx, cy, cz)) {
      return { hit: true, x: cx, y: cy, z: cz, px: last.x, py: last.y, pz: last.z, distance: i * step };
    }
  }
  return { hit: false, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, distance: maxDist };
}

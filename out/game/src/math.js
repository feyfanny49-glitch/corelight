// Job: the arithmetic every other module shares — clamping, distances, a cell key, two formatters, and the voxel ray
// march that mining, placing and sockets all aim with. Keeping the march here (a plain 0.06-block walk, never a
// three.Raycaster against instanced geometry) is why the crosshair can never disagree with itself.

export const clamp = (value, lo, hi) => (value < lo ? lo : value > hi ? hi : value);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
export const cellKey = (x, y, z) => x + ',' + y + ',' + z;
export const dist2 = (ax, ay, az, bx, by, bz) => {
  const dx = ax - bx;
  const dy = ay - by;
  const dz = az - bz;
  return dx * dx + dy * dy + dz * dz;
};
export const dist = (ax, ay, az, bx, by, bz) => Math.sqrt(dist2(ax, ay, az, bx, by, bz));

export const round1 = (v) => Math.round(v * 10) / 10;
export const formatScore = (n) => Math.max(0, Math.round(n)).toLocaleString('en-US');

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

export function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Step a ray through the grid and stop at the first solid cell. Returns the solid cell plus the empty cell just
 * before it (the space a placed block would fill) and the distance travelled. `step` stays small enough that a
 * player cannot shoot through a corner into a diagonal gap.
 */
export function raycastVoxel(world, origin, dir, maxDist, step = 0.06) {
  let px = origin.x;
  let py = origin.y;
  let pz = origin.z;
  let last = { x: Math.floor(px), y: Math.floor(py), z: Math.floor(pz) };
  const steps = Math.ceil(maxDist / step);
  for (let i = 0; i < steps; i++) {
    px += dir.x * step;
    py += dir.y * step;
    pz += dir.z * step;
    const cx = Math.floor(px);
    const cy = Math.floor(py);
    const cz = Math.floor(pz);
    if (cx === last.x && cy === last.y && cz === last.z) continue;
    const prev = last;
    last = { x: cx, y: cy, z: cz };
    if (world.isSolid(cx, cy, cz)) {
      return { hit: true, x: cx, y: cy, z: cz, px: prev.x, py: prev.y, pz: prev.z, distance: i * step };
    }
  }
  return { hit: false, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, distance: maxDist };
}

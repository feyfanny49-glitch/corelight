// world-gen.js — the sky islands: five seeded discs of rock, the beacon's dais and ring, and the hanging cores.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// Every cell here is structural, so generation decides once what the flip can never shake loose.
// A fixed seed always grows the same islands, cores and stone patches, which keeps the shot scenes reproducible.

import { BEACON, CRYSTAL, DIRT, GRASS, SAND, SOCKET, STONE } from './blocks.js';
import { CORE_TOTAL, SOCKET_RING } from './config.js';
import { hash3, parseKey } from './math.js';
import { mulberry32 } from './rng.js';

const ISLAND_PLAN = [
  { cx: 0, cy: 0, cz: 0, radii: [12, 11, 9, 6, 3], top: 'grass', cores: 4 },
  { cx: -22, cy: 4, cz: -12, radii: [7, 6, 4], top: 'grass', cores: 2 },
  { cx: 20, cy: 8, cz: -8, radii: [6, 5, 3], top: 'sand', cores: 1 },
  { cx: -9, cy: -11, cz: 20, radii: [7, 5, 3], top: 'grass', cores: 1 },
  { cx: 35, cy: 16, cz: -30, radii: [3, 2], top: 'sand', cores: 0 },
];

/** Grow every island, stand the beacon on the main one, then hang the cores under the rims. */
export function generateWorld(world) {
  const rng = mulberry32(world.seed);
  for (const plan of ISLAND_PLAN) buildIsland(world, plan, rng);
  buildBeacon(world);
  placeCores(world);
}

/** One island is a stack of discs whose radii shrink downward, which gives the floating silhouette. */
export function buildIsland(world, plan, rng) {
  const { cx, cy, cz, radii, top } = plan;
  world.islands.push(plan);
  for (let layer = 0; layer < radii.length; layer += 1) {
    const r = radii[layer];
    const y = cy - layer;
    for (let dx = -r; dx <= r; dx += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        if (dx * dx + dz * dz > r * r + r * 0.35) continue;
        const wx = cx + dx;
        const wz = cz + dz;
        // A sand rim, a grass or sand top, and dirt then stone beneath; odd patches break the flatness.
        const edge = Math.hypot(dx, dz) > r - 1.5;
        let type = STONE;
        if (layer === 0) {
          if (top === 'sand') type = SAND;
          else if (edge) type = SAND;
          else if (hash3(wx, 7, wz) > 0.94) type = STONE;
          else type = GRASS;
        } else if (layer === 1 && top === 'grass') {
          type = edge ? SAND : DIRT;
        } else if (hash3(wx, layer, wz) > 0.86) {
          type = rng() > 0.5 ? SAND : DIRT;
        }
        world.set(wx, y, wz, type, true);
      }
    }
  }
}

/**
 * The beacon: a braced stone dais one block above the grass, eight sockets in a ring around a
 * four-block crystal column. Everything here is structural, so no flip can shake the goal apart.
 */
export function buildBeacon(world) {
  const y = 1;
  for (let dx = -2; dx <= 2; dx += 1) {
    for (let dz = -2; dz <= 2; dz += 1) world.set(dx, y, dz, STONE, true);
  }
  SOCKET_RING.forEach(([dx, dz]) => {
    world.set(dx, y, dz, SOCKET, true);
    world.beacon.addSocket(dx, y, dz);
  });
  for (let by = 1; by <= 4; by += 1) world.set(0, by, 0, BEACON, true);
}

/** Hang eight crystals where an island cell has air below it, spread evenly around each rim. */
export function placeCores(world) {
  const underside = world.islands.map(() => []);
  for (const key of world.structure) {
    const [x, y, z] = parseKey(key);
    if (world.solid(x, y - 1, z)) continue;
    for (let i = 0; i < world.islands.length; i += 1) {
      const isl = world.islands[i];
      if (Math.abs(y - isl.cy) > 18) continue;
      if (Math.hypot(x - isl.cx, z - isl.cz) > isl.radii[0] + 1.5) continue;
      underside[i].push({ x, y, z, angle: Math.atan2(z - isl.cz, x - isl.cx) });
      break;
    }
  }
  let placed = 0;
  for (let i = 0; i < world.islands.length && placed < CORE_TOTAL; i += 1) {
    const wanted = world.islands[i].cores;
    if (!wanted) continue;
    const spots = underside[i].sort((a, b) => a.angle - b.angle);
    const step = Math.max(1, Math.floor(spots.length / wanted));
    for (let n = 0; n < wanted && placed < CORE_TOTAL; n += 1) {
      const spot = spots[(n * step + Math.floor(step / 2)) % Math.max(1, spots.length)];
      if (!spot) continue;
      const cy = spot.y - 1;
      if (world.solid(spot.x, cy, spot.z)) continue;
      world.set(spot.x, cy, spot.z, CRYSTAL);
      world.beacon.addCore(spot.x, cy, spot.z);
      placed += 1;
    }
  }
}

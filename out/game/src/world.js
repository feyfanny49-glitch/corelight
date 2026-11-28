// world.js — the sparse voxel world: sky islands, hanging cores, the beacon's sockets and the falling twist.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// This file generates the world from a seed, owns mining and placing, and runs the support test on every flip.
// It also carries the falling blocks and the win count, so all of the game's rules live in one place.

import {
  AIR, GRASS, DIRT, STONE, SAND, CRYSTAL, SOCKET, BEACON, BRACE,
  isSolid, isAnchor,
} from './blocks.js';
import {
  CORE_TOTAL, FALL_ACCEL, FALL_MAX, FALL_SPEED, RAY_STEP, SOCKET_RING,
} from './config.js';
import { keyOf, parseKey, hash3 } from './math.js';
import { mulberry32 } from './rng.js';

const ISLAND_PLAN = [
  { cx: 0, cy: 0, cz: 0, radii: [12, 11, 9, 6, 3], top: 'grass', cores: 4 },
  { cx: -22, cy: 4, cz: -12, radii: [7, 6, 4], top: 'grass', cores: 2 },
  { cx: 20, cy: 8, cz: -8, radii: [6, 5, 3], top: 'sand', cores: 1 },
  { cx: -9, cy: -11, cz: 20, radii: [7, 5, 3], top: 'grass', cores: 1 },
  { cx: 35, cy: 16, cz: -30, radii: [3, 2], top: 'sand', cores: 0 },
];

export class World {
  constructor(seed = 7) {
    this.seed = seed;
    this.cells = new Map();
    this.structure = new Set();
    this.falling = [];
    this.cores = [];
    this.sockets = [];
    this.islands = [];
    this.gravity = -1;
    this.revision = 0;
    this.generate();
  }

  // ---- storage ------------------------------------------------------------------------------

  get(x, y, z) {
    return this.cells.get(keyOf(x, y, z)) ?? AIR;
  }

  solid(x, y, z) {
    return isSolid(this.get(x, y, z));
  }

  set(x, y, z, type, structural = false) {
    const key = keyOf(x, y, z);
    if (type === AIR) this.cells.delete(key);
    else this.cells.set(key, type);
    if (structural) this.structure.add(key);
    this.revision += 1;
  }

  // ---- generation ---------------------------------------------------------------------------

  generate() {
    const rng = mulberry32(this.seed);
    for (const plan of ISLAND_PLAN) this.buildIsland(plan, rng);
    this.buildBeacon();
    this.placeCores();
    this.revision += 1;
  }

  /** Grow one island as a stack of discs whose radii shrink downward, giving the floating silhouette. */
  buildIsland(plan, rng) {
    const { cx, cy, cz, radii, top } = plan;
    this.islands.push(plan);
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
          this.set(wx, y, wz, type, true);
        }
      }
    }
  }

  /**
   * The beacon: a braced stone dais one block above the grass, eight sockets in a ring around a
   * four-block crystal column. Everything here is structural, so no flip can shake the goal apart.
   */
  buildBeacon() {
    const y = 1;
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dz = -2; dz <= 2; dz += 1) this.set(dx, y, dz, STONE, true);
    }
    SOCKET_RING.forEach(([dx, dz]) => {
      this.set(dx, y, dz, SOCKET, true);
      this.sockets.push({ x: dx, y, z: dz, filled: false });
    });
    for (let by = 1; by <= 4; by += 1) this.set(0, by, 0, BEACON, true);
  }

  /**
   * Hang eight crystals where an island cell has air below it, then spread each island's share evenly
   * around its rim. The core sits in the air cell under the rock, so it reads as attached and is
   * reachable only by mining from beneath (or by flipping gravity and walking the underside).
   */
  placeCores() {
    const underside = this.islands.map(() => []);
    for (const key of this.structure) {
      const [x, y, z] = parseKey(key);
      if (this.solid(x, y - 1, z)) continue;
      for (let i = 0; i < this.islands.length; i += 1) {
        const isl = this.islands[i];
        if (Math.abs(y - isl.cy) > 18) continue;
        if (Math.hypot(x - isl.cx, z - isl.cz) > isl.radii[0] + 1.5) continue;
        underside[i].push({ x, y, z, angle: Math.atan2(z - isl.cz, x - isl.cx) });
        break;
      }
    }
    let placed = 0;
    for (let i = 0; i < this.islands.length && placed < CORE_TOTAL; i += 1) {
      const wanted = this.islands[i].cores;
      if (!wanted) continue;
      const spots = underside[i].sort((a, b) => a.angle - b.angle);
      const step = Math.max(1, Math.floor(spots.length / wanted));
      for (let n = 0; n < wanted && placed < CORE_TOTAL; n += 1) {
        const spot = spots[(n * step + Math.floor(step / 2)) % Math.max(1, spots.length)];
        if (!spot) continue;
        const cy = spot.y - 1;
        if (this.solid(spot.x, cy, spot.z)) continue;
        this.set(spot.x, cy, spot.z, CRYSTAL);
        this.cores.push({ x: spot.x, y: cy, z: spot.z });
        placed += 1;
      }
    }
  }

  // ---- play ---------------------------------------------------------------------------------

  coresSet() {
    let n = 0;
    for (const s of this.sockets) if (s.filled) n += 1;
    return n;
  }

  socketAt(x, y, z) {
    return this.sockets.find((s) => s.x === x && s.y === y && s.z === z) ?? null;
  }

  setCoreInSocket(index) {
    const s = this.sockets[index];
    if (!s || s.filled) return false;
    s.filled = true;
    this.set(s.x, s.y, s.z, CRYSTAL);
    return true;
  }

  mineBlock(x, y, z) {
    const type = this.get(x, y, z);
    if (!isSolid(type)) return null;
    if (type === BEACON || type === SOCKET) return null;
    if (type === CRYSTAL) {
      const socket = this.socketAt(x, y, z);
      if (socket) return null;
      const at = this.cores.findIndex((c) => c.x === x && c.y === y && c.z === z);
      if (at >= 0) this.cores.splice(at, 1);
    }
    this.cells.delete(keyOf(x, y, z));
    this.structure.delete(keyOf(x, y, z));
    this.revision += 1;
    return type;
  }

  placeBlock(x, y, z, type) {
    if (this.get(x, y, z) !== AIR) return false;
    this.set(x, y, z, type);
    return true;
  }

  /** Step from the camera until a solid cell is found; returns it and the empty cell before it. */
  raycast(origin, dir, reach) {
    let before = null;
    for (let t = 0; t <= reach; t += RAY_STEP) {
      const x = Math.floor(origin.x + dir.x * t);
      const y = Math.floor(origin.y + dir.y * t);
      const z = Math.floor(origin.z + dir.z * t);
      if (before && before.x === x && before.y === y && before.z === z) continue;
      if (this.solid(x, y, z)) {
        return { x, y, z, type: this.get(x, y, z), before };
      }
      before = { x, y, z };
    }
    return null;
  }

  // ---- the twist ----------------------------------------------------------------------------

  flipGravity() {
    this.gravity = this.gravity === -1 ? 1 : -1;
    const dropped = this.dropUnbracedBlocks();
    this.revision += 1;
    return dropped;
  }

  /**
   * Keep everything that reaches an anchor against the new pull: the island rock, brace blocks and
   * the beacon. From a braced cell, the cell on the side it rests on is braced too. The rest detach.
   */
  dropUnbracedBlocks() {
    const braced = new Set();
    const stack = [];
    for (const key of this.structure) {
      if (!this.cells.has(key)) continue;
      braced.add(key);
      stack.push(key);
    }
    for (const [key, type] of this.cells) {
      if (isAnchor(type) && !braced.has(key)) {
        braced.add(key);
        stack.push(key);
      }
    }
    while (stack.length) {
      const [x, y, z] = parseKey(stack.pop());
      const key = keyOf(x, y - this.gravity, z);
      if (this.cells.has(key) && !braced.has(key)) {
        braced.add(key);
        stack.push(key);
      }
    }
    const loose = [];
    for (const [key, type] of this.cells) {
      if (braced.has(key)) continue;
      if (type === CRYSTAL || type === BEACON || type === SOCKET || type === BRACE) continue;
      loose.push([key, type]);
    }
    let dropped = 0;
    for (const [key, type] of loose) {
      if (this.falling.length >= FALL_MAX) break;
      const [x, y, z] = parseKey(key);
      this.cells.delete(key);
      this.falling.push({ type, x, y, z, off: 0, vy: 0 });
      dropped += 1;
    }
    return dropped;
  }

  stepFallingBlocks(dt) {
    if (!this.falling.length) return;
    const dir = this.gravity;
    for (const f of this.falling) {
      f.vy = Math.min(f.vy + FALL_ACCEL * dt, FALL_SPEED);
      f.off += dir * f.vy * dt;
      let guard = 0;
      while (Math.abs(f.off) >= 1 && guard < 16) {
        guard += 1;
        const step = Math.sign(f.off);
        if (this.solid(f.x, f.y + step, f.z)) {
          f.off = 0;
          f.done = true;
          break;
        }
        f.y += step;
        f.off -= step;
      }
      if (!f.done && (f.y < -76 || f.y > 96)) f.dead = true;
    }
    const keep = [];
    for (const f of this.falling) {
      if (f.dead) continue;
      if (f.done) {
        if (this.get(f.x, f.y, f.z) === AIR) this.cells.set(keyOf(f.x, f.y, f.z), f.type);
        continue;
      }
      keep.push(f);
    }
    this.falling = keep;
    this.revision += 1;
  }
}

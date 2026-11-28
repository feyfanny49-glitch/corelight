// world.js — the world: five seeded sky islands, the sparse block store, mining and placing, the support
// test behind a gravity flip, the beacon's eight sockets and the eight cores hanging under the islands.
// A cell (x, y, z) is the unit cube from (x, y, z) to (x + 1, y + 1, z + 1), and gravity is a sign:
// -1 pulls down, +1 pulls up. A flip drops every block that no chain of blocks reaches an anchor.
// Anchors are island rock, brace blocks and the beacon: everything a player adds falls unless a brace holds it.
// v4 pass: untouched rulebook. `mine()` is what the HUD's MINED tally counts, and the staged pit is cut with
// it too, so the crater in shot 2 is a hole this file really made rather than a painted dent.

import {
  AIR, BEACON, CRYSTAL, DIRT, GRASS, LIT, SAND, SOCKET, STONE, isAnchor, isSolid,
} from './blocks.js';
import {
  CORE_TOTAL, FALL_ACCEL, FALL_MAX, FALL_SPEED, SOCKET_RING, VOID,
} from './config.js';
import { cellKey, hash3, splitKey } from './math.js';
import { mulberry32 } from './rng.js';

/**
 * The five islands, biggest first. `radii` are the horizontal radii of the layers stacked downward, so an
 * island is a stepped cone with a flat top: wide moss deck, loam shelf, slate underside, and one hanging rim.
 */
const ISLAND_PLAN = [
  { cx: 0, cy: 0, cz: 0, radii: [11, 10, 8, 5, 2], top: 'moss', cores: 4 },
  { cx: -22, cy: 8, cz: -18, radii: [6, 5, 3], top: 'moss', cores: 2 },
  { cx: 17, cy: 9, cz: -7, radii: [5, 4, 2], top: 'dust', cores: 1 },
  { cx: -7, cy: -10, cz: 16, radii: [6, 4, 2], top: 'moss', cores: 1 },
  { cx: 27, cy: 16, cz: -24, radii: [3, 2], top: 'dust', cores: 0 },
];

export class World {
  constructor(seed) {
    this.seed = seed;
    this.cells = new Map();
    this.structural = new Set();
    this.falling = [];
    this.cores = new Map();
    this.sockets = [];
    this.beaconCells = [];
    this.islands = [];
    this.gravity = -1;
    this.revision = 0;
    this.build();
    this.revision += 1;
  }

  // ---------------------------------------------------------------- the store

  get(x, y, z) {
    return this.cells.get(cellKey(x, y, z)) ?? AIR;
  }

  solid(x, y, z) {
    return isSolid(this.get(x, y, z));
  }

  set(x, y, z, type, structural = false) {
    const key = cellKey(x, y, z);
    if (type === AIR) this.cells.delete(key);
    else this.cells.set(key, type);
    if (structural) this.structural.add(key);
    this.revision += 1;
  }

  /** March from the eye until a solid cell is hit: returns it, its type and the empty cell just before it. */
  raycast(origin, dir, reach) {
    let before = null;
    for (let t = 0; t <= reach; t += 0.06) {
      const x = Math.floor(origin.x + dir.x * t);
      const y = Math.floor(origin.y + dir.y * t);
      const z = Math.floor(origin.z + dir.z * t);
      if (before && before.x === x && before.y === y && before.z === z) continue;
      if (this.solid(x, y, z)) return { x, y, z, type: this.get(x, y, z), before };
      before = { x, y, z };
    }
    return null;
  }

  // ---------------------------------------------------------------- the hands

  /** Take one cell out. Cores come out with `core: true`; the obelisk, sockets and lit blocks are protected. */
  mine(x, y, z) {
    const type = this.get(x, y, z);
    if (!isSolid(type)) return null;
    if (type === BEACON || type === SOCKET || type === LIT) return null;
    const key = cellKey(x, y, z);
    const core = this.cores.delete(key);
    if (type === CRYSTAL && !core) return null;
    this.cells.delete(key);
    this.structural.delete(key);
    this.revision += 1;
    return { type, core };
  }

  place(x, y, z, type) {
    if (type === AIR || type === SOCKET || type === BEACON || type === LIT) return false;
    if (this.get(x, y, z) !== AIR) return false;
    this.cells.set(cellKey(x, y, z), type);
    this.revision += 1;
    return true;
  }

  // ---------------------------------------------------------------- the goal

  socketIndexAt(x, y, z) {
    return this.sockets.findIndex((s) => s.x === x && s.y === y && s.z === z);
  }

  coresSet() {
    let n = 0;
    for (const s of this.sockets) if (s.filled) n += 1;
    return n;
  }

  /** Set a carried core into an empty socket: the pedestal turns to amber light, and 8/8 lights the obelisk. */
  fillSocket(index) {
    const socket = this.sockets[index];
    if (!socket || socket.filled) return false;
    socket.filled = true;
    this.cells.set(cellKey(socket.x, socket.y, socket.z), LIT);
    this.revision += 1;
    if (this.coresSet() >= this.sockets.length) this.lightBeacon();
    return true;
  }

  lightBeacon() {
    for (const [x, y, z] of this.beaconCells) this.cells.set(cellKey(x, y, z), LIT);
    this.revision += 1;
  }

  // ---------------------------------------------------------------- the twist

  /**
   * Which cells nothing holds. A cell is braced when island rock, a brace or the beacon is, and when the cell
   * it rests against is: with the pull down a block rests on the cell below it, with the pull up on the cell
   * above. Everything else has let go.
   */
  looseCells() {
    const braced = new Set();
    const stack = [];
    for (const key of this.structural) {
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
    while (stack.length > 0) {
      const [x, y, z] = splitKey(stack.pop());
      const rest = cellKey(x, y - this.gravity, z);
      if (this.cells.has(rest) && !braced.has(rest)) {
        braced.add(rest);
        stack.push(rest);
      }
    }
    const loose = [];
    for (const [key, type] of this.cells) {
      if (braced.has(key)) continue;
      if (isAnchor(type) || type === CRYSTAL) continue;
      loose.push([key, type]);
    }
    return loose;
  }

  /** Reverse the pull and let go of everything unbraced. Returns how many blocks came away. */
  flip() {
    this.gravity = -this.gravity;
    let dropped = 0;
    for (const [key, type] of this.looseCells()) {
      if (this.falling.length >= FALL_MAX) break;
      const [x, y, z] = splitKey(key);
      this.cells.delete(key);
      this.structural.delete(key);
      this.falling.push({ x, y, z, type, off: 0, vel: 0, landed: false, dead: false });
      dropped += 1;
    }
    this.revision += 1;
    return dropped;
  }

  /** Move the debris along the current pull and settle it on the first solid cell it meets. */
  stepFalling(dt) {
    if (this.falling.length === 0) return;
    const pull = this.gravity;
    for (const f of this.falling) {
      f.vel = Math.min(f.vel + FALL_ACCEL * dt, FALL_SPEED);
      f.off += f.vel * dt;
      let guard = 0;
      while (f.off >= 1 && guard < 12) {
        guard += 1;
        const next = f.y + pull;
        if (this.solid(f.x, next, f.z)) {
          f.off = 0;
          f.landed = true;
          break;
        }
        f.y = next;
        f.off -= 1;
      }
      if (f.y < VOID.low - 12 || f.y > VOID.high + 12) f.dead = true;
    }
    const keep = [];
    for (const f of this.falling) {
      if (f.dead) continue;
      if (f.landed) {
        if (this.get(f.x, f.y, f.z) === AIR) this.cells.set(cellKey(f.x, f.y, f.z), f.type);
        continue;
      }
      keep.push(f);
    }
    this.falling = keep;
    this.revision += 1;
  }

  // ---------------------------------------------------------------- generation

  build() {
    const rng = mulberry32(this.seed);
    for (const plan of ISLAND_PLAN) this.buildIsland(plan, rng);
    this.buildBeacon();
    this.hangCores();
  }

  /** A disc per layer, narrower as it goes down; the top layer takes the island's surface block. */
  buildIsland(plan, rng) {
    const { cx, cy, cz, radii, top } = plan;
    this.islands.push(plan);
    for (let layer = 0; layer < radii.length; layer += 1) {
      const r = radii[layer];
      const y = cy - layer;
      for (let dx = -r; dx <= r; dx += 1) {
        for (let dz = -r; dz <= r; dz += 1) {
          if (dx * dx + dz * dz > r * r + r * 0.4) continue;
          const wx = cx + dx;
          const wz = cz + dz;
          const rim = Math.hypot(dx, dz) > r - 1.3;
          let type = STONE;
          if (layer === 0) {
            if (rim) type = SAND;
            else if (top === 'dust') type = SAND;
            else if (hash3(wx, 31, wz) > 0.93) type = DIRT;
            else type = GRASS;
          } else if (layer === 1) {
            type = top === 'moss' ? DIRT : SAND;
          } else if (hash3(wx, layer, wz) > 0.84) {
            type = rng() > 0.55 ? SAND : DIRT;
          }
          this.set(wx, y, wz, type, true);
        }
      }
    }
  }

  /** The dais, the eight socket pedestals in a ring, and the four-block obelisk every core lights. */
  buildBeacon() {
    const y = 1;
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dz = -2; dz <= 2; dz += 1) this.set(dx, y, dz, STONE, true);
    }
    for (const [dx, dz] of SOCKET_RING) {
      this.set(dx, y + 1, dz, SOCKET, true);
      this.sockets.push({ x: dx, y: y + 1, z: dz, filled: false });
    }
    for (let by = 1; by <= 4; by += 1) {
      this.set(0, by, 0, BEACON, true);
      this.beaconCells.push([0, by, 0]);
    }
  }

  islandAt(x, y, z) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < this.islands.length; i += 1) {
      const isl = this.islands[i];
      const d = Math.hypot(x - isl.cx, z - isl.cz);
      if (d > isl.radii[0] + 2.5) continue;
      if (y > isl.cy + 2 || y < isl.cy - isl.radii.length - 2) continue;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** Hang the cores from the undersides: cells of island rock with open sky below, spread around the rim. */
  hangCores() {
    const underside = this.islands.map(() => []);
    for (const key of this.structural) {
      const [x, y, z] = splitKey(key);
      if (this.get(x, y - 1, z) !== AIR) continue;
      const isl = this.islandAt(x, y, z);
      if (isl < 0) continue;
      const plan = this.islands[isl];
      underside[isl].push({ x, y, z, a: Math.atan2(z - plan.cz, x - plan.cx) });
    }
    let placed = 0;
    const hang = (spot) => {
      const cy = spot.y - 1;
      if (this.get(spot.x, cy, spot.z) !== AIR) return false;
      this.set(spot.x, cy, spot.z, CRYSTAL, true);
      this.cores.set(cellKey(spot.x, cy, spot.z), { x: spot.x, y: cy, z: spot.z });
      placed += 1;
      return true;
    };
    for (let i = 0; i < this.islands.length && placed < CORE_TOTAL; i += 1) {
      const want = this.islands[i].cores;
      if (!want) continue;
      const spots = underside[i].sort((a, b) => a.a - b.a);
      if (spots.length === 0) continue;
      for (let n = 0; n < want && placed < CORE_TOTAL; n += 1) {
        const at = Math.floor(((n + 0.5) * spots.length) / want) % spots.length;
        hang(spots[at]);
      }
    }
    if (placed < CORE_TOTAL) {
      const rest = underside.flatMap((list) => list).sort((a, b) => b.y - a.y);
      for (const spot of rest) {
        if (placed >= CORE_TOTAL) break;
        hang(spot);
      }
    }
  }
}

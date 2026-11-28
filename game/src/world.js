// world.js — the voxel sky itself: five seeded islands, the beacon dais with its eight empty sockets, and
// eight cores hanging under the rock. Holds the sparse cell map, mining and placing (and the MINED and
// PLACED counters that come only from those two acts), the support flood-fill that decides what a gravity
// flip tears loose, the falling-block simulation, and the win condition. Pure data: no three.js, no DOM.

import { CONFIG, ISLANDS, CORE_SPOTS, SHRINE } from './config.js';
import { makeRng } from './rng.js';
import { cellKey, parseKey, clamp } from './math.js';
import { AIR, TURF, DIRT, STONE, SAND, MOSS, CORE, BEACON, SOCKET, SOCKET_LIT, LAMP, BLOCKS } from './blocks.js';

const ALL_SIDES = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
];
const FLAT_SIDES = [
  [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1],
];

export class World {
  constructor(seed = 7) {
    this.seed = Number(seed) >>> 0;
    this.cells = new Map();
    this.falling = [];
    this.cores = [];
    this.sockets = [];
    this.gravity = -1; // -1 pulls down, +1 pulls up
    this.mined = 0;
    this.placed = 0;
    this.carried = 0;
    this.lit = 0;
    this.total = 0;
    this.generate();
  }

  // ---------------------------------------------------------------- generation

  generate() {
    const rng = makeRng(this.seed);
    for (const island of ISLANDS) this.growIsland(island, rng);
    this.scatterRocks();
    this.buildShrine();
    this.hangCores();
    this.total = this.cells.size;
  }

  growIsland(island, rng) {
    const r = Math.ceil(island.radius);
    const bottom = island.top - island.thick + 1;
    for (let y = bottom; y <= island.top; y++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const angle = Math.atan2(dz, dx);
          const wobble = 1 + 0.055 * Math.sin(angle * 3 + island.x * 0.21) + 0.035 * Math.sin(angle * 7 + island.z * 0.13);
          const dist = Math.hypot(dx, dz);
          if (dist > island.radius * wobble) continue;
          if (dist > 1.6 && rng.chance(0.015)) continue; // a few hollows so the rim is not a perfect disc
          const top = y === island.top;
          let type;
          if (top) type = dist > island.radius * 0.68 && rng.chance(0.45) ? SAND : TURF;
          else if (y === bottom) type = rng.chance(0.22) ? MOSS : STONE;
          else type = rng.chance(0.30) ? STONE : DIRT;
          // The keel: a small braced root at the centre of the lowest layer holds the island up through
          // every flip. Everything else has to reach a brace to survive one.
          const anchor = y === bottom && dist < 2.3;
          this.put(island.x + dx, y, island.z + dz, type, anchor);
        }
      }
    }
  }

  /** A few boulders on the main island's back: relief in the silhouette and something to walk around. */
  scatterRocks() {
    const rocks = [
      { x: -10, z: 3, h: 2 },
      { x: 9, z: 4, h: 1 },
      { x: -6, z: -8, h: 2 },
      { x: 8, z: -7, h: 1 },
      { x: -3, z: -10, h: 2 },
      { x: 5, z: -9, h: 1 },
    ];
    for (const rock of rocks) {
      for (let i = 0; i <= rock.h; i++) {
        const type = i === rock.h ? MOSS : STONE;
        if (!this.cells.has(cellKey(rock.x, 9 + i, rock.z))) this.put(rock.x, 9 + i, rock.z, type, true);
      }
      this.put(rock.x + 1, 9, rock.z, STONE, true);
      this.put(rock.x, 9, rock.z + 1, SAND, true);
    }
  }

  buildShrine() {
    const y = SHRINE.y;
    const r = Math.ceil(SHRINE.radius);
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.hypot(dx, dz) > SHRINE.radius) continue;
        this.put(dx, y, dz, STONE, false);
      }
    }
    // Eight sockets in a ring, dark and empty until a core is clicked into one.
    for (let i = 0; i < CONFIG.coresToWin; i++) {
      const a = (i / CONFIG.coresToWin) * Math.PI * 2;
      const sx = Math.round(Math.cos(a) * SHRINE.socketRadius);
      const sz = Math.round(Math.sin(a) * SHRINE.socketRadius);
      this.put(sx, y, sz, SOCKET, true);
      this.sockets.push({ x: sx, y, z: sz, lit: false });
    }
    // The beacon: a short plinth and a six-block obelisk that the beam leaves from.
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) continue;
        if (Math.abs(dx) + Math.abs(dz) > 1) continue;
        this.put(dx, y, dz, BEACON, true);
      }
    }
    for (let i = 0; i < SHRINE.beaconHeight; i++) this.put(0, y + i, 0, BEACON, true);
    // A warm lamp crowns the obelisk; the beam leaves from its top face once the eighth socket is filled.
    this.put(0, y + SHRINE.beaconHeight, 0, LAMP, true);
  }

  /**
   * Eight cores set into the rims of the islands, one block proud of the rock at surface height: a player
   * walking to the edge can see the cyan and mine it without a flip. Each one is anchored, so a flip never
   * steals the thing you are trying to collect.
   */
  hangCores() {
    for (const spot of CORE_SPOTS) {
      const island = ISLANDS[spot.island];
      const y = island.top;
      const dirX = Math.cos(spot.angle);
      const dirZ = Math.sin(spot.angle);
      let edge = 0;
      for (let d = 1; d <= island.radius + 2; d += 0.34) {
        const cx = Math.round(island.x + dirX * d);
        const cz = Math.round(island.z + dirZ * d);
        if (this.solid(cx, y, cz)) edge = d;
      }
      let x = Math.round(island.x + dirX * (edge + 1.6));
      let z = Math.round(island.z + dirZ * (edge + 1.6));
      for (let push = 0; push < 4 && this.solid(x, y, z); push++) {
        x = Math.round(island.x + dirX * (edge + 1.6 + push + 1));
        z = Math.round(island.z + dirZ * (edge + 1.6 + push + 1));
      }
      this.put(x, y, z, CORE, true);
      this.cores.push({ x, y, z, taken: false });
    }
  }

  // ---------------------------------------------------------------- cells

  put(x, y, z, type, anchor = false) {
    if (type === AIR) {
      this.cells.delete(cellKey(x, y, z));
      return;
    }
    this.cells.set(cellKey(x, y, z), { type, anchor, x, y, z });
  }

  at(x, y, z) {
    const cell = this.cells.get(cellKey(x, y, z));
    return cell ? cell.type : AIR;
  }

  cell(x, y, z) {
    return this.cells.get(cellKey(x, y, z)) || null;
  }

  solid(x, y, z) {
    return this.cells.has(cellKey(x, y, z));
  }

  get beaconTop() {
    return SHRINE.y + SHRINE.beaconHeight + 1;
  }

  // ---------------------------------------------------------------- mining and placing

  /** Break one cell. Cores come loose and are counted as carried; bedrock types refuse the pick. */
  mine(x, y, z) {
    const key = cellKey(x, y, z);
    const cell = this.cells.get(key);
    if (!cell) return null;
    const def = BLOCKS[cell.type];
    if (!def || !def.mineable) return { type: cell.type, refused: true };
    this.cells.delete(key);
    this.mined += 1;
    let tookCore = false;
    if (cell.type === CORE) {
      const core = this.cores.find((c) => !c.taken && c.x === x && c.y === y && c.z === z);
      if (core) core.taken = true;
      this.carried += 1;
      tookCore = true;
    }
    return { type: cell.type, core: tookCore };
  }

  /** Set one block from the hotbar. Refuses occupied cells. */
  place(x, y, z, type) {
    if (type === AIR || this.cells.has(cellKey(x, y, z))) return false;
    this.put(x, y, z, type, false);
    this.placed += 1;
    return true;
  }

  /** The empty socket at a cell, if any. */
  socketAt(x, y, z) {
    return this.sockets.find((s) => !s.lit && s.x === x && s.y === y && s.z === z) || null;
  }

  /** Click a carried core into a socket. Returns how many sockets are lit now, or -1 if refused. */
  setSocket(x, y, z) {
    const socket = this.socketAt(x, y, z);
    if (!socket || this.carried <= 0) return -1;
    socket.lit = true;
    this.carried -= 1;
    this.lit += 1;
    this.put(x, y, z, SOCKET_LIT, true);
    return this.lit;
  }

  get won() {
    return this.lit >= CONFIG.coresToWin;
  }

  // ---------------------------------------------------------------- the flip

  /**
   * Every cell a brace can reach is held; the rest is loose. Support flows sideways and against gravity
   * from ordinary blocks, and in all six directions from an anchor (the island keel, a brace, the beacon
   * or a socket). That single rule is the whole twist: brace your build or watch it leave.
   */
  supportSet() {
    const held = new Set();
    const queue = [];
    for (const [key, cell] of this.cells) {
      if (!cell.anchor) continue;
      held.add(key);
      queue.push(key);
    }
    for (let head = 0; head < queue.length; head++) {
      const key = queue[head];
      const cell = this.cells.get(key);
      if (!cell) continue;
      const dirs = cell.anchor ? ALL_SIDES : [[0, -this.gravity, 0], ...FLAT_SIDES];
      const { x, y, z } = parseKey(key);
      for (const [dx, dy, dz] of dirs) {
        const next = cellKey(x + dx, y + dy, z + dz);
        if (held.has(next)) continue;
        if (!this.cells.has(next)) continue;
        held.add(next);
        queue.push(next);
      }
    }
    return held;
  }

  /** Flip the pull: every block that no brace holds becomes a falling body. Returns the count. */
  flip() {
    this.gravity = -this.gravity;
    const held = this.supportSet();
    const loose = [];
    for (const [key, cell] of this.cells) {
      if (held.has(key)) continue;
      if (this.falling.length + loose.length >= CONFIG.maxFalling) break;
      loose.push(cell);
    }
    for (const cell of loose) {
      this.cells.delete(cellKey(cell.x, cell.y, cell.z));
      this.falling.push({
        type: cell.type,
        px: cell.x + 0.5,
        py: cell.y + 0.5,
        pz: cell.z + 0.5,
        vx: 0,
        vy: this.gravity * 0.6,
        vz: 0,
      });
    }
    return loose.length;
  }

  /** Add a little lateral drift so a loose cluster reads as a scatter, not a lift. */
  nudgeFalling(index) {
    const body = this.falling[index];
    if (!body) return;
    const a = index * 2.399963;
    body.vx += Math.cos(a) * 0.55;
    body.vz += Math.sin(a) * 0.55;
  }

  /** Move every loose block; a body that meets rock settles back into the grid. */
  stepFalling(dt) {
    if (this.falling.length === 0) return;
    const half = 0.5 - 0.002;
    const blocked = (px, py, pz) => {
      const x0 = Math.floor(px - half);
      const x1 = Math.floor(px + half);
      const y0 = Math.floor(py - half);
      const y1 = Math.floor(py + half);
      const z0 = Math.floor(pz - half);
      const z1 = Math.floor(pz + half);
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          for (let z = z0; z <= z1; z++) if (this.cells.has(cellKey(x, y, z))) return true;
        }
      }
      return false;
    };

    const alive = [];
    for (const body of this.falling) {
      body.vy += this.gravity * CONFIG.gravity * 0.9 * dt;
      body.vy = clamp(body.vy, -CONFIG.terminal, CONFIG.terminal);
      const dx = body.vx * dt;
      const dy = body.vy * dt;
      const dz = body.vz * dt;
      const nx = body.px + dx;
      if (!blocked(nx, body.py, body.pz)) body.px = nx; else body.vx = 0;
      const nz = body.pz + dz;
      if (!blocked(body.px, body.py, nz)) body.pz = nz; else body.vz = 0;
      const ny = body.py + dy;
      if (blocked(body.px, ny, body.pz)) {
        // Settle into the cell we are still standing in, when it is free.
        const cx = Math.floor(body.px);
        const cy = Math.floor(body.py);
        const cz = Math.floor(body.pz);
        if (!this.cells.has(cellKey(cx, cy, cz))) this.put(cx, cy, cz, body.type, false);
        body.vy = 0;
        continue;
      }
      body.py = ny;
      if (body.py < CONFIG.voidY || body.py > CONFIG.skyCeiling) continue;
      alive.push(body);
    }
    this.falling = alive;
  }
}

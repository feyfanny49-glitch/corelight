// Job: the living archipelago. Grows five named islands from the seed, hangs eight cores under their rock, raises
// the beacon and its eight sockets, and owns every rule that changes a cell: mining, placing, which blocks a flip
// may drop (support flood-fill), the blocks that fall and where they land, island clearing and the win/lose flags.
// It is the only module that writes `cells`, and it reports what happened as events for the score, HUD and sound.

import { CONFIG, ISLANDS, SHRINE } from './config.js';
import { TYPE, isBlock, isBrace, nameOf } from './blocks.js';
import { makeRng, noise2 } from './rng.js';
import { cellKey, clamp } from './math.js';

const DIRS = [
  [1, 0, 0], [-1, 0, 0],
  [0, 1, 0], [0, -1, 0],
  [0, 0, 1], [0, 0, -1],
];

export class World {
  constructor(seed = 7) {
    this.seed = seed >>> 0;
    this.cells = new Map();
    this.falling = [];
    this.cores = [];
    this.sockets = [];
    this.islands = [];
    this.islandsById = new Map();
    this.supported = new Set();
    this.events = [];
    this.gravity = 1; // 1 pulls down, -1 pulls up
    this.flips = 0;
    this.carried = 0;
    this.carriedCores = [];
    this.coresMined = 0;
    this.socketed = 0;
    this.mined = 0;
    this.placed = 0;
    this.islandsCleared = 0;
    this.islandsClearedNoDeath = 0;
    this.wardensDown = 0;
    this.chain = 0;
    this.bestChain = 0;
    this.deaths = 0;
    this.won = false;
    this.dirty = true;
    this.generate();
    this.rebuildSupport();
  }

  // ------------------------------------------------------------------ cells

  at(x, y, z) {
    return this.cells.get(cellKey(x, y, z));
  }

  has(x, y, z) {
    return this.cells.has(cellKey(x, y, z));
  }

  isSolid(x, y, z) {
    return this.cells.has(cellKey(x, y, z));
  }

  /** Write a cell without counting it as a placement: generation, the beacon and the wardens use this. */
  write(x, y, z, type, opts = {}) {
    if (!isBlock(type)) return null;
    const cell = {
      x, y, z,
      type,
      anchor: opts.anchor ?? false,
      fixed: opts.fixed ?? false,
      natural: opts.natural ?? false,
      core: opts.core ?? null,
      socket: opts.socket ?? null,
      loose: opts.loose ?? false,
      island: opts.island ?? 0,
      warden: opts.warden ?? 0,
    };
    this.cells.set(cellKey(x, y, z), cell);
    this.dirty = true;
    return cell;
  }

  /** Remove a cell by coordinates, no counters, no fallout: used by staging and by the wardens. */
  erase(x, y, z) {
    const cell = this.at(x, y, z);
    if (!cell) return null;
    this.cells.delete(cellKey(x, y, z));
    this.dirty = true;
    return cell;
  }

  // ------------------------------------------------------------------ generation

  generate() {
    for (const def of ISLANDS) this.growIsland(def);
    this.buildShrine();
    this.dirty = true;
  }

  /** One island: a disc whose rim thins out, a thin keel below it, and its cores hung under the rock. */
  growIsland(def) {
    const rng = makeRng(this.seed * 977 + def.id * 7919);
    const [cx, cy, cz] = def.center;
    const island = {
      id: def.id,
      name: def.name,
      def,
      center: { x: cx, y: cy, z: cz },
      radius: def.radius,
      depth: def.depth,
      top: cy + def.depth - 1,
      cellCount: 0,
      coreIds: [],
      socketedCores: 0,
      cleared: false,
      noDeath: true,
    };
    const reach = Math.ceil(def.radius) + 1;
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -reach; dz <= reach; dz++) {
        const rim = Math.hypot(dx, dz) + noise2(dx * 0.62, dz * 0.62, def.id * 3.1) * 0.85;
        if (rim > def.radius) continue;
        const edge = def.radius - rim;
        const thick = edge < 1.4 ? 2 : edge < 2.9 ? 3 : def.depth;
        for (let dy = 0; dy < thick; dy++) {
          const y = cy + dy;
          let type = def.body;
          if (dy === thick - 1) type = def.top;
          else if (dy === 0) type = def.under;
          else if (rng.chance(0.16)) type = def.accent;
          // The rock of an island is its own anchor: a flip never takes an island, only what you build on it.
          this.write(cx + dx, y, cz + dz, type, { anchor: true, natural: true, island: island.id });
          island.cellCount += 1;
        }
      }
    }
    // A short keel under the middle, so the bottom of an island reads as rock rather than a cut disc.
    for (let i = 0; i < 4; i++) {
      const kx = cx + rng.int(-2, 2);
      const kz = cz + rng.int(-2, 2);
      this.write(kx, cy - 1, kz, def.under, { anchor: true, natural: true, island: island.id });
      this.write(kx, cy - 2, kz, def.under, { anchor: true, natural: true, island: island.id });
    }
    this.islands.push(island);
    this.islandsById.set(island.id, island);
    for (let c = 0; c < def.cores; c++) this.hangCore(island, def, c, rng);
  }

  /** Hang one core: under the rock (anchored) on islands 1-4, floating free on THE UNMOORED. */
  hangCore(island, def, index, rng) {
    const id = this.cores.length;
    let cell = null;
    if (def.looseCores) {
      const angle = (index / Math.max(1, def.cores)) * Math.PI * 2 + 0.7;
      const x = Math.round(island.center.x + Math.cos(angle) * (def.radius * 0.45));
      const z = Math.round(island.center.z + Math.sin(angle) * (def.radius * 0.45));
      const y = island.center.y - 3;
      cell = this.write(x, y, z, TYPE.CRYSTAL, { core: id, island: island.id, loose: true });
      // A loose bracket of shell around it: it drifts away with the core the moment gravity turns.
      for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        this.write(x + ox, y, z + oz, TYPE.SHELL, { island: island.id, loose: true });
      }
    } else {
      const angle = (index / Math.max(1, def.cores)) * Math.PI * 2 + rng.float(0.3, 1.1);
      const reach = def.radius * rng.float(0.42, 0.62);
      const x = Math.round(island.center.x + Math.cos(angle) * reach);
      const z = Math.round(island.center.z + Math.sin(angle) * reach);
      const y = island.center.y - 1;
      cell = this.write(x, y, z, TYPE.CRYSTAL, { core: id, anchor: true, island: island.id });
    }
    if (!cell) return;
    this.cores.push({ id, island: island.id, x: cell.x, y: cell.y, z: cell.z, taken: false, socketed: false, loose: Boolean(def.looseCores) });
    island.coreIds.push(id);
  }

  /** The beacon on LANTERN ROCK: a slate dais, eight socket pedestals, and the obelisk they light. */
  buildShrine() {
    const { x, y, z, daisRadius, socketY } = SHRINE;
    const reach = Math.ceil(daisRadius);
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -reach; dz <= reach; dz++) {
        if (Math.hypot(dx, dz) > daisRadius) continue;
        this.write(x + dx, y, z + dz, TYPE.SLATE, { anchor: true, fixed: true, natural: true, island: 1 });
      }
    }
    SHRINE.socketRing.forEach(([ox, oz], index) => {
      const socket = { index, x: x + ox, y: socketY, z: z + oz, lit: false, coreId: null };
      this.write(socket.x, socket.y, socket.z, TYPE.SLATE, { anchor: true, fixed: true, socket: index, island: 1 });
      this.sockets.push(socket);
    });
    for (let oy = SHRINE.obeliskFrom; oy <= SHRINE.obeliskTo; oy++) {
      const type = oy === SHRINE.obeliskTo ? TYPE.EMBER : TYPE.SAND;
      this.write(x, oy, z, type, { anchor: true, fixed: true, island: 1 });
    }
  }

  // ------------------------------------------------------------------ support and the flip

  /**
   * Two floods decide what holds. First: a brace (or the beacon) bolts everything it touches into one structure, in
   * every direction, so a braced tower stands through any flip. Second: island rock holds what sits over it — a
   * natural anchor hands support all six ways, an ordinary block only on the level or against gravity, so a tower
   * built without a brace lets go the moment the sky turns over.
   */
  rebuildSupport() {
    const supported = new Set();
    const boltedStart = [];
    const naturalStart = [];
    for (const cell of this.cells.values()) {
      if (cell.type === TYPE.BRACE || cell.fixed) boltedStart.push(cell);
      else if (cell.anchor) naturalStart.push(cell);
    }
    const flood = (starters, allowDown) => {
      const seen = new Set();
      const queue = [];
      for (const cell of starters) {
        const k = cellKey(cell.x, cell.y, cell.z);
        if (seen.has(k)) continue;
        seen.add(k);
        queue.push(cell);
      }
      const fallDir = this.gravity === 1 ? -1 : 1;
      while (queue.length > 0) {
        const a = queue.pop();
        supported.add(cellKey(a.x, a.y, a.z));
        for (let i = 0; i < DIRS.length; i++) {
          const dir = DIRS[i];
          const nk = cellKey(a.x + dir[0], a.y + dir[1], a.z + dir[2]);
          if (seen.has(nk)) continue;
          const b = this.cells.get(nk);
          if (!b) continue;
          if (!allowDown(a, dir, fallDir)) continue;
          seen.add(nk);
          queue.push(b);
        }
      }
    };
    // A bolt holds the whole structure it is part of, whichever way gravity happens to point.
    flood(boltedStart, () => true);
    // Rock holds by hand: its own six neighbours, then only level or against gravity beyond that.
    flood(naturalStart, (a, dir, fallDir) => (a.anchor ? true : dir[1] !== fallDir));
    this.supported = supported;
    return supported;
  }

  isSupported(x, y, z) {
    return this.supported.has(cellKey(x, y, z));
  }

  /**
   * Turn the sky over. Every cell that no anchor reaches any more becomes a falling body moving the new way, and
   * the player's braced things stay exactly where they were. Returns how many blocks let go.
   */
  flip() {
    this.gravity = -this.gravity;
    this.flips += 1;
    const dropped = this.dropUnsupported(true);
    this.events.push({ type: 'flip', dropped, gravity: this.gravity });
    return dropped;
  }

  /**
   * Cut every unsupported cell loose and hand it to the falling pool. A flip also releases the loose cores that
   * float free of any rock; ordinary mining leaves them be, so THE UNMOORED's prize waits for gravity to turn.
   */
  dropUnsupported(forFlip = false) {
    this.rebuildSupport();
    const loose = [];
    for (const [key, cell] of this.cells) {
      if (this.supported.has(key) || cell.fixed) continue;
      if (cell.loose && !forFlip) continue;
      loose.push(cell);
    }
    for (const cell of loose) {
      this.cells.delete(cellKey(cell.x, cell.y, cell.z));
      this.falling.push({
        px: cell.x + 0.5,
        py: cell.y + 0.5,
        pz: cell.z + 0.5,
        lx: cell.x,
        ly: cell.y,
        lz: cell.z,
        v: 0,
        type: cell.type,
        core: cell.core,
        spawnX: cell.x,
        spawnY: cell.y,
        spawnZ: cell.z,
        island: cell.island,
        angle: 0,
        spin: (Math.random() - 0.5) * 2.4,
      });
    }
    if (loose.length > 0) this.dirty = true;
    return loose.length;
  }

  /** Advance every loose block along gravity, sub-stepped so nothing tunnels through a one-block floor. */
  stepFalling(dt) {
    if (this.falling.length === 0) return;
    const dir = this.gravity === 1 ? -1 : 1;
    const sub = 3;
    const h = dt / sub;
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const body = this.falling[i];
      body.v = clamp(body.v + CONFIG.gravity * 0.9 * h * sub, 0, 44);
      let done = false;
      for (let s = 0; s < sub && !done; s++) {
        body.py += dir * body.v * h;
        body.angle += body.spin * h;
        body.px += body.v * h * 0.04 * Math.sin(body.angle * 2);
        body.pz += body.v * h * 0.04 * Math.cos(body.angle * 2);
        const cx = Math.floor(body.px);
        const cy = Math.floor(body.py);
        const cz = Math.floor(body.pz);
        if (this.cells.has(cellKey(cx, cy, cz))) {
          this.settle(body);
          done = true;
          break;
        }
        body.lx = cx;
        body.ly = cy;
        body.lz = cz;
        if (body.py < CONFIG.voidY - 10 || body.py > CONFIG.skyCeiling + 14) {
          this.lostBody(body);
          done = true;
        }
      }
      if (done) this.falling.splice(i, 1);
      this.dirty = true;
    }
  }

  /** A falling block comes to rest in the last free cell it crossed. */
  settle(body) {
    const spots = [
      [body.lx, body.ly, body.lz],
      [body.lx, body.ly + (this.gravity === 1 ? 1 : -1), body.lz],
      [body.lx, body.ly - (this.gravity === 1 ? 1 : -1), body.lz],
    ];
    for (const [x, y, z] of spots) {
      if (this.cells.has(cellKey(x, y, z))) continue;
      const cell = this.write(x, y, z, body.type, { natural: true, island: body.island });
      if (body.core !== null && body.core !== undefined) {
        cell.core = body.core;
        cell.anchor = true;
        const core = this.cores[body.core];
        if (core) {
          core.x = x;
          core.y = y;
          core.z = z;
        }
      }
      this.events.push({ type: 'land', x, y, z, core: body.core ?? null });
      return;
    }
    this.lostBody(body);
  }

  /** A block that fell out of the world: an unclaimed core drifts back to where it hung, everything else is gone. */
  lostBody(body) {
    if (body.core === null || body.core === undefined) return;
    const core = this.cores[body.core];
    if (!core || core.taken) return;
    const spot = this.freeSpotNear(body.spawnX, body.spawnY, body.spawnZ);
    this.write(spot.x, spot.y, spot.z, TYPE.CRYSTAL, { core: core.id, island: core.island, loose: true });
    core.x = spot.x;
    core.y = spot.y;
    core.z = spot.z;
    this.events.push({ type: 'core-return', core: core.id, island: core.island });
  }

  /** The first cell in a small upward spiral that is free, so a returning core never lands inside rock. */
  freeSpotNear(x, y, z) {
    for (let r = 0; r < 7; r++) {
      for (const [ox, oy, oz] of [[0, 0, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 2, 0], [1, 1, 0], [-1, 1, 0]]) {
        const nx = x + ox * r;
        const ny = y + oy * (r > 0 ? 1 : 1);
        const nz = z + oz * r;
        if (!this.cells.has(cellKey(nx, ny, nz))) return { x: nx, y: ny, z: nz };
      }
    }
    return { x, y: y + 8, z };
  }

  // ------------------------------------------------------------------ mining and placing

  /** Break the block at a cell. Returns the cell, or null when there was nothing breakable there. */
  mine(x, y, z) {
    const key = cellKey(x, y, z);
    const cell = this.cells.get(key);
    if (!cell || cell.fixed) return null;
    this.cells.delete(key);
    this.mined += 1;
    this.dirty = true;
    if (cell.core !== null && cell.core !== undefined) {
      const core = this.cores[cell.core];
      if (core && !core.taken) {
        core.taken = true;
        this.carried += 1;
        this.carriedCores.push(core.id);
        this.coresMined += 1;
        this.events.push({ type: 'core-mined', core: core.id, island: core.island, carried: this.carried, name: nameOf(cell.type) });
      }
    }
    this.events.push({ type: 'mine', x, y, z, block: cell.type });
    const fallen = this.dropUnsupported(false);
    if (fallen > 0) this.events.push({ type: 'collapse', count: fallen });
    return cell;
  }

  /** Set a block. Returns the cell, or null when the cell was taken or the type unknown. */
  place(x, y, z, type) {
    if (!isBlock(type)) return null;
    if (this.cells.has(cellKey(x, y, z))) return null;
    const cell = this.write(x, y, z, type, { anchor: isBrace(type), island: this.islandAt(x, z)?.id ?? 0 });
    this.placed += 1;
    this.events.push({ type: 'place', x, y, z, block: type });
    return cell;
  }

  /** A warden's heart: a real core in the hand, credited to no island, so it can light a socket of its own. */
  awardCore(islandId = 0) {
    const id = this.cores.length;
    this.cores.push({ id, island: islandId, x: 0, y: 0, z: 0, taken: true, socketed: false, loose: false, warden: true });
    this.carried += 1;
    this.carriedCores.push(id);
    this.events.push({ type: 'core-awarded', core: id, carried: this.carried });
    return id;
  }

  /** Click a carried core into socket `index`. Returns the socket, or null when there is nothing to give. */
  socketCore(index) {
    const socket = this.sockets[index];
    if (!socket || socket.lit || this.carried <= 0) return null;
    const coreId = this.carriedCores.pop();
    const core = this.cores[coreId];
    socket.lit = true;
    socket.coreId = coreId;
    this.carried -= 1;
    this.socketed += 1;
    this.chain += 1;
    this.bestChain = Math.max(this.bestChain, this.chain);
    this.dirty = true;
    if (core) {
      core.socketed = true;
      const island = this.islandsById.get(core.island);
      if (island) {
        island.socketedCores += 1;
        if (!island.cleared && island.socketedCores >= island.coreIds.length) {
          island.cleared = true;
          this.islandsCleared += 1;
          if (island.noDeath) this.islandsClearedNoDeath += 1;
          this.events.push({ type: 'island', island: island.id, name: island.name, cleared: this.islandsCleared });
        }
      }
    }
    this.events.push({ type: 'socket', index, chain: this.chain, lit: this.socketed, core: coreId });
    if (this.socketed >= CONFIG.coresToWin) {
      this.won = true;
      this.events.push({ type: 'win', score: null });
    }
    return socket;
  }

  /** Landing with empty hands ends a socket chain; so does dying. */
  breakChain(reason = 'landed') {
    if (this.chain === 0) return;
    this.chain = 0;
    this.events.push({ type: 'chain-break', reason });
  }

  /** A fall into the void: one death, the chain is gone, and the caller shows the card. */
  die(cause = 'void') {
    this.deaths += 1;
    this.chain = 0;
    this.islands.forEach((island) => {
      island.noDeath = false;
    });
    this.events.push({ type: 'death', cause, deaths: this.deaths });
    return cause;
  }

  // ------------------------------------------------------------------ queries

  /**
   * The island whose footprint contains this column, nearest first, or null over open sky. Give it a height and
   * it also has to be the island that height belongs to, so a body under the archipelago names no island at all.
   */
  islandAt(x, z, y = null) {
    let best = null;
    let bestDistance = Infinity;
    for (const island of this.islands) {
      if (y !== null && (y < island.center.y - 4 || y > island.top + 5)) continue;
      const d = Math.hypot(x - island.center.x, z - island.center.z);
      if (d <= island.radius + 2.5 && d < bestDistance) {
        best = island;
        bestDistance = d;
      }
    }
    return best;
  }

  /** The island the player is standing over or nearest to, which the HUD names. */
  islandNear(point) {
    let best = this.islands[0];
    let bestDistance = Infinity;
    for (const island of this.islands) {
      const d = Math.hypot(point.x - island.center.x, point.z - island.center.z);
      if (d < bestDistance) {
        best = island;
        bestDistance = d;
      }
    }
    return best;
  }

  /** The nearest unlit socket, for the "carry it home" prompt and the autopilot. */
  nextSocket() {
    return this.sockets.find((socket) => !socket.lit) ?? null;
  }

  /**
   * A manual voxel march from the eye: step 0.06 of a block and report the first solid cell, with the empty cell
   * just before it so a placement knows which face was hit. Never a raycaster against instanced meshes.
   */
  raycast(origin, direction, maxDistance = CONFIG.player.reach) {
    const step = 0.06;
    let px = origin.x;
    let py = origin.y;
    let pz = origin.z;
    let last = null;
    let lastKey = '';
    for (let travelled = 0; travelled <= maxDistance; travelled += step) {
      px += direction.x * step;
      py += direction.y * step;
      pz += direction.z * step;
      const cx = Math.floor(px);
      const cy = Math.floor(py);
      const cz = Math.floor(pz);
      const k = cellKey(cx, cy, cz);
      if (k === lastKey) continue;
      lastKey = k;
      const cell = this.cells.get(k);
      if (cell) return { cell, x: cx, y: cy, z: cz, previous: last, distance: travelled };
      last = { x: cx, y: cy, z: cz };
    }
    return null;
  }

  /** How many cores this island still has in the rock. */
  coresLeftOn(islandId) {
    return this.cores.filter((core) => core.island === islandId && !core.taken).length;
  }

  /** The run's live numbers, in the shape the feats and the HUD read. */
  stats() {
    return {
      mined: this.mined,
      placed: this.placed,
      coresMined: this.coresMined,
      coresSocketed: this.socketed,
      socketed: this.socketed,
      carried: this.carried,
      flips: this.flips,
      chain: this.chain,
      bestChain: this.bestChain,
      islandsCleared: this.islandsCleared,
      islandsClearedNoDeath: this.islandsClearedNoDeath,
      wardensDown: this.wardensDown,
      deaths: this.deaths,
      won: this.won,
      gravity: this.gravity,
      falling: this.falling.length,
    };
  }

  /** Hand over everything that happened since the last call. */
  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }
}

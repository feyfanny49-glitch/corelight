// Job: the living archipelago. Grows six named islands from the seed, each with its own weather front, hangs ten
// cores under (or free of) their rock, raises the beacon and its ten sockets, and owns every rule that changes a
// cell: mining, placing, the support flood that decides what a flip takes, falling bodies, island clearing, and
// the win/lose counters. It is the only module that writes `cells`; everything else listens to its events.

import { CONFIG, ISLANDS, SHRINE, SOCKET_RING } from './config.js';
import { TYPE, isBlock } from './blocks.js';
import { makeRng, noise2 } from './rng.js';
import { cellKey, clamp, dist } from './math.js';
import { WARDEN_DEFS } from './config.js';

const NEIGHBORS = [
  [1, 0, 0], [-1, 0, 0],
  [0, 1, 0], [0, -1, 0],
  [0, 0, 1], [0, 0, -1],
];

export class World {
  constructor(seed = 7, trial = 'DRIFT') {
    this.seed = seed >>> 0;
    this.trial = trial;
    this.cells = new Map();
    this.falling = [];
    this.cores = [];
    this.sockets = [];
    this.islands = [];
    this.islandsById = new Map();
    this.supported = new Set();
    this.unsupported = [];
    this.events = [];
    this.gravity = 1;
    this.flips = 0;
    this.carried = [];
    this.mined = 0;
    this.placed = 0;
    this.deaths = 0;
    this.coresMined = 0;
    this.socketed = 0;
    this.islandsCleared = 0;
    this.wardensDown = 0;
    this.shardsCollected = 0;
    this.won = false;
    this.wardenBodies = [];
    this.version = 0;
    this.upgrades = null;
    this.extraSocketOpen = false;
    this.generate();
    this.rebuildSupport(true);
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

  write(x, y, z, type, opts = {}) {
    if (!isBlock(type)) return null;
    const cell = {
      x, y, z,
      type,
      anchor: opts.anchor ?? false,
      fixed: opts.fixed ?? false,
      natural: opts.natural ?? false,
      loose: opts.loose ?? false,
      island: opts.island ?? 0,
      core: opts.core ?? null,
      socket: opts.socket ?? null,
      warden: opts.warden ?? 0,
      tether: opts.tether ?? 0,
      brace: opts.brace ?? false,
    };
    this.cells.set(cellKey(x, y, z), cell);
    this.version += 1;
    return cell;
  }

  erase(x, y, z) {
    const cell = this.at(x, y, z);
    if (!cell) return null;
    this.cells.delete(cellKey(x, y, z));
    this.version += 1;
    return cell;
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  // ------------------------------------------------------------------ generation

  generate() {
    for (const def of ISLANDS) this.growIsland(def);
    this.buildShrine();
    for (const w of WARDEN_DEFS) this.buildWarden(w);
    this.dirty = true;
  }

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
      cores: [],
      coresTaken: 0,
      coresSocketed: 0,
      cleared: false,
      noDeath: true,
      cellCount: 0,
    };
    const reach = Math.ceil(def.radius) + 1;
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -reach; dz <= reach; dz++) {
        const rim = Math.hypot(dx, dz) + (noise2(dx * 0.58, dz * 0.58, def.id * 3.1) - 0.5) * 1.7;
        if (rim > def.radius) continue;
        const edge = def.radius - rim;
        const thick = edge < 1.3 ? 2 : edge < 2.7 ? 3 : def.depth;
        for (let dy = 0; dy < thick; dy++) {
          let type = def.body;
          if (dy === thick - 1) type = def.top;
          else if (dy === 0) type = def.under;
          else if (rng.chance(0.14)) type = def.accent;
          this.write(cx + dx, cy + dy, cz + dz, type, { anchor: true, natural: true, island: def.id });
          island.cellCount += 1;
        }
      }
    }
    // A short keel so the underside reads as rock rather than a cut disc, and gives the tether something to bite.
    for (let i = 0; i < 5; i++) {
      const kx = cx + rng.int(-2, 2);
      const kz = cz + rng.int(-2, 2);
      this.write(kx, cy - 1, kz, def.under, { anchor: true, natural: true, island: def.id });
      this.write(kx, cy - 2, kz, def.under, { anchor: true, natural: true, island: def.id });
    }
    this.islands.push(island);
    this.islandsById.set(island.id, island);
    for (let c = 0; c < def.cores; c++) this.hangCore(island, def, c, rng);
  }

  /** Cores hang under the rock, except on STORMHEART where all of them float free: a flip drops them. */
  hangCore(island, def, index, rng) {
    const id = this.cores.length;
    let cell = null;
    const angle = (index / Math.max(1, def.cores)) * Math.PI * 2 + rng.float(0.4, 1.2);
    if (def.looseCores) {
      const reach = def.radius * rng.float(0.5, 0.75);
      const x = Math.round(island.center.x + Math.cos(angle) * reach);
      const z = Math.round(island.center.z + Math.sin(angle) * reach);
      const y = island.top + 3;
      cell = this.write(x, y, z, TYPE.CRYSTAL, { core: id, island: island.id, loose: true });
      for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        this.write(x + ox, y, z + oz, TYPE.SHELL, { island: island.id, loose: true });
      }
    } else {
      const reach = def.radius * rng.float(0.4, 0.62);
      const x = Math.round(island.center.x + Math.cos(angle) * reach);
      const z = Math.round(island.center.z + Math.sin(angle) * reach);
      const y = island.center.y - 1;
      cell = this.write(x, y, z, TYPE.CRYSTAL, { core: id, anchor: true, natural: true, island: island.id });
    }
    if (!cell) return;
    const core = {
      id, island: island.id, x: cell.x, y: cell.y, z: cell.z, taken: false, socketed: false,
      loose: Boolean(def.looseCores), home: { x: cell.x, y: cell.y, z: cell.z },
    };
    this.cores.push(core);
    island.cores.push(id);
  }

  buildShrine() {
    const { x, y, z, daisRadius } = SHRINE;
    const reach = Math.ceil(daisRadius);
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -reach; dz <= reach; dz++) {
        if (Math.hypot(dx, dz) > daisRadius) continue;
        this.write(x + dx, y, z + dz, TYPE.SLATE, { anchor: true, fixed: true, natural: true, island: 1 });
      }
    }
    for (let i = 0; i < 10; i++) {
      const ring = SOCKET_RING[i];
      this.write(ring.x, SHRINE.socketY - 1, ring.z, TYPE.MOSS, { anchor: true, fixed: true, natural: true, island: 1 });
      this.write(ring.x, SHRINE.socketY, ring.z, TYPE.SLATE, {
        anchor: true, fixed: true, socket: i, island: 1,
      });
      this.sockets.push({ index: i, x: ring.x, y: SHRINE.socketY, z: ring.z, lit: false, coreId: null, cellKey: cellKey(ring.x, SHRINE.socketY, ring.z) });
    }
    for (let oy = SHRINE.obeliskFrom; oy <= SHRINE.obeliskTo; oy++) {
      const type = oy === SHRINE.obeliskTo ? TYPE.EMBER : TYPE.SAND;
      this.write(x, oy, z, type, { anchor: true, fixed: true, island: 1 });
    }
  }

  /** Open the eleventh socket, granted by the EXTRA SOCKET draft. */
  openExtraSocket() {
    if (this.extraSocketOpen) return;
    this.extraSocketOpen = true;
    const ring = SOCKET_RING[10];
    this.write(ring.x, SHRINE.socketY, ring.z, TYPE.MOSS, { anchor: true, fixed: true, socket: 10, island: 1 });
    this.sockets.push({ index: 10, x: ring.x, y: SHRINE.socketY, z: ring.z, lit: false, coreId: null, cellKey: cellKey(ring.x, SHRINE.socketY, ring.z) });
    this.emit('socket-open', { index: 10 });
  }

  // ------------------------------------------------------------------ support and the flip

  /**
   * What holds. Anchors (island rock, the beacon) and braces seed the supported set. Support flows away from
   * gravity: with gravity pulling down, a cell holds the one above it; flipped, it holds the one below. A brace
   * additionally bolts its whole built structure in every direction, which is why a braced tower stands through
   * a flip and a plain one does not.
   */
  rebuildSupport(silent = false) {
    const sup = new Set();
    const queue = [];
    const solid = this.cells;

    for (const cell of solid.values()) {
      if (cell.warden || cell.tether) continue;
      if (cell.anchor || cell.fixed) {
        sup.add(cellKey(cell.x, cell.y, cell.z));
        queue.push(cell);
      }
    }

    // Braces: flood their structure in all directions, through built (non-natural) cells only.
    const braceSeen = new Set();
    for (const cell of solid.values()) {
      if (cell.warden || cell.tether) continue;
      if (cell.type !== TYPE.BRACE) continue;
      const startKey = cellKey(cell.x, cell.y, cell.z);
      if (braceSeen.has(startKey)) continue;
      const stack = [cell];
      braceSeen.add(startKey);
      while (stack.length) {
        const c = stack.pop();
        const ck = cellKey(c.x, c.y, c.z);
        if (!sup.has(ck)) {
          sup.add(ck);
          queue.push(c);
        }
        for (const [dx, dy, dz] of NEIGHBORS) {
          const n = solid.get(cellKey(c.x + dx, c.y + dy, c.z + dz));
          if (!n || n.warden || n.tether || n.natural) continue;
          const nk = cellKey(n.x, n.y, n.z);
          if (braceSeen.has(nk)) continue;
          braceSeen.add(nk);
          stack.push(n);
        }
      }
    }

    // Directional flood, away from the pull.
    const down = this.gravity > 0;
    while (queue.length) {
      const c = queue.pop();
      for (const [dx, dy, dz] of NEIGHBORS) {
        if (down ? dy < 0 : dy > 0) continue;
        const n = solid.get(cellKey(c.x + dx, c.y + dy, c.z + dz));
        if (!n || n.warden || n.tether) continue;
        const nk = cellKey(n.x, n.y, n.z);
        if (sup.has(nk)) continue;
        sup.add(nk);
        queue.push(n);
      }
    }

    this.supported = sup;
    const loose = [];
    for (const cell of solid.values()) {
      if (cell.anchor || cell.fixed || cell.warden || cell.tether) continue;
      if (!sup.has(cellKey(cell.x, cell.y, cell.z))) loose.push(cell);
    }
    this.unsupported = loose;
    if (!silent) this.version += 1;
  }

  isSupportedCell(cell) {
    return this.supported.has(cellKey(cell.x, cell.y, cell.z));
  }

  /** F turns the pull over. Everything the support flood no longer reaches becomes a falling body. */
  flip() {
    this.gravity *= -1;
    this.flips += 1;
    this.rebuildSupport(true);
    const bodies = [];
    const doomed = [];
    for (const cell of this.cells.values()) {
      if (cell.anchor || cell.fixed || cell.socket !== null || cell.warden || cell.tether) continue;
      if (cell.core !== null) {
        // cores are never taken by a flip silently: they fall as cores and can be caught or lost
        doomed.push(cell);
        continue;
      }
      if (this.supported.has(cellKey(cell.x, cell.y, cell.z))) continue;
      doomed.push(cell);
    }
    for (const cell of doomed) {
      this.cells.delete(cellKey(cell.x, cell.y, cell.z));
      const core = cell.core !== null ? this.cores[cell.core] : null;
      // A deterministic shove sideways and a slightly different speed per block, so a column lets go as a cloud
      // of shards instead of falling in formation.
      const jitter = Math.sin(cell.x * 12.9898 + cell.y * 43.128 + cell.z * 78.233) * 43758.5453;
      const j = jitter - Math.floor(jitter);
      const j2 = (j * 7.31) % 1;
      const body = {
        type: cell.type,
        x: cell.x,
        y: cell.y,
        z: cell.z,
        vx: (j - 0.5) * 2.4,
        vz: (j2 - 0.5) * 2.4,
        vy: 1.2 + j2 * 2.2,
        core: core ? core.id : null,
        loose: cell.loose,
        age: 0,
        trail: 0,
      };
      this.falling.push(body);
      bodies.push(body);
      if (core) {
        core.x = cell.x;
        core.y = cell.y;
        core.z = cell.z;
        core.falling = true;
      }
    }
    this.version += 1;
    this.emit('flip', { gravity: this.gravity, falling: bodies.length });
    this.rebuildSupport();
    return { gravity: this.gravity, falling: bodies.length };
  }

  update(dt) {
    if (!this.falling.length) {
      this.updateRespawns(dt);
      return;
    }
    const G = 34;
    const g = this.gravity;
    const landed = [];
    const keep = [];
    for (const body of this.falling) {
      body.age += dt;
      body.vy += G * dt * (g > 0 ? -1 : 1);
      body.x += (body.vx || 0) * dt;
      body.z += (body.vz || 0) * dt;
      const prevY = body.y;
      let ny = body.y + body.vy * dt;
      const step = g > 0 ? -0.06 : 0.06;
      let settled = false;
      let y = body.y;
      const guard = 90;
      for (let i = 0; i < guard; i++) {
        if (g > 0 ? y <= ny : y >= ny) break;
        y += step;
        const bx = Math.round(body.x);
        const bz = Math.round(body.z);
        const nextY = g > 0 ? Math.floor(y) : Math.ceil(y);
        if (this.isSolid(bx, nextY, bz)) {
          settled = true;
          break;
        }
      }
      if (settled) {
        body.y = prevY;
        landed.push(body);
        continue;
      }
      body.y = ny;
      if (body.y < CONFIG.voidY || body.y > CONFIG.ceilingY) {
        if (body.core !== null) {
          const core = this.cores[body.core];
          if (core) {
            core.falling = true;
            core.respawnAt = 2.2;
            this.emit('core-lost', { x: body.x, y: body.y, z: body.z });
          }
        }
        continue;
      }
      keep.push(body);
    }
    this.falling = keep;
    if (landed.length) {
      for (const body of landed) {
        const bx = Math.round(body.x);
        const by = Math.round(body.y);
        const bz = Math.round(body.z);
        const cell = this.write(bx, by, bz, body.type, {
          island: 0, natural: false, loose: true,
        });
        if (cell && body.core !== null) {
          const core = this.cores[body.core];
          if (core) {
            cell.core = core.id;
            core.x = bx; core.y = by; core.z = bz;
            core.falling = false;
            core.respawnAt = 0;
          }
        }
        this.emit('land', { x: bx, y: by, z: bz });
      }
      this.rebuildSupport();
    }
    this.updateRespawns(dt);
    this.rebuildSupport();
  }

  /** Cores that fell into the void drift back after a moment, so a run can still be won. */
  updateRespawns(dt) {
    for (const core of this.cores) {
      if (!core.respawnAt) continue;
      core.respawnAt -= dt;
      if (core.respawnAt > 0) continue;
      core.respawnAt = 0;
      if (core.taken || core.socketed) continue;
      const cell = this.write(core.home.x, core.home.y, core.home.z, TYPE.CRYSTAL, {
        core: core.id, island: core.island, loose: true,
      });
      if (cell) {
        core.x = core.home.x;
        core.y = core.home.y;
        core.z = core.home.z;
        core.falling = false;
        this.emit('core-return', { x: core.x, y: core.y, z: core.z });
      }
    }
  }

  // ------------------------------------------------------------------ mining and placing

  mine(x, y, z) {
    const cell = this.at(x, y, z);
    if (!cell) return null;
    if (cell.socket !== null) return { blocked: 'socket' };
    if (cell.fixed) return { blocked: 'beacon' };
    this.erase(x, y, z);
    this.mined += 1;
    const result = { type: cell.type, core: null, warden: cell.warden, tether: cell.tether, x, y, z };
    if (cell.core !== null) {
      const core = this.cores[cell.core];
      if (core && !core.taken) {
        core.taken = true;
        core.falling = false;
        this.carried.push({ island: core.island, id: core.id, from: 'core' });
        this.coresMined += 1;
        const island = this.islandsById.get(core.island);
        if (island) island.coresTaken += 1;
        result.core = core.id;
        this.emit('core-mined', { island: core.island, x, y, z });
      }
    }
    this.rebuildSupport();
    this.emit('mine', { x, y, z, type: cell.type });
    return result;
  }

  place(x, y, z, type, opts = {}) {
    if (!isBlock(type)) return null;
    if (this.has(x, y, z)) return null;
    if (this.cells.size >= CONFIG.maxCells) return null;
    const brace = type === TYPE.BRACE || Boolean(this.upgrades && this.upgrades.has('REINFORCE'));
    const cell = this.write(x, y, z, type, {
      island: 0, natural: false, brace, loose: brace ? false : true,
    });
    this.placed += 1;
    this.rebuildSupport();
    this.emit('place', { x, y, z, type, brace });
    return cell;
  }

  nearestSocket(px, py, pz, reach = 4.4) {
    let best = null;
    let bestD = reach;
    for (const socket of this.sockets) {
      if (socket.lit) continue;
      const d = dist(px, py, pz, socket.x + 0.5, socket.y + 0.5, socket.z + 0.5);
      if (d < bestD) {
        bestD = d;
        best = socket;
      }
    }
    return best;
  }

  socketCore(socket) {
    if (!socket || socket.lit || !this.carried.length) return null;
    // A warden's bonus core never displaces an island core: islands clear first, bonus cores fill what is left.
    let pickIndex = this.carried.findIndex((c) => c.island > 0);
    if (pickIndex < 0) pickIndex = 0;
    const carried = this.carried.splice(pickIndex, 1)[0];
    socket.lit = true;
    socket.coreId = carried.id;
    this.socketed += 1;
    const core = this.cores[carried.id];
    if (core) core.socketed = true;
    const island = this.islandsById.get(carried.island);
    let cleared = null;
    if (island) {
      island.coresSocketed += 1;
      if (!island.cleared && island.coresSocketed >= island.cores.length) {
        island.cleared = true;
        this.islandsCleared += 1;
        cleared = island;
        this.emit('island-cleared', { island: island.id, name: island.name });
      }
    }
    this.emit('socket', { index: socket.index, island: carried.island, x: socket.x, y: socket.y, z: socket.z, cleared: Boolean(cleared) });
    if (this.socketed >= 10 && !this.won) {
      this.won = true;
      this.emit('win', {});
    }
    return { socket, carried, cleared };
  }

  addCarriedCore(island = 0, from = 'warden') {
    this.carried.push({ island, id: -1, from });
  }

  // ------------------------------------------------------------------ wardens' bodies

  buildWarden(def) {
    const island = this.islandsById.get(def.island);
    if (!island) return;
    const rng = makeRng(this.seed * 131 + def.id * 977);
    const x = Math.round(island.center.x + rng.float(-2, 2));
    const z = Math.round(island.center.z + rng.float(-2, 2));
    const eyeY = island.top + (def.boss ? 5.6 : 4.4);
    const shellKeys = [];
    const shellCells = [];
    const put = (sx, sy, sz) => {
      if (this.at(sx, sy, sz)) return;
      const cell = this.write(sx, sy, sz, TYPE.SHELL, {
        warden: def.id, island: island.id, natural: false, loose: false,
      });
      if (cell) {
        shellKeys.push(cellKey(sx, sy, sz));
        shellCells.push({ x: sx, y: sy, z: sz });
      }
    };
    const ring = def.boss ? 10 : 7;
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * Math.PI * 2;
      const r = def.boss ? 2.8 : 2.05;
      put(x + Math.round(Math.cos(a) * r), Math.round(eyeY + Math.sin(a) * r * 0.75), z);
    }
    if (def.shells > ring) {
      for (let i = ring; i < def.shells; i++) {
        const a = ((i - ring) / Math.max(1, def.shells - ring)) * Math.PI * 2 + 0.6;
        put(x + Math.round(Math.cos(a) * 0.9), Math.round(eyeY + (def.boss ? 1.7 : 1.2)), z + Math.round(Math.sin(a) * 0.9));
      }
    }
    // The tether: a visible brace chain from the warden's shell down to the island's top stone.
    const tether = [];
    const tetherBottom = island.top + 1;
    for (let ty = tetherBottom; ty < Math.round(eyeY) - 1; ty++) {
      if (this.at(x, ty, z)) continue;
      const cell = this.write(x, ty, z, TYPE.BRACE, {
        warden: 0, tether: def.id, island: island.id, natural: false, brace: false,
      });
      if (cell) tether.push(cellKey(x, ty, z));
    }
    const body = {
      id: def.id,
      def,
      island: def.island,
      x, z,
      y: eyeY,
      baseY: eyeY,
      shellKeys,
      shellCells,
      tetherKeys: tether,
      tetherCut: 0,
      patrol: rng.float(0, Math.PI * 2),
      phase: rng.float(0, 6),
      charge: 0,
      chargeDir: null,
      falling: false,
      down: false,
      downTimer: 0,
      vy: 0,
      shake: 0,
    };
    this.wardenBodies.push(body);
    return body;
  }

  removeWardenBody(body) {
    for (const key of body.shellKeys) {
      const cell = this.cells.get(key);
      if (cell && cell.warden === body.id) this.cells.delete(key);
    }
    for (const key of body.tetherKeys) {
      const cell = this.cells.get(key);
      if (cell && cell.tether === body.id) this.cells.delete(key);
    }
    this.version += 1;
    this.rebuildSupport();
  }

  // ------------------------------------------------------------------ state

  islandAt(px, py, pz) {
    let best = this.islands[0];
    let bestD = Infinity;
    for (const island of this.islands) {
      const d = dist(px, py, pz, island.center.x, island.top + 1, island.center.z);
      if (d < bestD) {
        bestD = d;
        best = island;
      }
    }
    return best;
  }

  weatherKeyAt(px, py, pz) {
    if (this.trial === 'ECLIPSE') return 'ECLIPSE';
    return this.islandAt(px, py, pz).def.weather;
  }

  islandIndex(id) {
    return this.islands.findIndex((i) => i.id === id) + 1;
  }

  spawnPoint() {
    const isle = this.islands[0];
    return { x: isle.center.x + 0.5, y: isle.top + 2.2, z: isle.center.z + 6.5 };
  }

  loseCoreOnDeath() {
    const lost = this.carried.length;
    this.carried.length = 0;
    return lost;
  }

  markDeath() {
    this.deaths += 1;
    const isle = this.islandAt(this.playerX ?? 0, this.playerY ?? 0, this.playerZ ?? 0);
    if (isle) isle.noDeath = false;
  }
}

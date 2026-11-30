// Job: the archipelago and every rule that changes a cell. It grows six named islands from the seed, hangs ten cores
// from their rock, raises the beacon and its sockets, and owns mining, placing, the brace/anchor support flood, the
// flip that turns unsupported rock into falling bodies, island clearing and the win/lose counters. Nothing else writes
// `cells`; every other module listens to the events queued here.

import { CONFIG, ISLANDS, SHRINE, SOCKET_RING, WARDEN_DEFS } from './config.js';
import { TYPE, isBlock } from './blocks.js';
import { makeRng, noise2 } from './rng.js';
import { cellKey, dist } from './math.js';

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
    this.cores = [];
    this.sockets = [];
    this.islands = [];
    this.islandsById = new Map();
    this.wardenBodies = [];
    this.falling = [];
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
    this.extraSocketOpen = false;
    this.upgrades = null;
    this.version = 0;
    this.build();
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

  build() {
    for (const def of ISLANDS) this.growIsland(def);
    this.raiseShrine();
    for (const def of WARDEN_DEFS) this.buildWarden(def);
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
        const wobble = (noise2(dx * 0.58, dz * 0.58, def.id * 3.1) - 0.5) * 1.7;
        const rim = Math.hypot(dx, dz) + wobble;
        if (rim > def.radius) continue;
        const toEdge = def.radius - rim;
        // The rim thins to two blocks, so the silhouette reads as a broken plate and not a stamped disc.
        const thickness = toEdge < 1.3 ? 2 : toEdge < 2.7 ? 3 : def.depth;
        for (let dy = 0; dy < thickness; dy++) {
          let type = def.body;
          if (dy === thickness - 1) type = def.top;
          else if (dy === 0) type = def.under;
          else if (rng.chance(0.14)) type = def.accent;
          this.write(cx + dx, cy + dy, cz + dz, type, { anchor: true, natural: true, island: def.id });
          island.cellCount += 1;
        }
      }
    }
    // A short keel: the underside should look like torn rock, and it gives each tether a stone to bite.
    for (let i = 0; i < 5; i++) {
      const kx = cx + rng.int(-2, 2);
      const kz = cz + rng.int(-2, 2);
      this.write(kx, cy - 1, kz, def.under, { anchor: true, natural: true, island: def.id });
      this.write(kx, cy - 2, kz, def.under, { anchor: true, natural: true, island: def.id });
    }
    this.islands.push(island);
    this.islandsById.set(island.id, island);
    for (let i = 0; i < def.cores; i++) this.hangCore(island, def, i, rng);
  }

  /**
   * A core is a crystal cell under the rock, or — on STORMHEART — a crystal floating in a shell cage above it.
   * The free kind is why island six is the twist's peak: a flip drops every core still hanging there.
   */
  hangCore(island, def, index, rng) {
    const id = this.cores.length;
    const angle = (index / Math.max(1, def.cores)) * Math.PI * 2 + rng.float(0.4, 1.2);
    let cell = null;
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
      id, island: island.id, x: cell.x, y: cell.y, z: cell.z,
      taken: false, socketed: false, falling: false, respawnAt: 0,
      loose: Boolean(def.looseCores),
      home: { x: cell.x, y: cell.y, z: cell.z },
    };
    this.cores.push(core);
    island.cores.push(id);
  }

  raiseShrine() {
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
      this.write(ring.x, SHRINE.socketY, ring.z, TYPE.SLATE, { anchor: true, fixed: true, socket: i, island: 1 });
      this.sockets.push({
        index: i, x: ring.x, y: SHRINE.socketY, z: ring.z,
        lit: false, coreId: null, key: cellKey(ring.x, SHRINE.socketY, ring.z),
      });
    }
    for (let oy = SHRINE.obeliskFrom; oy <= SHRINE.obeliskTo; oy++) {
      this.write(x, oy, z, oy === SHRINE.obeliskTo ? TYPE.EMBER : TYPE.SAND, { anchor: true, fixed: true, island: 1 });
    }
  }

  /** The EXTRA SOCKET draft opens the eleventh ring stone; it accepts a core like any other. */
  openExtraSocket() {
    if (this.extraSocketOpen) return;
    this.extraSocketOpen = true;
    const ring = SOCKET_RING[10];
    this.write(ring.x, SHRINE.socketY, ring.z, TYPE.MOSS, { anchor: true, fixed: true, socket: 10, island: 1 });
    this.sockets.push({
      index: 10, x: ring.x, y: SHRINE.socketY, z: ring.z,
      lit: false, coreId: null, key: cellKey(ring.x, SHRINE.socketY, ring.z),
    });
    this.emit('socket-open', { index: 10 });
  }

  // ------------------------------------------------------------------ support and the flip

  /**
   * Recompute what holds. Anchors (island rock, the beacon) seed the supported set; support then flows away from the
   * current pull, meaning a cell carries the one behind it. A BRACE additionally bolts its whole built structure in
   * every direction, which is exactly why a braced tower survives a flip and a plain stack does not.
   */
  rebuildSupport(silent = false) {
    const supported = new Set();
    const queue = [];

    for (const cell of this.cells.values()) {
      if (cell.warden || cell.tether) continue;
      if (cell.anchor || cell.fixed) {
        supported.add(cellKey(cell.x, cell.y, cell.z));
        queue.push(cell);
      }
    }

    // Braces flood through built cells only, so a brace can never anchor natural rock.
    const braced = new Set();
    for (const cell of this.cells.values()) {
      if (cell.type !== TYPE.BRACE || cell.warden || cell.tether) continue;
      const start = cellKey(cell.x, cell.y, cell.z);
      if (braced.has(start)) continue;
      const stack = [cell];
      braced.add(start);
      while (stack.length) {
        const c = stack.pop();
        const key = cellKey(c.x, c.y, c.z);
        if (!supported.has(key)) {
          supported.add(key);
          queue.push(c);
        }
        for (const [dx, dy, dz] of NEIGHBORS) {
          const next = this.cells.get(cellKey(c.x + dx, c.y + dy, c.z + dz));
          if (!next || next.warden || next.tether || next.natural) continue;
          const nextKey = cellKey(next.x, next.y, next.z);
          if (braced.has(nextKey)) continue;
          braced.add(nextKey);
          stack.push(next);
        }
      }
    }

    const pullDown = this.gravity > 0;
    while (queue.length) {
      const c = queue.pop();
      for (const [dx, dy, dz] of NEIGHBORS) {
        if (pullDown ? dy < 0 : dy > 0) continue;
        const next = this.cells.get(cellKey(c.x + dx, c.y + dy, c.z + dz));
        if (!next || next.warden || next.tether) continue;
        const key = cellKey(next.x, next.y, next.z);
        if (supported.has(key)) continue;
        supported.add(key);
        queue.push(next);
      }
    }

    this.supported = supported;
    const loose = [];
    for (const cell of this.cells.values()) {
      if (cell.anchor || cell.fixed || cell.warden || cell.tether) continue;
      if (!supported.has(cellKey(cell.x, cell.y, cell.z))) loose.push(cell);
    }
    this.unsupported = loose;
    if (!silent) this.version += 1;
  }

  isSupportedCell(cell) {
    return this.supported.has(cellKey(cell.x, cell.y, cell.z));
  }

  /** F. The pull turns over, and every cell the flood no longer reaches becomes a body. */
  flip() {
    this.gravity *= -1;
    this.flips += 1;
    this.rebuildSupport(true);
    const doomed = [];
    for (const cell of this.cells.values()) {
      if (cell.anchor || cell.fixed || cell.socket !== null || cell.warden || cell.tether) continue;
      if (cell.core !== null) {
        doomed.push(cell);
        continue;
      }
      if (this.supported.has(cellKey(cell.x, cell.y, cell.z))) continue;
      doomed.push(cell);
    }
    let falling = 0;
    for (const cell of doomed) {
      this.cells.delete(cellKey(cell.x, cell.y, cell.z));
      const core = cell.core !== null ? this.cores[cell.core] : null;
      // A deterministic sideways shove per cell, so a wall lets go as a cloud instead of in formation.
      const jitter = Math.sin(cell.x * 12.9898 + cell.y * 43.128 + cell.z * 78.233) * 43758.5453;
      const j = jitter - Math.floor(jitter);
      const j2 = (j * 7.31) % 1;
      this.falling.push({
        type: cell.type,
        x: cell.x, y: cell.y, z: cell.z,
        vx: (j - 0.5) * 2.4,
        vy: 1.2 + j2 * 2.2,
        vz: (j2 - 0.5) * 2.4,
        core: core ? core.id : null,
        age: 0,
      });
      falling += 1;
      if (core) {
        core.x = cell.x;
        core.y = cell.y;
        core.z = cell.z;
        core.falling = true;
      }
    }
    this.version += 1;
    this.emit('flip', { gravity: this.gravity, falling });
    this.rebuildSupport();
    return { gravity: this.gravity, falling };
  }

  update(dt) {
    const landed = [];
    if (this.falling.length) {
      const keep = [];
      const dir = this.gravity > 0 ? -1 : 1;
      for (const body of this.falling) {
        body.age += dt;
        body.vy += 34 * dt * (this.gravity > 0 ? -1 : 1);
        body.x += body.vx * dt;
        body.z += body.vz * dt;
        const bx = Math.round(body.x);
        const bz = Math.round(body.z);
        let y = body.y;
        const dy = body.vy * dt;
        const steps = Math.max(1, Math.ceil(Math.abs(dy) / 0.08));
        let blocked = false;
        for (let i = 0; i < steps; i++) {
          if (this.isSolid(bx, Math.round(y) + dir, bz)) {
            blocked = true;
            break;
          }
          y += dy / steps;
        }
        if (blocked) {
          body.y = Math.round(y);
          landed.push(body);
          continue;
        }
        body.y = y;
        if (body.y < CONFIG.voidY || body.y > CONFIG.ceilingY) {
          const core = body.core !== null ? this.cores[body.core] : null;
          if (core) {
            core.falling = true;
            core.respawnAt = 2.2;
            this.emit('core-lost', { x: body.x, y: body.y, z: body.z });
          }
          continue;
        }
        keep.push(body);
      }
      this.falling = keep;
      for (const body of landed) {
        const bx = Math.round(body.x);
        const by = Math.round(body.y);
        const bz = Math.round(body.z);
        if (this.isSolid(bx, by, bz)) continue;
        const cell = this.write(bx, by, bz, body.type, { natural: false, loose: true });
        if (cell && body.core !== null) {
          const core = this.cores[body.core];
          if (core) {
            cell.core = core.id;
            core.x = bx;
            core.y = by;
            core.z = bz;
            core.falling = false;
            core.respawnAt = 0;
          }
        }
        this.emit('land', { x: bx, y: by, z: bz });
      }
      // Support only changes when cells land; a still world costs one falling-list check per frame.
      if (landed.length) this.rebuildSupport();
    }
    this.returnLostCores(dt);
  }

  /** A core that fell into the void drifts back to its home cell, so a run is still winnable after a bad flip. */
  returnLostCores(dt) {
    for (const core of this.cores) {
      if (!core.respawnAt) continue;
      core.respawnAt -= dt;
      if (core.respawnAt > 0 || core.taken || core.socketed) continue;
      core.respawnAt = 0;
      const cell = this.write(core.home.x, core.home.y, core.home.z, TYPE.CRYSTAL, {
        core: core.id, island: core.island, loose: true,
      });
      if (!cell) continue;
      core.x = core.home.x;
      core.y = core.home.y;
      core.z = core.home.z;
      core.falling = false;
      this.emit('core-return', { x: core.x, y: core.y, z: core.z });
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
    const out = { type: cell.type, core: null, warden: cell.warden, tether: cell.tether, x, y, z };
    if (cell.core !== null) {
      const core = this.cores[cell.core];
      if (core && !core.taken) {
        core.taken = true;
        core.falling = false;
        this.carried.push({ id: core.id, island: core.island, from: 'core' });
        this.coresMined += 1;
        const island = this.islandsById.get(core.island);
        if (island) island.coresTaken += 1;
        out.core = core.id;
        this.emit('core-mined', { island: core.island, x, y, z });
      }
    }
    this.rebuildSupport();
    this.emit('mine', { x, y, z, type: cell.type });
    return out;
  }

  place(x, y, z, type) {
    if (!isBlock(type)) return null;
    if (this.has(x, y, z)) return null;
    if (this.cells.size >= CONFIG.maxCells) return null;
    const autoBrace = Boolean(this.upgrades && this.upgrades.has('REINFORCE'));
    const cell = this.write(x, y, z, type, {
      natural: false,
      brace: type === TYPE.BRACE || autoBrace,
      loose: !(type === TYPE.BRACE || autoBrace),
    });
    this.placed += 1;
    this.rebuildSupport();
    this.emit('place', { x, y, z, type, brace: cell.brace });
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

  obviousSocket() {
    return this.sockets.find((s) => !s.lit) || null;
  }

  socketCore(socket) {
    if (!socket || socket.lit || !this.carried.length) return null;
    // A warden's bonus core never displaces an island core: island cores clear islands first.
    let pick = this.carried.findIndex((c) => c.island > 0);
    if (pick < 0) pick = 0;
    const carried = this.carried.splice(pick, 1)[0];
    socket.lit = true;
    socket.coreId = carried.id;
    this.socketed += 1;
    const core = this.cores[carried.id];
    if (core) core.socketed = true;
    let cleared = null;
    const island = this.islandsById.get(carried.island);
    if (island) {
      island.coresSocketed += 1;
      if (!island.cleared && island.coresSocketed >= island.cores.length) {
        island.cleared = true;
        this.islandsCleared += 1;
        cleared = island;
        this.emit('island-cleared', { island: island.id, name: island.name });
      }
    }
    this.emit('socket', {
      index: socket.index, island: carried.island, cleared: Boolean(cleared),
      x: socket.x, y: socket.y, z: socket.z,
    });
    if (this.socketed >= 10 && !this.won) {
      this.won = true;
      this.emit('win', {});
    }
    return { socket, carried, cleared };
  }

  addCarriedCore(island = 0, from = 'warden') {
    this.carried.push({ id: -1, island, from });
  }

  dropCarried() {
    const dropped = this.carried.length;
    this.carried.length = 0;
    return dropped;
  }

  // ------------------------------------------------------------------ warden bodies

  buildWarden(def) {
    const island = this.islandsById.get(def.island);
    if (!island) return;
    const rng = makeRng(this.seed * 131 + def.id * 977);
    const x = Math.round(island.center.x + rng.float(-2, 2));
    const z = Math.round(island.center.z + rng.float(-2, 2));
    const eyeY = island.top + (def.boss ? 5.6 : 4.4);
    const shellKeys = [];
    const shellCells = [];
    const putShell = (sx, sy, sz) => {
      if (this.at(sx, sy, sz)) return;
      const cell = this.write(sx, sy, sz, TYPE.SHELL, {
        warden: def.id, island: island.id, natural: false,
      });
      if (cell) {
        shellKeys.push(cellKey(sx, sy, sz));
        shellCells.push({ x: sx, y: sy, z: sz });
      }
    };
    const plates = def.shells;
    const ringSize = def.boss ? 8 : 6;
    for (let i = 0; i < ringSize; i++) {
      const a = (i / ringSize) * Math.PI * 2;
      const r = def.boss ? 2.8 : 2.05;
      putShell(x + Math.round(Math.cos(a) * r), Math.round(eyeY + Math.sin(a) * r * 0.75), z);
    }
    for (let i = ringSize; i < plates; i++) {
      const a = ((i - ringSize) / Math.max(1, plates - ringSize)) * Math.PI * 2 + 0.6;
      putShell(
        x + Math.round(Math.cos(a) * 0.95),
        Math.round(eyeY + (def.boss ? 1.8 : 1.3)),
        z + Math.round(Math.sin(a) * 0.95),
      );
    }
    // The tether: a visible brace chain from the island's top stone up into the shell.
    const tetherKeys = [];
    for (let ty = island.top + 1; ty < Math.round(eyeY) - 1; ty++) {
      if (this.at(x, ty, z)) continue;
      const cell = this.write(x, ty, z, TYPE.BRACE, {
        tether: def.id, island: island.id, natural: false,
      });
      if (cell) tetherKeys.push(cellKey(x, ty, z));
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
      tetherKeys,
      tetherCut: 0,
      patrol: rng.float(0, Math.PI * 2),
      phase: rng.float(0, 6),
      charge: 0,
      chargeState: 0,
      chargeAim: 0,
      lunge: { x: 0, y: 0, z: 0 },
      hitCooldown: 0,
      shake: 0,
      falling: false,
      down: false,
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

  // ------------------------------------------------------------------ read helpers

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

  markDeath(x = 0, y = 0, z = 0) {
    this.deaths += 1;
    const isle = this.islandAt(x, y, z);
    if (isle) isle.noDeath = false;
  }
}

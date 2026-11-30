// Job: the hand that plays the game for a staged frame. It does not paint numbers — it calls the same world and
// player APIs a person does (mine a cell, place a block, socket a carried core, cut a tether, turn gravity) and
// lets the fixed-step simulation run. Four scenes drive this with fixed scripts, which is how the screenshots get
// real craters, real towers, real falling blocks and real HUD counts.

export class Autopilot {
  constructor(game) {
    this.game = game;
  }

  // Read through the game, never capture: beginRun swaps the world and the player after this object exists.
  get world() {
    return this.game.world;
  }

  get player() {
    return this.game.player;
  }

  advance(seconds) {
    this.game.advance(seconds);
  }

  teleport(x, y, z, yaw = 0, pitch = 0) {
    this.player.teleport(x, y, z);
    this.player.yaw = yaw;
    this.player.pitch = pitch;
  }

  island(id) {
    return this.world.islandsById.get(id);
  }

  safeStand(id, ox = 0, oz = 0) {
    const isle = this.island(id);
    this.teleport(isle.center.x + ox + 0.5, isle.top + 1.06, isle.center.z + oz + 0.5, 0.4, -0.1);
  }

  mine(x, y, z) {
    return this.game.mineCell(x, y, z);
  }

  place(x, y, z, type) {
    return this.game.placeCell(x, y, z, type);
  }

  /** Pull every core out of one island and click it into the beacon; this is the whole loop of the game. */
  clearCores(islandId) {
    const isle = this.island(islandId);
    if (!isle) return 0;
    let done = 0;
    for (const coreId of isle.cores.slice()) {
      const core = this.world.cores[coreId];
      if (!core || core.taken || core.socketed) continue;
      const cell = this.world.at(core.x, core.y, core.z);
      if (!cell) continue;
      this.teleport(core.x + 0.5, core.y - 1.6, core.z + 0.5, 0, 1.2);
      this.mine(core.x, core.y, core.z);
      this.game.socketCarried();
      done += 1;
    }
    return done;
  }

  /** A shallow 3x3-ish crater in an island's top, the kind a player leaves while hunting a core. */
  carve(islandId, ox, oz, radius = 1.6, depth = 2) {
    const isle = this.island(islandId);
    let cut = 0;
    for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
      for (let dz = -Math.ceil(radius); dz <= Math.ceil(radius); dz++) {
        if (Math.hypot(dx, dz) > radius) continue;
        for (let dy = 0; dy < depth; dy++) {
          const x = Math.round(isle.center.x + ox + dx);
          const z = Math.round(isle.center.z + oz + dz);
          const y = isle.top - dy;
          const cell = this.world.at(x, y, z);
          if (!cell || cell.fixed || cell.socket !== null) continue;
          if (!cell.natural) continue;
          this.mine(x, y, z);
          cut += 1;
        }
      }
    }
    return cut;
  }

  buildTower(islandId, ox, oz, height = 5) {
    const isle = this.island(islandId);
    const x = Math.round(isle.center.x + ox);
    const z = Math.round(isle.center.z + oz);
    let y = isle.top + 1;
    if (!this.world.has(x, y, z)) this.place(x, y, z, 'BRACE');
    for (let i = 1; i < height; i++) {
      if (!this.world.has(x, y + i, z)) this.place(x, y + i, z, i === 3 ? 'BRACE' : 'PLANK');
    }
    // A plank balcony makes the tower read as a build, not a single column.
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0]]) {
      if (!this.world.has(x + dx, y + height - 1, z + dz)) this.place(x + dx, y + height - 1, z + dz, 'PLANK');
    }
    return { x, y, z, height };
  }

  /** Twelve blocks stacked in the air, touching nothing: the freeze-frame of the twist is these letting go. */
  buildLooseColumn(islandId, ox, oz, count = 12) {
    const isle = this.island(islandId);
    const x = Math.round(isle.center.x + ox);
    const z = Math.round(isle.center.z + oz);
    const base = isle.top + 2;
    for (let i = 0; i < count; i++) {
      if (!this.world.has(x, base + i, z)) this.place(x, base + i, z, i % 3 === 0 ? 'MIRROR' : 'PLANK');
    }
    return { x, y: base, z, count };
  }

  /** A 3 x 2 x 2 cloud of blocks floating over the rock: it reads as falling debris, not a tower. */
  buildLooseCluster(islandId, ox, oz) {
    const isle = this.island(islandId);
    const bx = Math.round(isle.center.x + ox);
    const bz = Math.round(isle.center.z + oz);
    const base = isle.top + 3;
    const types = ['MIRROR', 'PLANK', 'GLASS', 'PLANK', 'CRYSTAL', 'ICE', 'PLANK', 'MIRROR', 'GLASS', 'PLANK', 'MIRROR', 'PLANK'];
    let n = 0;
    for (let dx = 0; dx < 3; dx++) {
      for (let dy = 0; dy < 2; dy++) {
        for (let dz = 0; dz < 2; dz++) {
          const x = bx + dx - 1;
          const z = bz + dz - 1;
          if (!this.world.has(x, base + dy, z)) this.place(x, base + dy, z, types[n % types.length]);
          n += 1;
        }
      }
    }
    return { x: bx, y: base, z: bz, count: n };
  }

  cutTether(islandId) {
    const body = this.game.wardens.bodies.find((b) => b.island === islandId && !b.down);
    if (!body) return null;
    let guard = 0;
    while (this.game.wardens.hasHold(body) && guard < 40) {
      guard += 1;
      const key = body.tetherKeys.find((k) => this.world.cells.get(k));
      if (!key) break;
      const [x, y, z] = key.split(',').map(Number);
      this.mine(x, y, z);
    }
    return body;
  }

  /** Wait out the real flip rest, then turn the sky. A staged run obeys the same cooldown a player does. */
  flip() {
    if (this.game.flipTimer > 0) this.advance(this.game.flipTimer + 0.03);
    return this.game.flipNow();
  }

  downWarden(islandId) {
    const body = this.cutTether(islandId);
    if (!body) return null;
    const boss = Boolean(body.def && body.def.boss);
    this.safeStand(islandId, boss ? 4.6 : 2.4, boss ? 4.6 : 2.4);
    this.flip();
    this.advance(1.35);
    // Leave the boss's island before it can charge the staged player off the rim.
    this.safeStand(1, 0, 2.5);
    this.player.alive = true;
    return body;
  }

  idle(seconds, islandId = 1) {
    this.safeStand(islandId, 0, 3.5);
    this.player.alive = true;
    this.game.advance(seconds);
  }

  /** Keep the clock moving without touching the world's progress. */
  wait(seconds) {
    this.game.advance(seconds);
  }
}

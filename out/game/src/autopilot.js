// Job: the hand that plays a staged frame. It never paints a number into the HUD — it calls the same world, player
// and wardens APIs a person does (mine a cell, place a block, socket a carried core, cut a tether, walk off a rim,
// turn gravity) and lets the fixed step run. That is why the captured craters, towers, falling blocks, crushed wardens
// and the losing run are real state and not decoration.

export class Autopilot {
  constructor(game) {
    this.game = game;
  }

  // Always read through the game: beginRun replaces the world and the player after this object is created.
  get world() {
    return this.game.world;
  }

  get player() {
    return this.game.player;
  }

  island(id) {
    return this.world.islandsById.get(id);
  }

  advance(seconds) {
    this.game.advance(seconds);
  }

  teleport(x, y, z, yaw = 0, pitch = 0) {
    this.player.teleport(x, y, z);
    this.player.yaw = yaw;
    this.player.pitch = pitch;
  }

  safeStand(id, ox = 0, oz = 0) {
    const isle = this.island(id);
    this.teleport(isle.center.x + ox + 0.5, isle.top + 1.06, isle.center.z + oz + 0.5, 0.4, -0.1);
    this.player.alive = true;
  }

  /** Highest solid cell at this column, so a staged body stands on the rock that is really there. */
  surfaceY(x, z, from = 32) {
    for (let y = from; y > -40; y--) {
      if (this.world.isSolid(Math.floor(x), y, Math.floor(z))) return y + 1;
    }
    return from;
  }

  standAt(x, z, yaw = 0, pitch = -0.05) {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    const y = this.surfaceY(bx + 0.5, bz + 0.5);
    this.teleport(bx + 0.5, y + 0.02, bz + 0.5, yaw, pitch);
    this.player.alive = true;
  }

  /** Hold a direction for a fixed time at the real walk speed, through the same input the keyboard writes. */
  walk(seconds, input = { forward: true }) {
    this.game.input = Object.assign(
      { forward: false, back: false, left: false, right: false, jump: false, sprint: false, mine: false, place: false },
      input,
    );
    this.advance(seconds);
    this.game.input.forward = false;
    this.game.input.back = false;
    this.game.input.left = false;
    this.game.input.right = false;
    this.game.input.jump = false;
  }

  mine(x, y, z) {
    return this.game.mineCell(x, y, z);
  }

  place(x, y, z, type) {
    return this.game.placeCell(x, y, z, type);
  }

  /** Pull every core out of an island and click it into the beacon: the whole loop of the game, in one call. */
  clearCores(islandId) {
    const isle = this.island(islandId);
    if (!isle) return 0;
    let taken = 0;
    for (const coreId of isle.cores.slice()) {
      const core = this.world.cores[coreId];
      if (!core || core.taken || core.socketed) continue;
      if (!this.world.at(core.x, core.y, core.z)) continue;
      this.teleport(core.x + 0.5, core.y - 1.6, core.z + 0.5, 0, 1.2);
      this.mine(core.x, core.y, core.z);
      this.game.socketCarried();
      taken += 1;
    }
    return taken;
  }

  /** A shallow crater of the kind a player leaves while hunting a core. */
  carve(islandId, ox, oz, radius = 1.6, depth = 2) {
    const isle = this.island(islandId);
    let cut = 0;
    const reach = Math.ceil(radius);
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -reach; dz <= reach; dz++) {
        if (Math.hypot(dx, dz) > radius) continue;
        for (let dy = 0; dy < depth; dy++) {
          const x = Math.round(isle.center.x + ox + dx);
          const z = Math.round(isle.center.z + oz + dz);
          const y = isle.top - dy;
          const cell = this.world.at(x, y, z);
          if (!cell || cell.fixed || cell.socket !== null || !cell.natural) continue;
          this.mine(x, y, z);
          cut += 1;
        }
      }
    }
    return cut;
  }

  /** A braced column with a plank balcony: the build that survives the flip in the cover shot. */
  buildTower(islandId, ox, oz, height = 6) {
    const isle = this.island(islandId);
    const x = Math.round(isle.center.x + ox);
    const z = Math.round(isle.center.z + oz);
    const base = isle.top + 1;
    if (!this.world.has(x, base, z)) this.place(x, base, z, 'BRACE');
    for (let i = 1; i < height; i++) {
      if (!this.world.has(x, base + i, z)) this.place(x, base + i, z, i === 3 ? 'BRACE' : 'PLANK');
    }
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0]]) {
      if (!this.world.has(x + dx, base + height - 1, z + dz)) this.place(x + dx, base + height - 1, z + dz, 'PLANK');
    }
    return { x, y: base, z, height };
  }

  /** A floating 3 x 2 x 2 cloud with no anchor anywhere: a flip turns it into the falling debris of the twist. */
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

  /** Wait out the real flip rest, then turn the sky. Staged runs obey the player's cooldown. */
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
    this.safeStand(1, 0, 2.5);
    this.player.alive = true;
    return body;
  }

  idle(seconds, islandId = 1) {
    this.safeStand(islandId, 0, 3.5);
    this.player.alive = true;
    this.advance(seconds);
  }

  wait(seconds) {
    this.advance(seconds);
  }
}

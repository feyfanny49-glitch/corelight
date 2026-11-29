// Job: the three wardens — big eyes under a shell of eight mineable blocks, each shell held to its island by a
// brace tether. They patrol an island, shove the player off when they touch, and the only way to drop one is to cut
// its tether and then flip gravity, which is the twist used as a weapon. A dropped warden pays a core and 2000.

import { TYPE } from './blocks.js';
import { CONFIG } from './config.js';

/** Seven shell blocks: a bowl under the eye and two plates behind it, so the eye always looks out at you. */
const SHELL_OFFSETS = [
  [0, -1, 0], [1, -1, 0], [-1, -1, 0], [0, -1, 1], [0, -1, -1],
  [-1, 0, 0], [0, 0, -1],
];

/** One warden: an eye, the eight shell cells that hide it, and the two brace cells that moor it. */
class Warden {
  constructor(index, island, world) {
    this.index = index;
    this.island = island;
    this.world = world;
    this.alive = true;
    this.unmoored = false;
    this.falling = false;
    this.fallTime = 0;
    this.deadTime = 0;
    this.phase = index * 1.9;
    this.clock = index * 8.4;
    this.speed = 0.55 + index * 0.14;
    this.radius = 2.2 + index * 0.35;
    this.spin = 0;
    this.shell = [];
    this.tether = [];
    this.home = { x: 0, y: 0, z: 0 };
    this.position = { x: 0, y: 0, z: 0 };
    this.vel = 0;
  }

  /** Stand the warden over one island: two brace cells up from the rock, then a ring of shell around the eye. */
  build() {
    const world = this.world;
    const island = this.island;
    const angle = this.phase;
    const bx = Math.round(island.center.x + Math.cos(angle) * (island.radius * 0.42));
    const bz = Math.round(island.center.z + Math.sin(angle) * (island.radius * 0.42));
    const groundY = this.groundAt(bx, bz, island.top + 2);
    const baseY = groundY + 1;
    for (let i = 0; i < 3; i++) {
      const cell = world.write(bx, baseY + i, bz, TYPE.BRACE, { anchor: true, island: island.id, warden: this.index });
      if (cell) this.tether.push({ x: bx, y: baseY + i, z: bz });
    }
    const eyeY = baseY + 4;
    this.home = { x: bx + 0.5, y: eyeY + 0.5, z: bz + 0.5 };
    this.position = { ...this.home };
    SHELL_OFFSETS.forEach(([ox, oy, oz], i) => {
      const type = i % 3 === 0 ? TYPE.SHELL : TYPE.SLATE;
      const cell = world.write(bx + ox, eyeY + oy, bz + oz, type, { island: island.id, warden: this.index, anchor: false });
      if (cell) this.shell.push({ x: bx + ox, y: eyeY + oy, z: bz + oz });
    });
    return this;
  }

  /** The first solid cell under a column, searching from the top of the island down to its bottom. */
  groundAt(x, z, startY) {
    for (let y = startY; y > startY - 12; y--) {
      if (this.world.has(x, y, z)) return y;
    }
    return startY;
  }

  /** Is the tether still there? Cut it and the warden is unmoored until the next flip. */
  checkTether(world) {
    if (this.unmoored) return;
    const intact = this.tether.length > 0 && this.tether.every((cell) => world.has(cell.x, cell.y, cell.z));
    if (!intact) {
      this.unmoored = true;
      world.events.push({ type: 'warden-unmoored', warden: this.index });
    }
  }

  /** The sky turned over: an unmoored warden goes with it. */
  onFlip() {
    if (!this.alive || this.falling) return false;
    if (!this.unmoored) return false;
    this.falling = true;
    this.fallTime = 0;
    this.vel = 0;
    return true;
  }

  /** Float, patrol, shove the player, and fall if the tether is gone. Returns what it did this step. */
  update(dt, world, player, hooks) {
    if (!this.alive) {
      this.deadTime += dt;
      return null;
    }
    if (this.falling) {
      this.fallTime += dt;
      const dir = world.gravity === 1 ? -1 : 1;
      this.vel = Math.min(26, this.vel + CONFIG.gravity * 0.55 * dt);
      this.position.y += dir * this.vel * dt;
      this.spin += dt * 4.2;
      this.position.x += Math.sin(this.deadTime + this.phase) * dt * 0.7;
      if (this.fallTime > 1.15) {
        this.alive = false;
        this.deadTime = 0;
        world.wardensDown += 1;
        world.awardCore(0);
        world.events.push({ type: 'warden-down', warden: this.index, down: world.wardensDown, total: hooks.total });
        return 'down';
      }
      return 'falling';
    }

    this.checkTether(world);
    this.clock += dt;
    this.spin += dt * 0.9;
    const t = this.clock;
    this.position.x = this.home.x + Math.cos(t * this.speed + this.phase) * this.radius;
    this.position.z = this.home.z + Math.sin(t * this.speed + this.phase) * this.radius;
    this.position.y = this.home.y + Math.sin(t * 1.7 + this.phase) * 0.45;

    const eye = player.eye();
    const dx = eye.x - this.position.x;
    const dy = eye.y - this.position.y;
    const dz = eye.z - this.position.z;
    const reach = 2.05;
    if (dx * dx + dy * dy + dz * dz < reach * reach) {
      player.knock(this.position, 8.6);
      if (hooks.hit) hooks.hit(this);
      return 'hit';
    }
    return null;
  }

  /** Is the eye on screen for the HUD's "WARDEN" line and the renderer's eye mesh? */
  shellAlive(world) {
    return this.shell.some((cell) => world.has(cell.x, cell.y, cell.z));
  }
}

export class WardenPack {
  constructor(world, trial) {
    this.world = world;
    this.trial = trial;
    this.all = [];
    this.total = trial ? Math.min(trial.wardens, CONFIG.wardenCount) : 0;
    const islands = world.islands.slice(1);
    for (let i = 0; i < this.total; i++) {
      const island = islands[i % islands.length];
      const warden = new Warden(i, island, world).build();
      this.all.push(warden);
    }
  }

  /** Every live warden that is actually part of this trial. */
  get active() {
    return this.all;
  }

  get down() {
    return this.world.wardensDown;
  }

  get living() {
    return this.all.filter((warden) => warden.alive && !warden.falling).length;
  }

  onFlip() {
    let fell = 0;
    for (const warden of this.all) if (warden.onFlip()) fell += 1;
    return fell;
  }

  update(dt, player, hooks = {}) {
    const report = [];
    for (const warden of this.all) {
      const result = warden.update(dt, this.world, player, { total: this.total, hit: hooks.hit });
      if (result) report.push({ warden: warden.index, result });
    }
    return report;
  }

  /** The eye closest to a point, for a camera that wants a warden in frame. */
  nearest(point) {
    let best = null;
    let bestDistance = Infinity;
    for (const warden of this.all) {
      if (!warden.alive) continue;
      const d = Math.hypot(warden.position.x - point.x, warden.position.y - point.y, warden.position.z - point.z);
      if (d < bestDistance) {
        best = warden;
        bestDistance = d;
      }
    }
    return best;
  }
}

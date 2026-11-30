// Job: the five wardens. A big drifting eye wrapped in seven to ten mineable plates and moored to its island by a
// visible brace tether. They patrol, shove you toward the rim, and die only one way: cut the tether, then flip, and the
// new pull takes the body and breaks it into shards. Between those events the HUD reads this module's HOLDING or
// NO HOLD — FLIP IT label, which is the twist stated by the game rather than by a caption.

import { TRIAL_WARDENS } from './config.js';
import { dist } from './math.js';
import { makeRng } from './rng.js';

export class Wardens {
  constructor(world, audio, trial = 'DRIFT') {
    this.world = world;
    this.audio = audio;
    this.trial = trial;
    this.bodies = [];
    this.shards = [];
    this.downCount = 0;
    this.onDown = null;
    this.onKnock = null;
    this.aggression = trial === 'ECLIPSE' ? 1.45 : trial === 'VOIDLESS' ? 1.2 : 1;

    const active = TRIAL_WARDENS[trial] ?? 2;
    const rng = makeRng(world.seed * 71 + 13);
    for (let i = 0; i < world.wardenBodies.length; i++) {
      const body = world.wardenBodies[i];
      if (i < active) {
        body.home = { x: body.x, z: body.z };
        body.active = true;
        body.rng = rng;
        body.shellOffsets = body.shellCells.map((c) => ({ dx: c.x - body.x, dy: c.y - body.y, dz: c.z - body.z }));
        body.chargeTimer = rng.float(3, 7);
        this.bodies.push(body);
      } else {
        // A trial with fewer wardens leaves no shells behind on the islands it does not cover.
        world.removeWardenBody(body);
      }
    }
    world.wardenBodies = this.bodies;
  }

  /** True while at least one tether cell still ties this shell to its island. */
  hasHold(body) {
    if (!body || body.down) return false;
    for (const key of body.tetherKeys) {
      const cell = this.world.cells.get(key);
      if (cell && cell.tether === body.id) return true;
    }
    return false;
  }

  cutTether(body, key) {
    if (!body || body.down) return false;
    const index = body.tetherKeys.indexOf(key);
    if (index < 0) return false;
    body.tetherKeys.splice(index, 1);
    body.tetherCut += 1;
    const [x, y, z] = key.split(',').map(Number);
    this.world.rebuildSupport();
    this.world.emit('tether-cut', { warden: body.id, x, y, z });
    return true;
  }

  /** WARDEN HOOK takes one extra link per level on top of the one the pick just removed. */
  cutExtraTether(body) {
    if (!body) return;
    for (const key of body.tetherKeys) {
      const cell = this.world.cells.get(key);
      if (!cell || cell.tether !== body.id) continue;
      this.world.cells.delete(key);
      body.tetherKeys = body.tetherKeys.filter((k) => k !== key);
      this.world.version += 1;
      this.world.emit('tether-cut', { warden: body.id, x: cell.x, y: cell.y, z: cell.z });
      return;
    }
  }

  damageShell(body, x, y, z) {
    if (!body || body.down) return;
    const key = x + ',' + y + ',' + z;
    const index = body.shellKeys.indexOf(key);
    if (index >= 0) body.shellKeys.splice(index, 1);
    body.shake = 0.25;
    this.world.emit('warden-hit', { x, y, z, warden: body.id });
  }

  /** Called on every flip: a body with no tether left is caught by the new pull. */
  onFlip() {
    let caught = 0;
    for (const body of this.bodies) {
      if (body.down || body.falling) continue;
      if (this.hasHold(body)) continue;
      this.startFall(body);
      caught += 1;
    }
    return caught;
  }

  startFall(body) {
    body.falling = true;
    body.fallTime = 0;
    body.vy = 1.5;
    this.world.removeWardenBody(body);
    this.world.emit('warden-fall', {
      warden: body.id, x: body.x, y: body.y, z: body.z, gravity: this.world.gravity,
    });
  }

  update(dt, player) {
    const world = this.world;
    for (const body of this.bodies) {
      if (body.down) continue;
      if (body.falling) {
        body.fallTime += dt;
        body.vy += 34 * dt * (world.gravity > 0 ? -1 : 1);
        body.y += body.vy * dt;
        body.shake = 0.4;
        if (body.fallTime > 0.9 || body.y < -50 || body.y > 96) this.shatter(body);
        continue;
      }
      body.phase += dt;
      body.patrol += dt * 0.175 * body.def.speed * this.aggression;
      const orbit = body.def.boss ? 1.4 : 2.2;
      body.x = body.home.x + Math.cos(body.patrol) * orbit;
      body.z = body.home.z + Math.sin(body.patrol * 0.8) * orbit;
      body.y = body.baseY + Math.sin(body.phase * 1.4) * 0.35;
      if (body.shake > 0) body.shake = Math.max(0, body.shake - dt);

      // STORMHEART winds up for one full second of red line and rising tone before it lunges.
      if (body.def.boss && player) {
        body.chargeTimer -= dt * this.aggression;
        if (body.chargeState === 0 && body.chargeTimer <= 0) {
          const d = dist(body.x, body.y, body.z, player.pos.x, player.pos.y, player.pos.z);
          if (d < 26) {
            body.chargeState = 1;
            body.chargeAim = 1.0;
            this.audio?.play('charge');
            world.emit('warden-charge', { warden: body.id, x: body.x, y: body.y, z: body.z });
          } else {
            body.chargeTimer = 2.5;
          }
        } else if (body.chargeState === 1) {
          body.chargeAim -= dt;
          if (body.chargeAim <= 0) {
            body.chargeState = 2;
            body.chargeAim = 0.55;
            const dx = player.pos.x - body.x;
            const dy = player.pos.y - body.y;
            const dz = player.pos.z - body.z;
            const len = Math.max(1, Math.hypot(dx, dy, dz));
            body.lunge = { x: (dx / len) * 22, y: (dy / len) * 22, z: (dz / len) * 22 };
            this.audio?.play('lunge');
          }
        } else if (body.chargeState === 2) {
          body.chargeAim -= dt;
          body.x += body.lunge.x * dt;
          body.y += body.lunge.y * dt;
          body.z += body.lunge.z * dt;
          if (body.chargeAim <= 0) {
            body.chargeState = 0;
            body.chargeTimer = 5.5;
            body.home = { x: body.x, z: body.z };
          }
        }
      }

      if (body.hitCooldown > 0) body.hitCooldown -= dt;
      if (player && body.hitCooldown <= 0) {
        const d = dist(body.x, body.y, body.z, player.pos.x, player.pos.y + 0.9, player.pos.z);
        if (d < (body.def.boss ? 2.0 : 1.55)) {
          body.hitCooldown = 1.6 / this.aggression;
          const dx = player.pos.x - body.x;
          const dz = player.pos.z - body.z;
          const len = Math.max(1, Math.hypot(dx, dz));
          // The shove is away from the body and up, relative to the current pull.
          player.knock((dx / len) * 9.5, 5.5 * world.gravity, (dz / len) * 9.5);
          this.audio?.play('hit');
          this.onKnock?.(body);
          world.emit('warden-knock', { warden: body.id });
        }
      }
    }

    for (const shard of this.shards) {
      shard.age += dt;
      shard.vy -= 18 * dt;
      shard.x += shard.vx * dt;
      shard.y += shard.vy * dt;
      shard.z += shard.vz * dt;
      shard.spin += dt * 4;
    }
    this.shards = this.shards.filter((s) => s.age < 8 && s.y > -40);
  }

  shatter(body) {
    if (body.down) return;
    body.down = true;
    body.falling = false;
    const rng = body.rng || makeRng(this.world.seed + body.id);
    const pieces = body.def.boss ? 12 : 8 + (body.id % 3);
    for (let i = 0; i < pieces; i++) {
      const angle = (i / pieces) * Math.PI * 2 + rng.float(-0.3, 0.3);
      this.shards.push({
        x: body.x, y: body.y, z: body.z,
        vx: Math.cos(angle) * rng.float(3, 8),
        vy: rng.float(2, 8),
        vz: Math.sin(angle) * rng.float(3, 8),
        age: 0,
        spin: rng.float(0, 6),
        core: i % 4 === 0,
      });
    }
    this.downCount += 1;
    this.world.wardensDown += 1;
    this.world.addCarriedCore(0, 'warden');
    this.world.removeWardenBody(body);
    this.world.emit('warden-down', { warden: body.id, x: body.x, y: body.y, z: body.z, name: body.def.name });
    this.audio?.play('warden-down');
    this.onDown?.(body);
  }

  status() {
    let holding = 0;
    let noHold = 0;
    for (const body of this.bodies) {
      if (body.down) continue;
      if (this.hasHold(body)) holding += 1;
      else noHold += 1;
    }
    if (!holding && !noHold) {
      return { holding, noHold, label: this.bodies.length ? 'ALL DOWN' : 'NO WARDEN' };
    }
    return { holding, noHold, label: noHold > 0 ? 'NO HOLD — FLIP IT' : 'HOLDING' };
  }
}

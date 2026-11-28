// player.js — the body you steer: a small AABB that walks, jumps and falls toward whichever way gravity
// currently points, borrowing its collision test from the world's sparse cells. It owns nothing about the
// camera angle (main.js holds the look) so a screenshot scene can move the eye without a player at all.

import { CONFIG } from './config.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vel = { x: 0, y: 0, z: 0 };
    this.onGround = false;
    this.walkPhase = 0;
    this.lastImpact = 0;
  }

  spawn(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vel.x = 0;
    this.vel.y = 0;
    this.vel.z = 0;
    this.onGround = false;
  }

  get eyeY() {
    return this.y + CONFIG.eyeHeight;
  }

  /** Does a body of the player's size at this spot overlap a solid cell? */
  collides(x, y, z) {
    const hw = CONFIG.playerWidth / 2 - 0.001;
    const x0 = Math.floor(x - hw);
    const x1 = Math.floor(x + hw);
    const y0 = Math.floor(y + 0.001);
    const y1 = Math.floor(y + CONFIG.playerHeight - 0.001);
    const z0 = Math.floor(z - hw);
    const z1 = Math.floor(z + hw);
    const { world } = this;
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        for (let cz = z0; cz <= z1; cz++) {
          if (world.solid(cx, cy, cz)) return true;
        }
      }
    }
    return false;
  }

  /** Move on one axis in short steps, stopping at the first contact. */
  slide(axis, amount) {
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / CONFIG.subStep));
    const step = amount / steps;
    for (let i = 0; i < steps; i++) {
      const nx = this.x + (axis === 'x' ? step : 0);
      const ny = this.y + (axis === 'y' ? step : 0);
      const nz = this.z + (axis === 'z' ? step : 0);
      if (this.collides(nx, ny, nz)) return false;
      this.x = nx;
      this.y = ny;
      this.z = nz;
    }
    return true;
  }

  /**
   * One fixed step. `move` is already rotated into world space by the caller; `jump` is a held key.
   * `gravity` is the world's sign (-1 down, +1 up), so every rule below simply inverts with it.
   */
  update(dt, move, jump, gravity) {
    const wishX = move.x;
    const wishZ = move.z;
    const wishLen = Math.hypot(wishX, wishZ);
    const speed = CONFIG.moveSpeed;
    const targetX = wishLen > 0 ? (wishX / wishLen) * speed : 0;
    const targetZ = wishLen > 0 ? (wishZ / wishLen) * speed : 0;
    const control = this.onGround ? 13 : 13 * CONFIG.airControl;
    const blend = 1 - Math.exp(-control * dt);
    this.vel.x += (targetX - this.vel.x) * blend;
    this.vel.z += (targetZ - this.vel.z) * blend;
    if (wishLen === 0 && this.onGround) {
      const friction = Math.exp(-CONFIG.groundFriction * 10 * dt);
      this.vel.x *= friction;
      this.vel.z *= friction;
    }

    this.vel.y += gravity * CONFIG.gravity * dt;
    if (this.vel.y * gravity > CONFIG.terminal) this.vel.y = gravity * CONFIG.terminal;

    if (jump && this.onGround) {
      this.vel.y = -gravity * CONFIG.jumpSpeed;
      this.onGround = false;
    }

    this.slide('x', this.vel.x * dt);
    this.slide('z', this.vel.z * dt);
    const moved = this.slide('y', this.vel.y * dt);
    if (!moved) {
      if (Math.abs(this.vel.y) > 8) this.lastImpact = Math.abs(this.vel.y);
      this.vel.y = 0;
    }

    // Standing on whatever is in the gravity direction.
    this.onGround = this.collides(this.x, this.y + gravity * 0.05, this.z);
    if (this.onGround && this.vel.y * gravity > 0) this.vel.y = 0;

    const speedNow = Math.hypot(this.vel.x, this.vel.z);
    this.walkPhase += speedNow * dt * (this.onGround ? 2.2 : 0.4);
  }

  /** Out of the playable sky, whichever way the world pulls. */
  fellOut(gravity) {
    if (gravity < 0) return this.y < CONFIG.voidY;
    return this.y > CONFIG.skyCeiling;
  }
}

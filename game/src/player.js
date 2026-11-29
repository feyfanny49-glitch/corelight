// Job: the body you play as. Keeps the feet position, the look angles and the velocity, moves WASD along the
// camera's yaw, jumps against whichever way gravity currently pulls, and resolves every axis against the voxel
// grid with a small AABB so one-block walls, floors and ceilings all hold. Also carries the warden's knock.

import { CONFIG, SHRINE } from './config.js';
import { clamp, lookVector } from './math.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = { x: 0, y: 9, z: 7 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = Math.PI;
    this.pitch = -0.08;
    this.grounded = false;
    this.groundedAt = 0;
    this.hitFlash = 0;
    this.hitBy = null;
    this.pinned = null;
    this.spawn();
  }

  spawn() {
    this.pos = { ...SHRINE.spawn };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = -0.05;
    this.grounded = false;
    this.hitFlash = 0;
  }

  /** Place the player exactly (spawn, respawn, staging) and stop the body dead. */
  moveTo(x, y, z) {
    this.pos = { x, y, z };
    this.vel = { x: 0, y: 0, z: 0 };
  }

  /** The eye, a little above the feet. */
  eye() {
    return { x: this.pos.x, y: this.pos.y + CONFIG.player.eye, z: this.pos.z };
  }

  /** The direction the mouse is pointing, unit length. */
  facing() {
    return lookVector(this.yaw, this.pitch);
  }

  /** A shove away from `from` plus a push along gravity: a warden's hit is enough to lose the island. */
  knock(from, power = 8.4) {
    const dx = this.pos.x - from.x;
    const dz = this.pos.z - from.z;
    const flat = Math.hypot(dx, dz) || 1;
    this.vel.x += (dx / flat) * power;
    this.vel.z += (dz / flat) * power;
    this.vel.y = -this.world.gravity * 5.2;
    this.grounded = false;
    this.hitFlash = 0.45;
    this.hitBy = 'warden';
  }

  /** Would the player's box overlap solid rock at this spot? */
  blocked(x, y, z) {
    const r = CONFIG.player.radius;
    const h = CONFIG.player.height;
    const minX = Math.floor(x - r);
    const maxX = Math.floor(x + r);
    const minZ = Math.floor(z - r);
    const maxZ = Math.floor(z + r);
    const minY = Math.floor(y + 0.02);
    const maxY = Math.floor(y + h - 0.02);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        for (let cz = minZ; cz <= maxZ; cz++) {
          if (this.world.isSolid(cx, cy, cz)) return true;
        }
      }
    }
    return false;
  }

  /**
   * One fixed step. `input` is { forward, right, jump }, each -1, 0 or 1 (jump 0 or 1). Axis by axis, so a wall
   * stops one direction and leaves the other alone; velocity along gravity is zeroed only by a floor.
   */
  update(dt, input) {
    if (this.pinned) {
      this.pos = { ...this.pinned };
      this.vel = { x: 0, y: 0, z: 0 };
      this.grounded = true;
      return;
    }
    const speed = CONFIG.moveSpeed * (this.grounded ? 1 : CONFIG.airControl + 0.34);
    const cos = Math.cos(this.yaw);
    const sin = Math.sin(this.yaw);
    // Camera-forward on the ground plane is (-sin, 0, -cos); right is (cos, 0, -sin).
    const wishX = -sin * input.forward + cos * input.right;
    const wishZ = -cos * input.forward - sin * input.right;
    const wish = Math.hypot(wishX, wishZ);
    const targetX = wish > 0 ? (wishX / wish) * speed : 0;
    const targetZ = wish > 0 ? (wishZ / wish) * speed : 0;
    const grip = this.grounded ? 16 : 7;
    this.vel.x += (targetX - this.vel.x) * Math.min(1, grip * dt);
    this.vel.z += (targetZ - this.vel.z) * Math.min(1, grip * dt);

    const gravity = CONFIG.gravity * this.world.gravity;
    this.vel.y -= gravity * dt;
    if (input.jump && this.grounded) {
      this.vel.y = CONFIG.jumpSpeed * this.world.gravity;
      this.grounded = false;
    }
    this.vel.y = clamp(this.vel.y, -34, 34);

    const steps = Math.max(1, Math.ceil((Math.abs(this.vel.y) + Math.hypot(this.vel.x, this.vel.z)) * dt * 2.2));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      const nx = this.pos.x + this.vel.x * h;
      if (this.blocked(nx, this.pos.y, this.pos.z)) this.vel.x = 0;
      else this.pos.x = nx;

      const nz = this.pos.z + this.vel.z * h;
      if (this.blocked(this.pos.x, this.pos.y, nz)) this.vel.z = 0;
      else this.pos.z = nz;

      const ny = this.pos.y + this.vel.y * h;
      if (this.blocked(this.pos.x, ny, this.pos.z)) {
        const falling = this.vel.y * this.world.gravity > 0;
        if (falling) {
          this.grounded = true;
          this.groundedAt = performance.now();
        }
        this.vel.y = 0;
      } else {
        this.pos.y = ny;
        if (this.vel.y * this.world.gravity > 0) this.grounded = false;
      }
    }

    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
  }
}

// player.js — the walker: a box that moves, jumps and falls under the world's two-way gravity.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// This file keeps the body out of the blocks it walks into and turns the camera angles into movement.
// Jumping always pushes against the current gravity, so the same keys work while walking on a ceiling.

import { AIR_WALK, GRAVITY, JUMP, PLAYER, TERMINAL, WALK } from './config.js';
import { clamp } from './math.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0.78;
    this.pitch = -0.1;
    this.grounded = false;
    this.coyote = 0;
    this.bob = 0;
    this.reset();
  }

  reset() {
    this.pos = { x: -5.5, y: 1.01, z: 7.2 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0.72;
    this.pitch = -0.12;
    this.grounded = false;
    this.coyote = 0;
    this.bob = 0;
  }

  eyePosition() {
    return { x: this.pos.x, y: this.pos.y + PLAYER.eye, z: this.pos.z };
  }

  /** Does the box at this position touch any solid block? */
  collides(x, y, z) {
    const h = PLAYER.width / 2 - 0.002;
    const x0 = Math.floor(x - h);
    const x1 = Math.floor(x + h);
    const z0 = Math.floor(z - h);
    const z1 = Math.floor(z + h);
    const y0 = Math.floor(y + 0.002);
    const y1 = Math.floor(y + PLAYER.height - 0.002);
    for (let bx = x0; bx <= x1; bx += 1) {
      for (let by = y0; by <= y1; by += 1) {
        for (let bz = z0; bz <= z1; bz += 1) {
          if (this.world.solid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  move(dt, input) {
    const g = this.world.gravity;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let wx = -sin * input.forward + cos * input.strafe;
    let wz = -cos * input.forward - sin * input.strafe;
    const len = Math.hypot(wx, wz);
    if (len > 0.0001) {
      wx /= len;
      wz /= len;
    }
    const speed = this.grounded ? WALK : AIR_WALK;
    const grip = this.grounded ? 16 : 4.5;
    const blend = Math.min(1, grip * dt);
    this.vel.x += (wx * speed - this.vel.x) * blend;
    this.vel.z += (wz * speed - this.vel.z) * blend;

    this.coyote = this.grounded ? 0.12 : Math.max(0, this.coyote - dt);
    if (input.jump && this.coyote > 0) {
      this.vel.y = -g * JUMP;
      this.coyote = 0;
      this.grounded = false;
    }

    this.vel.y = clamp(this.vel.y + GRAVITY * g * dt, -TERMINAL, TERMINAL);

    const dx = this.vel.x * dt;
    this.pos.x += dx;
    if (this.collides(this.pos.x, this.pos.y, this.pos.z)) {
      this.pos.x -= dx;
      this.vel.x = 0;
    }
    const dz = this.vel.z * dt;
    this.pos.z += dz;
    if (this.collides(this.pos.x, this.pos.y, this.pos.z)) {
      this.pos.z -= dz;
      this.vel.z = 0;
    }

    const dy = this.vel.y * dt;
    const slices = Math.max(1, Math.ceil(Math.abs(dy) / 0.35));
    const slice = dy / slices;
    let hitY = false;
    for (let i = 0; i < slices; i += 1) {
      const was = this.pos.y;
      this.pos.y += slice;
      if (this.collides(this.pos.x, this.pos.y, this.pos.z)) {
        this.pos.y = was;
        hitY = true;
        break;
      }
    }
    this.grounded = hitY && this.vel.y * g > 0;
    if (hitY) this.vel.y = 0;

    const moving = Math.hypot(this.vel.x, this.vel.z);
    this.bob = this.grounded && moving > 0.8 ? this.bob + dt * 9.5 : Math.max(0, this.bob - dt * 6);
  }
}

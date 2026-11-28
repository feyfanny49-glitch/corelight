// player.js — the walker: an axis-aligned box that walks, jumps and falls under the world's two-way pull.
// CORELIGHT is a first-person voxel sandbox, so the body is a 0.62 x 1.72 box against unit cells.
// Jumping always pushes against the current pull, so the same keys work standing on an island's underside.
// This file keeps the body out of the blocks and turns yaw/pitch into a walking direction; nothing else.
// v4 pass: the body is unchanged. Standing on the slate stair in shot 2's build is the same box collision that
// keeps a walker out of the island, only with gravity pointing the other way.

import { AIR_WALK, GRAVITY, JUMP, PLAYER, TERMINAL, WALK } from './config.js';
import { clamp } from './math.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.grounded = false;
    this.coyote = 0;
    this.bob = 0;
    this.reset();
  }

  reset() {
    this.pos = { x: -5.5, y: 1.02, z: 6.8 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = -0.66;
    this.pitch = -0.05;
    this.grounded = false;
    this.coyote = 0;
    this.bob = 0;
  }

  eye() {
    return { x: this.pos.x, y: this.pos.y + PLAYER.eye, z: this.pos.z };
  }

  /** Does the body at this position touch a solid cell? */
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
    const pull = this.world.gravity;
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
    const grip = this.grounded ? 17 : 6;
    const blend = Math.min(1, grip * dt);
    this.vel.x += (wx * speed - this.vel.x) * blend;
    this.vel.z += (wz * speed - this.vel.z) * blend;

    this.coyote = this.grounded ? 0.12 : Math.max(0, this.coyote - dt);
    if (input.jump && this.coyote > 0) {
      this.vel.y = -pull * JUMP;
      this.coyote = 0;
      this.grounded = false;
    }

    this.vel.y = clamp(this.vel.y + GRAVITY * pull * dt, -TERMINAL, TERMINAL);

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

    // The vertical move is sliced so a fast fall cannot tunnel through a one-block island.
    const dy = this.vel.y * dt;
    const slices = Math.max(1, Math.ceil(Math.abs(dy) / 0.32));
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
    this.grounded = hitY && this.vel.y * pull > 0;
    if (hitY) this.vel.y = 0;

    const moving = Math.hypot(this.vel.x, this.vel.z);
    this.bob = this.grounded && moving > 0.9 ? this.bob + dt * 9 : Math.max(0, this.bob - dt * 6);
  }
}

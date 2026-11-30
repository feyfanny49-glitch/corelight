// Job: the body you drive. A 0.68-wide, 1.78-tall AABB that collides with the voxel grid one axis at a time, walks
// on whatever surface the current pull makes a floor, jumps against that pull, takes a warden's shove, and dies in
// the void. It also produces the crosshair ray and the arc a flip draws between where you were and where you are.

import { CONFIG } from './config.js';
import { clamp } from './math.js';

export class Player {
  constructor(spawn) {
    this.pos = { x: spawn.x, y: spawn.y, z: spawn.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = -0.08;
    this.onGround = false;
    this.coyote = 0;
    this.radius = CONFIG.playerRadius;
    this.height = CONFIG.playerHeight;
    this.walkTime = 0;
    this.alive = true;
    this.arc = null;
    this.knockTimer = 0;
    this.wingsTimer = 0;
  }

  forward() {
    return { x: -Math.sin(this.yaw), y: 0, z: -Math.cos(this.yaw) };
  }

  right() {
    return { x: Math.cos(this.yaw), y: 0, z: -Math.sin(this.yaw) };
  }

  looking() {
    const cp = Math.cos(this.pitch);
    return { x: -Math.sin(this.yaw) * cp, y: Math.sin(this.pitch), z: -Math.cos(this.yaw) * cp };
  }

  eye() {
    return { x: this.pos.x, y: this.pos.y + CONFIG.eyeHeight, z: this.pos.z };
  }

  teleport(x, y, z) {
    this.pos = { x, y, z };
    this.vel = { x: 0, y: 0, z: 0 };
  }

  knock(vx, vy, vz) {
    this.vel.x += vx;
    this.vel.y += vy;
    this.vel.z += vz;
    this.knockTimer = 0.65;
    this.onGround = false;
  }

  /** One axis at a time, so a wall never eats a jump and a ceiling never traps a fall. */
  collide(world, axis, amount) {
    if (!amount) return false;
    this.pos[axis] += amount;
    const minX = Math.floor(this.pos.x - this.radius);
    const maxX = Math.floor(this.pos.x + this.radius);
    const minY = Math.floor(this.pos.y);
    const maxY = Math.floor(this.pos.y + this.height - 0.001);
    const minZ = Math.floor(this.pos.z - this.radius);
    const maxZ = Math.floor(this.pos.z + this.radius);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (!world.isSolid(x, y, z)) continue;
          if (axis === 'x') {
            if (amount > 0) this.pos.x = Math.min(this.pos.x, x - this.radius - 0.001);
            else this.pos.x = Math.max(this.pos.x, x + 1 + this.radius + 0.001);
          } else if (axis === 'z') {
            if (amount > 0) this.pos.z = Math.min(this.pos.z, z - this.radius - 0.001);
            else this.pos.z = Math.max(this.pos.z, z + 1 + this.radius + 0.001);
          } else {
            if (amount > 0) this.pos.y = Math.min(this.pos.y, y - this.height - 0.001);
            else this.pos.y = Math.max(this.pos.y, y + 1 + 0.001);
            this.onGround = world.gravity > 0 ? amount < 0 : amount > 0;
            this.vel.y = 0;
          }
          return true;
        }
      }
    }
    return false;
  }

  update(dt, world, input) {
    if (this.knockTimer > 0) this.knockTimer -= dt;
    const g = world.gravity;
    const gain = this.onGround ? 1 : CONFIG.airControl;
    const f = this.forward();
    const r = this.right();
    let mx = 0;
    let mz = 0;
    if (input.forward) { mx += f.x; mz += f.z; }
    if (input.back) { mx -= f.x; mz -= f.z; }
    if (input.right) { mx += r.x; mz += r.z; }
    if (input.left) { mx -= r.x; mz -= r.z; }
    const len = Math.hypot(mx, mz) || 1;
    const speed = CONFIG.walk * (input.sprint ? 1.34 : 1);
    const targetX = (mx / len) * speed * gain;
    const targetZ = (mz / len) * speed * gain;
    const blend = this.knockTimer > 0 ? 0.06 : 0.32;
    this.vel.x += (targetX - this.vel.x) * blend;
    this.vel.z += (targetZ - this.vel.z) * blend;
    if (mx || mz) this.walkTime += dt * (input.sprint ? 11 : 8);

    // Gravity pulled toward -y when g = 1; the wings upgrade floats you once after a mid-air flip.
    if (this.wingsTimer > 0) {
      this.wingsTimer -= dt;
      this.vel.y += (0 - this.vel.y) * Math.min(1, dt * 2.4);
    } else {
      this.vel.y += -CONFIG.gravity * g * dt;
    }
    if (input.jump && (this.onGround || this.coyote > 0)) {
      this.vel.y = -CONFIG.jump * g;
      this.onGround = false;
      this.coyote = 0;
    }
    this.coyote = Math.max(0, this.coyote - dt);
    if (this.onGround) this.coyote = 0.1;

    this.onGround = false;
    this.collide(world, 'x', this.vel.x * dt);
    this.collide(world, 'y', this.vel.y * dt);
    this.collide(world, 'z', this.vel.z * dt);

    // Keep a body from sliding through a one-block seam at speed.
    if (world.isSolid(Math.floor(this.pos.x), Math.floor(this.pos.y), Math.floor(this.pos.z))) {
      this.pos.y += (g > 0 ? 1 : -1) * 0.15;
    }
    if (this.pos.y < CONFIG.voidY || this.pos.y > CONFIG.ceilingY) this.alive = false;
    return this;
  }

  startArc() {
    this.arc = { from: { x: this.pos.x, y: this.pos.y, z: this.pos.z }, t: 0, to: { x: this.pos.x, y: this.pos.y, z: this.pos.z } };
  }

  updateArc(dt) {
    if (!this.arc) return null;
    this.arc.t += dt;
    this.arc.to = { x: this.pos.x, y: this.pos.y, z: this.pos.z };
    return this.arc;
  }

  clampedPitch() {
    return clamp(this.pitch, -1.45, 1.45);
  }
}

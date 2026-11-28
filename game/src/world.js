// world.js — the voxel store: a sparse grid of cells with solidity, a ray march and a generation hook.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// Generation lives in world-gen.js, breaking and placing in terrain.js, the flip in gravity.js, the goal in beacon.js.
// This file only answers "what block is here" and "what does the camera see", so every rule can share it.

import { AIR, isSolid } from './blocks.js';
import { Beacon } from './beacon.js';
import { RAY_STEP } from './config.js';
import { keyOf } from './math.js';
import { generateWorld } from './world-gen.js';

export class World {
  constructor(seed = 7) {
    this.seed = seed;
    this.cells = new Map();
    this.structure = new Set();
    this.falling = [];
    this.islands = [];
    this.gravity = -1;
    this.revision = 0;
    this.beacon = new Beacon(this);
    generateWorld(this);
    this.revision += 1;
  }

  get(x, y, z) {
    return this.cells.get(keyOf(x, y, z)) ?? AIR;
  }

  solid(x, y, z) {
    return isSolid(this.get(x, y, z));
  }

  set(x, y, z, type, structural = false) {
    const key = keyOf(x, y, z);
    if (type === AIR) this.cells.delete(key);
    else this.cells.set(key, type);
    if (structural) this.structure.add(key);
    this.revision += 1;
  }

  /** Step from the camera until a solid cell is found; returns it and the empty cell before it. */
  raycast(origin, dir, reach) {
    let before = null;
    for (let t = 0; t <= reach; t += RAY_STEP) {
      const x = Math.floor(origin.x + dir.x * t);
      const y = Math.floor(origin.y + dir.y * t);
      const z = Math.floor(origin.z + dir.z * t);
      if (before && before.x === x && before.y === y && before.z === z) continue;
      if (this.solid(x, y, z)) {
        return { x, y, z, type: this.get(x, y, z), before };
      }
      before = { x, y, z };
    }
    return null;
  }
}

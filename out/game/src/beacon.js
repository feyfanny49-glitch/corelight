// beacon.js — the goal: eight sockets in a ring, the eight sky-cores, filling a socket and lighting the beacon.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// This file owns the score: which sockets are filled, which cores are still out there, and when the beacon wins.
// The world, the view, the HUD and the shots all ask this one object for the count, so the goal has a single home.

import { CRYSTAL } from './blocks.js';
import { CORES_TO_LIGHT } from './config.js';

export class Beacon {
  constructor(world) {
    this.world = world;
    this.sockets = [];
    this.cores = [];
  }

  addSocket(x, y, z) {
    this.sockets.push({ x, y, z, filled: false });
  }

  addCore(x, y, z) {
    this.cores.push({ x, y, z });
  }

  socketAt(x, y, z) {
    return this.sockets.find((s) => s.x === x && s.y === y && s.z === z) ?? null;
  }

  coresSet() {
    let n = 0;
    for (const s of this.sockets) if (s.filled) n += 1;
    return n;
  }

  socketsLeft() {
    return this.sockets.length - this.coresSet();
  }

  /** Take a sky-core out of the world; true when the cell really held one. */
  collectCore(x, y, z) {
    const at = this.cores.findIndex((c) => c.x === x && c.y === y && c.z === z);
    if (at < 0) return false;
    this.cores.splice(at, 1);
    return true;
  }

  /** Set a carried core into its socket; the socket becomes crystal and the count rises by one. */
  setCoreInSocket(index) {
    const s = this.sockets[index];
    if (!s || s.filled) return false;
    s.filled = true;
    this.world.set(s.x, s.y, s.z, CRYSTAL);
    return true;
  }

  /** The beacon is lit once every socket holds a core. */
  winBeacon() {
    return this.coresSet() >= CORES_TO_LIGHT;
  }
}

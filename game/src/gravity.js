// gravity.js — the twist: flipping the pull, finding every block nothing braces, and the falling debris.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// A block holds when it rests, through a chain of blocks, on an island cell, a brace or the beacon.
// Everything else detaches on a flip and climbs or falls toward the new pull, then settles on whatever it meets.

import { BEACON, BRACE, CRYSTAL, SOCKET, isAnchor } from './blocks.js';
import { FALL_ACCEL, FALL_MAX, FALL_SPEED } from './config.js';
import { keyOf, parseKey } from './math.js';

/**
 * Keep everything that reaches an anchor against the new pull: the island rock, brace blocks and
 * the beacon. From a braced cell, the cell it rests on is braced too. Returns the loose cells.
 */
export function blocksUnbracedBy(world) {
  const braced = new Set();
  const stack = [];
  for (const key of world.structure) {
    if (!world.cells.has(key)) continue;
    braced.add(key);
    stack.push(key);
  }
  for (const [key, type] of world.cells) {
    if (isAnchor(type) && !braced.has(key)) {
      braced.add(key);
      stack.push(key);
    }
  }
  while (stack.length) {
    const [x, y, z] = parseKey(stack.pop());
    const key = keyOf(x, y - world.gravity, z);
    if (world.cells.has(key) && !braced.has(key)) {
      braced.add(key);
      stack.push(key);
    }
  }
  const loose = [];
  for (const [key, type] of world.cells) {
    if (braced.has(key)) continue;
    if (type === CRYSTAL || type === BEACON || type === SOCKET || type === BRACE) continue;
    loose.push([key, type]);
  }
  return loose;
}

/** Detach every unbraced cell into the falling list; returns how many blocks let go. */
export function dropUnbracedBlocks(world) {
  let dropped = 0;
  for (const [key, type] of blocksUnbracedBy(world)) {
    if (world.falling.length >= FALL_MAX) break;
    const [x, y, z] = parseKey(key);
    world.cells.delete(key);
    world.falling.push({ type, x, y, z, off: 0, vy: 0 });
    dropped += 1;
  }
  return dropped;
}

/** Flip the pull, drop the unbraced blocks and tell the caller how many moved. */
export function flipGravity(world) {
  world.gravity = -world.gravity;
  const dropped = dropUnbracedBlocks(world);
  world.revision += 1;
  return dropped;
}

/** Step the debris along the current pull and settle it on the first solid cell it meets. */
export function stepFallingBlocks(world, dt) {
  if (!world.falling.length) return;
  const dir = world.gravity;
  for (const f of world.falling) {
    f.vy = Math.min(f.vy + FALL_ACCEL * dt, FALL_SPEED);
    f.off += dir * f.vy * dt;
    let guard = 0;
    while (Math.abs(f.off) >= 1 && guard < 16) {
      guard += 1;
      const step = Math.sign(f.off);
      if (world.solid(f.x, f.y + step, f.z)) {
        f.off = 0;
        f.done = true;
        break;
      }
      f.y += step;
      f.off -= step;
    }
    if (!f.done && (f.y < -76 || f.y > 96)) f.dead = true;
  }
  const keep = [];
  for (const f of world.falling) {
    if (f.dead) continue;
    if (f.done) {
      if (world.get(f.x, f.y, f.z) === 0) world.cells.set(keyOf(f.x, f.y, f.z), f.type);
      continue;
    }
    keep.push(f);
  }
  world.falling = keep;
  world.revision += 1;
}

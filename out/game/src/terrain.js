// terrain.js — the hands on the blocks: breaking a cell for a core or a block, and placing a block back.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// Mining here means "remove whatever is solid", except the beacon and its sockets, which stay protected.
// A mined crystal leaves the beacon's core list; the caller decides what to do with the block that came out.

import { AIR, BEACON, CRYSTAL, SOCKET, isSolid } from './blocks.js';
import { keyOf } from './math.js';

/** Remove one cell. Returns the block type, or null when the cell is empty or protected. */
export function mineBlock(world, x, y, z) {
  const type = world.get(x, y, z);
  if (!isSolid(type)) return null;
  if (type === BEACON || type === SOCKET) return null;
  if (type === CRYSTAL) {
    if (world.beacon.socketAt(x, y, z)) return null;
    world.beacon.collectCore(x, y, z);
  }
  world.cells.delete(keyOf(x, y, z));
  world.structure.delete(keyOf(x, y, z));
  world.revision += 1;
  return type;
}

/** Fill one empty cell. False when the cell is already taken. */
export function placeBlock(world, x, y, z, type) {
  if (world.get(x, y, z) !== AIR) return false;
  world.set(x, y, z, type);
  return true;
}

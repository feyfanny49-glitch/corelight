// config.js — the rulebook: fixed step, island sizes, the walker's body, two-way gravity, reach and the void.
// CORELIGHT is a first-person voxel sandbox on five islands that float above an endless drop.
// The twist is F: it reverses the pull, and every block no brace holds onto lets go the new way.
// Every number the world, the walker, the camera and the overlay use sits here, so one edit retunes the whole build.
// Nothing in this file runs on its own; it is the single place the game's tuning is written down.
// v4 pass: no tuning moved. The stat column gained MINED and PLACED, and both are counts, not constants.

export const STEP = 1 / 60;              // the simulation's fixed step, in seconds
export const MAX_FRAME = 0.1;            // a long frame is cut here so a tab switch cannot teleport the walker
export const DEFAULT_SEED = 7;
export const VIEW = { width: 1280, height: 800 };

// The walker. Units are blocks; the eye sits near the top of the 1.72-block body.
export const WALK = 5.2;
export const AIR_WALK = 6.4;
export const JUMP = 8.2;
export const GRAVITY = 21;
export const TERMINAL = 27;
export const PLAYER = { width: 0.62, height: 1.72, eye: 1.54 };

// The hands. A ray march, not a three.js raycaster: the world is a sparse map of unit cells.
export const REACH = 6.4;
export const RAY_STEP = 0.06;

// The goal.
export const CORE_TOTAL = 8;
export const SOCKET_RING = [
  [0, -2], [2, -2], [2, 0], [2, 2], [0, 2], [-2, 2], [-2, 0], [-2, -2],
];

// Blocks torn loose by a flip, and how far out of the world a run may drift before it ends.
export const FALL_ACCEL = 30;
export const FALL_SPEED = 34;
export const FALL_MAX = 260;
export const VOID = { low: -56, high: 82, side: 112 };

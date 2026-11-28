// config.js — the rulebook's numbers: fixed step, island and player sizes, gravity, reach, cores, sockets.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// This file holds no behaviour of its own; the world, the player, the view and the HUD all read it.
// Keeping every number here means one edit retunes the whole game without hunting through the modules.

export const STEP = 1 / 60;
export const MAX_FRAME = 0.1;
export const SEED = 7;
export const VIEW = { width: 1280, height: 800 };

export const WALK = 5.4;
export const AIR_WALK = 4.4;
export const JUMP = 7.8;
export const GRAVITY = 21;
export const TERMINAL = 27;
export const PLAYER = { width: 0.62, height: 1.72, eye: 1.56 };

export const REACH = 6.5;
export const RAY_STEP = 0.06;

export const CORE_TOTAL = 8;
export const CORES_TO_LIGHT = 8;

export const FALL_ACCEL = 26;
export const FALL_MAX = 220;
export const FALL_SPEED = 30;

export const VOID_LOW = -62;
export const VOID_HIGH = 86;
export const VOID_SIDE = 130;

export const SOCKET_RING = [
  [0, -2], [2, -2], [2, 0], [2, 2], [0, 2], [-2, 2], [-2, 0], [-2, -2],
];

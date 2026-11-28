// config.js — every number that decides how CORELIGHT feels, in one place: the pull of gravity, the
// player's size and reach, the pace of the fixed simulation step, the island layout, and the dusk palette
// the renderer and the HUD both draw from. No DOM and no three.js here, so a shot can tune the game in
// Node-free isolation and every other module can read the same truth.

export const CONFIG = {
  // simulation
  fixedStep: 1 / 60,
  maxFrame: 0.1,

  // the pull. Larger numbers make the flip feel like a slingshot.
  gravity: 27,
  terminal: 34,
  moveSpeed: 6.4,
  airControl: 0.72,
  jumpSpeed: 9.2,
  groundFriction: 0.62,
  airFriction: 0.92,

  // the body
  playerWidth: 0.62,
  playerHeight: 1.72,
  eyeHeight: 1.58,
  subStep: 0.045,

  // the pick
  reach: 7.2,
  rayStep: 0.055,

  // the sky
  coresToWin: 8,
  voidY: -56,
  skyCeiling: 156,
  deathDepth: 46,
  maxFalling: 260,

  // camera
  fov: 58,
  near: 0.08,
  far: 520,
};

// Senja palette: indigo sky, amber horizon, cool stone and one cyan that means "core".
export const PALETTE = {
  skyTop: 0x06091a,
  skyMid: 0x2a2350,
  skyHorizon: 0xef8550,
  sun: 0xffd2a0,
  fog: 0x2a2340,
  core: 0x7df1ff,
  coreDeep: 0x2a9fc6,
  socket: 0xffbf74,
  beam: 0xbfefff,
  star: 0xdbe6ff,
  ambient: 0x9fb0d8,
};

// The five islands, in world units. `top` is the highest solid layer, `thick` how many layers it has.
// The first one is the beacon island; the rest hang at different heights so the sky reads as a place.
export const ISLANDS = [
  { x: 0, z: 0, top: 8, thick: 2, radius: 12.4, main: true },
  { x: 31, z: 10, top: 14, thick: 2, radius: 7.2 },
  { x: -29, z: 17, top: 20, thick: 2, radius: 8.2 },
  { x: 13, z: -31, top: 26, thick: 2, radius: 7.0 },
  { x: -23, z: -27, top: 31, thick: 2, radius: 6.2 },
];

// Where the eight cores wait: under an island, one layer below its lowest solid layer.
export const CORE_SPOTS = [
  { island: 0, angle: 0.55, radius: 0.62 },
  { island: 0, angle: 3.5, radius: 0.66 },
  { island: 1, angle: 1.1, radius: 0.55 },
  { island: 1, angle: 4.3, radius: 0.6 },
  { island: 2, angle: 0.2, radius: 0.58 },
  { island: 2, angle: 2.9, radius: 0.62 },
  { island: 3, angle: 5.4, radius: 0.5 },
  { island: 4, angle: 1.9, radius: 0.54 },
];

// The dais on the main island: a stone drum with the beacon at its centre and eight sockets in a ring.
export const SHRINE = {
  y: 9,
  radius: 5.4,
  beaconHeight: 6,
  socketRadius: 3.6,
};

export const FOG = { near: 52, far: 240 };

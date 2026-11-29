// Job: every tuning number and proper noun in one place — the five islands (name, centre, radius, depth, core
// count and rock colours), the beacon's dais and eight socket offsets, the score table, the palette the dusk is
// painted with, and the physics the player feels. Nothing here touches the DOM, the clock or the network.

import { TYPE } from './blocks.js';

export const CONFIG = {
  version: '6.0.0',
  fixedStep: 1 / 60,
  fov: 66,
  near: 0.08,
  far: 430,
  gravity: 27,
  moveSpeed: 6.4,
  airControl: 0.66,
  jumpSpeed: 9.6,
  stepUp: 0.02,
  player: { radius: 0.31, height: 1.74, eye: 1.56, reach: 7.2 },
  voidY: -30,
  skyCeiling: 62,
  fogNear: 46,
  fogFar: 178,
  coresToWin: 8,
  timeBudget: 600,
  islandCount: 5,
  blockCount: 12,
  featCount: 15,
  trialCount: 4,
  wardenCount: 3,
  respawnCoreDelay: 2.5,
};

/** The dusk: indigo overhead, amber on the horizon, storm cloud between, and a cyan core glow that cuts it. */
export const PALETTE = {
  skyTop: 0x131234,
  skyMid: 0x3a2a58,
  skyHorizon: 0xd8743d,
  skyLow: 0x2a1e42,
  sun: 0xffbd74,
  fog: 0x2b2340,
  star: 0xfff1d6,
  core: 0x66f3ff,
  coreShell: 0x9ffff4,
  socket: 0xffc46b,
  beam: 0xffd79a,
  cloud: 0x191a2e,
  rain: 0xa9c6ef,
  dust: 0xffd9a6,
  shadow: 0x080b18,
};

/**
 * Five islands, each with its own name, rock recipe, core count and danger. Island 5 is the twist at full
 * strength: its single core is loose, held by nothing, so the first flip sends it drifting until it can be caught.
 */
export const ISLANDS = [
  {
    id: 1, name: 'LANTERN ROCK', center: [0, 4, 0], radius: 9, depth: 4, cores: 2, looseCores: false,
    top: TYPE.TURF, body: TYPE.SLATE, under: TYPE.SLATE, accent: TYPE.MOSS, danger: 'home island · the beacon',
  },
  {
    id: 2, name: 'HOLLOW DRIFT', center: [-25, 6, -7], radius: 7, depth: 4, cores: 2, looseCores: false,
    top: TYPE.MOSS, body: TYPE.SLATE, under: TYPE.SLATE, accent: TYPE.TURF, danger: 'hollow underside · a warden',
  },
  {
    id: 3, name: 'GALE SPIRE', center: [23, 9, -6], radius: 6, depth: 5, cores: 2, looseCores: false,
    top: TYPE.SAND, body: TYPE.RUST, under: TYPE.SLATE, accent: TYPE.ICE, danger: 'a tall spire · thin rim',
  },
  {
    id: 4, name: 'RUST SHOAL', center: [-3, 12, 22], radius: 5.5, depth: 4, cores: 1, looseCores: false,
    top: TYPE.RUST, body: TYPE.SLATE, under: TYPE.SLATE, accent: TYPE.EMBER, danger: 'ember seams · a warden',
  },
  {
    id: 5, name: 'THE UNMOORED', center: [16, 16, 30], radius: 5, depth: 4, cores: 1, looseCores: true,
    top: TYPE.ICE, body: TYPE.SLATE, under: TYPE.SLATE, accent: TYPE.CRYSTAL, danger: 'the core hangs free — flip to catch it',
  },
];

/** The beacon: a slate dais on the home island, eight socket pedestals in a ring, and the obelisk they feed. */
export const SHRINE = {
  x: 0,
  y: 7,
  z: 0,
  daisRadius: 4.6,
  socketY: 8,
  socketRing: [
    [-3, 0], [-2, -2], [0, -3], [2, -2],
    [3, 0], [2, 2], [0, 3], [-2, 2],
  ],
  obeliskFrom: 8,
  obeliskTo: 13,
  beamBase: 14,
  spawn: { x: 0, y: 9, z: 6.5 },
};

/** The wallet of the run: what every action pays, and what the clock pays back when the beacon fires. */
export const SCORE = {
  mine: 400,
  place: 150,
  core: 500,
  chain: { 2: 1000, 3: 2000, 4: 4000 },
  island: 1500,
  warden: 2000,
  death: -250,
  timePerSecond: 50,
  timeBudget: 600,
};

/** What a chain of n sockets pays on top of the core: x2 1000, x3 2000, x4 and beyond 4000. */
export function chainBonus(n) {
  if (n >= 4) return SCORE.chain[4];
  return SCORE.chain[n] ?? 0;
}

/** The colours a hotbar swatch uses, taken straight from the block table. */
export const BLOCK_SWATCH = { size: 40 };

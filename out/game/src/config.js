// Job: the numbers the whole archipelago is built from. Six named islands and the weather front each drags with it,
// the beacon dais and its ring of sockets, the physics a body feels, and the points the judge reads. World, render,
// player, wardens and scenes import this file; no other module is allowed to invent a coordinate or a score value.

import { TYPE } from './blocks.js';

export const CONFIG = {
  width: 1280,
  height: 800,
  gravity: 29,
  jump: 9.4,
  walk: 6.4,
  airControl: 0.72,
  playerRadius: 0.34,
  playerHeight: 1.78,
  eyeHeight: 1.56,
  reach: 6.2,
  mineStep: 0.06,
  flipCooldown: 1.6,
  voidY: -58,
  ceilingY: 104,
  maxCells: 6200,
  chainSeconds: 46,
  parTime: 600,
};

// Each front carries the three sky stops, a fog colour and density, a wind vector (blocks per second, used both by
// the drifting particles and by the HUD's wind readout), the particle kind, and whether lightning lives here.
export const WEATHERS = {
  CLEAR: {
    name: 'CLEAR', sky: ['#171a3c', '#5b3a63', '#ffb066'], fog: 0.0075, fogColor: '#4a3550',
    wind: [0.4, 0.2], particles: 'dust', density: 130, flash: false, sun: '#ffcf8a', storm: 0.15,
  },
  MIST: {
    name: 'MIST', sky: ['#1a2038', '#55506b', '#e6a577'], fog: 0.018, fogColor: '#6a6070',
    wind: [0.9, -0.4], particles: 'dust', density: 260, flash: false, sun: '#ffc08c', storm: 0.25,
  },
  RAIN: {
    name: 'RAIN', sky: ['#0d1426', '#2c3a55', '#a77a6c'], fog: 0.016, fogColor: '#455466',
    wind: [2.7, 0.9], particles: 'rain', density: 520, flash: false, sun: '#d9a98c', storm: 0.55,
  },
  GALE: {
    name: 'GALE', sky: ['#101a30', '#34405e', '#c98a67'], fog: 0.012, fogColor: '#4a5568',
    wind: [6.8, 2.4], particles: 'rain', density: 380, flash: false, sun: '#f0b083', storm: 0.6,
  },
  STORM: {
    name: 'STORM', sky: ['#090c1c', '#1d253d', '#6f5a63'], fog: 0.021, fogColor: '#333c52',
    wind: [8.4, -3.2], particles: 'rain', density: 760, flash: true, sun: '#b98a76', storm: 0.95,
  },
  ECLIPSE: {
    name: 'ECLIPSE', sky: ['#05060f', '#171331', '#5b2f52'], fog: 0.023, fogColor: '#221d3a',
    wind: [3.6, 1.6], particles: 'dust', density: 200, flash: true, sun: '#b46aff', storm: 0.85,
  },
};

// Island one is the widest and carries the beacon. Every later island sits higher or lower, gets smaller, and is
// framed by a rougher front. `looseCores` frees all of an island's cores from its rock: a flip drops them.
export const ISLANDS = [
  {
    id: 1, name: 'LANTERN ROCK', center: [0, 6, 0], radius: 10.5, depth: 5, cores: 1,
    weather: 'CLEAR', body: TYPE.SLATE, top: TYPE.MOSS, under: TYPE.RUST, accent: TYPE.PLANK,
    danger: 1, beacon: true, looseCores: false,
  },
  {
    id: 2, name: 'HOLLOW DRIFT', center: [31, -3, -15], radius: 7.2, depth: 4, cores: 1,
    weather: 'MIST', body: TYPE.SLATE, top: TYPE.TURF, under: TYPE.RUST, accent: TYPE.ICE,
    danger: 2, beacon: false, looseCores: false,
  },
  {
    id: 3, name: 'GALE SPIRE', center: [-27, 9, -24], radius: 6.0, depth: 4, cores: 2,
    weather: 'GALE', body: TYPE.ICE, top: TYPE.SAND, under: TYPE.SLATE, accent: TYPE.CRYSTAL,
    danger: 3, beacon: false, looseCores: false,
  },
  {
    id: 4, name: 'RUST SHOAL', center: [19, 15, 27], radius: 6.4, depth: 4, cores: 2,
    weather: 'RAIN', body: TYPE.RUST, top: TYPE.SCORCH, under: TYPE.SLATE, accent: TYPE.EMBER,
    danger: 4, beacon: false, looseCores: false,
  },
  {
    id: 5, name: 'EMBER WAKE', center: [-25, -12, 22], radius: 5.4, depth: 3, cores: 2,
    weather: 'STORM', body: TYPE.SCORCH, top: TYPE.EMBER, under: TYPE.RUST, accent: TYPE.PLASMA,
    danger: 5, beacon: false, looseCores: false,
  },
  {
    id: 6, name: 'STORMHEART', center: [6, 27, -47], radius: 7.4, depth: 4, cores: 2,
    weather: 'ECLIPSE', body: TYPE.MIRROR, top: TYPE.REEF, under: TYPE.SLATE, accent: TYPE.PLASMA,
    danger: 6, beacon: false, looseCores: true,
  },
];

// The beacon stands on LANTERN ROCK: a slate dais, a ring of ten sockets, and an obelisk to sight the beam up.
export const SHRINE = {
  x: 0, y: 11, z: 0, daisRadius: 7.4, socketY: 13, socketRingRadius: 5.2,
  obeliskFrom: 13, obeliskTo: 21, extraSocket: 10,
};

// Eleventh entry is the dark socket the EXTRA SOCKET draft opens; it sits just outside the ten.
export const SOCKET_RING = Array.from({ length: 11 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
  const radius = i === 10 ? SHRINE.socketRingRadius + 1.6 : SHRINE.socketRingRadius;
  return {
    index: i,
    x: Math.round(SHRINE.x + Math.cos(angle) * radius),
    z: Math.round(SHRINE.z + Math.sin(angle) * radius),
  };
});

export const WARDEN_DEFS = [
  { id: 1, name: 'THE LISTENER', island: 2, shells: 7, eye: 1.0, speed: 1.5, aggro: 1.0 },
  { id: 2, name: 'THE CULLER', island: 3, shells: 7, eye: 1.05, speed: 1.7, aggro: 1.05 },
  { id: 3, name: 'RIME WATCH', island: 4, shells: 8, eye: 1.1, speed: 1.8, aggro: 1.1 },
  { id: 4, name: 'ASH KEEPER', island: 5, shells: 8, eye: 1.15, speed: 2.0, aggro: 1.15 },
  { id: 5, name: 'STORMHEART', island: 6, shells: 10, eye: 1.5, speed: 1.9, aggro: 1.35, boss: true },
];

export const TRIAL_WARDENS = { CALM: 0, DRIFT: 2, GALE: 3, VOIDLESS: 5, ECLIPSE: 5 };

// Chain pays per socket in a row: 2nd, 3rd, 4th, 5th and beyond.
export const CHAIN_BONUS = [0, 0, 1000, 2000, 4000, 8000];

export const SCORE = { core: 500, island: 1500, warden: 2000, shard: 250, death: -250 };

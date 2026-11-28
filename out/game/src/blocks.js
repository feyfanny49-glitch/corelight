// blocks.js — the palette: one table of block ids, names, dusk-desaturated colours and their three rules.
// CORELIGHT's blocks are its own set: moss, loam, slate, dust, core crystal, socket, obelisk, copper brace.
// `solid` blocks collide and can be mined; `glow` blocks are drawn unlit so they read as light sources;
// `anchor` blocks brace whatever rests against them, which is the whole point of a brace in a gravity flip.
// v4 pass: no id changed. Slate (`STONE`) is the block shot 2's stair is built from, because its pale grey
// separates at a glance from the moss and loam of the island the pit was cut into.

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const SAND = 4;
export const CRYSTAL = 5;
export const SOCKET = 6;
export const BEACON = 7;
export const BRACE = 8;
export const LIT = 9;

/** One entry per id, in id order. Colours are muted on purpose: the dusk light does the warming. */
export const BLOCKS = [
  { id: AIR, name: 'air', color: '#000000', solid: false, glow: false, anchor: false },
  { id: GRASS, name: 'moss', color: '#7ba169', solid: true, glow: false, anchor: false },
  { id: DIRT, name: 'loam', color: '#8a6549', solid: true, glow: false, anchor: false },
  { id: STONE, name: 'slate', color: '#99a0b2', solid: true, glow: false, anchor: false },
  { id: SAND, name: 'dust', color: '#dcc79e', solid: true, glow: false, anchor: false },
  { id: CRYSTAL, name: 'core', color: '#5ff0ff', solid: true, glow: true, anchor: false },
  { id: SOCKET, name: 'socket', color: '#2b4155', solid: true, glow: false, anchor: true },
  { id: BEACON, name: 'obelisk', color: '#6a5340', solid: true, glow: false, anchor: true },
  { id: BRACE, name: 'brace', color: '#c2823f', solid: true, glow: false, anchor: true },
  { id: LIT, name: 'lit', color: '#ffd489', solid: true, glow: true, anchor: true },
];

/** Slots 1 to 5: the core slot reports what is carried; the rest are building blocks. */
export const HOTBAR = [CRYSTAL, STONE, DIRT, SAND, BRACE];

const SOLID = new Uint8Array(BLOCKS.length);
const ANCHOR = new Uint8Array(BLOCKS.length);
for (const b of BLOCKS) {
  SOLID[b.id] = b.solid ? 1 : 0;
  ANCHOR[b.id] = b.anchor ? 1 : 0;
}

export const blockOf = (type) => BLOCKS[type] ?? BLOCKS[AIR];
export const isSolid = (type) => SOLID[type] === 1;
export const isAnchor = (type) => ANCHOR[type] === 1;

// blocks.js — the block palette: ids, names, colours and the rules for solid, glowing and anchor blocks.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// The renderer, the HUD swatches and the world's solidity tests all read this one table, so a block is defined once.
// Crystal is the core and the socket fill; brace is the block that anchors whatever you build.

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const SAND = 4;
export const CRYSTAL = 5;
export const SOCKET = 6;
export const BEACON = 7;
export const BRACE = 8;

/** One entry per block id, in id order. `glow` blocks are drawn unlit, `anchor` blocks brace. */
export const BLOCKS = [
  { id: AIR, name: 'air', color: '#000000', solid: false, glow: false, anchor: false },
  { id: GRASS, name: 'grass', color: '#72c94a', solid: true, glow: false, anchor: false },
  { id: DIRT, name: 'dirt', color: '#94603a', solid: true, glow: false, anchor: false },
  { id: STONE, name: 'stone', color: '#94a2b0', solid: true, glow: false, anchor: false },
  { id: SAND, name: 'sand', color: '#e4cf90', solid: true, glow: false, anchor: false },
  { id: CRYSTAL, name: 'crystal', color: '#63f4ff', solid: true, glow: true, anchor: false },
  { id: SOCKET, name: 'socket', color: '#28485d', solid: true, glow: false, anchor: true },
  { id: BEACON, name: 'beacon', color: '#79e6ff', solid: true, glow: true, anchor: true },
  { id: BRACE, name: 'brace', color: '#c2793f', solid: true, glow: false, anchor: true },
];

/** Slots 1 to 5: the crystal slot feeds the beacon, the rest are building blocks. */
export const HOTBAR = [CRYSTAL, STONE, DIRT, SAND, BRACE];

const SOLID = new Uint8Array(BLOCKS.length);
for (const b of BLOCKS) SOLID[b.id] = b.solid ? 1 : 0;

export const isSolid = (type) => SOLID[type] === 1;
export const blockOf = (type) => BLOCKS[type] ?? BLOCKS[AIR];
export const isAnchor = (type) => blockOf(type).anchor;

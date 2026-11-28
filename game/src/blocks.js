// blocks.js — the block catalogue: one table of every kind of cube in CORELIGHT with the three face
// colours the renderer bakes into its geometry, what the pick may break, what the hotbar may place, and
// which types are anchors that a gravity flip can never move. Names live here so the HUD and the world
// cannot disagree about what a cell is.

export const AIR = 0;
export const TURF = 1;
export const DIRT = 2;
export const STONE = 3;
export const SAND = 4;
export const MOSS = 5;
export const BRACE = 6;
export const CORE = 7;
export const BEACON = 8;
export const SOCKET = 9;
export const SOCKET_LIT = 10;
export const LAMP = 11;

const block = (name, top, side, bottom, extra = {}) => ({
  name,
  top,
  side,
  bottom,
  solid: true,
  mineable: true,
  placeable: false,
  anchor: false,
  ...extra,
});

// Desaturated dusk materials: warm top faces, cooler sides, a dark underside. The amber brace and the
// cyan core are the two colours allowed to shout.
export const BLOCKS = [
  null,
  block('TURF', 0x5e7a5b, 0x4b5d48, 0x394439, { placeable: true, mineable: true }),
  block('DIRT', 0x5a4634, 0x4a3a2b, 0x36291f),
  block('SLATE', 0x5b6179, 0x4a5066, 0x363b4d, { placeable: true }),
  block('SAND', 0x9e8c70, 0x87765e, 0x6a5b48, { placeable: true }),
  block('MOSS', 0x40625c, 0x34504b, 0x253b38, { placeable: true }),
  block('BRACE', 0xd29548, 0xa9783b, 0x7b5527, { placeable: true, anchor: true }),
  block('CORE', 0xa8fbff, 0x6fe6f7, 0x2f9ec2, { mineable: true }),
  block('BEACON', 0xdcc69a, 0xb59c72, 0x7f6a4a, { mineable: false, anchor: true }),
  block('SOCKET', 0x3b4053, 0x2e3243, 0x202330, { mineable: false, anchor: true }),
  block('SOCKET_LIT', 0xfff0cc, 0xffc878, 0xd89442, { mineable: false, anchor: true }),
  block('LAMP', 0xfff3d2, 0xffcb80, 0xd49246, { mineable: false, anchor: true }),
];

export const TYPE_COUNT = BLOCKS.length;

/** The five blocks the number keys and the wheel pick between. */
export const HOTBAR = [STONE, SAND, TURF, MOSS, BRACE];

export const isSolid = (type) => type !== AIR && BLOCKS[type] !== undefined;

export const isAnchorType = (type) => BLOCKS[type] !== undefined && BLOCKS[type].anchor === true;

export const blockName = (type) => (BLOCKS[type] ? BLOCKS[type].name : 'AIR');

/** The colour a particle burst uses when this block breaks: its lit top face. */
export const blockSpark = (type) => (BLOCKS[type] ? BLOCKS[type].top : 0xffffff);

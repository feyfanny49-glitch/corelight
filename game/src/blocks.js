// Job: the twelve block types CORELIGHT is made of — three face colours each, how hard they glow, whether they
// are see-through, and the one predicate the rest of the game asks ("is this a block?"). The world, the renderer,
// the hotbar and the mining spark all read this table, so a new material is one entry and nothing else.

export const TYPE = {
  SLATE: 1,
  SAND: 2,
  TURF: 3,
  MOSS: 4,
  BRACE: 5,
  GLASS: 6,
  EMBER: 7,
  ICE: 8,
  RUST: 9,
  SHELL: 10,
  PLANK: 11,
  CRYSTAL: 12,
};

/**
 * Every block: `side`, `top` and `bottom` are the three baked face colours, `spark` is the colour of the chips
 * that fly when it breaks, `glow` (0..1) is how much additive light the block wears, and `alpha` below 1 makes
 * it a see-through pane. `anneal` blocks never let unbraced neighbours down (they are their own anchor).
 */
export const BLOCKS = [
  null,
  { id: 1, key: 'slate', name: 'SLATE', side: 0x59617d, top: 0x6e7796, bottom: 0x3b4157, spark: '#9aa5c6', glow: 0, alpha: 1, brace: false },
  { id: 2, key: 'sand', name: 'SAND', side: 0xd6b184, top: 0xebc99c, bottom: 0xab8b62, spark: '#f0d4a6', glow: 0, alpha: 1, brace: false },
  { id: 3, key: 'turf', name: 'TURF', side: 0x4d7f57, top: 0x6fa86c, bottom: 0x8a6a48, spark: '#86c78a', glow: 0, alpha: 1, brace: false },
  { id: 4, key: 'moss', name: 'MOSS', side: 0x3f6b5a, top: 0x548a72, bottom: 0x2b463c, spark: '#79b795', glow: 0, alpha: 1, brace: false },
  { id: 5, key: 'brace', name: 'BRACE', side: 0xcf8034, top: 0xf0a94f, bottom: 0x8d5320, spark: '#ffc46b', glow: 0.22, alpha: 1, brace: true },
  { id: 6, key: 'glass', name: 'GLASS', side: 0x9fdcff, top: 0xc6ecff, bottom: 0x7fb6d8, spark: '#d5f2ff', glow: 0.1, alpha: 0.42, brace: false },
  { id: 7, key: 'ember', name: 'EMBER', side: 0xe2672f, top: 0xff9a45, bottom: 0x9a3d18, spark: '#ffb066', glow: 0.55, alpha: 1, brace: false },
  { id: 8, key: 'ice', name: 'ICE', side: 0x8fc9e8, top: 0xc7ecfb, bottom: 0x5f93b0, spark: '#d8f3ff', glow: 0.16, alpha: 1, brace: false },
  { id: 9, key: 'rust', name: 'RUST', side: 0x99583f, top: 0xb97254, bottom: 0x6a3929, spark: '#df8f66', glow: 0, alpha: 1, brace: false },
  { id: 10, key: 'shell', name: 'SHELL', side: 0x59c9bd, top: 0x8ff4e6, bottom: 0x2f7e78, spark: '#a8fff4', glow: 0.5, alpha: 1, brace: false },
  { id: 11, key: 'plank', name: 'PLANK', side: 0xb98f5c, top: 0xd6ad77, bottom: 0x87653a, spark: '#e5c391', glow: 0, alpha: 1, brace: false },
  { id: 12, key: 'crystal', name: 'CRYSTAL', side: 0x62dff5, top: 0xb7f8ff, bottom: 0x3c9cb8, spark: '#c8fbff', glow: 0.8, alpha: 0.86, brace: false },
];

export const TYPE_COUNT = BLOCKS.length;
export const CORE_TYPE = TYPE.CRYSTAL;
export const HOTBAR = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export const HOTBAR_PAGES = 2;
export const PER_PAGE = 9;

/** Is this type a block the world holds? */
export const isBlock = (type) => Number.isInteger(type) && type > 0 && type < TYPE_COUNT;

/** Does this type hold the player out? A glass pane does, a missing cell does not. */
export const isSolid = (type) => isBlock(type);

/** Is this type its own anchor, so a flip may not dislodge it? */
export const isBrace = (type) => isBlock(type) && BLOCKS[type].brace;

/** How much additive light this type wears, 0..1. */
export const glowOf = (type) => (isBlock(type) ? BLOCKS[type].glow : 0);

/** The colour of the chips a broken block throws. */
export const sparkOf = (type) => (isBlock(type) ? BLOCKS[type].spark : '#ffffff');

/** The block's display name, for the hotbar and the toasts. */
export const nameOf = (type) => (isBlock(type) ? BLOCKS[type].name : '—');

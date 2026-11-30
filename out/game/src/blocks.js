// Job: the palette. Sixteen block types, each with a dusk colour, a glow strength for the ones that burn, and flags
// for glass and mirror, plus one hotbar order shared by the DOM hotbar, the number keys and the scroll wheel. The
// presence of a type here is what makes it placeable; nothing here loads an image or asks the network for a texture.

export const TYPE = {
  SLATE: 'SLATE',
  SAND: 'SAND',
  TURF: 'TURF',
  MOSS: 'MOSS',
  BRACE: 'BRACE',
  GLASS: 'GLASS',
  EMBER: 'EMBER',
  ICE: 'ICE',
  RUST: 'RUST',
  SHELL: 'SHELL',
  PLANK: 'PLANK',
  CRYSTAL: 'CRYSTAL',
  MIRROR: 'MIRROR',
  PLASMA: 'PLASMA',
  REEF: 'REEF',
  SCORCH: 'SCORCH',
};

// Face brightness baked into the box's vertex colours in BoxGeometry order (px, nx, py, ny, pz, nz). A software
// rasterizer gets its whole sense of form from this, with no light pass and no shadow map.
export const FACE_SHADE = { top: 1.0, px: 0.8, nx: 0.68, pz: 0.88, nz: 0.62, bottom: 0.44 };

export const BLOCKS = {
  SLATE:   { color: 0x5c6684, glow: 0,    glass: false, label: 'SLATE',   note: 'island rock' },
  SAND:    { color: 0xd9b783, glow: 0,    glass: false, label: 'SAND',    note: 'soft ledge' },
  TURF:    { color: 0x74b04c, glow: 0,    glass: false, label: 'TURF',    note: 'grass top' },
  MOSS:    { color: 0x4b7d58, glow: 0,    glass: false, label: 'MOSS',    note: 'beacon green' },
  BRACE:   { color: 0xff8a3c, glow: 0.25, glass: false, label: 'BRACE',   note: 'holds through a flip' },
  GLASS:   { color: 0x9fe2ff, glow: 0.15, glass: true,  label: 'GLASS',   note: 'see through' },
  EMBER:   { color: 0xff6a3d, glow: 0.85, glass: false, label: 'EMBER',   note: 'hot stone' },
  ICE:     { color: 0x9fd8ff, glow: 0.2,  glass: false, label: 'ICE',     note: 'blue cold' },
  RUST:    { color: 0xb25a38, glow: 0,    glass: false, label: 'RUST',    note: 'dead metal' },
  SHELL:   { color: 0x6f6a96, glow: 0,    glass: false, label: 'SHELL',   note: 'warden plate' },
  PLANK:   { color: 0xc79a5c, glow: 0,    glass: false, label: 'PLANK',   note: 'build wood' },
  CRYSTAL: { color: 0x5ff2ff, glow: 1.0,  glass: false, label: 'CRYSTAL', note: 'core light' },
  MIRROR:  { color: 0xcfd8ea, glow: 0.35, glass: false, label: 'MIRROR',  note: 'sky in a face' },
  PLASMA:  { color: 0xff5ad1, glow: 0.95, glass: false, label: 'PLASMA',  note: 'pulses' },
  REEF:    { color: 0x2fc7a8, glow: 0.3,  glass: false, label: 'REEF',    note: 'wet teal' },
  SCORCH:  { color: 0x3d2c30, glow: 0.05, glass: false, label: 'SCORCH',  note: 'burnt crust' },
};

// Page one is the nine a new player needs; page two is the exotic rock. Q swipes between them.
export const HOTBAR = [
  TYPE.PLANK, TYPE.BRACE, TYPE.GLASS, TYPE.SLATE, TYPE.TURF,
  TYPE.SAND, TYPE.ICE, TYPE.EMBER, TYPE.CRYSTAL,
  TYPE.MIRROR, TYPE.PLASMA, TYPE.REEF, TYPE.RUST, TYPE.SHELL,
  TYPE.MOSS, TYPE.SCORCH,
];

export const isBlock = (type) => typeof type === 'string' && Object.prototype.hasOwnProperty.call(BLOCKS, type);
export const isBrace = (type) => type === TYPE.BRACE;
export const isGlass = (type) => Boolean(BLOCKS[type] && BLOCKS[type].glass);
export const nameOf = (type) => (BLOCKS[type] ? BLOCKS[type].label : String(type));

export function cssColor(type, shade = 1) {
  const c = BLOCKS[type] ? BLOCKS[type].color : 0x888888;
  const chan = (v) => Math.min(255, Math.round(v * shade));
  return 'rgb(' + chan((c >> 16) & 255) + ',' + chan((c >> 8) & 255) + ',' + chan(c & 255) + ')';
}

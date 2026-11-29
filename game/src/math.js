// Job: the arithmetic every other module shares — clamp, lerp, smoothstep, the integer cell key, a yaw/pitch to
// unit-vector turn, the distance helpers and the two formatters (clock and score) the HUD and the cards print.
// Pure functions only: no state, no DOM, no imports, so it can be read first and trusted.

export const clamp = (value, low, high) => (value < low ? low : value > high ? high : value);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (edge0, edge1, value) => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const sign = (value) => (value < 0 ? -1 : value > 0 ? 1 : 0);
export const wrapAngle = (a) => {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
};

/** The one spelling of a cell: integer coordinates, comma separated. */
export const cellKey = (x, y, z) => `${x},${y},${z}`;

/** Split a cell key back into integers (used by the renderer's rebuild path). */
export function parseKey(key) {
  const parts = key.split(',');
  return { x: Number(parts[0]), y: Number(parts[1]), z: Number(parts[2]) };
}

/** A look direction from yaw (around Y) and pitch (up positive), matching the camera's YXZ order. */
export function lookVector(yaw, pitch) {
  const cosPitch = Math.cos(pitch);
  return {
    x: -Math.sin(yaw) * cosPitch,
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * cosPitch,
  };
}

/** The player's eye at yaw and pitch, as a unit direction. */
export const forwardOf = (yaw, pitch) => lookVector(yaw, pitch);

export const distance3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const distance2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Seconds as m:ss, the way the HUD and the cards want it. */
export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
}

/** A score with thousands separators, and nothing else. */
export function formatScore(value) {
  const whole = Math.max(0, Math.round(value));
  return whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** A stable hash of a string, used to turn a shot name into a seed offset. */
export function hashText(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

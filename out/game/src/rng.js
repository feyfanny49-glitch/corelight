// Job: the seeded randomness the five islands are grown from, so shot 7 forever is shot 7. mulberry32 in a small
// class, plus the handful of draws the generator needs (range, integer, chance, pick, jitter) and a 2D value
// noise used to chew the island rims so no disc looks machined.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.next = mulberry32(this.seed);
  }

  /** A float in [min, max). */
  float(min = 0, max = 1) {
    return min + this.next() * (max - min);
  }

  /** A whole number in [min, max], both ends included. */
  int(min, max) {
    return Math.floor(this.float(min, max + 1));
  }

  /** True with probability p. */
  chance(p) {
    return this.next() < p;
  }

  /** One element of an array. */
  pick(items) {
    return items[Math.floor(this.next() * items.length) % items.length];
  }

  /** A whole number in [-amount, amount]. */
  jitter(amount) {
    return this.float(-amount, amount);
  }

  /** A shuffled copy, Fisher-Yates, so callers can pop a stable order of cells. */
  shuffle(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const swap = copy[i];
      copy[i] = copy[j];
      copy[j] = swap;
    }
    return copy;
  }
}

/** The generator every island, cloud and star field is grown from: one call, one seed, one world. */
export const makeRng = (seed) => new Rng(seed);

/** A cheap smooth 2D noise in [-1, 1], good enough to make a coastline wander. */
export function noise2(x, z, seed = 0) {
  const s = Math.sin(x * 0.9 + seed * 1.7) * Math.cos(z * 1.1 - seed * 0.7);
  const t = Math.sin((x + z) * 0.42 + seed * 2.3);
  return (s * 0.6 + t * 0.4);
}

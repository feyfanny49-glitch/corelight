// Job: the fifteen feats CORELIGHT awards by itself — the list, the tests each one runs on the run's statistics,
// the unlock set that survives between runs (localStorage) and the small "FEAT" toast queue the HUD drains. A feat
// only ever unlocks from a number the run really reached; nothing here is decoration.

export const FEATS_KEY = 'corelight.v6.feats';

/**
 * Each feat: a stable id, the name the menu prints, one line of how it happens, and `earned(stats)` — a test on
 * the run's live statistics (see World.stats()). Tests are pure and idempotent, so checking every frame is safe.
 */
export const FEATS = [
  { id: 'first-core', name: 'FIRST CORE', hint: 'mine your first core', earned: (s) => s.coresMined >= 1 },
  { id: 'mine-25', name: 'MINE 25', hint: 'break 25 blocks', earned: (s) => s.mined >= 25 },
  { id: 'place-25', name: 'PLACE 25', hint: 'set 25 blocks', earned: (s) => s.placed >= 25 },
  { id: 'flip-10', name: 'FLIP x10', hint: 'turn gravity over ten times', earned: (s) => s.flips >= 10 },
  { id: 'chain-3', name: 'CHAIN x3', hint: 'socket three cores in a row', earned: (s) => s.bestChain >= 3 },
  { id: 'chain-5', name: 'CHAIN x5', hint: 'socket five cores in a row', earned: (s) => s.bestChain >= 5 },
  { id: 'warden-down', name: 'WARDEN DOWN', hint: 'drop a warden with a flip', earned: (s) => s.wardensDown >= 1 },
  { id: 'island-cleared', name: 'ISLAND CLEARED', hint: 'finish every core of one island', earned: (s) => s.islandsCleared >= 1 },
  { id: 'clean-island', name: 'NO-DEATH ISLAND', hint: 'clear an island without dying', earned: (s) => s.islandsClearedNoDeath >= 1 },
  { id: 'score-25k', name: 'SCORE 25,000', hint: 'bank twenty-five thousand', earned: (s) => s.score >= 25000 },
  { id: 'score-50k', name: 'SCORE 50,000', hint: 'bank fifty thousand', earned: (s) => s.score >= 50000 },
  { id: 'three-islands', name: '3 ISLANDS DONE', hint: 'clear three islands in one run', earned: (s) => s.islandsCleared >= 3 },
  { id: 'all-islands', name: 'ALL 5 ISLANDS', hint: 'clear all five islands', earned: (s) => s.islandsCleared >= 5 },
  { id: 'win-trial', name: 'WIN A TRIAL', hint: 'light the beacon', earned: (s) => s.won === true },
  { id: 'eight-of-eight', name: '8/8 IN ONE RUN', hint: 'socket every core in one run', earned: (s) => s.won === true && s.coresSocketed >= 8 },
];

export const FEAT_COUNT = FEATS.length;

function loadUnlocked() {
  try {
    const raw = window.localStorage.getItem(FEATS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const known = new Set(FEATS.map((feat) => feat.id));
    return new Set(Array.isArray(list) ? list.filter((id) => known.has(id)) : []);
  } catch {
    return new Set();
  }
}

export class FeatBook {
  constructor() {
    this.unlocked = loadUnlocked();
    this.fresh = [];
  }

  get count() {
    return this.unlocked.size;
  }

  get total() {
    return FEAT_COUNT;
  }

  has(id) {
    return this.unlocked.has(id);
  }

  /** Run every test; return the feats that just unlocked, so the caller can toast and chime each one. */
  check(stats) {
    const fresh = [];
    for (const feat of FEATS) {
      if (this.unlocked.has(feat.id)) continue;
      if (!feat.earned(stats)) continue;
      this.unlocked.add(feat.id);
      fresh.push(feat);
      this.fresh.push(feat);
    }
    if (fresh.length > 0) this.save();
    return fresh;
  }

  /** The names to show on the menu: the unlocked ones first, then the next locked ones, five lines total. */
  menuLines(limit = 5) {
    const open = FEATS.filter((feat) => this.unlocked.has(feat.id)).map((feat) => ({ ...feat, open: true }));
    const shut = FEATS.filter((feat) => !this.unlocked.has(feat.id)).map((feat) => ({ ...feat, open: false }));
    return [...open, ...shut].slice(0, limit);
  }

  save() {
    try {
      window.localStorage.setItem(FEATS_KEY, JSON.stringify([...this.unlocked]));
    } catch {
      /* a refused write only costs persistence between runs */
    }
  }

  reset() {
    this.unlocked.clear();
    this.fresh.length = 0;
    this.save();
  }
}

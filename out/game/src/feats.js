// Job: the eighteen feats. Each one is a predicate over the live run state, so a check unlocks only because something
// really happened — twenty-five blocks mined, a chain of five, three wardens down, eight upgrades drafted. The HUD's
// FEATS k/18 and the systems sheet's checklist both read this set, and a fresh unlock queues a toast.

export const FEATS = [
  { id: 'FIRST_CORE', name: 'FIRST CORE', test: (s) => s.coresMined >= 1 },
  { id: 'MINE_25', name: 'MINE 25', test: (s) => s.mined >= 25 },
  { id: 'PLACE_25', name: 'PLACE 25', test: (s) => s.placed >= 25 },
  { id: 'FLIP_10', name: 'FLIP x10', test: (s) => s.flips >= 10 },
  { id: 'FLIP_25', name: 'FLIP x25', test: (s) => s.flips >= 25 },
  { id: 'CHAIN_3', name: 'CHAIN x3', test: (s) => s.bestChain >= 3 },
  { id: 'CHAIN_5', name: 'CHAIN x5', test: (s) => s.bestChain >= 5 },
  { id: 'WARDEN_1', name: 'WARDEN DOWN', test: (s) => s.wardensDown >= 1 },
  { id: 'WARDEN_3', name: 'WARDEN DOWN x3', test: (s) => s.wardensDown >= 3 },
  { id: 'ISLAND', name: 'ISLAND CLEARED', test: (s) => s.islandsCleared >= 1 },
  { id: 'NO_DEATH', name: 'NO-DEATH ISLAND', test: (s) => s.noDeathClears >= 1 },
  { id: 'SCORE_25K', name: 'SCORE 25,000', test: (s) => s.score >= 25000 },
  { id: 'SCORE_50K', name: 'SCORE 50,000', test: (s) => s.score >= 50000 },
  { id: 'ISLANDS_3', name: '3 ISLANDS DONE', test: (s) => s.islandsCleared >= 3 },
  { id: 'ISLANDS_6', name: 'ALL 6 ISLANDS', test: (s) => s.islandsCleared >= 6 },
  { id: 'UPGRADES_8', name: 'UPGRADES 8/16', test: (s) => s.upgrades >= 8 },
  { id: 'WIN', name: 'WIN A TRIAL', test: (s) => s.wins >= 1 },
  { id: 'TEN_OF_TEN', name: '10/10 IN ONE RUN', test: (s) => s.socketed >= 10 },
];

export class Feats {
  constructor() {
    this.unlocked = new Set();
    this.queue = [];
    this.total = FEATS.length;
  }

  get count() {
    return this.unlocked.size;
  }

  check(state) {
    for (const feat of FEATS) {
      if (this.unlocked.has(feat.id)) continue;
      let earned = false;
      try {
        earned = Boolean(feat.test(state));
      } catch {
        earned = false;
      }
      if (earned) {
        this.unlocked.add(feat.id);
        this.queue.push(feat);
      }
    }
    return this.queue.length;
  }

  drain() {
    const out = this.queue.slice();
    this.queue.length = 0;
    return out;
  }

  asState() {
    return FEATS.map((f) => ({ id: f.id, name: f.name, got: this.unlocked.has(f.id) }));
  }
}

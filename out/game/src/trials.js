// Job: the four trials the menu offers and the little store behind their BEST lines — what each trial changes
// about a run (warden count, and whether dying costs you the cores in your hand), plus the localStorage record of
// best score per trial and the islands already cleared. A trial is a promise the menu makes and the run keeps.

export const TRIALS = [
  {
    id: 'calm', name: 'CALM', key: '1', wardens: 0, loseCarried: false,
    rule: 'no wardens · learn the flip',
  },
  {
    id: 'drift', name: 'DRIFT', key: '2', wardens: 1, loseCarried: false,
    rule: '1 warden patrols the drift',
  },
  {
    id: 'gale', name: 'GALE', key: '3', wardens: 3, loseCarried: false,
    rule: '3 wardens · one per outer island',
  },
  {
    id: 'voidless', name: 'VOIDLESS', key: '4', wardens: 3, loseCarried: true,
    rule: '3 wardens · dying costs your carried cores',
  },
];

export const DEFAULT_TRIAL = 'drift';
export const BEST_KEY = 'corelight.v6.best';
export const ROSTER_KEY = 'corelight.v6.roster';

/** Find a trial by id, falling back to the default rather than exploding on a hand-typed URL. */
export function trialById(id) {
  return TRIALS.find((trial) => trial.id === id) ?? TRIALS.find((trial) => trial.id === DEFAULT_TRIAL);
}

/** Find a trial by its number key (1-4), for the menu's keyboard selection. */
export function trialByKey(key) {
  return TRIALS.find((trial) => trial.key === String(key)) ?? null;
}

/** localStorage, but a browser that refuses it (private mode, headless) just loses persistence, never the game. */
function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* persistence is a bonus; a refused write must not stop a run */
  }
}

export class TrialBoard {
  constructor() {
    const stored = readJson(BEST_KEY, {});
    this.best = {};
    for (const trial of TRIALS) {
      const value = Number(stored[trial.id]);
      this.best[trial.id] = Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
    }
    const roster = readJson(ROSTER_KEY, []);
    this.clearedIslands = new Set(Array.isArray(roster) ? roster.filter((id) => Number.isInteger(id)) : []);
    this.selected = DEFAULT_TRIAL;
  }

  /** The trial object currently highlighted in the menu. */
  current() {
    return trialById(this.selected);
  }

  select(id) {
    const trial = trialById(id);
    this.selected = trial.id;
    return trial;
  }

  selectByKey(key) {
    const trial = trialByKey(key);
    if (!trial) return null;
    this.selected = trial.id;
    return trial;
  }

  /** The number the menu prints on a trial card: a real score or 0, which the menu renders as "BEST —". */
  bestOf(id) {
    return this.best[id] ?? 0;
  }

  /** A finished run reports its score; true when this run is the new best for its trial. */
  record(trialId, score) {
    const value = Math.round(score);
    if (!Number.isFinite(value) || value <= (this.best[trialId] ?? 0)) return false;
    this.best[trialId] = value;
    writeJson(BEST_KEY, this.best);
    return true;
  }

  /** Islands cleared survive between runs, so the roster can show CLEARED / NEXT / LOCKED before a run starts. */
  markIslandCleared(islandId) {
    if (this.clearedIslands.has(islandId)) return;
    this.clearedIslands.add(islandId);
    writeJson(ROSTER_KEY, [...this.clearedIslands].sort((a, b) => a - b));
  }

  /** The roster line's status for one island: cleared, the next one up, or still locked. */
  islandStatus(islandId) {
    if (this.clearedIslands.has(islandId)) return 'cleared';
    for (let id = 1; id <= 5; id++) {
      if (!this.clearedIslands.has(id)) return id === islandId ? 'next' : 'locked';
    }
    return 'locked';
  }
}

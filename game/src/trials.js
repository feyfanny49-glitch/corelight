// Job: the five trials and their saved bests. Each trial sets how many wardens patrol, what a death costs, and
// whether the sky is dark; BEST values live in localStorage per trial and are written only when a run actually
// finishes, so the systems overlay shows a score that really happened or an honest "BEST —".

export const TRIALS = [
  {
    key: 'CALM', name: 'CALM', wardens: 0, keycap: '1',
    rule: 'no wardens · learn the flip',
    lose: 'the void',
  },
  {
    key: 'DRIFT', name: 'DRIFT', wardens: 2, keycap: '2',
    rule: '2 wardens patrol the drift',
    lose: 'the void, or a warden shove',
  },
  {
    key: 'GALE', name: 'GALE', wardens: 3, keycap: '3',
    rule: '3 wardens · one per outer island',
    lose: 'the void, or a warden shove',
  },
  {
    key: 'VOIDLESS', name: 'VOIDLESS', wardens: 5, keycap: '4',
    rule: '5 wardens · dying costs carried cores',
    lose: 'the void, or a warden shove',
  },
  {
    key: 'ECLIPSE', name: 'ECLIPSE', wardens: 5, keycap: '5',
    rule: '5 wardens · night · they charge sooner',
    lose: 'the void, or a warden shove',
  },
];

export const TRIAL_BY_KEY = new Map(TRIALS.map((t) => [t.key, t]));

const PREFIX = 'corelight.v7.best.';

export function bestOf(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    const n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function saveBest(key, score) {
  const prev = bestOf(key);
  if (prev !== null && score <= prev) return { best: prev, isNew: false };
  try {
    localStorage.setItem(PREFIX + key, String(Math.round(score)));
  } catch {
    return { best: Math.round(score), isNew: true };
  }
  return { best: Math.round(score), isNew: true };
}

export function bestLabel(key) {
  const best = bestOf(key);
  return best === null ? 'BEST —' : 'BEST ' + best.toLocaleString('en-US');
}

export function trialIndex(key) {
  return TRIALS.findIndex((t) => t.key === key);
}

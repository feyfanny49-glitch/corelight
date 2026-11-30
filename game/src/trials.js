// Job: the five trials and the best score each one has ever produced. A trial sets the warden count, whether dying
// costs the cores in your hands, and whether the sky stays dark. Bests live in localStorage and are written only when
// a run genuinely ends, so the systems sheet shows a number that happened or an honest "BEST —".

export const TRIALS = [
  { key: 'CALM', name: 'CALM', wardens: 0, keycap: '1', rule: 'no wardens · learn the flip', lose: 'the void' },
  { key: 'DRIFT', name: 'DRIFT', wardens: 2, keycap: '2', rule: '2 wardens patrol the drift', lose: 'the void, or a shove' },
  { key: 'GALE', name: 'GALE', wardens: 3, keycap: '3', rule: '3 wardens · one per outer island', lose: 'the void, or a shove' },
  { key: 'VOIDLESS', name: 'VOIDLESS', wardens: 5, keycap: '4', rule: '5 wardens · dying drops carried cores', lose: 'the void, or a shove' },
  { key: 'ECLIPSE', name: 'ECLIPSE', wardens: 5, keycap: '5', rule: '5 wardens · night · they charge sooner', lose: 'the void, or a shove' },
];

export const TRIAL_BY_KEY = new Map(TRIALS.map((t) => [t.key, t]));

const STORE = 'corelight.v8.best.';

export function bestOf(key) {
  try {
    const raw = localStorage.getItem(STORE + key);
    const n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function saveBest(key, score) {
  const previous = bestOf(key);
  const rounded = Math.round(score);
  if (previous !== null && rounded <= previous) return { best: previous, isNew: false };
  try {
    localStorage.setItem(STORE + key, String(rounded));
  } catch {
    return { best: rounded, isNew: true };
  }
  return { best: rounded, isNew: true };
}

export function bestLabel(key) {
  const best = bestOf(key);
  return best === null ? 'BEST —' : 'BEST ' + best.toLocaleString('en-US');
}

export function trialIndex(key) {
  return TRIALS.findIndex((t) => t.key === key);
}

// Job: the upgrade draft introduced in v7. Sixteen upgrades have real effects that the rest of the game reads
// through small getters (mine rate, flip cooldown, magnet, chain keeper, hook, double core, wings and so on).
// Every island cleared, every warden down and every third core socketed pauses the run and deals three cards; the
// chosen one is added here and the HUD's UPGRADES k/16 comes straight from this set.

import { BLOCKS, cssColor } from './blocks.js';

export const UPGRADES = [
  {
    id: 'MINE', name: 'MINE SPEED', max: 3, accent: '#74f2ff',
    line: (lv) => 'Mining gaps are ' + lv * 20 + '% shorter — ' + (100 - lv * 20) + '% of the old cooldown.',
    short: (lv) => 'pick ' + lv * 20 + '% faster',
  },
  {
    id: 'FLIP', name: 'FLIP COOLDOWN', max: 3, accent: '#ffc46b',
    line: (lv) => 'Flip rest is ' + lv * 15 + '% shorter — ' + (1.6 * (1 - lv * 0.15)).toFixed(2) + 's between turns.',
    short: (lv) => 'flip ' + lv * 15 + '% faster',
  },
  {
    id: 'MAGNET', name: 'CORE MAGNET', max: 1, accent: '#5ff2ff',
    line: () => 'A core within 2 blocks of you is pulled into your hands.',
    short: () => 'cores pull in at 2 blocks',
  },
  {
    id: 'KEEPER', name: 'CHAIN KEEPER', max: 1, accent: '#c9a6ff',
    line: () => 'The first time your chain window closes, it holds instead of breaking.',
    short: () => 'chain survives 1 lapse',
  },
  {
    id: 'BRACE', name: 'BRACE TOOL', max: 2, accent: '#ff8a3c',
    line: (lv) => 'Placing is ' + Math.min(1, lv) * 50 + '% faster and every BRACE you set is visible from the sky.',
    short: (lv) => 'place ' + Math.min(1, lv) * 50 + '% faster',
  },
  {
    id: 'HOOK', name: 'WARDEN HOOK', max: 2, accent: '#ff8a3c',
    line: (lv) => 'Mining a tether cell cuts ' + (1 + lv) + ' links at once.',
    short: (lv) => 'cuts ' + (1 + lv) + ' tether links',
  },
  {
    id: 'DOUBLE', name: 'DOUBLE CORE', max: 1, accent: '#74f2ff',
    line: () => 'Every fourth core you socket counts twice.',
    short: () => 'every 4th core counts 2',
  },
  {
    id: 'SOFT', name: 'SOFT LANDING', max: 1, accent: '#9fd8ff',
    line: () => 'The first fall into the void in a run throws you back up instead of ending it.',
    short: () => 'one void save per run',
  },
  {
    id: 'WARP', name: 'TIME WARP', max: 2, accent: '#c9a6ff',
    line: (lv) => 'The clock runs ' + lv * 10 + '% slower while you stand on an island that is not cleared.',
    short: (lv) => 'clock ' + lv * 10 + '% slower',
  },
  {
    id: 'SHARD', name: 'SHARD PICKUP', max: 1, accent: '#ffc46b',
    line: () => 'Walk over warden shards: each one gives +250 score.',
    short: () => '+250 per shard',
  },
  {
    id: 'STORM', name: 'STORM EYE', max: 1, accent: '#ffc46b',
    line: () => 'Press Y to clear the sky over your island for 30 seconds.',
    short: () => 'Y clears the sky, 30s',
  },
  {
    id: 'SOCKET', name: 'EXTRA SOCKET', max: 1, accent: '#5ff2ff',
    line: () => 'A dark eleventh socket in the beacon ring opens and takes any core.',
    short: () => 'beacon gains socket 11',
  },
  {
    id: 'REINFORCE', name: 'REINFORCE', max: 1, accent: '#ff8a3c',
    line: () => 'Every block you place is braced on arrival: your builds stand through a flip.',
    short: () => 'placed blocks auto-brace',
  },
  {
    id: 'SCAN', name: 'SCANNER', max: 1, accent: '#74f2ff',
    line: () => 'Uncollected cores get a cyan beacon visible through rock.',
    short: () => 'see cores through walls',
  },
  {
    id: 'COMBO', name: 'COMBO FUSE', max: 2, accent: '#c9a6ff',
    line: (lv) => 'The window between sockets stretches by ' + lv + ' second' + (lv > 1 ? 's' : '') + '.',
    short: (lv) => 'chain window +' + lv + 's',
  },
  {
    id: 'WINGS', name: 'VOID WINGS', max: 1, accent: '#9fd8ff',
    line: () => 'Once per run, a flip in mid-air holds you in place instead of dropping you.',
    short: () => 'one mid-air flip floats',
  },
];

export const UPGRADE_BY_ID = new Map(UPGRADES.map((u) => [u.id, u]));

export class Upgrades {
  constructor() {
    this.levels = new Map();
    this.charges = { keeper: 0, soft: 0, wings: 0, storm: 0 };
    this.picks = 0;
    this.stormTimer = 0;
    this.doubleCounter = 0;
  }

  get count() {
    return this.levels.size;
  }

  has(id) {
    return (this.levels.get(id) || 0) > 0;
  }

  level(id) {
    return this.levels.get(id) || 0;
  }

  describe(id) {
    const u = UPGRADE_BY_ID.get(id);
    const lv = Math.max(1, this.level(id));
    return u ? u.name + ' Lv' + lv + ' — ' + u.line(lv) : '';
  }

  apply(id) {
    const u = UPGRADE_BY_ID.get(id);
    if (!u) return null;
    const before = this.level(id);
    const level = Math.min(u.max, before + 1);
    this.levels.set(id, level);
    if (level !== before) this.picks += 1;
    if (id === 'KEEPER') this.charges.keeper = 1;
    if (id === 'SOFT') this.charges.soft = 1;
    if (id === 'WINGS') this.charges.wings = 1;
    if (id === 'STORM') this.charges.storm = 1;
    return { upgrade: u, level, before };
  }

  // ------------------------------------------------------------------ numbers the game reads

  mineCooldown() {
    return 0.26 * (1 - Math.min(0.6, this.level('MINE') * 0.2));
  }

  placeCooldown() {
    return 0.2 * (this.has('BRACE') ? 0.5 : 1);
  }

  flipCooldown() {
    return 1.6 * (1 - this.level('FLIP') * 0.15);
  }

  chainWindow(base) {
    return base + this.level('COMBO');
  }

  timeScale(onUnclearedIsland) {
    return onUnclearedIsland ? 1 - this.level('WARP') * 0.1 : 1;
  }

  hookLinks() {
    return this.has('HOOK') ? 1 + this.level('HOOK') : 0;
  }

  wantsMagnet() {
    return this.has('MAGNET');
  }

  wantsShardPickup() {
    return this.has('SHARD');
  }

  wantsScanner() {
    return this.has('SCAN');
  }

  hasVoidWings() {
    return this.charges.wings > 0;
  }

  spendWings() {
    if (this.charges.wings > 0) {
      this.charges.wings -= 1;
      return true;
    }
    return false;
  }

  spendKeeper() {
    if (this.charges.keeper > 0) {
      this.charges.keeper -= 1;
      return true;
    }
    return false;
  }

  spendSoft() {
    if (this.charges.soft > 0) {
      this.charges.soft -= 1;
      return true;
    }
    return false;
  }

  clearSky() {
    if (this.charges.storm <= 0) return false;
    this.charges.storm -= 1;
    this.stormTimer = 30;
    return true;
  }

  tick(dt) {
    if (this.stormTimer > 0) this.stormTimer = Math.max(0, this.stormTimer - dt);
  }

  /** Three cards: untaken upgrades first, then level-ups once the pool is thin. Deterministic for staged runs. */
  offer(rng) {
    const pool = UPGRADES.filter((u) => this.level(u.id) < u.max);
    const fresh = pool.filter((u) => this.level(u.id) === 0);
    const source = fresh.length >= 3 ? fresh : pool;
    const picked = [];
    const bag = source.slice();
    while (picked.length < 3 && bag.length) {
      const i = Math.floor(rng.next() * bag.length);
      picked.push(bag.splice(i, 1)[0]);
    }
    return picked;
  }
}

// ---------------------------------------------------------------------------- the draft overlay

export class Draft {
  constructor(upgrades, audio, onPick) {
    this.upgrades = upgrades;
    this.audio = audio;
    this.onPick = onPick;
    this.cards = [];
    this.active = false;
    this.index = 0;
    this.root = document.getElementById('draft');
    this.cardsRoot = document.getElementById('draft-cards');
    this.countEl = document.getElementById('draft-count');
    this.titleEl = document.getElementById('draft-title');
    this.footEl = document.getElementById('draft-foot');
    this.cardsRoot.addEventListener('click', (e) => {
      const card = e.target.closest('.dcard');
      if (!card || !this.active) return;
      this.choose(Number(card.dataset.index));
    });
  }

  open(cards, reason = 'ISLAND CLEARED — DRAFT AN UPGRADE') {
    this.cards = cards;
    this.active = true;
    this.index = 0;
    this.titleEl.textContent = reason;
    this.countEl.textContent = 'UPGRADES ' + this.upgrades.count + '/16';
    this.footEl.textContent = 'click a card or press 1 · 2 · 3';
    this.render();
    this.root.classList.remove('hidden');
    this.audio?.play('draft');
  }

  render() {
    this.cardsRoot.innerHTML = this.cards.map((u, i) => {
      const lv = this.upgrades.level(u.id) + 1;
      return '<div class="dcard ' + (i === this.index ? 'on' : '') + '" data-index="' + i + '" style="border-top-color:' + u.accent + '">' +
        '<div class="dn">' + u.name + '</div>' +
        '<div class="dlv">LV ' + lv + ' / ' + u.max + '</div>' +
        '<div class="de">' + u.line(lv) + '</div>' +
        '<div class="dk">PRESS ' + (i + 1) + '</div>' +
        '</div>';
    }).join('');
  }

  move(delta) {
    if (!this.active) return;
    this.index = (this.index + delta + this.cards.length) % this.cards.length;
    this.render();
  }

  choose(i) {
    if (!this.active) return;
    const card = this.cards[i];
    if (!card) return;
    this.active = false;
    this.root.classList.add('hidden');
    this.audio?.play('pick');
    this.onPick?.(card);
  }
}

export function blockSwatch(type) {
  return cssColor(type, 1);
}

export function blockName(type) {
  return BLOCKS[type] ? BLOCKS[type].label : String(type);
}

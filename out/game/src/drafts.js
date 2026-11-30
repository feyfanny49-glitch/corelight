// Job: the sixteen upgrades and the three-card draft screen that hands them out. Every card declares the exact number
// it will change at the level being offered, and every number is read back by the module that owns the effect — mine
// rate, flip rest, chain window, place rate, tether hook, void save, sky clear. The HUD's UPGRADES k/16 and the systems
// sheet both count the distinct upgrades held in this object, never a claim in a caption.

import { BLOCKS, cssColor } from './blocks.js';

export const UPGRADES = [
  {
    id: 'MINE', name: 'MINE SPEED', max: 3, accent: '#74f2ff',
    line: (lv) => 'Mining is ' + lv * 20 + '% faster — the pick rests ' + (100 - lv * 20) + '% as long.',
    short: (lv) => 'mine ' + lv * 20 + '% faster',
  },
  {
    id: 'FLIP', name: 'FLIP COOLDOWN', max: 3, accent: '#ffc46b',
    line: (lv) => 'Flip rest drops ' + lv * 15 + '% to ' + (1.6 * (1 - lv * 0.15)).toFixed(2) + 's between turns.',
    short: (lv) => 'flip ' + lv * 15 + '% faster',
  },
  {
    id: 'MAGNET', name: 'CORE MAGNET', max: 1, accent: '#5ff2ff',
    line: () => 'A core within two blocks of you is pulled out of the rock by itself.',
    short: () => 'cores pull in at 2 blocks',
  },
  {
    id: 'KEEPER', name: 'CHAIN KEEPER', max: 1, accent: '#c9a6ff',
    line: () => 'The first time the chain window closes, it holds instead of breaking.',
    short: () => 'chain survives one lapse',
  },
  {
    id: 'BRACE', name: 'BRACE TOOL', max: 1, accent: '#ff8a3c',
    line: () => 'Placing is twice as fast, so a brace goes down before the next flip.',
    short: () => 'place 2x faster',
  },
  {
    id: 'HOOK', name: 'WARDEN HOOK', max: 2, accent: '#ff8a3c',
    line: (lv) => 'Each pick on a tether cuts ' + (1 + lv) + ' links instead of one.',
    short: (lv) => 'cuts ' + (1 + lv) + ' tether links',
  },
  {
    id: 'DOUBLE', name: 'DOUBLE CORE', max: 1, accent: '#74f2ff',
    line: () => 'Every fourth core you pull brings a twin out of the rock with it.',
    short: () => 'every 4th core brings a twin',
  },
  {
    id: 'SOFT', name: 'SOFT LANDING', max: 1, accent: '#9fd8ff',
    line: () => 'The first fall into the void throws you back onto the rock instead of ending the run.',
    short: () => 'one void save',
  },
  {
    id: 'WARP', name: 'TIME WARP', max: 2, accent: '#c9a6ff',
    line: (lv) => 'The clock runs ' + lv * 10 + '% slower while you stand on an island you have not cleared.',
    short: (lv) => 'clock ' + lv * 10 + '% slower',
  },
  {
    id: 'SHARD', name: 'SHARD PICKUP', max: 1, accent: '#ffc46b',
    line: () => 'Walk over a warden shard: each one pays 250 score.',
    short: () => '+250 per shard',
  },
  {
    id: 'STORM', name: 'STORM EYE', max: 1, accent: '#ffc46b',
    line: () => 'Press Y to clear the sky over your island for thirty seconds.',
    short: () => 'Y clears the sky, 30s',
  },
  {
    id: 'SOCKET', name: 'EXTRA SOCKET', max: 1, accent: '#5ff2ff',
    line: () => 'An eleventh socket opens outside the beacon ring and takes any core.',
    short: () => 'beacon gains socket 11',
  },
  {
    id: 'REINFORCE', name: 'REINFORCE', max: 1, accent: '#ff8a3c',
    line: () => 'Every block you place arrives braced: your builds stand through a flip.',
    short: () => 'placed blocks auto-brace',
  },
  {
    id: 'SCAN', name: 'SCANNER', max: 1, accent: '#74f2ff',
    line: () => 'Uncollected cores throw a cyan beam that shows through rock.',
    short: () => 'see cores through walls',
  },
  {
    id: 'COMBO', name: 'COMBO FUSE', max: 2, accent: '#c9a6ff',
    line: (lv) => 'The chain window stretches by ' + lv + ' second' + (lv > 1 ? 's' : '') + '.',
    short: (lv) => 'chain window +' + lv + 's',
  },
  {
    id: 'WINGS', name: 'VOID WINGS', max: 1, accent: '#9fd8ff',
    line: () => 'Once per run, a flip in mid-air holds you still instead of dropping you.',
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
  }

  get count() {
    return this.levels.size;
  }

  has(id) {
    return this.level(id) > 0;
  }

  level(id) {
    return this.levels.get(id) || 0;
  }

  apply(id) {
    const def = UPGRADE_BY_ID.get(id);
    if (!def) return null;
    const before = this.level(id);
    const level = Math.min(def.max, before + 1);
    if (level === before) return null;
    this.levels.set(id, level);
    this.picks += 1;
    if (id === 'KEEPER') this.charges.keeper = 1;
    if (id === 'SOFT') this.charges.soft = 1;
    if (id === 'WINGS') this.charges.wings = 1;
    if (id === 'STORM') this.charges.storm = 1;
    return { upgrade: def, level, before };
  }

  // ------------------------------------------------------------------ the numbers other modules read

  mineCooldown() {
    return 0.26 * (1 - Math.min(0.6, this.level('MINE') * 0.2));
  }

  placeCooldown() {
    return this.has('BRACE') ? 0.1 : 0.2;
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
    return this.has('HOOK') ? this.level('HOOK') : 0;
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

  hasWings() {
    return this.charges.wings > 0;
  }

  spendWings() {
    if (this.charges.wings <= 0) return false;
    this.charges.wings -= 1;
    return true;
  }

  spendKeeper() {
    if (this.charges.keeper <= 0) return false;
    this.charges.keeper -= 1;
    return true;
  }

  spendSoft() {
    if (this.charges.soft <= 0) return false;
    this.charges.soft -= 1;
    return true;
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

  /** Three cards, untaken upgrades first; deterministic for a staged run because it draws from the run's rng. */
  offer(rng) {
    const pool = UPGRADES.filter((u) => this.level(u.id) < u.max);
    const fresh = pool.filter((u) => this.level(u.id) === 0);
    const bag = (fresh.length >= 3 ? fresh : pool).slice();
    const cards = [];
    while (cards.length < 3 && bag.length) {
      cards.push(bag.splice(Math.floor(rng.next() * bag.length), 1)[0]);
    }
    return cards;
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
      const level = this.upgrades.level(u.id) + 1;
      return '<div class="dcard ' + (i === this.index ? 'on' : '') + '" data-index="' + i + '" style="border-top-color:' + u.accent + '">' +
        '<div class="dn">' + u.name + '</div>' +
        '<div class="dlv">LV ' + level + ' / ' + u.max + '</div>' +
        '<div class="de">' + u.line(level) + '</div>' +
        '<div class="dk">PRESS ' + (i + 1) + '</div>' +
        '</div>';
    }).join('');
  }

  move(delta) {
    if (!this.active || !this.cards.length) return;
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

export const blockSwatch = (type) => cssColor(type, 1);
export const blockName = (type) => (BLOCKS[type] ? BLOCKS[type].label : String(type));

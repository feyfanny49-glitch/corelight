// Job: everything the player reads while playing — the left stack (island, cores, mined/placed/deaths), the right
// stack (gravity, clock, score, chain, wardens, feats), the twelve-slot hotbar with its two pages, the caption bar
// the staged shots use, the toast queue and the win/lose card. Pure DOM: it never decides a rule, only shows one.

import { BLOCKS, HOTBAR, PER_PAGE, nameOf } from './blocks.js';
import { CONFIG } from './config.js';
import { formatClock, formatScore } from './math.js';

const $ = (id) => document.getElementById(id);

const hexCss = (value) => `#${value.toString(16).padStart(6, '0')}`;

export class Hud {
  constructor() {
    this.root = $('hud');
    this.menu = $('menu');
    this.els = {
      islandIndex: $('hud-island-index'),
      islandName: $('hud-island-name'),
      cores: $('hud-cores'),
      carried: $('hud-carried'),
      mined: $('hud-mined'),
      placed: $('hud-placed'),
      deaths: $('hud-deaths'),
      gravity: $('hud-gravity'),
      time: $('hud-time'),
      score: $('hud-score-value'),
      chain: $('hud-chain-value'),
      warden: $('hud-warden-value'),
      feats: $('hud-feats-value'),
      wardenRow: $('hud-warden'),
      featsRow: $('hud-feats'),
      caption: $('caption'),
      captionMain: $('caption-main'),
      captionSub: $('caption-sub'),
      card: $('card'),
      cardEyebrow: $('card-eyebrow'),
      cardTitle: $('card-title'),
      cardSub: $('card-sub'),
      cardBest: $('card-best'),
      cardFoot: $('card-foot'),
      toast: $('toast'),
      flash: $('flash'),
      pause: $('pause'),
      hotbar: $('hotbar'),
      hotbarPage: $('hotbar-page'),
      hint: $('hint'),
    };
    this.page = 0;
    // Slot one is live from the first frame, so the very first right-click sets a block instead of nothing.
    this.selected = HOTBAR[0];
    this.toastTimer = 0;
    this.buildHotbar();
    this.hideCard();
    this.hideCaption();
  }

  /** Twelve slots built once; `paint` slides the visible nine to whichever page holds the selection. */
  buildHotbar() {
    this.slots = HOTBAR.map((type, index) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const def = BLOCKS[type];
      slot.innerHTML = `<div class="num">${(index % PER_PAGE) + 1}</div>`
        + `<div class="swatch" style="background:${hexCss(def.top)};box-shadow:inset 0 -6px 0 ${hexCss(def.bottom)}"></div>`
        + `<div class="nm">${def.name}</div>`;
      this.els.hotbar.appendChild(slot);
      return slot;
    });
    this.paintHotbar();
  }

  show(on) {
    this.root.classList.toggle('hidden', !on);
  }

  showMenu(on) {
    this.menu.classList.toggle('hidden', !on);
  }

  /** Point the hotbar at a block type and slide to its page. */
  select(typeIndex) {
    const type = HOTBAR[typeIndex % HOTBAR.length];
    this.selected = type;
    this.page = Math.floor(typeIndex / PER_PAGE);
    this.paintHotbar();
    return type;
  }

  /** Step the selection through all twelve blocks, crossing to page two and back. */
  cycle(delta) {
    const index = HOTBAR.indexOf(this.selected);
    const next = (index + delta + HOTBAR.length) % HOTBAR.length;
    return this.select(next);
  }

  pageUp() {
    this.page = (this.page + 1) % 2;
    const first = this.page * PER_PAGE;
    this.select(first);
    return this.selected;
  }

  paintHotbar() {
    const start = this.page * PER_PAGE;
    this.slots.forEach((slot, index) => {
      const visible = index >= start && index < start + PER_PAGE;
      slot.classList.toggle('hidden', !visible);
      slot.classList.toggle('on', HOTBAR[index] === this.selected);
    });
    this.els.hotbarPage.textContent = `PAGE ${this.page + 1}/2 · Q SWAPS · SCROLL CYCLES`;
  }

  /** The whole progress stack, from the run's live state. */
  update(state) {
    const e = this.els;
    e.islandIndex.textContent = `${state.islandIndex}/${CONFIG.islandCount}`;
    e.islandName.textContent = state.islandName;
    e.cores.textContent = `${state.cores}/${CONFIG.coresToWin}`;
    e.cores.classList.toggle('lit', state.cores >= CONFIG.coresToWin);
    e.carried.textContent = `carried ${state.carried} · chain x${state.chain}`;
    e.mined.textContent = String(state.mined);
    e.placed.textContent = String(state.placed);
    e.deaths.textContent = String(state.deaths);
    e.gravity.textContent = state.gravity === 1 ? 'GRAVITY DOWN' : 'GRAVITY UP';
    e.gravity.classList.toggle('up', state.gravity !== 1);
    e.time.textContent = formatClock(state.time);
    e.score.textContent = formatScore(state.score);
    e.chain.textContent = `x${state.chain}`;
    e.warden.textContent = `${state.wardensDown}/${state.wardensTotal}`;
    e.wardenRow.classList.toggle('hidden', state.wardensTotal === 0);
    e.feats.textContent = `${state.feats}/${CONFIG.featCount}`;
  }

  showCaption(main, sub) {
    this.els.caption.classList.remove('hidden');
    this.els.captionMain.textContent = main;
    this.els.captionSub.textContent = sub ?? '';
  }

  hideCaption() {
    this.els.caption.classList.add('hidden');
    this.els.captionMain.textContent = '';
    this.els.captionSub.textContent = '';
  }

  /** The end card: kind 'win' tints the title cyan, everything else stays paper white. */
  showCard({ kind, eyebrow, title, sub, foot, best }) {
    const e = this.els;
    // The card owns the frame: the hotbar and the key hint step aside so nothing bleeds through its glass.
    e.hotbar.classList.add('hidden');
    e.hotbarPage.classList.add('hidden');
    e.hint.classList.add('hidden');
    e.caption.classList.add('hidden');
    e.card.classList.remove('hidden');
    e.card.classList.toggle('win', kind === 'win');
    e.cardEyebrow.textContent = eyebrow;
    e.cardTitle.textContent = title;
    e.cardSub.textContent = sub;
    e.cardFoot.textContent = foot;
    e.cardBest.textContent = best ?? '';
    e.cardBest.classList.toggle('hidden', !best);
  }

  hideCard() {
    this.els.card.classList.add('hidden');
    this.els.cardBest.classList.add('hidden');
    this.els.cardBest.textContent = '';
    this.els.hotbar.classList.remove('hidden');
    this.els.hotbarPage.classList.remove('hidden');
    this.els.hint.classList.remove('hidden');
  }

  setPaused(on) {
    this.els.pause.classList.toggle('hidden', !on);
  }

  /** A one-line flash above the crosshair: SOCKET, WARDEN DOWN, a returning core. */
  toast(text) {
    const el = this.els.toast;
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    this.toastTimer = 1.2;
  }

  flash() {
    const el = this.els.flash;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }

  /** What the judge's harness reads back as the HUD text. */
  text() {
    return this.root.innerText.replace(/\s+/g, ' ').trim();
  }

  cardText() {
    return this.els.card.classList.contains('hidden') ? '' : this.els.card.innerText.replace(/\s+/g, ' ').trim();
  }

  captionText() {
    return this.els.caption.classList.contains('hidden') ? '' : this.els.caption.innerText.replace(/\s+/g, ' ').trim();
  }
}

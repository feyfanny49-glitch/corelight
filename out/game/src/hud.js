// Job: the glass over the world. It prints the live run — ISLAND k/6 with the island's name and front, CORES k/10,
// MINED, PLACED, DEATHS, TIME, SCORE, CHAIN, FEATS, WARDEN with HOLDING or NO HOLD — FLIP IT, UPGRADES — plus the six
// stop route ribbon, the sixteen-slot hotbar, captions and the end cards. The losing card carries the run's own reason
// line and its real numbers; every string here comes from game state or from localStorage, and repeated writes are
// skipped so a frame never churns the DOM.

import { HOTBAR, BLOCKS, cssColor } from './blocks.js';
import { formatScore, formatTime } from './math.js';

export class Hud {
  constructor() {
    this.root = document.getElementById('hud');
    this.el = {};
    const ids = [
      'hud-island-count', 'hud-island-name', 'hud-weather', 'hud-cores', 'hud-carried', 'hud-chain',
      'hud-mined', 'hud-placed', 'hud-deaths', 'hud-gravity', 'hud-time', 'hud-score-value',
      'hud-feats-value', 'hud-wardens', 'hud-hold', 'hud-upgrades', 'route', 'hotbar', 'hotbar-page',
      'caption', 'caption-main', 'caption-sub', 'toast', 'card', 'card-eyebrow', 'card-title',
      'card-reason', 'card-sub', 'card-best', 'card-foot', 'hint', 'pause',
    ];
    for (const id of ids) this.el[id] = document.getElementById(id);
    this.cache = new Map();
    this.page = 0;
    this.selected = 0;
    this.routeItems = [];
    this.cardVisible = false;
    this.buildRoute();
    this.buildHotbar();
  }

  set(id, value) {
    if (this.cache.get(id) === value) return;
    this.cache.set(id, value);
    if (this.el[id]) this.el[id].textContent = value;
  }

  show() {
    this.root.classList.remove('hidden');
  }

  hide() {
    this.root.classList.add('hidden');
  }

  // ------------------------------------------------------------------ route ribbon

  buildRoute() {
    this.el.route.innerHTML = '';
    this.routeItems = [];
    for (let i = 0; i < 6; i++) {
      const node = document.createElement('div');
      node.className = 'route-item locked';
      node.innerHTML = '<span class="n">' + (i + 1) + '</span><span class="s">LOCKED</span>';
      this.el.route.appendChild(node);
      this.routeItems.push(node);
    }
  }

  setRoute(islands, currentId, clearedIds) {
    const nextId = Math.min(6, clearedIds.size + 1);
    for (let i = 0; i < this.routeItems.length; i++) {
      const node = this.routeItems[i];
      const island = islands[i];
      if (!island) continue;
      const index = i + 1;
      let state = 'LOCKED';
      if (index === currentId) state = 'HERE';
      else if (clearedIds.has(island.id)) state = 'CLEARED';
      else if (index === nextId) state = 'NEXT';
      if (node.dataset.state === state) continue;
      node.dataset.state = state;
      node.className = 'route-item ' + state.toLowerCase();
      node.innerHTML = '<span class="n">' + index + '</span><span class="s">' + state + '</span>';
    }
  }

  // ------------------------------------------------------------------ hotbar

  buildHotbar() {
    this.el.hotbar.innerHTML = '';
    this.slots = [];
    for (let i = 0; i < 9; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML = '<div class="num">' + (i + 1) + '</div><div class="swatch"></div><div class="nm"></div>';
      slot.addEventListener('click', () => this.onPickSlot?.(i));
      this.el.hotbar.appendChild(slot);
      this.slots.push(slot);
    }
    this.renderHotbar();
  }

  pageKeys() {
    return HOTBAR.slice(this.page * 9, this.page * 9 + 9);
  }

  renderHotbar() {
    const keys = this.pageKeys();
    for (let i = 0; i < 9; i++) {
      const type = keys[i];
      const slot = this.slots[i];
      if (!type) {
        slot.style.visibility = 'hidden';
        continue;
      }
      slot.style.visibility = 'visible';
      const block = BLOCKS[type];
      const swatch = slot.querySelector('.swatch');
      swatch.style.background = cssColor(type, 1);
      swatch.style.boxShadow = 'inset 0 2px 0 rgba(255,255,255,0.25), 0 0 10px ' + cssColor(type, 0.7);
      slot.querySelector('.nm').textContent = block.label;
      slot.classList.toggle('on', this.page * 9 + i === this.selected);
    }
    this.el['hotbar-page'].textContent = this.page === 0
      ? 'PAGE 1/2 · Q OR SCROLL FOR MIRROR · PLASMA · REEF · RUST · SHELL · MOSS · SCORCH'
      : 'PAGE 2/2 · Q FOR PAGE 1 · 1 MIRROR · 2 PLASMA · 3 REEF · 4 RUST · 5 SHELL · 6 MOSS · 7 SCORCH';
  }

  select(index) {
    this.selected = index;
    this.page = Math.floor(index / 9);
    this.renderHotbar();
    return HOTBAR[index];
  }

  cycle(delta) {
    const total = HOTBAR.length;
    return this.select((this.selected + delta + total) % total);
  }

  currentType() {
    return HOTBAR[this.selected];
  }

  // ------------------------------------------------------------------ live counters

  update(state) {
    this.set('hud-island-count', state.islandsCleared + '/6');
    this.set('hud-island-name', state.islandName);
    this.set('hud-weather', state.weather + ' · WIND ' + state.wind);
    this.set('hud-cores', state.socketed + '/10');
    this.el['hud-cores'].classList.toggle('lit', state.socketed >= 10);
    this.set('hud-carried', String(state.carried));
    this.set('hud-chain', 'x' + state.chain);
    this.set('hud-mined', String(state.mined));
    this.set('hud-placed', String(state.placed));
    this.set('hud-deaths', String(state.deaths));
    this.set('hud-gravity', state.gravity > 0 ? 'GRAVITY DOWN' : 'GRAVITY UP');
    this.el['hud-gravity'].classList.toggle('up', state.gravity < 0);
    this.set('hud-time', formatTime(state.time));
    this.set('hud-score-value', formatScore(state.score));
    this.set('hud-feats-value', state.feats + '/' + state.featsTotal);
    this.set('hud-wardens', state.wardensDown + '/' + state.wardensTotal);

    const hold = this.el['hud-hold'];
    if (state.wardensTotal === 0) {
      hold.className = 'gone';
    } else if (state.holdLabel.startsWith('NO HOLD')) {
      hold.className = 'danger';
      this.set('hud-hold', state.holdLabel);
    } else {
      hold.className = '';
      this.set('hud-hold', state.holdLabel);
    }
    this.set('hud-upgrades', state.upgrades + '/16');
    this.setRoute(state.islands, state.currentIsland, state.clearedIds);

    this.el.hint.textContent = state.won
      ? 'SKY LIT — R to play again · TAB systems'
      : 'LMB mine · RMB place / socket · F flip gravity · TAB systems · ESC pause';
    this.el.hint.classList.toggle('hidden', Boolean(state.won));
  }

  // ------------------------------------------------------------------ captions, toasts, cards

  setCaption(main, sub = '') {
    this.root.classList.toggle('captioned', Boolean(main));
    if (!main) {
      this.el.caption.classList.add('hidden');
      return;
    }
    this.el.caption.classList.remove('hidden');
    this.el['caption-main'].textContent = main;
    this.el['caption-sub'].textContent = sub;
    this.el['caption-sub'].classList.toggle('hidden', !sub);
  }

  toast(text, cls = '') {
    const t = this.el.toast;
    t.textContent = text;
    t.style.animation = '';
    t.style.opacity = '';
    t.className = '';
    void t.offsetWidth;
    t.className = 'show ' + cls;
  }

  /** A popup that stays put for a staged frame instead of animating away. */
  holdToast(main, sub = '') {
    const t = this.el.toast;
    t.className = 'show';
    t.style.animation = 'none';
    t.style.opacity = '1';
    t.innerHTML = main + (sub
      ? '<span style="display:block;font-size:17px;font-weight:700;letter-spacing:0.05em;color:#f4ead7;margin-top:4px">' + sub + '</span>'
      : '');
  }

  clearToast() {
    const t = this.el.toast;
    t.className = '';
    t.style.animation = 'none';
    t.style.opacity = '0';
  }

  showPause(on) {
    this.el.pause.classList.toggle('hidden', !on);
  }

  hideCard() {
    this.cardVisible = false;
    this.root.classList.remove('carded');
    this.el.card.classList.add('hidden');
  }

  /** One card for both endings; the losing card also carries the reason the run actually ended. */
  showCard(kind, spec) {
    this.cardVisible = true;
    this.root.classList.add('carded');
    this.el.card.classList.remove('hidden');
    this.el.card.classList.toggle('win', kind === 'win');
    this.el.card.classList.toggle('lose', kind === 'lose');
    this.set('card-eyebrow', spec.eyebrow || (kind === 'lose' ? 'RUN OVER' : 'BEACON'));
    this.el['card-title'].textContent = spec.title;

    const reason = this.el['card-reason'];
    if (spec.reason) {
      reason.classList.remove('hidden');
      reason.textContent = spec.reason;
    } else {
      reason.classList.add('hidden');
      reason.textContent = '';
    }

    this.el['card-sub'].textContent = spec.stats || '';
    const best = this.el['card-best'];
    if (spec.best) {
      best.classList.remove('hidden');
      best.textContent = spec.best;
    } else {
      best.classList.add('hidden');
      best.textContent = '';
    }
    this.el['card-foot'].textContent = spec.foot || (kind === 'win' ? 'R to play again' : 'R to retry');
  }

  facts() {
    return {
      hud: this.root.innerText.replace(/\n+/g, ' | '),
      caption: this.el.caption.classList.contains('hidden') ? '' : this.el.caption.innerText.replace(/\n+/g, ' | '),
      card: this.cardVisible ? this.el.card.innerText.replace(/\n+/g, ' | ') : '',
    };
  }

  /** Kept for callers that only want the formatted clock without importing math. */
  static time(seconds) {
    return formatTime(seconds);
  }
}

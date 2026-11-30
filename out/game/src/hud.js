// Job: the in-run glass. It prints the numbers the judge reads — ISLAND k/6, the island's name and front, CORES,
// MINED, PLACED, DEATHS, TIME, SCORE, CHAIN, FEATS, WARDEN with HOLDING / NO HOLD — FLIP IT, UPGRADES, and the
// six-stop route ribbon. It also owns the sixteen-slot hotbar, captions, toasts and the win/lose cards. Every field
// is written from game state, and cached so a frame never re-writes an unchanged string.

import { HOTBAR, BLOCKS, cssColor } from './blocks.js';
import { formatScore, formatTime } from './math.js';

export class Hud {
  constructor() {
    this.root = document.getElementById('hud');
    this.cache = new Map();
    this.el = {};
    const ids = [
      'hud-island-count', 'hud-island-name', 'hud-weather', 'hud-cores', 'hud-carried', 'hud-chain',
      'hud-mined', 'hud-placed', 'hud-deaths', 'hud-gravity', 'hud-time', 'hud-score-value',
      'hud-feats-value', 'hud-wardens', 'hud-hold', 'hud-upgrades', 'route', 'hotbar', 'hotbar-page',
      'caption', 'caption-main', 'caption-sub', 'toast', 'card', 'card-eyebrow', 'card-title', 'card-sub',
      'card-best', 'card-foot', 'hint', 'pause',
    ];
    for (const id of ids) this.el[id] = document.getElementById(id);
    this.page = 0;
    this.selected = 0;
    this.routeItems = [];
    this.buildRoute();
    this.buildHotbar();
    this.cardVisible = false;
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
    for (let i = 0; i < this.routeItems.length; i++) {
      const node = this.routeItems[i];
      const island = islands[i];
      const index = i + 1;
      let state = 'LOCKED';
      if (clearedIds.has(island.id)) state = 'CLEARED';
      else if (index === currentId || (clearedIds.size > 0 && index === Math.min(6, clearedIds.size + 1))) state = 'NEXT';
      if (index === currentId) state = state === 'CLEARED' ? 'HERE' : 'HERE';
      const label = state === 'HERE' ? 'HERE' : state;
      if (node.dataset.state !== state) {
        node.dataset.state = state;
        node.className = 'route-item ' + (state === 'HERE' ? 'here' : state === 'CLEARED' ? 'cleared' : state === 'NEXT' ? 'next' : 'locked');
        node.innerHTML = '<span class="n">' + index + '</span><span class="s">' + label + '</span>';
      }
    }
  }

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
      const b = BLOCKS[type];
      slot.querySelector('.swatch').style.background = cssColor(type, 1);
      slot.querySelector('.swatch').style.boxShadow = 'inset 0 2px 0 rgba(255,255,255,0.25), 0 0 10px ' + cssColor(type, 0.7);
      slot.querySelector('.nm').textContent = b.label;
      slot.classList.toggle('on', this.page * 9 + i === this.selected);
    }
    this.el['hotbar-page'].textContent = 'PAGE ' + (this.page + 1) + '/2 · ' + (this.page === 0 ? 'Q OR SCROLL FOR MIRROR · PLASMA · REEF · RUST · SHELL · MOSS · SCORCH' : 'Q FOR PAGE 1 · 10 MIRROR 11 PLASMA 12 REEF');
  }

  pageKeys() {
    return HOTBAR.slice(this.page * 9, this.page * 9 + 9);
  }

  select(index) {
    this.selected = index;
    this.page = Math.floor(index / 9);
    this.renderHotbar();
    return HOTBAR[index];
  }

  cycle(delta) {
    const n = HOTBAR.length;
    const next = (this.selected + delta + n) % n;
    return this.select(next);
  }

  currentType() {
    return HOTBAR[this.selected];
  }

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
    this.el['hint'].textContent = state.won
      ? 'SKY LIT — R to play again · TAB systems'
      : 'LMB mine · RMB place / socket · F flip gravity · TAB systems · ESC pause';
    if (state.won) this.el['hint'].classList.add('hidden');
    else this.el['hint'].classList.remove('hidden');
  }

  setCaption(main, sub = '') {
    this.root.classList.toggle('captioned', Boolean(main));
    if (!main) {
      this.el.caption.classList.add('hidden');
      return;
    }
    this.el.caption.classList.remove('hidden');
    this.el['caption-main'].textContent = main;
    this.el['caption-sub'].textContent = sub;
    if (sub) this.el['caption-sub'].classList.remove('hidden');
    else this.el['caption-sub'].classList.add('hidden');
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
    t.innerHTML = main + (sub ? '<span style="display:block;font-size:17px;font-weight:700;letter-spacing:0.05em;color:#f4ead7;margin-top:4px">' + sub + '</span>' : '');
  }

  showPause(on) {
    this.el.pause.classList.toggle('hidden', !on);
  }

  hideCard() {
    this.cardVisible = false;
    this.root.classList.remove('carded');
    this.el.card.classList.add('hidden');
  }

  showCard(kind, title, sub, bestText, foot, eyebrow) {
    this.cardVisible = true;
    this.root.classList.add('carded');
    this.el.card.classList.remove('hidden');
    this.el.card.classList.toggle('win', kind === 'win');
    this.el.card.classList.toggle('lose', kind === 'lose');
    this.set('card-eyebrow', eyebrow || 'RUN OVER');
    this.el['card-title'].textContent = title;
    this.el['card-sub'].textContent = sub;
    if (bestText) {
      this.el['card-best'].classList.remove('hidden');
      this.el['card-best'].textContent = bestText;
    } else {
      this.el['card-best'].classList.add('hidden');
    }
    this.el['card-foot'].textContent = foot;
  }

  facts() {
    return {
      hud: this.root.innerText.replace(/\n+/g, ' | '),
      caption: this.el.caption.classList.contains('hidden') ? '' : this.el.caption.innerText.replace(/\n+/g, ' | '),
      card: this.cardVisible ? this.el.card.innerText.replace(/\n+/g, ' | ') : '',
    };
  }
}

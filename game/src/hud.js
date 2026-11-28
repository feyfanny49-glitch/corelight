// hud.js — the DOM overlay: cores, gravity, time, deaths, mined, placed, the hotbar and the result cards.
// CORELIGHT's overlay is HTML above the canvas, set in system-ui at sizes that survive a third-scale sheet.
// Nothing here owns state: main.js writes the model in, and this file only formats and toggles it.
// It also carries the feedback text and flashes, so the frame shows what just happened without a log.
// v4 pass: MINED and PLACED join the stats column, each with its own cache, so the sheet counts real work.

import { BLOCKS, CRYSTAL, HOTBAR } from './blocks.js';
import { CORE_TOTAL } from './config.js';

const pad = (n) => String(n).padStart(2, '0');

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return Math.floor(total / 60) + ':' + pad(total % 60);
}

export class Hud {
  constructor() {
    this.coresEl = document.getElementById('cores');
    this.timeEl = document.getElementById('time');
    this.deathsEl = document.getElementById('deaths');
    this.minedEl = document.getElementById('mined');
    this.placedEl = document.getElementById('placed');
    this.gravityEl = document.getElementById('gpill');
    this.captionEl = document.getElementById('caption');
    this.soundEl = document.getElementById('sound');
    this.hotbarEl = document.getElementById('hotbar');
    this.titleEl = document.getElementById('title');
    this.cardEl = document.getElementById('card');
    this.cardEyebrow = document.getElementById('card-eyebrow');
    this.cardTitle = document.getElementById('card-title');
    this.cardSub = document.getElementById('card-sub');
    this.cardFoot = document.getElementById('card-foot');
    this.popEl = document.getElementById('pop');
    this.flashEl = document.getElementById('flash');
    this.slots = [];
    this.cache = { cores: -1, time: '', deaths: -1, mined: -1, placed: -1, gravity: 0, carried: -1, slot: -1 };
    this.buildHotbar();
  }

  buildHotbar() {
    this.hotbarEl.textContent = '';
    HOTBAR.forEach((type, index) => {
      const block = BLOCKS[type];
      const slot = document.createElement('div');
      slot.className = 'slot';
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = String(index + 1);
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.style.background = block.color;
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = block.name;
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = type === CRYSTAL ? 'x0' : '';
      slot.append(num, chip, name, count);
      this.hotbarEl.append(slot);
      this.slots.push({ el: slot, type, count });
    });
  }

  selectSlot(index) {
    if (this.cache.slot === index) return;
    this.cache.slot = index;
    this.slots.forEach((slot, i) => slot.el.classList.toggle('selected', i === index));
  }

  setCarried(n) {
    if (this.cache.carried === n) return;
    this.cache.carried = n;
    for (const slot of this.slots) {
      if (slot.type === CRYSTAL) slot.count.textContent = 'x' + n;
    }
  }

  setCores(n) {
    if (this.cache.cores === n) return;
    this.cache.cores = n;
    this.coresEl.innerHTML = '<span class="lbl">CORES</span> <span class="num">' + n
      + '</span><span class="slash">/' + CORE_TOTAL + '</span>';
  }

  setTime(seconds) {
    const text = formatTime(seconds);
    if (this.cache.time === text) return;
    this.cache.time = text;
    this.timeEl.textContent = text;
  }

  setDeaths(n) {
    if (this.cache.deaths === n) return;
    this.cache.deaths = n;
    this.deathsEl.textContent = String(n);
  }

  /** Blocks this run has broken: the pit, the cores under the islands, everything the pick took out. */
  setMined(n) {
    if (this.cache.mined === n) return;
    this.cache.mined = n;
    this.minedEl.textContent = String(n);
  }

  /** Blocks this run has set down: the stair, the braces, and the cores clicked into the ring. */
  setPlaced(n) {
    if (this.cache.placed === n) return;
    this.cache.placed = n;
    this.placedEl.textContent = String(n);
  }

  setGravity(sign) {
    if (this.cache.gravity === sign) return;
    this.cache.gravity = sign;
    const up = sign > 0;
    this.gravityEl.textContent = up ? 'GRAVITY UP' : 'GRAVITY DOWN';
    this.gravityEl.classList.toggle('up', up);
  }

  /** One caption line; a long one drops a size so it stays a single line at 1280 wide. */
  setCaption(text) {
    this.captionEl.textContent = text;
    this.captionEl.classList.toggle('hidden', !text);
    this.captionEl.classList.toggle('compact', Boolean(text) && text.length > 58);
  }

  setSound(on) {
    this.soundEl.textContent = on ? 'M  sound: on' : 'M  sound: off';
    this.soundEl.classList.toggle('off', !on);
  }

  setTitle(visible) {
    this.titleEl.classList.toggle('hidden', !visible);
  }

  showCard(kind, title, sub, foot) {
    this.cardEl.classList.toggle('win', kind === 'win');
    this.cardEyebrow.textContent = kind === 'win' ? 'BEACON LIT' : 'RUN OVER';
    this.cardTitle.textContent = title;
    this.cardSub.textContent = sub;
    this.cardFoot.textContent = foot;
    this.cardEl.classList.remove('hidden');
  }

  hideCard() {
    this.cardEl.classList.add('hidden');
  }

  /** A short line of text thrown up from the socket ring, e.g. "+1 CORE 3/8". */
  pop(text, color = '#6ff0ff') {
    this.popEl.textContent = text;
    this.popEl.style.color = color;
    this.popEl.classList.remove('show');
    void this.popEl.offsetWidth;
    this.popEl.classList.add('show');
  }

  /** A one-frame wash over the viewport: amber on a flip, cyan on a socket. */
  flash(color) {
    this.flashEl.style.background = color;
    this.flashEl.classList.remove('on');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('on');
  }

  update(game) {
    this.setCores(game.world.coresSet());
    this.setTime(game.time);
    this.setDeaths(game.deaths);
    this.setMined(game.mined);
    this.setPlaced(game.placed);
    this.setGravity(game.world.gravity);
    this.setCarried(game.carried);
    this.selectSlot(game.selected);
  }

  hudText() {
    return document.getElementById('hud').innerText;
  }

  captionText() {
    return this.captionEl.classList.contains('hidden') ? '' : this.captionEl.innerText;
  }

  cardText() {
    return this.cardEl.classList.contains('hidden') ? '' : this.cardEl.innerText;
  }
}

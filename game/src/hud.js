// hud.js — the DOM overlay: cores, gravity, time, deaths, goal line, hotbar, title and result cards.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// The overlay always states the goal and the gravity side, so one screenshot explains the game.
// It owns no state; main.js writes the model into it and the canvas stays a pure render target.

import { BLOCKS, CRYSTAL, HOTBAR } from './blocks.js';
import { CORES_TO_LIGHT } from './config.js';

const pad = (n) => String(n).padStart(2, '0');

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return Math.floor(total / 60) + ':' + pad(total % 60);
}

export class Hud {
  constructor() {
    this.root = document.getElementById('hud');
    this.coresEl = document.getElementById('cores');
    this.timeEl = document.getElementById('time');
    this.deathsEl = document.getElementById('deaths');
    this.gravityEl = document.getElementById('gravity');
    this.captionEl = document.getElementById('caption');
    this.soundEl = document.getElementById('sound');
    this.hotbarEl = document.getElementById('hotbar');
    this.titleEl = document.getElementById('title');
    this.cardEl = document.getElementById('card');
    this.cardTitle = document.getElementById('card-title');
    this.cardSub = document.getElementById('card-sub');
    this.cardFoot = document.getElementById('card-foot');
    this.cardEyebrow = document.getElementById('card-eyebrow');
    this.slots = [];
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
    this.slots.forEach((slot, i) => slot.el.classList.toggle('selected', i === index));
  }

  setCrystals(n) {
    for (const slot of this.slots) {
      if (slot.type === CRYSTAL) slot.count.textContent = 'x' + n;
    }
  }

  setCores(n) {
    this.coresEl.innerHTML = n + '<span class="slash">/' + CORES_TO_LIGHT + '</span>';
  }

  setTime(seconds) {
    this.timeEl.textContent = formatTime(seconds);
  }

  setDeaths(n) {
    this.deathsEl.textContent = String(n);
  }

  setGravity(sign) {
    const up = sign > 0;
    this.gravityEl.textContent = up ? 'GRAVITY UP' : 'GRAVITY DOWN';
    this.gravityEl.classList.toggle('up', up);
  }

  setCaption(text) {
    this.captionEl.textContent = text;
    this.captionEl.style.display = text ? '' : 'none';
  }

  setSound(on) {
    this.soundEl.textContent = on ? 'M  sound: on' : 'M  sound: off';
    this.soundEl.classList.toggle('off', !on);
  }

  setTitle(visible) {
    this.titleEl.classList.toggle('hidden', !visible);
  }

  setHudVisible(visible) {
    this.root.classList.toggle('hidden', !visible);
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

  update(game) {
    this.setCores(game.world.beacon.coresSet());
    this.setTime(game.time);
    this.setDeaths(game.deaths);
    this.setGravity(game.world.gravity);
    this.selectSlot(game.selected);
    this.setCrystals(game.crystals);
  }

  hudText() {
    return this.root.innerText;
  }

  captionText() {
    return this.captionEl.innerText;
  }

  cardText() {
    return this.cardEl.classList.contains('hidden') ? '' : this.cardEl.innerText;
  }
}

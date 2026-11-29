// Job: the title screen as a wall of systems rather than a logo — the six numbers the game really ships, the three
// GOAL/WIN/LOSE cards, the four trial cards with their stored BEST, the five-island roster, the five feat lines and
// three lines of controls. Owns trial selection (1-4 or a click) and nothing else; main.js starts the run.

import { ISLANDS, CONFIG } from './config.js';
import { TRIALS } from './trials.js';
import { formatScore } from './math.js';

const $ = (id) => document.getElementById(id);

export class Menu {
  constructor(hooks) {
    this.hooks = hooks;
    this.root = $('menu');
    this.trialRoot = $('trials');
    this.rosterRoot = $('roster');
    this.featRoot = $('feat-list');
    this.featCount = $('feat-count');
    this.start = $('menu-start');
    this.cards = new Map();
    this.buildTrials();
    this.buildRoster();
    this.root.addEventListener('mousedown', (event) => {
      if (event.target.closest('.trial')) return;
      event.preventDefault();
      this.hooks.start();
    });
    this.start.addEventListener('mousedown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.hooks.start();
    });
  }

  buildTrials() {
    this.trialRoot.innerHTML = '';
    for (const trial of TRIALS) {
      const card = document.createElement('div');
      card.className = 'trial';
      card.dataset.trial = trial.id;
      card.innerHTML = `<div class="tkey">${trial.key}</div>`
        + `<div class="tname">${trial.name}</div>`
        + `<div class="trule">${trial.rule}</div>`
        + `<div class="tbest" data-best="${trial.id}">BEST —</div>`;
      card.addEventListener('mousedown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.hooks.pick(trial.id);
      });
      this.trialRoot.appendChild(card);
      this.cards.set(trial.id, card);
    }
  }

  buildRoster() {
    this.rosterRoot.innerHTML = '';
    this.isleChips = ISLANDS.map((island) => {
      const chip = document.createElement('div');
      chip.className = 'islechip';
      chip.innerHTML = `<span class="in">${island.name}</span><span class="ist">LOCKED</span>`;
      this.rosterRoot.appendChild(chip);
      return chip;
    });
  }

  /** Redraw every number from the live record: trials, bests, roster status and the feat lines. */
  refresh(board, feats) {
    for (const trial of TRIALS) {
      const card = this.cards.get(trial.id);
      if (!card) continue;
      card.classList.toggle('on', trial.id === board.selected);
      const best = board.bestOf(trial.id);
      const line = card.querySelector('[data-best]');
      line.textContent = best > 0 ? `BEST ${formatScore(best)}` : 'BEST —';
    }
    ISLANDS.forEach((island, index) => {
      const chip = this.isleChips[index];
      const status = board.islandStatus(island.id);
      chip.className = `islechip ${status}`;
      chip.querySelector('.ist').textContent = status === 'cleared' ? 'CLEARED' : status === 'next' ? 'NEXT' : 'LOCKED';
    });
    this.featCount.textContent = `${feats.count}/${CONFIG.featCount}`;
    this.featRoot.innerHTML = feats
      .menuLines(5)
      .map((feat) => `<div class="feat ${feat.open ? '' : 'off'}"><b>${feat.open ? '✓' : '·'}</b>${feat.name}</div>`)
      .join('');
  }

  show(on) {
    this.root.classList.toggle('hidden', !on);
  }

  get visible() {
    return !this.root.classList.contains('hidden');
  }

  text() {
    return this.root.innerText.replace(/\s+/g, ' ').trim();
  }
}

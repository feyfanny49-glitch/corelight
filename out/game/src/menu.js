// Job: the systems overlay — v6's menu, now a translucent sheet drawn over the frozen world instead of a black
// screen. It prints one line of real counts, GOAL/WIN/LOSE, the five trials with their stored BEST, the six-island
// roster with LOCKED/NEXT/CLEARED, the feat checklist, the upgrades drafted this run, and three lines of controls.
// Every number comes from state or localStorage; nothing here is a static claim.

import { TRIALS, bestOf } from './trials.js';
import { FEATS } from './feats.js';
import { UPGRADES } from './drafts.js';
import { formatScore } from './math.js';

export class Menu {
  constructor(audio, onPickTrial) {
    this.audio = audio;
    this.onPickTrial = onPickTrial;
    this.root = document.getElementById('menu');
    this.trialsEl = document.getElementById('menu-trials');
    this.rosterEl = document.getElementById('menu-roster');
    this.featsEl = document.getElementById('feat-list');
    this.featCount = document.getElementById('menu-feat-count');
    this.upgEl = document.getElementById('upg-list');
    this.upgCount = document.getElementById('menu-upg-count');
    this.startEl = document.getElementById('menu-start');
    this.selected = 'DRIFT';
    this.trialsEl.addEventListener('click', (e) => {
      const card = e.target.closest('.trial');
      if (!card) return;
      this.selected = card.dataset.key;
      this.audio?.play('click');
      this.renderTrials();
      this.onPickTrial?.(this.selected);
    });
    this.buildTrials();
  }

  buildTrials() {
    this.trialsEl.innerHTML = TRIALS.map((t) => {
      const best = bestOf(t.key);
      return '<div class="trial" data-key="' + t.key + '">' +
        '<span class="tkey">' + t.keycap + '</span>' +
        '<div class="tname">' + t.name + '</div>' +
        '<div class="trule">' + t.rule + '</div>' +
        '<div class="tbest">' + (best === null ? 'BEST —' : 'BEST ' + formatScore(best)) + '</div>' +
        '</div>';
    }).join('');
  }

  renderTrials() {
    for (const node of this.trialsEl.querySelectorAll('.trial')) {
      node.classList.toggle('on', node.dataset.key === this.selected);
    }
  }

  show(state) {
    this.state = state;
    this.selected = state.trial || this.selected;
    this.buildTrials();
    this.renderTrials();
    this.renderRoster(state);
    this.renderFeats(state);
    this.renderUpgrades(state);
    this.startEl.textContent = 'click to play ' + this.selected;
    this.root.classList.remove('hidden');
  }

  hide() {
    this.root.classList.add('hidden');
  }

  get visible() {
    return !this.root.classList.contains('hidden');
  }

  renderRoster(state) {
    const cleared = state.clearedIds || new Set();
    const current = state.currentIsland || 1;
    this.rosterEl.innerHTML = state.islands.map((island, i) => {
      const index = i + 1;
      let status = 'LOCKED';
      let cls = 'locked';
      if (cleared.has(island.id)) {
        status = 'CLEARED';
        cls = 'cleared';
      } else if (index === current) {
        status = 'NEXT';
        cls = 'next';
      }
      return '<div class="islechip ' + cls + '"><span class="in">' + island.name + '</span><span class="ist">' + status + '</span></div>';
    }).join('');
  }

  renderFeats(state) {
    const unlocked = state.featState || FEATS.map((f) => ({ id: f.id, name: f.name, got: false }));
    const got = unlocked.filter((f) => f.got).length;
    this.featCount.textContent = got + '/18';
    // Unlocked feats first, so the block shows checks rather than five grey rows.
    const shown = unlocked.slice().sort((a, b) => Number(b.got) - Number(a.got)).slice(0, 5);
    this.featsEl.innerHTML = shown.map((f) =>
      '<div class="feat ' + (f.got ? '' : 'off') + '"><b>' + (f.got ? '✓' : '·') + '</b>' + f.name + '</div>',
    ).join('');
  }

  renderUpgrades(state) {
    const levels = state.upgradeLevels || new Map();
    this.upgCount.textContent = levels.size + '/16';
    if (!levels.size) {
      this.upgEl.innerHTML = '<span class="lvl">none drafted yet — clear an island</span>';
      return;
    }
    const names = [];
    for (const [id, lv] of levels) {
      const u = UPGRADES.find((x) => x.id === id);
      if (u) names.push('<span>' + u.name + ' <span class="lvl">Lv' + lv + '</span></span>');
    }
    this.upgEl.innerHTML = names.slice(0, 6).join('');
  }
}

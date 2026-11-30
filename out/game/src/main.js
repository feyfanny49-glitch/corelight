// Job: the loop and the rules that tie modules together — menu to run, run to draft, draft back to run, win or fall
// to the card. It owns input (WASD, F, clicks, keys), the event pump that turns world events into score, feats,
// sound and draft offers, the timer, and the `?shot=` staging path that hands the world to the autopilot, freezes
// it and publishes window.__shotFacts for the screenshot harness.

import { CONFIG, WEATHERS } from './config.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Wardens } from './wardens.js';
import { Upgrades, Draft } from './drafts.js';
import { Score } from './score.js';
import { Feats } from './feats.js';
import { Hud } from './hud.js';
import { Menu } from './menu.js';
import { Renderer } from './render.js';
import { Audio } from './audio.js';
import { raycastVoxel, formatScore, formatTime } from './math.js';
import { makeRng } from './rng.js';
import { saveBest } from './trials.js';
import { BLOCKS } from './blocks.js';
import { stageShot } from './scenes.js';

// The order the staged autopilot spends its drafts in; it only ever takes what the three dealt cards offer.
const AUTO_PREFS = [
  'SOCKET', 'REINFORCE', 'MINE', 'FLIP', 'HOOK', 'MAGNET', 'KEEPER', 'WINGS',
  'SOFT', 'WARP', 'SHARD', 'STORM', 'SCAN', 'COMBO', 'DOUBLE', 'BRACE',
];

class Game {
  constructor(opts = {}) {
    this.canvas = document.getElementById('game');
    this.seed = opts.seed || 7;
    this.trial = opts.trial || 'DRIFT';
    this.audio = new Audio();
    this.world = new World(this.seed, this.trial);
    this.upgrades = new Upgrades();
    this.world.upgrades = this.upgrades;
    this.player = new Player(this.world.spawnPoint());
    this.score = new Score();
    this.feats = new Feats();
    this.wardens = new Wardens(this.world, this.audio, this.trial);
    this.hud = new Hud();
    this.renderer = new Renderer(this.canvas, this.world);
    this.menu = new Menu(this.audio, (key) => this.chooseTrial(key));
    this.draft = new Draft(this.upgrades, this.audio, (card) => this.pickDraft(card));
    this.input = { forward: false, back: false, left: false, right: false, jump: false, sprint: false, mine: false, place: false };
    this.mode = 'menu';
    this.running = false;
    this.frozen = false;
    this.ended = false;
    this.stageMode = Boolean(opts.shot);
    this.pausedRun = false;
    this.clock = 0;
    this.wins = 0;
    this.flipTimer = 0;
    this.mineTimer = 0;
    this.placeTimer = 0;
    this.featTimer = 0;
    this.draftQueue = [];
    this.draftRng = makeRng(this.seed * 99 + 17);
    this.autoPrefs = AUTO_PREFS.slice();
    this.shotName = opts.shot || '';
    this.shotState = '';
    this.shotFacts = null;
    this.weatherOverride = 0;
    this.hud.onPickSlot = (i) => this.pickSlot(i);
    this.wireInput();
    this.renderer.onLightning = () => this.flashSky();
  }

  // ------------------------------------------------------------------ input

  wireInput() {
    const canvas = this.canvas;
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.player.yaw -= e.movementX * 0.0022;
      this.player.pitch = Math.max(-1.4, Math.min(1.4, this.player.pitch - e.movementY * 0.0022));
    });
    canvas.addEventListener('mousedown', (e) => {
      this.audio.unlock();
      if (this.mode !== 'play') return;
      if (document.pointerLockElement !== canvas) {
        const req = canvas.requestPointerLock?.();
        if (req && typeof req.catch === 'function') req.catch(() => {});
      }
      if (e.button === 0) this.input.mine = true;
      if (e.button === 2) this.input.place = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.input.mine = false;
      if (e.button === 2) this.input.place = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      if (this.mode !== 'play') return;
      e.preventDefault();
      this.hud.cycle(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    this.menu.root.addEventListener('click', (e) => {
      if (e.target.closest('.trial')) return;
      this.audio.unlock();
      this.startFromMenu();
    });
    document.getElementById('pause').addEventListener('click', () => this.resumeRun());
    document.addEventListener('pointerlockchange', () => {
      if (this.mode === 'play' && document.pointerLockElement !== canvas) {
        // keep playing; a lost lock is not a pause on its own
      }
    });
  }

  onKey(e) {
    const code = e.code;
    if (code === 'Tab') {
      e.preventDefault();
      if (this.mode === 'play') this.openSystems();
      else if (this.mode === 'menu' && this.pausedRun) this.resumeRun();
      return;
    }
    if (this.draft.active) {
      if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
        e.preventDefault();
        this.draft.choose(Number(code.slice(5)) - 1);
        return;
      }
      if (code === 'ArrowRight') { this.draft.move(1); return; }
      if (code === 'ArrowLeft') { this.draft.move(-1); return; }
    }
    if (this.mode === 'menu') {
      if (/^Digit[1-5]$/.test(code)) {
        const key = ['CALM', 'DRIFT', 'GALE', 'VOIDLESS', 'ECLIPSE'][Number(code.slice(5)) - 1];
        this.chooseTrial(key);
        return;
      }
      if (code === 'Enter' || code === 'Space') { e.preventDefault(); this.startFromMenu(); return; }
      if (code === 'Escape' && this.pausedRun) this.resumeRun();
      return;
    }
    if (code === 'Escape') {
      if (this.mode === 'paused') this.resumeRun();
      else if (this.mode === 'play') this.pauseRun();
      return;
    }
    if (code === 'KeyR') {
      this.beginRun(this.trial);
      return;
    }
    if (code === 'KeyM') {
      this.audio.unlock();
      const on = this.audio.toggle();
      this.hud.toast(on ? 'SOUND ON' : 'SOUND OFF');
      return;
    }
    if (this.mode !== 'play' && this.mode !== 'draft') return;
    if (code === 'KeyW') this.input.forward = true;
    if (code === 'KeyS') this.input.back = true;
    if (code === 'KeyA') this.input.left = true;
    if (code === 'KeyD') this.input.right = true;
    if (code === 'Space') { e.preventDefault(); this.input.jump = true; }
    if (code === 'ShiftLeft' || code === 'ShiftRight') this.input.sprint = true;
    if (code === 'KeyF') this.flipNow();
    if (code === 'KeyQ') {
      this.hud.page = this.hud.page === 0 ? 1 : 0;
      this.hud.selected = this.hud.page * 9;
      this.hud.renderHotbar();
    }
    if (code === 'KeyY') {
      if (this.upgrades.clearSky()) {
        this.weatherOverride = 30;
        this.hud.toast('STORM EYE — CLEAR SKY 30s');
        this.audio.play('feat');
      }
    }
    if (/^Digit[1-9]$/.test(code)) {
      const n = Number(code.slice(5)) - 1;
      this.pickSlot(this.hud.page * 9 + n);
    }
  }

  onKeyUp(e) {
    if (e.code === 'KeyW') this.input.forward = false;
    if (e.code === 'KeyS') this.input.back = false;
    if (e.code === 'KeyA') this.input.left = false;
    if (e.code === 'KeyD') this.input.right = false;
    if (e.code === 'Space') this.input.jump = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.input.sprint = false;
  }

  pickSlot(index) {
    const type = this.hud.select(index);
    if (type) this.hud.toast(BLOCKS[type].label + ' — ' + BLOCKS[type].note);
  }

  chooseTrial(key) {
    this.trial = key;
    this.menu.selected = key;
    this.menu.renderTrials();
    this.menu.startEl.textContent = 'click to play ' + key;
  }

  // ------------------------------------------------------------------ flow

  startFromMenu() {
    if (this.mode !== 'menu') return;
    if (this.pausedRun && !this.ended) {
      this.resumeRun();
      return;
    }
    this.beginRun(this.menu.selected);
  }

  beginRun(trial) {
    this.trial = trial || this.trial;
    this.world = new World(this.seed, this.trial);
    this.upgrades = new Upgrades();
    this.world.upgrades = this.upgrades;
    this.player = new Player(this.world.spawnPoint());
    this.player.yaw = 0;
    this.score = new Score();
    this.feats = new Feats();
    this.wardens = new Wardens(this.world, this.audio, this.trial);
    this.renderer.setWorld(this.world);
    this.renderer.clearOverride();
    this.renderer.camReady = false;
    this.draftRng = makeRng(this.seed * 99 + 17);
    this.clock = 0;
    this.flipTimer = 0;
    this.mineTimer = 0;
    this.placeTimer = 0;
    this.featTimer = 0;
    this.ended = false;
    this.frozen = false;
    this.renderer.frozen = false;
    this.draftQueue = [];
    this.draft.active = false;
    this.draft.root.classList.add('hidden');
    this.menu.hide();
    this.mode = 'play';
    this.running = true;
    this.pausedRun = false;
    this.hud.show();
    this.hud.hideCard();
    this.hud.showPause(false);
    this.hud.setCaption('', '');
    this.hud.buildRoute();
    this.hud.page = 0;
    this.hud.selected = 0;
    this.hud.renderHotbar();
    this.input = { forward: false, back: false, left: false, right: false, jump: false, sprint: false, mine: false, place: false };
    this.hud.update(this.hudState());
  }

  showTitle() {
    this.mode = 'menu';
    this.running = false;
    this.pausedRun = false;
    this.hud.hide();
    this.menu.show(this.snapshot());
    this.renderer.setWeather('CLEAR', true);
    this.renderer.setOverride({ x: 20, y: 16, z: 27 }, { x: 0, y: 16, z: 0 }, 60);
    this.renderer.update(0, this.player, this.wardens, this.upgrades);
  }

  openSystems() {
    if (this.mode !== 'play') return;
    this.mode = 'menu';
    this.running = false;
    this.pausedRun = true;
    this.hud.hide();
    this.menu.show(this.snapshot());
    if (document.exitPointerLock) document.exitPointerLock();
  }

  resumeRun() {
    if (this.ended) return;
    this.mode = 'play';
    this.running = true;
    this.pausedRun = false;
    this.menu.hide();
    this.draft.root.classList.add('hidden');
    this.hud.show();
    this.hud.showPause(false);
    this.renderer.clearOverride();
    this.renderer.camReady = false;
  }

  pauseRun() {
    if (this.mode !== 'play') return;
    this.mode = 'paused';
    this.running = false;
    this.hud.showPause(true);
    if (document.exitPointerLock) document.exitPointerLock();
  }

  // ------------------------------------------------------------------ actions

  flipNow() {
    if (this.mode !== 'play' || this.ended || this.flipTimer > 0) return false;
    const midAir = !this.player.onGround;
    this.player.startArc();
    this.world.flip();
    this.wardens.onFlip();
    this.flipTimer = this.upgrades.flipCooldown();
    if (midAir && this.upgrades.hasVoidWings() && this.upgrades.spendWings()) {
      this.player.wingsTimer = 2.8;
      this.hud.toast('VOID WINGS — held');
      this.audio.play('feat');
    }
    this.audio.play('flip');
    this.pump();
    this.hud.update(this.hudState());
    return true;
  }

  tryMine() {
    if (this.mineTimer > 0 || this.mode !== 'play') return null;
    const origin = this.player.eye();
    const dir = this.player.looking();
    const ray = raycastVoxel(this.world, origin, dir, CONFIG.reach, CONFIG.mineStep);
    if (!ray.hit) return null;
    const result = this.world.mine(ray.x, ray.y, ray.z);
    if (result && !result.blocked) {
      const body = result.warden ? this.wardens.bodies.find((b) => b.id === result.warden) : null;
      if (body) this.wardens.damageShell(body, ray.x, ray.y, ray.z);
      if (result.tether) {
        const tbody = this.wardens.bodies.find((b) => b.id === result.tether);
        if (tbody) {
          this.wardens.cutTether(tbody, ray.x + ',' + ray.y + ',' + ray.z);
          const extra = this.upgrades.hookLinks();
          for (let i = 0; i < extra; i++) this.wardens.cutExtraTether(tbody);
        }
      }
      this.mineTimer = this.upgrades.mineCooldown();
      this.audio.play(result.core !== null ? 'core' : 'mine');
      this.renderer.burst(ray.x + 0.5, ray.y + 0.5, ray.z + 0.5, BLOCKS[result.type] ? BLOCKS[result.type].color : 0xffffff, 7, 2.6);
      this.pump();
      this.checkFeats();
    } else if (result && result.blocked) {
      this.hud.toast(result.blocked === 'socket' ? 'THE SOCKET HOLDS' : 'THE BEACON STAYS');
    }
    return result;
  }

  tryPlace() {
    if (this.placeTimer > 0 || this.mode !== 'play') return null;
    if (this.world.carried.length) {
      const socket = this.world.nearestSocket(this.player.pos.x, this.player.pos.y, this.player.pos.z, 4.6);
      if (socket) {
        const result = this.world.socketCore(socket);
        this.placeTimer = 0.28;
        if (result) {
          this.audio.play('socket');
          this.pump();
          this.checkFeats();
        }
        return result;
      }
    }
    const origin = this.player.eye();
    const dir = this.player.looking();
    const ray = raycastVoxel(this.world, origin, dir, CONFIG.reach, CONFIG.mineStep);
    if (!ray.hit) return null;
    const type = this.hud.currentType();
    const cell = this.world.place(ray.px, ray.py, ray.pz, type);
    if (cell) {
      this.placeTimer = this.upgrades.placeCooldown();
      this.audio.play('place');
      this.pump();
      this.checkFeats();
    }
    return cell;
  }

  // Staging entry points: the same rules, without a click or a cooldown.
  mineCell(x, y, z) {
    const result = this.world.mine(x, y, z);
    if (!result) return null;
    if (!result.blocked) {
      const body = result.warden ? this.wardens.bodies.find((b) => b.id === result.warden) : null;
      if (body) this.wardens.damageShell(body, x, y, z);
      if (result.tether) {
        const tbody = this.wardens.bodies.find((b) => b.id === result.tether);
        if (tbody) {
          this.wardens.cutTether(tbody, x + ',' + y + ',' + z);
          for (let i = 0; i < this.upgrades.hookLinks(); i++) this.wardens.cutExtraTether(tbody);
        }
      }
      this.renderer.burst(x + 0.5, y + 0.5, z + 0.5, BLOCKS[result.type] ? BLOCKS[result.type].color : 0xffffff, 6, 2.4);
      this.pump();
    }
    return result;
  }

  placeCell(x, y, z, type) {
    const cell = this.world.place(x, y, z, type || this.hud.currentType());
    if (cell) this.pump();
    return cell;
  }

  socketCarried() {
    if (!this.world.carried.length) return null;
    const socket = this.world.nearestSocket(this.player.pos.x, this.player.pos.y, this.player.pos.z, 999);
    if (!socket) return null;
    this.player.teleport(socket.x + 0.5, socket.y + 1.06, socket.z + 2.4, 0, 0);
    const result = this.world.socketCore(socket);
    this.pump();
    return result;
  }

  // ------------------------------------------------------------------ events, score, feats

  pump() {
    if (!this.world.events.length) return;
    const events = this.world.events.splice(0, this.world.events.length);
    for (const evt of events) {
      switch (evt.type) {
        case 'core-mined': {
          this.audio.play('core');
          this.hud.toast('CORE TAKEN — carry it to the beacon');
          if (this.upgrades.has('DOUBLE') && this.world.coresMined % 4 === 0) {
            this.world.addCarriedCore(evt.island, 'double');
            this.hud.toast('DOUBLE CORE — one more in the pack');
          }
          break;
        }
        case 'socket': {
          const award = this.score.core();
          this.audio.play('socket');
          this.hud.toast('SOCKET ' + this.world.socketed + '/10  +' + formatScore(award.amount) + (award.bonus ? '  CHAIN x' + award.chain : ''));
          if (this.world.socketed % 3 === 0) {
            this.draftQueue.push('CORE SURGE — ' + this.world.socketed + ' OF 10 — DRAFT AN UPGRADE');
          }
          break;
        }
        case 'island-cleared': {
          this.score.island();
          this.audio.play('feat');
          this.hud.toast(evt.name + ' CLEARED  +1,500');
          this.draftQueue.push(evt.name + ' CLEARED — DRAFT AN UPGRADE');
          break;
        }
        case 'warden-down': {
          this.score.warden();
          this.audio.play('warden-down');
          this.renderer.wardenBurst(evt.x, evt.y, evt.z);
          this.hud.toast('+2000  WARDEN DOWN — ' + (evt.name || ''));
          this.draftQueue.push('WARDEN DOWN — DRAFT AN UPGRADE');
          break;
        }
        case 'tether-cut': {
          this.audio.play('tether');
          this.hud.toast('TETHER CUT — FLIP IT');
          break;
        }
        case 'warden-hit': {
          this.audio.play('warden-hit');
          break;
        }
        case 'land': {
          this.renderer.burst(evt.x + 0.5, evt.y + 0.2, evt.z + 0.5, 0xd8c9a8, 4, 1.6);
          break;
        }
        case 'core-lost': {
          this.hud.toast('CORE LOST THE SKY — it drifts back');
          break;
        }
        case 'win': {
          this.finishWin();
          break;
        }
        case 'mine': {
          this.audio.play('mine');
          break;
        }
        default:
          break;
      }
    }
    this.resolveDrafts();
    this.checkFeats();
  }

  resolveDrafts() {
    if (this.ended) return;
    if (this.stageMode) {
      while (this.draftQueue.length && !this.ended) {
        const reason = this.draftQueue.shift();
        const cards = this.upgrades.offer(this.draftRng);
        if (!cards.length) break;
        let chosen = cards[0];
        for (const id of this.autoPrefs) {
          const match = cards.find((c) => c.id === id);
          if (match && this.upgrades.level(match.id) < match.max) {
            chosen = match;
            break;
          }
        }
        this.applyUpgrade(chosen, reason);
      }
      return;
    }
    if (this.mode === 'play' && this.draftQueue.length) {
      const reason = this.draftQueue.shift();
      const cards = this.upgrades.offer(this.draftRng);
      if (!cards.length) return;
      this.mode = 'draft';
      this.running = false;
      this.draft.open(cards, reason);
      this.hud.hideCard();
    }
  }

  applyUpgrade(card, reason = '') {
    const res = this.upgrades.apply(card.id);
    if (!res) return;
    if (card.id === 'SOCKET') this.world.openExtraSocket();
    if (this.stageMode) {
      this.hud.toast('UPGRADE — ' + card.name + ' Lv' + res.level);
    } else {
      this.hud.toast('DRAFTED — ' + card.name + ' Lv' + res.level);
      this.audio.play('feat');
    }
    void reason;
  }

  pickDraft(card) {
    this.applyUpgrade(card);
    this.mode = 'play';
    this.running = true;
    this.hud.show();
    this.resolveDrafts();
    this.checkFeats();
    this.hud.update(this.hudState());
  }

  featState() {
    const noDeathClears = this.world.islands.filter((i) => i.cleared && i.noDeath).length;
    return {
      coresMined: this.world.coresMined,
      mined: this.world.mined,
      placed: this.world.placed,
      flips: this.world.flips,
      bestChain: this.score.bestChain,
      wardensDown: this.world.wardensDown,
      islandsCleared: this.world.islandsCleared,
      noDeathClears,
      score: this.score.number,
      upgrades: this.upgrades.count,
      wins: this.wins,
      socketed: this.world.socketed,
    };
  }

  checkFeats() {
    const fresh = this.feats.check(this.featState());
    if (!fresh) return;
    for (const feat of this.feats.drain()) {
      if (!this.stageMode) this.audio.play('feat');
      this.hud.toast('FEAT — ' + feat.name);
    }
  }

  // ------------------------------------------------------------------ win / lose

  finishWin() {
    if (this.ended) return;
    this.ended = true;
    this.running = false;
    this.mode = 'end';
    const bonus = this.score.finalBonus(this.clock);
    if (bonus > 0) this.score.add(bonus, 'time bonus');
    this.wins += 1;
    this.checkFeats();
    const best = saveBest(this.trial, this.score.number);
    this.hud.update(this.hudState());
    this.hud.showCard(
      'win',
      'SKY LIT',
      this.world.socketed + '/10 CORES · ' + this.world.islandsCleared + '/6 ISLANDS · SCORE ' + formatScore(this.score.number) +
        ' · TIME ' + formatTime(this.clock) + ' · FEATS ' + this.feats.count + '/18 · UPGRADES ' + this.upgrades.count + '/16',
      best.isNew ? 'NEW BEST — ' + formatScore(best.best) : 'BEST ' + formatScore(best.best),
      'R to play again',
      'THE BEACON FIRED',
    );
    this.audio.play('win');
    if (this.upgrades.stormTimer > 0) this.upgrades.stormTimer = 0;
  }

  finishLose(reason) {
    if (this.ended) return;
    this.deathInfo = 'clock ' + this.clock.toFixed(1) + ' pos ' + this.player.pos.x.toFixed(1) + ',' + this.player.pos.y.toFixed(1) + ',' + this.player.pos.z.toFixed(1);
    this.ended = true;
    this.running = false;
    this.mode = 'end';
    this.world.markDeath();
    this.score.death();
    const best = saveBest(this.trial, this.score.number);
    this.hud.update(this.hudState());
    this.hud.showCard(
      'lose',
      reason,
      'CORES ' + this.world.socketed + '/10 · ISLAND ' + this.world.islandsCleared + '/6 · SCORE ' +
        formatScore(this.score.number) + ' · TIME ' + formatTime(this.clock),
      best.isNew ? 'NEW BEST — ' + formatScore(best.best) : 'BEST ' + formatScore(best.best),
      'R to retry',
      'RUN OVER',
    );
    this.hud.setCaption('', '');
    this.audio.play('lose');
  }

  checkDeath() {
    if (this.player.alive || this.ended) return;
    if (this.upgrades.spendSoft()) {
      const spawn = this.world.spawnPoint();
      this.player.teleport(spawn.x, spawn.y + 3, spawn.z);
      this.player.alive = true;
      this.player.vel = { x: 0, y: 0, z: 0 };
      this.hud.toast('SOFT LANDING — the sky hands you back');
      this.audio.play('feat');
      return;
    }
    this.finishLose('YOU FELL OUT OF THE SKY');
  }

  // ------------------------------------------------------------------ state snapshots

  weatherKey() {
    if (this.upgrades.stormTimer > 0) return 'CLEAR';
    if (this.weatherOverride > 0) return 'CLEAR';
    return this.world.weatherKeyAt(this.player.pos.x, this.player.pos.y, this.player.pos.z);
  }

  currentIsle() {
    return this.world.islandAt(this.player.pos.x, this.player.pos.y, this.player.pos.z);
  }

  hudState() {
    const isle = this.currentIsle();
    const key = this.weatherKey();
    const weather = WEATHERS[key] || WEATHERS.CLEAR;
    const wind = Math.round(Math.hypot(weather.wind[0], weather.wind[1]) * 10);
    const cleared = new Set();
    for (const island of this.world.islands) if (island.cleared) cleared.add(island.id);
    return {
      islands: this.world.islands,
      clearedIds: cleared,
      islandsCleared: this.world.islandsCleared,
      currentIsland: isle.id,
      islandName: isle.name,
      weather: weather.name,
      wind,
      socketed: this.world.socketed,
      carried: this.world.carried.length,
      chain: this.score.chain,
      mined: this.world.mined,
      placed: this.world.placed,
      deaths: this.world.deaths,
      gravity: this.world.gravity,
      time: this.clock,
      score: this.score.number,
      feats: this.feats.count,
      featsTotal: 18,
      wardensDown: this.world.wardensDown,
      wardensTotal: 5,
      holdLabel: this.wardens.status().label,
      upgrades: this.upgrades.count,
      won: this.world.won,
    };
  }

  snapshot() {
    const cleared = new Set();
    for (const island of this.world.islands) if (island.cleared) cleared.add(island.id);
    return {
      islands: this.world.islands,
      clearedIds: cleared,
      currentIsland: this.currentIsle().id,
      trial: this.trial,
      featState: this.feats.asState(),
      upgradeLevels: this.upgrades.levels,
      score: this.score.number,
    };
  }

  // ------------------------------------------------------------------ loop

  magnet() {
    if (!this.upgrades.wantsMagnet() || this.ended) return;
    for (const core of this.world.cores) {
      if (core.taken || core.socketed) continue;
      const d = Math.hypot(core.x + 0.5 - this.player.pos.x, core.y + 0.5 - this.player.pos.y, core.z + 0.5 - this.player.pos.z);
      if (d < 2.2) {
        this.mineCell(core.x, core.y, core.z);
        break;
      }
    }
  }

  step(dt, sim) {
    if (this.mode !== 'play' || this.ended) return;
    this.flipTimer = Math.max(0, this.flipTimer - dt);
    this.mineTimer = Math.max(0, this.mineTimer - dt);
    this.placeTimer = Math.max(0, this.placeTimer - dt);
    if (this.weatherOverride > 0) this.weatherOverride = Math.max(0, this.weatherOverride - dt);
    const isle = this.currentIsle();
    const scale = this.upgrades.timeScale(Boolean(isle && !isle.cleared));
    this.clock += dt * scale;
    const window = this.upgrades.chainWindow(CONFIG.chainWindow);
    if (this.score.chain > 0 && this.score.elapsed - this.score.lastSocket > window && this.upgrades.spendKeeper()) {
      this.score.keepChain();
      this.hud.toast('CHAIN KEEPER — the chain holds');
    }
    this.score.tick(dt, window);
    this.upgrades.tick(dt);
    this.world.update(dt);
    this.player.update(dt, this.world, this.input);
    this.player.updateArc(dt);
    this.wardens.update(dt, this.player);
    if (this.upgrades.wantsShardPickup() && this.wardens.shards.length) {
      for (let i = this.wardens.shards.length - 1; i >= 0; i--) {
        const s = this.wardens.shards[i];
        if (Math.hypot(s.x - this.player.pos.x, s.y - this.player.pos.y, s.z - this.player.pos.z) < 2.2) {
          this.wardens.shards.splice(i, 1);
          this.score.shard();
          this.audio.play('shard');
          this.hud.toast('SHARD +250');
          this.renderer.burst(s.x, s.y, s.z, 0xffd98a, 5, 2);
        }
      }
    }
    if (this.input.mine) this.tryMine();
    if (this.input.place) this.tryPlace();
    this.magnet();
    this.pump();
    this.checkDeath();
    this.featTimer += dt;
    if (this.featTimer > 0.4) {
      this.featTimer = 0;
      this.checkFeats();
    }
    if (!sim && !this.frozen) {
      this.renderer.setWeather(this.weatherKey(), this.stageMode);
      this.renderer.update(dt, this.player, this.wardens, this.upgrades);
      this.hud.update(this.hudState());
    }
  }

  update(dt) {
    if (this.frozen) return;
    if (this.mode === 'menu') {
      this.renderer.update(dt * 0.35, this.player, this.wardens, this.upgrades);
      return;
    }
    if (this.mode === 'draft' || this.mode === 'paused') {
      this.renderer.update(dt * 0.2, this.player, this.wardens, this.upgrades);
      return;
    }
    if (this.mode === 'end') {
      this.renderer.setWeather(this.weatherKey(), true);
      this.renderer.update(dt * 0.35, this.player, this.wardens, this.upgrades);
      return;
    }
    this.step(dt, false);
  }

  advance(seconds) {
    const step = 1 / 60;
    let t = 0;
    let guard = 0;
    while (t < seconds && !this.ended && guard < 40000) {
      this.step(step, true);
      t += step;
      guard += 1;
    }
  }

  freeze() {
    this.frozen = true;
    this.running = false;
    this.renderer.frozen = true;
    this.renderer.setWeather(this.weatherKey(), true);
    this.hud.update(this.hudState());
    this.renderer.update(0, this.player, this.wardens, this.upgrades);
    this.renderer.render();
  }

  setCaption(main, sub) {
    this.hud.setCaption(main, sub);
  }

  flashSky() {
    const el = document.getElementById('flash');
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }

  render() {
    this.renderer.render();
  }
}

function boot() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') || 7);
  const trial = params.get('trial') || undefined;
  const game = new Game({ shot, seed, trial });
  window.__game = game;

  if (shot) {
    game.trial = trial || 'DRIFT';
    if (!trial) {
      try {
        stageShot(game, shot);
      } catch (err) {
        // Surface a staging failure to the harness instead of hiding it.
        console.error('staging failed: ' + (err && err.stack ? err.stack : err));
      }
    } else {
      stageShot(game, shot);
    }
    const publish = () => {
      if (!game.shotFacts) {
        const facts = game.hud.facts();
        const p = game.player.pos;
        game.shotFacts = {
          name: shot,
          debug: 'pos ' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ',' + p.z.toFixed(1) + ' isle ' + game.currentIsle().id +
            ' cleared ' + game.world.islandsCleared + ' sockets ' + game.world.socketed + ' carried ' + game.world.carried.length +
            ' ended ' + game.ended + ' wardens ' + game.wardens.bodies.map((b) => b.id + (b.down ? 'D' : b.falling ? 'F' : game.wardens.hasHold(b) ? 'H' : 'N')).join(''),
          hud: facts.hud,
          caption: facts.caption,
          card: facts.card,
          score: game.score.number,
          time: formatTime(game.clock),
          state: game.shotState,
        };
      }
      window.__shotFacts = game.shotFacts;
      window.__shotReady = true;
    };
    requestAnimationFrame(() => {
      game.render();
      requestAnimationFrame(() => {
        game.render();
        publish();
      });
    });
  } else {
    game.showTitle();
  }

  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!game.frozen) {
      game.update(dt);
      game.render();
    } else {
      game.render();
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot();

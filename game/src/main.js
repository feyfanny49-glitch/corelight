// Job: the thin spine. Reads the URL (a normal visit starts at the menu, ?shot= hands control to scenes.js), builds
// the world, player, wardens, view, HUD, menu, sound and score, runs the fixed 60 Hz simulation with the real input,
// and turns world events into score, sound, toasts and feat unlocks. Win and loss cards, pause, restart and the shot
// handshake (window.__shotReady / __shotFacts) all live here.

import { CONFIG, SHRINE } from './config.js';
import { sparkOf } from './blocks.js';
import { World } from './world.js';
import { Player } from './player.js';
import { WardenPack } from './wardens.js';
import { View } from './render.js';
import { Hud } from './hud.js';
import { Menu } from './menu.js';
import { Sound } from './audio.js';
import { ScoreBoard } from './score.js';
import { FeatBook } from './feats.js';
import { TrialBoard, trialById } from './trials.js';
import { formatClock, formatScore } from './math.js';
import { stageShot } from './scenes.js';

const DT = CONFIG.fixedStep;

class Corelight {
  constructor() {
    this.canvas = document.getElementById('game');
    this.board = new TrialBoard();
    this.feats = new FeatBook();
    this.score = new ScoreBoard();
    this.hud = new Hud();
    this.sound = new Sound();
    this.view = new View(this.canvas);
    this.menu = new Menu({
      start: () => this.startRun(this.board.selected),
      pick: (id) => this.pickTrial(id),
    });
    this.seed = 7;
    this.trial = trialById(this.board.selected);
    this.clock = 0;
    this.accum = 0;
    this.last = 0;
    this.mode = 'menu';
    this.paused = false;
    this.silent = false;
    this.shotMode = false;
    this.shotReady = false;
    this.shotFrames = 0;
    this.frozen = false;
    this.input = { forward: 0, right: 0, jump: 0 };
    this.menuAngle = 0.7;
    this.lastHit = -1;
    this.bindInput();
  }

  // ------------------------------------------------------------------ boot and scenes

  boot() {
    const params = new URLSearchParams(window.location.search);
    this.shotName = params.get('shot');
    const seed = Number(params.get('seed'));
    if (Number.isFinite(seed) && seed > 0) this.seed = seed;
    const trial = params.get('trial');
    if (trial) this.board.select(trial);
    this.view.resize(window.innerWidth || 1280, window.innerHeight || 800);
    this.menu.refresh(this.board, this.feats);
    if (this.shotName) {
      this.shotMode = true;
      stageShot(this, this.shotName);
    } else {
      this.enterMenu();
    }
    this.last = performance.now();
    requestAnimationFrame((now) => this.loop(now));
  }

  enterMenu() {
    this.mode = 'menu';
    this.silent = false;
    this.newWorld(this.board.selected, this.seed);
    this.menuAngle = 0.7;
    this.menu.show(true);
    this.menu.refresh(this.board, this.feats);
    this.hud.show(false);
    this.hud.hideCard();
    this.hud.hideCaption();
    this.hud.setPaused(false);
  }

  /** Setup shared by all four staged frames: fresh world for the trial, no menu, no sound, HUD on. */
  prepareScene(trialId) {
    this.shotMode = true;
    this.silent = true;
    this.sound.enabled = false;
    this.board.select(trialId);
    this.newWorld(trialId, this.seed);
    this.mode = 'shot';
    this.menu.show(false);
    this.hud.show(true);
    this.hud.hideCard();
    this.hud.hideCaption();
    this.hud.select(0);
    this.frozen = false;
  }

  newWorld(trialId, seed) {
    this.trial = trialById(trialId);
    this.seed = seed ?? this.seed;
    this.islandLabel = 'LANTERN ROCK';
    this.world = new World(this.seed);
    this.player = new Player(this.world);
    this.pack = new WardenPack(this.world, this.trial);
    this.world.wardens = this.pack.all;
    this.score.reset();
    this.clock = 0;
    this.accum = 0;
    this.input = { forward: 0, right: 0, jump: 0 };
    this.view.sync(this.world);
    this.world.dirty = false;
  }

  pickTrial(id) {
    this.board.select(id);
    this.menu.refresh(this.board, this.feats);
    this.sound.click();
  }

  // ------------------------------------------------------------------ run flow

  startRun(trialId) {
    this.board.select(trialId);
    this.mode = 'play';
    this.silent = false;
    this.frozen = false;
    this.newWorld(trialId, this.seed);
    this.menu.show(false);
    this.hud.show(true);
    this.hud.hideCard();
    this.hud.hideCaption();
    this.hud.setPaused(false);
    this.paused = false;
    this.player.moveTo(SHRINE.spawn.x, SHRINE.spawn.y, SHRINE.spawn.z);
    this.hud.update(this.state());
    this.hud.toast(`${this.trial.name} · SOCKET 8 CORES`);
    this.sound.click();
    this.lockPointer();
  }

  restart() {
    const trial = this.trial ? this.trial.id : this.board.selected;
    this.startRun(trial);
  }

  togglePause() {
    if (this.mode !== 'play') return;
    this.paused = !this.paused;
    this.hud.setPaused(this.paused);
    if (!this.paused) this.lockPointer();
  }

  lockPointer() {
    if (this.shotMode) return;
    try {
      const result = this.canvas.requestPointerLock?.();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch {
      /* a browser that refuses pointer lock still plays with the keyboard and clicks */
    }
  }

  toggleSound() {
    const on = this.sound.toggle();
    this.hud.toast(on ? 'SOUND ON' : 'SOUND OFF');
  }

  // ------------------------------------------------------------------ one fixed step

  stepWorld(dt) {
    if (!this.world) return;
    if (this.mode === 'over') return;
    const wasGrounded = this.player.grounded;
    const input = this.mode === 'play' ? this.input : { forward: 0, right: 0, jump: 0 };
    this.player.update(dt, input);
    this.pack.update(dt, this.player, { hit: () => this.onWardenHit() });
    this.world.stepFalling(dt);
    this.clock += dt;
    // The HUD keeps naming the island the body last stood on, even after it has fallen past them all.
    if (this.player.grounded) {
      const under = this.world.islandAt(this.player.pos.x, this.player.pos.z, this.player.pos.y);
      if (under) this.islandLabel = under.name;
    }
    if (!wasGrounded && this.player.grounded && this.world.carried === 0) this.world.breakChain('landed');
    this.consumeEvents(this.silent);
    const y = this.player.pos.y;
    if (y < CONFIG.voidY || y > CONFIG.skyCeiling + 10) {
      this.lose(this.player.hitBy === 'warden' ? 'warden' : 'void');
      return;
    }
    if (this.world.won) this.finish();
  }

  onWardenHit() {
    if (this.clock - this.lastHit < 0.5) return;
    this.lastHit = this.clock;
    if (this.silent) return;
    this.sound.wardenHit();
    this.hud.flash();
  }

  // ------------------------------------------------------------------ events into score, sound, feats

  consumeEvents(silent) {
    if (!this.world) return;
    for (const event of this.world.drainEvents()) {
      switch (event.type) {
        case 'mine':
          this.score.mine();
          if (!silent) {
            this.sound.mine(event.block);
            this.view.burst(event.x, event.y, event.z, sparkOf(event.block), 12, 4.4);
          }
          break;
        case 'place':
          this.score.place();
          if (!silent) this.sound.place();
          break;
        case 'flip':
          this.pack.onFlip();
          if (!silent) {
            this.sound.flip();
            this.hud.flash();
            if (event.dropped > 0) this.hud.toast(`${event.dropped} BLOCKS UNBRACED`);
          }
          break;
        case 'socket':
          this.score.socket(event.chain);
          if (!silent) {
            this.sound.socket(event.chain);
            this.hud.toast(`SOCKET ${event.lit}/8 · CHAIN x${event.chain}`);
          }
          break;
        case 'core-mined':
          if (!silent) this.hud.toast(`+1 CORE · ${event.carried} IN HAND`);
          break;
        case 'core-awarded':
          if (!silent) this.hud.toast('WARDEN CORE IN HAND');
          break;
        case 'core-return':
          if (!silent) this.hud.toast('CORE DRIFTED BACK TO THE ROCK');
          break;
        case 'island':
          this.score.island(event.name);
          this.board.markIslandCleared(event.island);
          if (!silent) this.hud.toast(`${event.name} CLEARED`);
          break;
        case 'warden-down':
          this.score.warden();
          if (!silent) {
            this.sound.wardenDown();
            this.hud.toast('WARDEN DOWN · +1 CORE · +2000');
          }
          break;
        case 'warden-unmoored':
          if (!silent) this.hud.toast('WARDEN UNMOORED — FLIP THE SKY');
          break;
        case 'death':
          this.score.death();
          break;
        case 'collapse':
          if (!silent && event.count >= 4) this.hud.toast(`${event.count} BLOCKS LET GO`);
          break;
        default:
          break;
      }
    }
    this.checkFeats();
  }

  checkFeats() {
    const fresh = this.feats.check({ ...this.world.stats(), score: this.score.score });
    if (fresh.length === 0) return;
    if (!this.silent) {
      this.hud.toast(`FEAT · ${fresh[0].name}`);
      this.sound.feat();
    }
    if (this.menu && this.mode === 'menu') this.menu.refresh(this.board, this.feats);
  }

  // ------------------------------------------------------------------ cards

  finish() {
    if (this.mode === 'over') return;
    this.mode = 'over';
    // The clock pays back whole seconds, so the card reads 6:18 and not 6:18.016.
    const seconds = Math.floor(this.clock);
    this.score.finish(seconds);
    const best = this.board.record(this.trial.id, this.score.score);
    const islands = this.world.islandsCleared;
    this.hud.showCard({
      kind: 'win',
      eyebrow: 'BEACON LIT',
      title: 'SKY LIT',
      sub: `${this.world.socketed}/8 CORES · ${islands} ISLANDS · SCORE ${formatScore(this.score.score)} · TIME ${formatClock(seconds)}`,
      foot: 'R to play again',
      best: best ? `NEW BEST · ${formatScore(this.score.score)}` : '',
    });
    this.hud.update(this.state());
    if (!this.silent) this.sound.win();
    this.menu.refresh(this.board, this.feats);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  lose(cause) {
    if (this.mode === 'over') return;
    this.world.die(cause);
    this.consumeEvents(this.silent);
    this.mode = 'over';
    this.board.record(this.trial.id, this.score.score);
    const islandIndex = Math.min(CONFIG.islandCount, this.world.islandsCleared + 1);
    this.hud.showCard({
      kind: 'loss',
      eyebrow: 'RUN OVER',
      title: cause === 'warden' ? 'THE WARDEN TOOK THE SKY' : 'YOU FELL OUT OF THE SKY',
      sub: `CORES ${this.world.socketed}/8 · ISLAND ${islandIndex}/5 · SCORE ${formatScore(this.score.score)} · TIME ${formatClock(this.clock)}`,
      foot: 'R to retry',
    });
    this.hud.update(this.state());
    if (!this.silent) this.sound.lose();
    this.menu.refresh(this.board, this.feats);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // ------------------------------------------------------------------ the live state the HUD reads

  state() {
    const world = this.world;
    return {
      islandIndex: Math.min(CONFIG.islandCount, (world?.islandsCleared ?? 0) + 1),
      islandName: this.islandLabel ?? 'LANTERN ROCK',
      cores: world?.socketed ?? 0,
      carried: world?.carried ?? 0,
      mined: world?.mined ?? 0,
      placed: world?.placed ?? 0,
      deaths: world?.deaths ?? 0,
      time: this.clock,
      score: this.score.score,
      chain: world?.chain ?? 0,
      feats: this.feats.count,
      wardensDown: world?.wardensDown ?? 0,
      wardensTotal: this.pack ? this.pack.total : 0,
      gravity: world?.gravity ?? 1,
    };
  }

  // ------------------------------------------------------------------ actions

  mineAction() {
    if (this.mode !== 'play') return;
    const hit = this.world.raycast(this.player.eye(), this.player.facing());
    if (!hit) return;
    if (hit.cell.socket !== null && hit.cell.socket !== undefined) {
      if (this.world.carried > 0) this.world.socketCore(hit.cell.socket);
    } else {
      this.world.mine(hit.x, hit.y, hit.z);
    }
    this.consumeEvents(false);
    this.hud.update(this.state());
  }

  placeAction() {
    if (this.mode !== 'play') return;
    const hit = this.world.raycast(this.player.eye(), this.player.facing());
    if (!hit) return;
    if (hit.cell.socket !== null && hit.cell.socket !== undefined) {
      if (this.world.carried > 0) {
        this.world.socketCore(hit.cell.socket);
        this.consumeEvents(false);
        this.hud.update(this.state());
      }
      return;
    }
    const target = hit.previous;
    if (!target) return;
    if (this.world.has(target.x, target.y, target.z)) return;
    const r = CONFIG.player.radius + 0.06;
    const nearPlayer = target.x + 1 > this.player.pos.x - r && target.x < this.player.pos.x + r
      && target.z + 1 > this.player.pos.z - r && target.z < this.player.pos.z + r
      && target.y + 1 > this.player.pos.y && target.y < this.player.pos.y + CONFIG.player.height;
    if (nearPlayer) return;
    this.world.place(target.x, target.y, target.z, this.hud.selected);
    this.consumeEvents(false);
    this.hud.update(this.state());
  }

  flipAction() {
    if (this.mode !== 'play') return;
    this.world.flip();
    this.consumeEvents(false);
    this.hud.update(this.state());
  }

  // ------------------------------------------------------------------ input

  bindInput() {
    window.addEventListener('keydown', (event) => this.onKey(event, true));
    window.addEventListener('keyup', (event) => this.onKey(event, false));
    window.addEventListener('mousemove', (event) => {
      if (this.mode !== 'play' || this.paused) return;
      if (!document.pointerLockElement) return;
      this.player.yaw -= event.movementX * 0.0024;
      this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch - event.movementY * 0.0022));
    });
    window.addEventListener('mousedown', (event) => {
      if (this.mode === 'play') {
        if (!document.pointerLockElement) this.lockPointer();
        if (event.button === 0) this.mineAction();
        if (event.button === 2) this.placeAction();
      } else if (this.mode === 'over') {
        this.restart();
      }
    });
    window.addEventListener('contextmenu', (event) => event.preventDefault());
    window.addEventListener('resize', () => this.view.resize(window.innerWidth || 1280, window.innerHeight || 800));
    document.addEventListener('pointerlockchange', () => {
      // Losing the lock at the end of a run must not paint a pause badge over the card.
      if (this.mode !== 'play') return;
      const locked = Boolean(document.pointerLockElement);
      this.paused = !locked;
      this.hud.setPaused(this.paused);
    });
  }

  onKey(event, pressed) {
    const code = event.code;
    if (pressed && (code === 'Space' || code.startsWith('Arrow'))) event.preventDefault();
    if (this.mode === 'menu') {
      if (!pressed) return;
      if (/^Digit[1-4]$/.test(code)) {
        const trial = this.board.selectByKey(code.slice(5));
        if (trial) {
          this.menu.refresh(this.board, this.feats);
          this.sound.click();
        }
      } else if (code === 'Enter' || code === 'Space') {
        this.startRun(this.board.selected);
      } else if (code === 'KeyM') {
        this.toggleSound();
      }
      return;
    }
    if (pressed && !event.repeat) {
      if (code === 'KeyR') {
        this.restart();
        return;
      }
      if (code === 'KeyM') {
        this.toggleSound();
        return;
      }
      if (code === 'Escape') {
        this.togglePause();
        return;
      }
      if (this.mode === 'play') {
        if (/^Digit[1-9]$/.test(code)) {
          const slot = this.hud.page * 9 + Number(code.slice(5)) - 1;
          this.hud.select(slot);
        } else if (code === 'KeyQ') {
          this.hud.pageUp();
        } else if (code === 'KeyF') {
          this.flipAction();
        }
      }
    }
    if (code === 'KeyW') this.input.forward = pressed ? 1 : 0;
    if (code === 'KeyS') this.input.forward = pressed ? -1 : 0;
    if (code === 'KeyA') this.input.right = pressed ? -1 : 0;
    if (code === 'KeyD') this.input.right = pressed ? 1 : 0;
    if (code === 'Space') this.input.jump = pressed ? 1 : 0;
  }

  // ------------------------------------------------------------------ the loop

  orbit(dt) {
    this.menuAngle += dt * 0.045;
    const radius = 16.5;
    this.view.setCamera(
      { x: Math.cos(this.menuAngle) * radius, y: 12.4, z: Math.sin(this.menuAngle) * radius },
      { x: 0, y: 9.4, z: 0 },
      62,
    );
  }

  loop(now) {
    const dt = Math.min(0.08, Math.max(0, (now - this.last) / 1000));
    this.last = now;

    if (this.shotMode) {
      this.view.render();
      if (!this.shotReady) {
        this.shotFrames += 1;
        if (this.shotFrames >= 2) this.publishShot();
      }
      requestAnimationFrame((next) => this.loop(next));
      return;
    }

    if (this.mode === 'play' && !this.paused) {
      this.accum += dt;
      let steps = 0;
      while (this.accum >= DT && steps < 6) {
        this.stepWorld(DT);
        this.accum -= DT;
        steps += 1;
      }
    }

    if (this.mode === 'menu') {
      this.orbit(dt);
    } else {
      this.view.followPlayer(this.player);
    }

    if (this.world && (this.world.dirty || this.world.falling.length > 0)) {
      this.view.sync(this.world);
      this.world.dirty = false;
    }
    this.view.animate(dt, this.world);
    if (this.mode !== 'menu') this.hud.update(this.state());
    this.view.render();
    requestAnimationFrame((next) => this.loop(next));
  }

  /** After the first rendered frame of a staged scene, hand the harness the live text it came from. */
  publishShot() {
    this.shotReady = true;
    window.__shotFacts = {
      name: this.shotName,
      hud: this.hud.text(),
      caption: this.hud.captionText(),
      card: this.hud.cardText(),
      menu: this.menu.text(),
      score: this.score.score,
      state: { ...this.state(), trial: this.trial ? this.trial.id : null, seed: this.seed },
    };
    window.__shotReady = true;
  }
}

const game = new Corelight();
window.corelight = game;
game.boot();

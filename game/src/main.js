// main.js — boot and the frame loop: the Corelight rules, the fixed 60 Hz step and the ?shot= handoff.
// CORELIGHT is a first-person voxel sandbox on floating islands; this file decides what an action means and
// hands the work to world.js (blocks and the flip), player.js (the body), render.js, hud.js and audio.js.
// A ?shot= URL stages one scene, freezes the clock and publishes window.__shotFacts for the screenshot harness.
// A normal load shows the title, takes a click to start, and keeps the overlay as HTML above the canvas.
// v4 pass: `mined` counts every cell the player breaks (the pit and the cores) and `placed` every cell the
// player sets (blocks, braces, cores in a socket), so the HUD column is a record of work and not decoration.

import { AIR, CRYSTAL, HOTBAR, SOCKET } from './blocks.js';
import { Sound } from './audio.js';
import { DEFAULT_SEED, MAX_FRAME, PLAYER, REACH, STEP, VOID } from './config.js';
import { Hud, formatTime } from './hud.js';
import { clamp, lookDirection, overlaps } from './math.js';
import { Player } from './player.js';
import { View } from './render.js';
import { stageShot } from './scenes.js';
import { World } from './world.js';

const TITLE_CAM = { pos: { x: 24, y: 6.4, z: 27 }, look: { x: -4, y: 3, z: 0 }, fov: 56 };

class Game {
  constructor(seed, canvas) {
    this.seed = seed;
    this.world = new World(seed);
    this.player = new Player(this.world);
    this.view = new View(canvas, this.world);
    this.hud = new Hud();
    this.sound = new Sound();
    this.mode = 'title';
    this.time = 0;
    this.anim = 0;
    this.titleT = 0;
    this.deaths = 0;
    this.mined = 0;
    this.placed = 0;
    this.carried = 0;
    this.selected = 0;
    this.stageCam = { ...TITLE_CAM };
    this.frozen = false;
    this.soundOn = true;
    this.keys = new Set();
    this.input = { forward: 0, strafe: 0, jump: false };
    this.hud.setTitle(true);
    this.hud.setSound(true);
    this.hud.update(this);
    document.body.classList.add('title-mode');
    this.view.sync();
  }

  // ---------------------------------------------------------------- modes

  startRun() {
    this.world = new World(this.seed);
    this.player = new Player(this.world);
    this.view.bindWorld(this.world);
    this.mode = 'play';
    this.time = 0;
    this.deaths = 0;
    this.mined = 0;
    this.placed = 0;
    this.carried = 0;
    this.selected = 0;
    this.stageCam = null;
    this.hud.setTitle(false);
    this.hud.hideCard();
    this.hud.setCaption('');
    this.view.setSky('dusk');
    this.hud.update(this);
    document.body.classList.add('playing');
    document.body.classList.remove('title-mode');
    this.sound.unlock();
  }

  toTitle() {
    this.mode = 'title';
    this.time = 0;
    this.deaths = 0;
    this.mined = 0;
    this.placed = 0;
    this.carried = 0;
    this.titleT = 0;
    this.stageCam = { ...TITLE_CAM };
    this.hud.setTitle(true);
    this.hud.hideCard();
    this.hud.setCaption('');
    this.view.setSky('dusk');
    document.body.classList.remove('playing');
    document.body.classList.add('title-mode');
    this.hud.update(this);
  }

  restart() {
    if (this.mode === 'title') return;
    this.startRun();
  }

  win() {
    if (this.mode !== 'play') return;
    this.mode = 'won';
    this.sound.win();
    this.hud.setCaption('');
    this.hud.showCard(
      'win',
      'SKY LIT',
      this.world.coresSet() + '/8 CORES MINED · TIME ' + formatTime(this.time),
      'R to play again',
    );
    document.body.classList.remove('playing');
    // Step outside the player to watch the beam go up.
    this.stageCam = { pos: { x: 15, y: 6.5, z: 16.5 }, look: { x: 3, y: 9, z: 0 }, fov: 60 };
  }

  lose() {
    if (this.mode !== 'play') return;
    this.mode = 'lost';
    this.deaths += 1;
    this.player.vel = { x: 0, y: 0, z: 0 };
    this.sound.fail();
    this.hud.setCaption('');
    this.hud.showCard(
      'lost',
      'YOU FELL OUT OF THE SKY',
      'CORES ' + this.world.coresSet() + '/8 · TIME ' + formatTime(this.time),
      'R to restart',
    );
    this.view.setSky('void');
    this.stageCam = { pos: { x: 4, y: -19, z: 24 }, look: { x: 4, y: 7, z: 0 }, fov: 70 };
    document.body.classList.remove('playing');
  }

  // ---------------------------------------------------------------- actions

  flip() {
    if (this.mode !== 'play') return;
    const dropped = this.world.flip();
    this.sound.flip();
    this.hud.setGravity(this.world.gravity);
    this.hud.flash(this.world.gravity > 0 ? 'rgba(255,168,58,0.5)' : 'rgba(118,182,255,0.4)');
    if (dropped > 0) this.hud.pop(dropped + ' BLOCKS LET GO', '#ffc074');
  }

  aim() {
    return this.world.raycast(this.player.eye(), lookDirection(this.player.yaw, this.player.pitch), REACH);
  }

  mine() {
    if (this.mode !== 'play') return;
    const hit = this.aim();
    if (!hit) return;
    const result = this.world.mine(hit.x, hit.y, hit.z);
    if (!result) {
      this.sound.denied();
      return;
    }
    this.mined += 1;
    this.hud.setMined(this.mined);
    this.view.burst(hit.x, hit.y, hit.z, result.type, 10);
    this.sound.mine();
    if (result.core) {
      this.carried += 1;
      this.hud.setCarried(this.carried);
      this.hud.pop('+1 CORE  ' + this.carried + ' IN HAND', '#6ff0ff');
      this.sound.core();
    }
  }

  place() {
    if (this.mode !== 'play') return;
    const hit = this.aim();
    if (!hit) return;

    if (hit.type === SOCKET) {
      const index = this.world.socketIndexAt(hit.x, hit.y, hit.z);
      if (index < 0 || this.world.sockets[index].filled) return;
      if (this.carried <= 0) {
        this.sound.denied();
        this.hud.pop('NO CORE IN HAND', '#ffc074');
        return;
      }
      if (this.world.fillSocket(index)) {
        this.carried -= 1;
        this.placed += 1;
        this.hud.setPlaced(this.placed);
        this.hud.setCarried(this.carried);
        this.sound.socket();
        this.hud.flash('rgba(90,235,255,0.42)');
        this.hud.pop('+1 CORE ' + this.world.coresSet() + '/' + this.world.sockets.length, '#8ff8ff');
        if (this.world.coresSet() >= this.world.sockets.length) this.win();
      }
      return;
    }

    const type = HOTBAR[this.selected];
    if (type === CRYSTAL) return;
    const cell = hit.before;
    if (!cell || this.world.get(cell.x, cell.y, cell.z) !== AIR) return;
    const h = PLAYER.width / 2;
    const block = { x0: cell.x, y0: cell.y, z0: cell.z, x1: cell.x + 1, y1: cell.y + 1, z1: cell.z + 1 };
    const body = {
      x0: this.player.pos.x - h, x1: this.player.pos.x + h,
      y0: this.player.pos.y, y1: this.player.pos.y + PLAYER.height,
      z0: this.player.pos.z - h, z1: this.player.pos.z + h,
    };
    if (overlaps(block, body)) return;
    if (!this.world.place(cell.x, cell.y, cell.z, type)) return;
    this.placed += 1;
    this.hud.setPlaced(this.placed);
    this.sound.place();
  }

  select(index) {
    this.selected = ((index % HOTBAR.length) + HOTBAR.length) % HOTBAR.length;
    this.hud.selectSlot(this.selected);
  }

  toggleSound() {
    this.soundOn = !this.soundOn;
    this.sound.setEnabled(this.soundOn);
    this.hud.setSound(this.soundOn);
  }

  // ---------------------------------------------------------------- clock

  outOfSky() {
    const p = this.player.pos;
    return p.y < VOID.low || p.y > VOID.high || Math.abs(p.x) > VOID.side || Math.abs(p.z) > VOID.side;
  }

  tick(dt) {
    this.anim += dt;
    if (this.mode === 'play') {
      this.time += dt;
      this.player.move(dt, this.input);
      this.world.stepFalling(dt);
      this.view.stepParticles(dt, this.world.gravity);
      if (this.world.coresSet() >= this.world.sockets.length) this.win();
      else if (this.outOfSky()) this.lose();
    } else {
      this.world.stepFalling(dt);
      this.view.stepParticles(dt, this.world.gravity);
    }
    this.hud.update(this);
  }

  idle(dt) {
    this.anim += dt;
    this.titleT += dt;
    const a = 0.5 + Math.sin(this.titleT * 0.09) * 0.32;
    this.stageCam = {
      pos: { x: Math.cos(a) * 33, y: 6.2 + Math.sin(this.titleT * 0.17) * 1.6, z: Math.sin(a) * 33 },
      look: { x: -4, y: 3, z: 0 },
      fov: 55,
    };
    this.hud.update(this);
  }

  simulate(seconds) {
    const steps = Math.max(1, Math.round(seconds / STEP));
    for (let i = 0; i < steps; i += 1) this.tick(STEP);
  }
}

// ------------------------------------------------------------------- input

function readKeys(game) {
  const k = game.keys;
  game.input.forward = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
  game.input.strafe = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
  game.input.jump = k.has('Space');
}

function bindInput(game, canvas) {
  const lock = () => {
    if (!canvas.requestPointerLock) return;
    const asked = canvas.requestPointerLock();
    if (asked && typeof asked.catch === 'function') asked.catch(() => {});
  };

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    game.keys.add(event.code);
    if (event.code === 'KeyF') game.flip();
    else if (event.code === 'KeyR') game.restart();
    else if (event.code === 'KeyM') game.toggleSound();
    else if (/^Digit[1-5]$/.test(event.code)) game.select(Number(event.code.slice(5)) - 1);
  });
  window.addEventListener('keyup', (event) => game.keys.delete(event.code));
  window.addEventListener('blur', () => game.keys.clear());

  window.addEventListener('mousemove', (event) => {
    if (document.pointerLockElement !== canvas) return;
    game.player.yaw -= event.movementX * 0.0022;
    game.player.pitch = clamp(game.player.pitch - event.movementY * 0.0022, -1.45, 1.45);
  });

  canvas.addEventListener('mousedown', (event) => {
    if (game.mode === 'title' || game.mode === 'won' || game.mode === 'lost') {
      if (game.mode !== 'title') game.restart();
      else game.startRun();
      lock();
      return;
    }
    if (document.pointerLockElement !== canvas) {
      lock();
      return;
    }
    if (event.button === 0) game.mine();
    else if (event.button === 2) game.place();
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    game.select(game.selected + (event.deltaY > 0 ? 1 : -1));
  }, { passive: false });
}

// ------------------------------------------------------------------- boot

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const rawSeed = Number(params.get('seed'));
const seed = Number.isFinite(rawSeed) && rawSeed > 0 ? Math.floor(rawSeed) : DEFAULT_SEED;
const shotName = params.get('shot');
const game = new Game(seed, canvas);

function bootShot(name) {
  stageShot(name, game);
  game.frozen = true;
  game.view.render(game);
  const publish = () => {
    game.view.render(game);
    window.__shotFacts = {
      name,
      hud: game.hud.hudText(),
      caption: game.hud.captionText(),
      card: game.hud.cardText(),
    };
    window.__shotReady = true;
  };
  requestAnimationFrame(() => requestAnimationFrame(publish));
  const still = () => {
    requestAnimationFrame(still);
    game.view.render(game);
  };
  still();
}

function bootPlay() {
  bindInput(game, canvas);
  let last = performance.now();
  let acc = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min(MAX_FRAME, Math.max(0, (now - last) / 1000));
    last = now;
    if (!game.frozen) {
      if (game.mode === 'title') {
        game.idle(dt);
      } else {
        readKeys(game);
        acc += dt;
        let guard = 0;
        while (acc >= STEP && guard < 6) {
          game.tick(STEP);
          acc -= STEP;
          guard += 1;
        }
        if (guard >= 6) acc = 0;
      }
    }
    game.view.render(game);
  };
  window.addEventListener('resize', () => game.view.resize());
  requestAnimationFrame((now) => {
    last = now;
    frame(now);
  });
}

if (shotName) bootShot(shotName);
else bootPlay();

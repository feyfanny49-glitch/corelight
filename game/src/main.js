// main.js — boot and the hands: the fixed-timestep loop, every input, and the frozen ?shot= handoff.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// This file wires the world, player, view and HUD together and owns the mouse and the keyboard.
// A ?shot= URL stages one scene, freezes the clock and reports window.__shotFacts for the harness.

import { AIR, CRYSTAL, HOTBAR, SOCKET } from './blocks.js';
import {
  MAX_FRAME, REACH, SEED, CORES_TO_LIGHT, STEP, VOID_HIGH, VOID_LOW, VOID_SIDE, PLAYER,
} from './config.js';
import { Hud, formatTime } from './hud.js';
import { clamp, lookDirection, overlaps } from './math.js';
import { Player } from './player.js';
import { View } from './render.js';
import { stageShot } from './shots.js';
import { World } from './world.js';

class CorelightGame {
  constructor(seed, canvas) {
    this.seed = seed;
    this.world = new World(seed);
    this.player = new Player(this.world);
    this.view = new View(canvas, this.world);
    this.hud = new Hud();
    this.mode = 'title';
    this.time = 0;
    this.animTime = 0;
    this.titleTime = 0;
    this.deaths = 0;
    this.crystals = 0;
    this.selected = 0;
    this.camera = null;
    this.frozen = false;
    this.input = { forward: 0, strafe: 0, jump: false };
    this.hud.setTitle(true);
    this.hud.setHudVisible(false);
    this.hud.setCores(0, 8);
    this.hud.setGravity(-1);
    this.hud.selectSlot(0);
    this.hud.setCrystals(0);
    this.view.syncBlocks();
  }

  // ---- modes --------------------------------------------------------------------------------

  start() {
    if (this.mode !== 'title') return;
    this.mode = 'play';
    this.camera = null;
    this.time = 0;
    this.crystals = 0;
    this.player.reset();
    this.hud.setTitle(false);
    this.hud.setHudVisible(true);
    this.hud.hideCard();
    this.hud.setCaption('');
    this.hud.selectSlot(this.selected);
    this.view.setSky('day');
    this.hud.update(this);
  }

  toTitle() {
    this.mode = 'title';
    this.camera = null;
    this.titleTime = 0;
    this.hud.setTitle(true);
    this.hud.setHudVisible(false);
  }

  restart() {
    if (this.mode === 'title' || this.frozen) return;
    this.world = new World(this.seed);
    this.player = new Player(this.world);
    this.view.bindWorld(this.world);
    this.view.setSky('day');
    this.mode = 'play';
    this.camera = null;
    this.time = 0;
    this.crystals = 0;
    this.selected = 0;
    this.hud.hideCard();
    this.hud.setTitle(false);
    this.hud.setHudVisible(true);
    this.hud.setCaption('');
    this.hud.update(this);
    this.view.syncBlocks();
  }

  win() {
    if (this.mode !== 'play') return;
    this.mode = 'won';
    this.hud.setCaption('');
    this.hud.showCard(
      'win',
      'SKY LIT',
      `${CORES_TO_LIGHT}/8 CORES · TIME ${formatTime(this.time)}`,
      'R to play again',
    );
  }

  lose() {
    if (this.mode !== 'play') return;
    this.mode = 'lost';
    this.deaths += 1;
    this.player.vel = { x: 0, y: 0, z: 0 };
    this.hud.setCaption('');
    this.hud.showCard(
      'lost',
      'YOU FELL OUT OF THE SKY',
      `CORES ${this.world.coresSet()}/8 · TIME ${formatTime(this.time)}`,
      'R to restart',
    );
    this.view.setSky('void');
  }

  // ---- the twist and the hands --------------------------------------------------------------

  flip() {
    if (this.mode !== 'play') return;
    this.world.flipGravity();
    this.hud.setGravity(this.world.gravity);
  }

  aim() {
    const eye = this.player.eyePosition();
    return this.world.raycast(eye, lookDirection(this.player.yaw, this.player.pitch), REACH);
  }

  mineBlock() {
    if (this.mode !== 'play') return;
    const hit = this.aim();
    if (!hit) return;
    const type = this.world.mineBlock(hit.x, hit.y, hit.z);
    if (type === CRYSTAL) {
      this.crystals += 1;
      this.hud.setCrystals(this.crystals);
    }
  }

  placeBlock() {
    if (this.mode !== 'play') return;
    const hit = this.aim();
    if (!hit || !hit.before) return;
    if (hit.type === SOCKET) {
      const socket = this.world.socketAt(hit.x, hit.y, hit.z);
      if (!socket || socket.filled || this.crystals <= 0) return;
      const index = this.world.sockets.indexOf(socket);
      if (this.world.setCoreInSocket(index)) {
        this.crystals -= 1;
        this.hud.setCrystals(this.crystals);
        if (this.world.coresSet() >= CORES_TO_LIGHT) this.win();
      }
      return;
    }
    const type = HOTBAR[this.selected];
    if (type === CRYSTAL) return;
    const cell = hit.before;
    if (this.world.get(cell.x, cell.y, cell.z) !== AIR) return;
    const h = PLAYER.width / 2;
    const block = {
      x0: cell.x - 0.5, y0: cell.y - 0.5, z0: cell.z - 0.5,
      x1: cell.x + 0.5, y1: cell.y + 0.5, z1: cell.z + 0.5,
    };
    const body = {
      x0: this.player.pos.x - h, x1: this.player.pos.x + h,
      y0: this.player.pos.y, y1: this.player.pos.y + PLAYER.height,
      z0: this.player.pos.z - h, z1: this.player.pos.z + h,
    };
    if (overlaps(block, body)) return;
    this.world.placeBlock(cell.x, cell.y, cell.z, type);
  }

  selectSlot(index) {
    this.selected = clamp(index, 0, HOTBAR.length - 1);
    this.hud.selectSlot(this.selected);
  }

  // ---- clock --------------------------------------------------------------------------------

  isInVoid() {
    const p = this.player.pos;
    return p.y < VOID_LOW || p.y > VOID_HIGH || Math.abs(p.x) > VOID_SIDE || Math.abs(p.z) > VOID_SIDE;
  }

  tick(dt) {
    this.animTime += dt;
    if (this.mode === 'play') {
      this.time += dt;
      this.player.move(dt, this.input);
      this.world.stepFallingBlocks(dt);
      if (this.world.coresSet() >= CORES_TO_LIGHT) this.win();
      else if (this.isInVoid()) this.lose();
    } else {
      this.world.stepFallingBlocks(dt);
    }
    this.hud.update(this);
  }

  idle(dt) {
    this.animTime += dt;
    this.titleTime += dt;
    const angle = 0.62 + Math.sin(this.titleTime * 0.09) * 0.22;
    this.camera = {
      pos: {
        x: Math.cos(angle) * 44,
        y: -9 + Math.sin(this.titleTime * 0.16) * 2.4,
        z: Math.sin(angle) * 44,
      },
      look: { x: -7, y: 2, z: -4 },
      fov: 58,
    };
    this.hud.update(this);
  }

  simulate(seconds) {
    const steps = Math.max(1, Math.round(seconds / STEP));
    for (let i = 0; i < steps; i += 1) this.tick(STEP);
  }

  readKeys(keys) {
    this.input.forward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    this.input.strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    this.input.jump = keys.has('Space');
  }
}

// ---- boot -----------------------------------------------------------------------------------

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : SEED;
const shotName = params.get('shot');
const game = new CorelightGame(seed, canvas);

function bootShot(name) {
  stageShot(name, game);
  game.frozen = true;
  game.hud.update(game);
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

if (shotName) {
  bootShot(shotName);
} else {
  const keys = new Set();
  let last = performance.now();
  let acc = 0;

  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min(MAX_FRAME, Math.max(0, (now - last) / 1000));
    last = now;
    if (!game.frozen) {
      game.readKeys(keys);
      if (game.mode === 'title') {
        game.idle(dt);
      } else {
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

  window.addEventListener('keydown', (event) => {
    if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'KeyF') game.flip();
    if (event.code === 'KeyR') game.restart();
    if (event.code.startsWith('Digit')) game.selectSlot(Number(event.code.slice(5)) - 1);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  // Look with the pointer lock; if a browser refuses the lock, fall back to dragging the mouse.
  const requestLock = () => {
    try {
      const pending = canvas.requestPointerLock?.();
      if (pending && pending.catch) pending.catch(() => {});
    } catch {
      // pointer lock is optional: drag-look is the fallback
    }
  };
  let drag = null;
  const look = (dx, dy, speed) => {
    game.player.yaw -= dx * speed;
    game.player.pitch = clamp(game.player.pitch - dy * speed, -1.45, 1.45);
  };

  canvas.addEventListener('mousedown', (event) => {
    if (game.mode === 'title') {
      game.start();
      requestLock();
      return;
    }
    if (game.mode !== 'play') return;
    if (document.pointerLockElement === canvas) {
      if (event.button === 0) game.mineBlock();
      else if (event.button === 2) game.placeBlock();
      return;
    }
    drag = { x: event.clientX, y: event.clientY, moved: 0 };
    requestLock();
    event.preventDefault();
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('mousemove', (event) => {
    if (document.pointerLockElement === canvas && game.mode === 'play') {
      look(event.movementX, event.movementY, 0.0024);
    } else if (drag && game.mode === 'play') {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      look(dx, dy, 0.005);
    }
  });
  window.addEventListener('mouseup', (event) => {
    if (!drag) return;
    const click = drag.moved < 6;
    drag = null;
    if (!click || game.mode !== 'play') return;
    if (event.button === 0) game.mineBlock();
    else if (event.button === 2) game.placeBlock();
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (game.mode !== 'play') return;
    const dir = Math.sign(event.deltaY) || 1;
    game.selectSlot((game.selected + dir + HOTBAR.length) % HOTBAR.length);
  }, { passive: false });
  window.addEventListener('resize', () => game.view.resize());

  requestAnimationFrame((now) => {
    last = now;
    frame(now);
  });
}

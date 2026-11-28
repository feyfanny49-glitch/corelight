// main.js — the entry point: builds the view, world, body and overlay, wires the keyboard and mouse, and
// runs one fixed 60 Hz step behind an accumulator so physics is identical in play and in a staged frame.
// A ?shot=<name>&seed=<n> URL skips the title, stages that scene, freezes the simulation and publishes
// window.__shotFacts plus window.__shotReady for the screenshot harness.

import { Vector3 } from 'three';
import { CONFIG, SHRINE } from './config.js';
import { HOTBAR, SOCKET, blockSpark } from './blocks.js';
import { World } from './world.js';
import { Player } from './player.js';
import { View } from './render.js';
import { Hud } from './hud.js';
import { Sound } from './audio.js';
import { stageShot } from './scenes.js';
import { clock, clamp } from './math.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

class Game {
  constructor() {
    this.view = new View(document.getElementById('game'));
    this.view.resize(window.innerWidth || 1280, window.innerHeight || 800);
    this.hud = new Hud();
    this.audio = new Sound();
    this.seed = Number(params.get('seed') || 7) || 7;
    this.shotName = shotName;
    this.mode = 'title';
    this.frozen = false;
    this.paused = false;
    this.selected = 0;
    this.keys = new Set();
    this.yaw = 0;
    this.pitch = -0.08;
    this.accum = 0;
    this.last = performance.now();
    this.ready = false;
    this.mineCooldown = 0;
    this.dir = new Vector3();
    this.run = { lit: 0, carried: 0, mined: 0, placed: 0, gravity: -1, time: 0, deaths: 0 };
    this.world = new World(this.seed);
    this.player = new Player(this.world);
    this.bind();
    this.hud.setSelected(0);
    this.hud.update(this.run);

    if (this.shotName) {
      stageShot(this, this.shotName);
      this.frozen = true;
    } else {
      this.titleShot();
    }
    this.view.render();
    requestAnimationFrame((time) => this.frame(time));
  }

  // ---------------------------------------------------------------- title and runs

  titleShot() {
    this.view.sync(this.world);
    this.view.setCamera({ x: -6.6, y: 13.6, z: 13.4 }, { x: 0.4, y: 10.3, z: 0.2 }, 61);
    this.view.camera.rotation.y += 0.26;
    this.hud.showTitle(true);
    this.frozen = false;
  }

  startRun(seed) {
    this.seed = seed ?? 11 + Math.floor(Math.random() * 9000);
    this.world = new World(this.seed);
    this.player = new Player(this.world);
    this.player.spawn(0, SHRINE.y + 1, SHRINE.radius + 2.2);
    this.yaw = 0;
    this.pitch = -0.06;
    this.mode = 'play';
    this.paused = false;
    this.frozen = false;
    this.accum = 0;
    this.mineCooldown = 0;
    this.run = { lit: 0, carried: 0, mined: 0, placed: 0, gravity: -1, time: 0, deaths: this.run.deaths };
    this.hud.showTitle(false);
    this.hud.hideCard();
    this.hud.hideCaption();
    this.hud.setPaused(false);
    this.hud.hint('left click: mine · right click: place · F: flip gravity');
    this.view.clearParticles();
    this.view.sync(this.world);
    this.applyRun();
    this.hud.update(this.run);
    this.updateCamera();
    this.audio.unlock();
  }

  applyRun() {
    const world = this.world;
    this.run.lit = world.lit;
    this.run.carried = world.carried;
    this.run.mined = world.mined;
    this.run.placed = world.placed;
    this.run.gravity = world.gravity;
  }

  // ---------------------------------------------------------------- the flip and the ends

  flip() {
    const dropped = this.world.flip();
    this.applyRun();
    this.view.sync(this.world);
    this.hud.flash();
    this.audio.play(this.world.gravity > 0 ? 'flipUp' : 'flipDown');
    this.hud.toast(dropped > 0 ? `${dropped} BLOCKS LET GO` : 'GRAVITY FLIPPED');
    this.hud.update(this.run);
  }

  win() {
    if (this.mode !== 'play') return;
    this.mode = 'win';
    this.frozen = true;
    this.view.sync(this.world);
    this.hud.showCard({
      kind: 'win',
      eyebrow: 'BEACON LIT',
      title: 'SKY LIT',
      sub: `8/8 CORES · TIME ${clock(this.run.time)}`,
      foot: 'R to play again',
    });
    this.hud.toast('8/8 — THE SKY IS LIT');
    this.audio.play('win');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  die() {
    if (this.mode !== 'play') return;
    this.mode = 'lost';
    this.frozen = true;
    this.run.deaths += 1;
    this.hud.showCard({
      kind: 'loss',
      eyebrow: 'RUN OVER',
      title: 'YOU FELL OUT OF THE SKY',
      sub: `CORES ${this.run.lit}/8 · TIME ${clock(this.run.time)}`,
      foot: 'R to restart',
    });
    this.audio.play('lose');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // ---------------------------------------------------------------- interaction

  cast() {
    const camera = this.view.camera;
    const dir = camera.getWorldDirection(this.dir);
    const ox = camera.position.x;
    const oy = camera.position.y;
    const oz = camera.position.z;
    let prev = null;
    for (let t = 0; t <= CONFIG.reach; t += CONFIG.rayStep) {
      const x = Math.floor(ox + dir.x * t);
      const y = Math.floor(oy + dir.y * t);
      const z = Math.floor(oz + dir.z * t);
      if (this.world.solid(x, y, z)) return { x, y, z, type: this.world.at(x, y, z), prev };
      prev = { x, y, z };
    }
    return null;
  }

  /** The empty cell on the face we are looking at: one step back along the ray from the hit block. */
  castFace(hit) {
    const dir = this.dir;
    const cx = hit.x + 0.5;
    const cy = hit.y + 0.5;
    const cz = hit.z + 0.5;
    for (let back = 0.52; back <= 0.94; back += 0.14) {
      const x = Math.floor(cx - dir.x * back);
      const y = Math.floor(cy - dir.y * back);
      const z = Math.floor(cz - dir.z * back);
      if (x === hit.x && y === hit.y && z === hit.z) continue;
      if (!this.world.solid(x, y, z)) return { x, y, z };
    }
    return null;
  }

  overlapsBody(cell) {
    const hw = CONFIG.playerWidth / 2;
    const p = this.player;
    return cell.x + 1 > p.x - hw && cell.x < p.x + hw
      && cell.y + 1 > p.y && cell.y < p.y + CONFIG.playerHeight
      && cell.z + 1 > p.z - hw && cell.z < p.z + hw;
  }

  mineAt(target) {
    const result = this.world.mine(target.x, target.y, target.z);
    if (!result) return;
    if (result.refused) {
      this.hud.toast('THE BEACON HOLDS');
      this.audio.play('place');
      return;
    }
    this.applyRun();
    this.view.sync(this.world);
    this.view.burst(target.x, target.y, target.z, blockSpark(result.type), 14, 4.2);
    this.audio.play(result.core ? 'core' : 'break');
    if (result.core) this.hud.toast(`CORE LOOSE · carried ${this.world.carried}`);
    this.hud.update(this.run);
  }

  useAt(target) {
    if (target.type === SOCKET) {
      const lit = this.world.setSocket(target.x, target.y, target.z);
      if (lit < 0) {
        this.hud.toast(this.world.carried > 0 ? 'MINE A CORE FIRST' : 'NO CORE CARRIED');
        return;
      }
      this.applyRun();
      this.view.sync(this.world);
      this.hud.toast(`+1 CORE ${lit}/8`);
      this.hud.flash();
      this.audio.play('socket');
      this.hud.update(this.run);
      if (this.world.won) this.win();
      return;
    }
    const cell = this.castFace(target);
    if (!cell) return;
    if (this.overlapsBody(cell)) return;
    const type = HOTBAR[this.selected];
    if (!this.world.place(cell.x, cell.y, cell.z, type)) return;
    this.applyRun();
    this.view.sync(this.world);
    this.view.burst(cell.x, cell.y, cell.z, blockSpark(type), 6, 2.2);
    this.audio.play('place');
    this.hud.update(this.run);
  }

  useButton(button) {
    const hit = this.cast();
    if (!hit) return;
    if (button === 0) this.mineAt(hit);
    else this.useAt(hit);
  }

  bind() {
    const canvas = this.view.canvas;

    window.addEventListener('keydown', (event) => {
      if (event.code === 'Space') event.preventDefault();
      if (this.mode === 'shot') return;
      this.keys.add(event.code);
      if (event.code === 'KeyF' && this.mode === 'play' && !this.paused) this.flip();
      if (event.code === 'KeyR' && this.mode !== 'play') this.startRun();
      if (event.code === 'KeyM') {
        this.audio.unlock();
        const muted = this.audio.toggle();
        this.hud.hint(muted ? 'sound muted · M to bring it back' : 'left click: mine · right click: place · F: flip gravity');
      }
      if (event.code.startsWith('Digit')) {
        const index = Number(event.code.slice(5)) - 1;
        if (index >= 0 && index < HOTBAR.length) {
          this.selected = index;
          this.hud.setSelected(index);
        }
      }
    });

    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });

    window.addEventListener('blur', () => this.keys.clear());

    window.addEventListener('mousemove', (event) => {
      if (this.mode !== 'play' || !document.pointerLockElement) return;
      this.yaw -= event.movementX * 0.0023;
      this.pitch = clamp(this.pitch - event.movementY * 0.0023, -1.5, 1.5);
    });

    canvas.addEventListener('mousedown', (event) => {
      if (this.mode !== 'play' || this.paused) return;
      if (!document.pointerLockElement) {
        this.audio.unlock();
        canvas.requestPointerLock();
        return;
      }
      event.preventDefault();
      this.useButton(event.button);
    });

    canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    canvas.addEventListener('click', () => {
      if (this.mode === 'title') {
        this.startRun();
        canvas.requestPointerLock();
      } else if (this.mode === 'win' || this.mode === 'lost') {
        this.startRun();
        canvas.requestPointerLock();
      } else if (this.mode === 'play' && !document.pointerLockElement) {
        this.audio.unlock();
        canvas.requestPointerLock();
      }
    });

    window.addEventListener(
      'wheel',
      (event) => {
        if (this.mode !== 'play' || this.paused) return;
        const step = event.deltaY > 0 ? 1 : -1;
        this.selected = (this.selected + step + HOTBAR.length) % HOTBAR.length;
        this.hud.setSelected(this.selected);
      },
      { passive: true },
    );

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      if (!locked && this.mode === 'play') {
        this.paused = true;
        this.hud.setPaused(true);
      } else if (locked) {
        this.paused = false;
        this.hud.setPaused(false);
      }
    });

    window.addEventListener('resize', () => {
      this.view.resize(window.innerWidth || 1280, window.innerHeight || 800);
      if (this.shotName) this.view.render();
    });
  }

  // ---------------------------------------------------------------- simulation

  moveVector() {
    const forward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    if (forward === 0 && strafe === 0) return { x: 0, z: 0 };
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // three.js yaw 0 looks down -z; forward is (-sin, -cos), right is (cos, -sin).
    return {
      x: -sin * forward + cos * strafe,
      z: -cos * forward - sin * strafe,
    };
  }

  updateCamera() {
    const camera = this.view.camera;
    camera.position.set(this.player.x, this.player.eyeY, this.player.z);
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  step(dt) {
    const world = this.world;
    this.mineCooldown = Math.max(0, this.mineCooldown - dt);
    this.player.update(dt, this.moveVector(), this.keys.has('Space'), world.gravity);
    world.stepFalling(dt);
    this.updateCamera();
    if (this.player.fellOut(world.gravity)) {
      this.die();
      return;
    }
    if (world.won) this.win();
  }

  frame(time) {
    requestAnimationFrame((next) => this.frame(next));
    const raw = (time - this.last) / 1000;
    this.last = time;
    const dt = Math.min(Math.max(raw, 0), CONFIG.maxFrame);

    if (this.mode === 'play' && !this.paused) {
      this.run.time += dt;
      this.accum += dt;
      let guard = 0;
      while (this.accum >= CONFIG.fixedStep && guard < 5) {
        this.step(CONFIG.fixedStep);
        this.accum -= CONFIG.fixedStep;
        guard += 1;
      }
      this.applyRun();
      this.hud.update(this.run);
    }

    if (!this.frozen) {
      this.view.animate(dt);
      this.view.stepParticles(dt, this.world.gravity);
    }
    this.view.render();

    if (this.shotName && !this.ready) {
      this.ready = true;
      window.__shotFacts = { name: this.shotName, ...this.hud.facts() };
      window.__shotReady = true;
    }
  }
}

window.addEventListener('error', (event) => {
  console.error(`CORELIGHT failed: ${event.message}`);
});

new Game();

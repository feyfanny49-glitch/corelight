// input.js — the hands: WASD and jump, pointer-lock or drag look, mine and place, the hotbar and M for sound.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// Every listener lives here and only calls the game's named actions, so the frame loop stays about time.
// Pointer lock is requested on the first click, but a drag-look fallback keeps the game playable without it.

import { HOTBAR } from './blocks.js';
import { clamp } from './math.js';

/** Turn the held keys into the game's movement input. */
export function readKeys(game, keys) {
  game.input.forward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  game.input.strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  game.input.jump = keys.has('Space');
}

export function bindInput(game, canvas) {
  const keys = new Set();

  window.addEventListener('keydown', (event) => {
    if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'KeyF') game.flipGravity();
    if (event.code === 'KeyR') game.restart();
    if (event.code === 'KeyM') game.toggleSound();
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

  return { keys };
}

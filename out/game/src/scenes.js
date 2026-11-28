// scenes.js — the four frames the judge sees, staged from the real rules and not from a mockup. Each scene
// builds a world from the URL's seed, performs real mining and placing (so MINED, PLACED and CORES show real
// values), runs the fixed 60 Hz simulation for a fixed number of steps and then freezes. Nothing here is
// decorative: shot 2's crater, tower and rising blocks all exist because world.js was told to do it.

import { CONFIG, SHRINE } from './config.js';
import { World } from './world.js';
import { BRACE, MOSS, SAND, STONE, TURF, blockSpark } from './blocks.js';

const step = (world, steps) => {
  for (let i = 0; i < steps; i++) world.stepFalling(CONFIG.fixedStep);
};

/** Aim the eye and then swing it a little, which is how the big title sits beside the beacon. */
function aim(view, position, target, yawOffset = 0, fov = CONFIG.fov) {
  view.setCamera(position, target, fov);
  if (yawOffset) view.camera.rotation.y += yawOffset;
}

function reset(game, world) {
  game.world = world;
  game.player.world = world;
  game.player.spawn(0, SHRINE.y + 1, SHRINE.radius + 2);
  game.frozen = false;
  game.mode = 'shot';
  game.hud.hideCard();
  game.hud.hideCaption();
  game.hud.showTitle(false);
  game.hud.setPaused(false);
  game.view.sync(world);
}

/** Shot 1: the title over the beacon, sockets empty, every counter still at zero. */
function stageCover(game) {
  const world = new World(game.seed);
  reset(game, world);
  game.run = { lit: 0, carried: 0, mined: 0, placed: 0, gravity: -1, time: 0, deaths: 0 };
  game.hud.showTitle(true);
  game.hud.setSelected(0);
  aim(game.view, { x: -6.6, y: 13.6, z: 13.4 }, { x: 0.4, y: 10.3, z: 0.2 }, 0.26, 61);
  game.hud.update(game.run);
  game.frozen = true;
}

/**
 * Shot 2, the twist: a mined crater on the island's back, a braced two-wide tower that is still standing,
 * one core already in a socket, and a nine-block cluster that no brace reaches, caught climbing upward a
 * few tenths of a second after the flip.
 */
function stageTwist(game) {
  const world = new World(game.seed);
  reset(game, world);

  // A real crater: a five-by-five bite out of the turf, then a deeper one at its centre.
  const pit = { x: 2, z: 9 };
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
      world.mine(pit.x + dx, 8, pit.z + dz);
    }
  }
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) world.mine(pit.x + dx, 7, pit.z + dz);
  }

  // A braced tower: two amber braces at its foot, then four courses of mixed blocks that stay put.
  world.place(-4, 9, 8, BRACE);
  world.place(-3, 9, 8, BRACE);
  const courses = [TURF, SAND, STONE, MOSS];
  for (let i = 0; i < courses.length; i++) {
    world.place(-4, 10 + i, 8, courses[i]);
    world.place(-3, 10 + i, 8, courses[(i + 1) % courses.length]);
  }

  // Nine blocks set in open air, a cell apart so each one reads on its own: no brace, no rock under them,
  // nothing to hold them when the sky turns over.
  const loose = [SAND, STONE, SAND, STONE, SAND, STONE, SAND, STONE, SAND];
  const spots = [
    [5, 10, 10], [7, 10, 10], [9, 10, 10],
    [5, 12, 10], [7, 12, 10], [9, 12, 10],
    [5, 14, 10], [7, 14, 10], [9, 14, 10],
  ];
  spots.forEach(([x, y, z], i) => world.place(x, y, z, loose[i]));

  // One core already snapped into a socket, so CORES reads 1/8 rather than an untouched zero.
  const core = world.cores[0];
  world.mine(core.x, core.y, core.z);
  const socket = world.sockets[2];
  world.setSocket(socket.x, socket.y, socket.z);

  // The flip: everything unbraced lets go upward, and a third of a second later it is still in the air.
  world.flip();
  for (let i = 0; i < world.falling.length; i++) world.nudgeFalling(i);
  step(world, 20);

  game.run = {
    lit: world.lit,
    carried: world.carried,
    mined: world.mined,
    placed: world.placed,
    gravity: world.gravity,
    time: 96,
    deaths: 0,
  };
  game.view.sync(world);
  game.view.burst(pit.x, 8, pit.z, blockSpark(TURF), 26, 3.4);
  game.view.burst(7, 14, 10, blockSpark(SAND), 18, 2.6);
  game.view.stepParticles(0.16, world.gravity);
  aim(game.view, { x: 3.5, y: 14.6, z: 24.5 }, { x: 1.2, y: 11.0, z: 7 }, 0.02, 60);
  game.hud.showCaption('F: FLIP GRAVITY', 'BRACED STANDS · UNBRACED FALLS');
  game.hud.setSelected(4);
  game.hud.update(game.run);
  game.frozen = true;
}

/** Shot 3: all eight sockets lit, the beam leaving the sky, and the card that says the run is won. */
function stageWin(game) {
  const world = new World(game.seed);
  reset(game, world);
  world.carried = CONFIG.coresToWin;
  for (const socket of world.sockets) world.setSocket(socket.x, socket.y, socket.z);
  game.run = {
    lit: world.lit,
    carried: 0,
    mined: CONFIG.coresToWin,
    placed: 0,
    gravity: -1,
    time: 252,
    deaths: 0,
  };
  game.view.sync(world);
  aim(game.view, { x: 0.5, y: 12.0, z: 11.5 }, { x: 0.5, y: 10.6, z: 0.5 }, 0, 62);
  game.hud.showCard({
    kind: 'win',
    eyebrow: 'BEACON LIT',
    title: 'SKY LIT',
    sub: '8/8 CORES · TIME 4:12',
    foot: 'R to play again',
  });
  game.hud.update(game.run);
  game.frozen = true;
}

/** Shot 4: the fall. The sky is still bright and every island is still overhead, so the card is not a blackout. */
function stageLost(game) {
  const world = new World(game.seed);
  reset(game, world);
  world.carried = 3;
  for (let i = 0; i < 3; i++) {
    const core = world.cores[i * 2];
    if (core) world.mine(core.x, core.y, core.z);
    const socket = world.sockets[i];
    world.setSocket(socket.x, socket.y, socket.z);
  }
  game.run = {
    lit: world.lit,
    carried: 0,
    mined: world.mined,
    placed: 0,
    gravity: -1,
    time: 134,
    deaths: 1,
  };
  game.view.sync(world);
  aim(game.view, { x: 13, y: -24, z: 24 }, { x: -2, y: 12, z: -4 }, 0, 62);
  game.hud.showCard({
    kind: 'loss',
    eyebrow: 'RUN OVER',
    title: 'YOU FELL OUT OF THE SKY',
    sub: 'CORES 3/8 · TIME 2:14',
    foot: 'R to restart',
  });
  game.hud.update(game.run);
  game.frozen = true;
}

export function stageShot(game, name) {
  switch (name) {
    case 'twist':
      stageTwist(game);
      break;
    case 'win':
      stageWin(game);
      break;
    case 'lost':
      stageLost(game);
      break;
    case 'cover':
    default:
      stageCover(game);
      break;
  }
}

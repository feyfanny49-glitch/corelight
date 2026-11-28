// scenes.js — the four staged frames behind ?shot=cover|twist|win|lost, each built from the real world and sim.
// CORELIGHT's sheet has to argue for itself at a third size: a title with an unlit beacon and eight empty
// sockets, a flip with a braced tower still standing and loose blocks climbing, the lit beacon and the fall.
// Nothing is painted: each scene places real blocks, runs the fixed step and freezes the frame.
// The scenes are deterministic for a given seed because the generator, the fan-out and the particles are seeded.

import { BRACE, DIRT, SAND, STONE } from './blocks.js';

const TWIST_CAPTION = 'F: FLIP GRAVITY — BRACED STANDS, UNBRACED FALLS';

/** The title: the unlit beacon, eight empty sockets and the game's name over the islands. */
function cover(game) {
  game.toTitle();
  game.world.gravity = -1;
  game.time = 0;
  game.deaths = 0;
  game.carried = 0;
  game.hud.setTitle(true);
  game.hud.hideCard();
  game.hud.setCaption('');
  game.hud.setGravity(-1);
  game.view.setSky('dusk');
  game.stageCam = { pos: { x: 11, y: 8.2, z: 14 }, look: { x: -8, y: 1.4, z: 0 }, fov: 52 };
  game.hud.update(game);
}

/**
 * The flip: a player's slate tower under a copper brace cap, a mined crater in the island's rim with its
 * shards still in the air, and twelve unsupported blocks climbing away while the tower stays put.
 */
function twist(game) {
  game.startRun();
  const w = game.world;

  // A two-wide slate tower under four copper braces: a braced build that a flip cannot take.
  const built = [
    [-6, 1, 7, STONE], [-6, 2, 7, STONE], [-6, 3, 7, STONE],
    [-7, 1, 7, STONE], [-7, 2, 7, STONE], [-7, 3, 7, STONE],
    [-6, 4, 7, STONE], [-7, 4, 7, STONE],
    [-6, 5, 7, BRACE], [-7, 5, 7, BRACE],
  ];
  for (const [x, y, z, type] of built) w.set(x, y, z, type, false);

  // Nothing under any of these: the arm and the loose wall are what a flip tears away.
  const loose = [
    [-8, 6, 7, SAND], [-9, 6, 7, SAND], [-10, 6, 7, SAND],
    [-2, 5, 8, STONE], [-1, 5, 8, STONE], [0, 5, 8, STONE],
    [-2, 6, 9, SAND], [-1, 6, 9, SAND], [0, 6, 9, SAND],
    [2, 5, 10, DIRT], [3, 6, 9, STONE], [-4, 6, 10, DIRT],
  ];
  for (const [x, y, z, type] of loose) w.set(x, y, z, type, false);

  // The crater: a bite out of the rim, two layers deep, right beside the tower where a core was mined.
  const dug = [
    [-3, 0, 9], [-2, 0, 9], [-1, 0, 9], [0, 0, 9],
    [-3, 0, 10], [-2, 0, 10], [-1, 0, 10], [0, 0, 10],
    [-2, 0, 11], [-1, 0, 11], [0, 0, 11],
    [-3, -1, 9], [-2, -1, 9], [-1, -1, 9], [0, -1, 9],
    [-3, -1, 10], [-2, -1, 10], [-1, -1, 10], [0, -1, 10],
    [-2, -2, 9], [-1, -2, 9], [-2, -2, 10], [-1, -2, 10],
  ];
  for (const [x, y, z] of dug) w.mine(x, y, z);

  // One core is already in the beacon, so the count reads 1/8 rather than a title-screen 0/8.
  w.fillSocket(0);

  w.flip();
  game.simulate(0.3);

  // Fan the detached blocks along their climb so the frozen frame reads as motion, not as decoration.
  w.falling.forEach((f, i) => {
    f.off = 0.25 + (i % 6) * 0.24;
    f.vel = 6.5 + (i % 4) * 1.8;
  });

  // Fresh shards at the crater lip, nudged along so they hang in the frame.
  game.view.parts = [];
  game.view.burst(-1, 0, 9, STONE, 22, 1.8);
  game.view.burst(-2, -1, 9, DIRT, 12, 1.6);
  game.view.stepParticles(0.16, w.gravity);

  game.time = 41;
  game.hud.setCaption(TWIST_CAPTION);
  game.hud.hideCard();
  game.hud.setGravity(w.gravity);
  game.view.setSky('dusk');
  game.stageCam = { pos: { x: -12, y: 3.6, z: 21 }, look: { x: -6, y: 3.8, z: 8 }, fov: 60 };
  game.hud.update(game);
}

/** The payoff: every socket amber, the obelisk lit and the beam leaving the sky. */
function win(game) {
  game.startRun();
  const w = game.world;
  for (let i = 0; i < w.sockets.length; i += 1) w.fillSocket(i);
  game.time = 252;
  game.mode = 'won';
  game.carried = 0;
  game.stageCam = { pos: { x: 16, y: 8.5, z: 21 }, look: { x: 7, y: 5.5, z: 0 }, fov: 56 };
  game.hud.showCard('win', 'SKY LIT', '8/8 CORES · TIME 4:12', 'R to play again');
  game.hud.setCaption('');
  game.hud.setGravity(w.gravity);
  game.view.setSky('dusk');
  document.body.classList.remove('playing');
  game.hud.update(game);
}

/** The fall: the islands still up there, the void all around, and the run's count on the card. */
function lost(game) {
  game.startRun();
  const w = game.world;
  for (let i = 0; i < 3; i += 1) w.fillSocket(i);
  w.gravity = -1;
  game.time = 134;
  game.deaths = 1;
  game.carried = 2;
  game.mode = 'lost';
  game.stageCam = { pos: { x: 3, y: -25, z: 27 }, look: { x: 5, y: 8, z: 0 }, fov: 66 };
  game.hud.showCard('lost', 'YOU FELL OUT OF THE SKY', 'CORES 3/8 · TIME 2:14', 'R to restart');
  game.hud.setCaption('');
  game.view.setSky('void');
  document.body.classList.remove('playing');
  game.hud.update(game);
}

/**
 * Stage one named scene: unknown names fall back to the cover. The caller freezes and keeps rendering
 * this single frame, and no scene opens the audio device or asks for the network.
 */
export function stageShot(name, game) {
  if (name === 'twist') twist(game);
  else if (name === 'win') win(game);
  else if (name === 'lost') lost(game);
  else cover(game);
  game.anim = 3.4;
  game.hud.update(game);
  game.view.sync();
  game.view.render(game);
}

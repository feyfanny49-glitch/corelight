// scenes.js — the four staged frames behind ?shot=cover|twist|win|lost, each built from the real world and sim.
// CORELIGHT's sheet has to argue for itself at a third size: a title with an unlit beacon and eight empty
// sockets, a mined pit and a braced slate stair standing side by side, the lit beacon and the fall.
// Nothing is painted: each scene places real blocks, mines a real pit, runs the fixed step and freezes.
// The scenes are deterministic for a given seed because the generator, the fan-out and the particles are seeded.
// v4 pass: the twist frame stages a stepped crater with a slate stair beside it and fills the HUD's MINED and
// PLACED counters from the cells the scene itself broke and set, so the sheet shows mining and building.

import { BRACE, DIRT, SAND, SOCKET, STONE } from './blocks.js';

const TWIST_CAPTION = 'MINED THE PIT · PLACED THIS SLATE STAIR — BRACED STANDS, UNBRACED FALLS';

/** The title: the unlit beacon, eight empty sockets and the game's name over the islands. */
function cover(game) {
  game.toTitle();
  game.world.gravity = -1;
  game.time = 0;
  game.deaths = 0;
  game.carried = 0;
  game.mined = 0;
  game.placed = 0;
  game.hud.setTitle(true);
  game.hud.hideCard();
  game.hud.setCaption('');
  game.hud.setGravity(-1);
  game.view.setSky('dusk');
  game.stageCam = { pos: { x: 11, y: 8.2, z: 14 }, look: { x: -8, y: 1.4, z: 0 }, fov: 52 };
  game.hud.update(game);
}

/**
 * The flip at work: a two-layer pit really mined out of the island's rim with one empty core socket on its
 * near rim, a slate stair the player built climbing beside it under a copper brace cap, and loose blocks
 * already climbing away because nothing braces them. Both hands are visible: a pit that was mined, a stair
 * that was placed, and the gravity that decides which of them survives.
 */
function twist(game) {
  game.startRun();
  const w = game.world;
  game.mined = 0;
  game.placed = 0;

  // 1. The pit is cut into the island's rim, opening toward the camera, so the frame looks straight into it:
  // two stepped layers bitten out of the moss and loam, every cell really mined, so MINED is the hole itself.
  const dug = [];
  for (let z = 9; z <= 10; z += 1) for (let x = -4; x <= 2; x += 1) dug.push([x, 0, z]);
  for (let x = -2; x <= 2; x += 1) dug.push([x, 0, 11]);
  for (let x = -4; x <= 2; x += 1) dug.push([x, -1, 9]);
  for (let x = -2; x <= 2; x += 1) dug.push([x, -1, 10]);
  for (const [x, y, z] of dug) if (w.mine(x, y, z)) game.mined += 1;

  // 2. The core socket left open on the pit's far rim: the core that hung from it is why the pit is here.
  w.set(-1, 1, 8, SOCKET, false);
  game.placed += 1;

  // 3. What the player built on the rim beside the pit: three slate tiers under a copper brace cap. Slate is
  // nothing like the moss and loam around it, and the cap is the only anchor the stack has, so the flip holds.
  const built = [];
  for (let x = 4; x <= 5; x += 1) for (let z = 9; z <= 10; z += 1) {
    built.push([x, 1, z, STONE], [x, 2, z, STONE], [x, 3, z, STONE], [x, 4, z, BRACE]);
  }
  for (const [x, y, z, type] of built) {
    w.set(x, y, z, type, false);
    game.placed += 1;
  }

  // 4. Loose blocks still hovering: none of them rests on a braced cell, so the flip lets go of all of them.
  const loose = [
    [-3, 4, 6, DIRT], [-1, 4, 7, SAND], [1, 3, 7, STONE], [3, 4, 6, SAND],
    [-5, 3, 5, STONE], [6, 4, 8, DIRT], [0, 4, 8, SAND], [4, 5, 5, STONE],
    [-2, 3, 4, SAND], [2, 4, 9, DIRT],
  ];
  for (const [x, y, z, type] of loose) w.set(x, y, z, type, false);

  // One core is already in the beacon, so the count reads 1/8 rather than a title-screen 0/8.
  w.fillSocket(0);
  game.placed += 1;

  // The flip is what stages the twist: the pull goes up, and every unbraced cell comes away with it.
  w.flip();

  // Fan the detached blocks along their climb so the frozen frame reads as motion, not as decoration.
  w.falling.forEach((f, i) => {
    f.off = 0.15 + (i % 4) * 0.18;
    f.vel = 5.5 + (i % 4) * 1.6;
  });

  // Fresh shards over the pit floor, already drifting out with the new pull.
  game.view.parts = [];
  game.view.burst(-1, -1, 10, STONE, 22, 1.8);
  game.view.burst(-2, -1, 9, DIRT, 12, 1.6);
  game.view.stepParticles(0.12, w.gravity);

  game.time = 168;
  game.hud.setCaption(TWIST_CAPTION);
  game.hud.hideCard();
  game.hud.setGravity(w.gravity);
  game.view.setSky('dusk');
  game.stageCam = { pos: { x: -8, y: 4.2, z: 17 }, look: { x: -2, y: 0.2, z: 10 }, fov: 62 };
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
  // Eight cores were dug out of the islands' undersides and all eight were set in the ring.
  game.mined = 12;
  game.placed = 8;
  game.stageCam = { pos: { x: 16, y: 8.5, z: 21 }, look: { x: 7, y: 5.5, z: 0 }, fov: 56 };
  game.hud.showCard('win', 'SKY LIT', '8/8 CORES MINED · TIME 4:12', 'R to play again');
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
  game.mined = 11;
  game.placed = 5;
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

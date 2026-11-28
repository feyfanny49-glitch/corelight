// shots.js — the four staged scenes behind ?shot=cover|twist|goal|lost, each frozen for a screenshot.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// Each scene shows one part of that pitch: the title, a build surviving the flip, the socket hunt and the fall.
// The real world and simulation are used, so the frames are honest renders rather than mock-ups.

import { BRACE, DIRT, GRASS, SAND, STONE } from './blocks.js';

const TWIST_CAPTION = 'THE TWIST: flip gravity (F) — unbraced blocks fall the other way';
const GOAL_CAPTION = "GOAL: mine the 8 sky-cores, set them in the beacon's 8 sockets";

/** The title: the lit beacon, the island vista and the game's name, with the HUD and the goal showing. */
function cover(game) {
  game.toTitle();
  game.world.gravity = -1;
  for (let i = 0; i < 8; i += 1) game.world.beacon.setCoreInSocket(i);
  game.hud.setTitle(true);
  game.hud.setHudVisible(true);
  game.hud.hideCard();
  game.hud.setCaption('');
  game.view.setSky('day');
  game.camera = { pos: { x: 30, y: -9, z: 36 }, look: { x: -22, y: 5, z: -2 }, fov: 60 };
}

/**
 * A player-made tower on the main island's rim with an arm and loose blocks hanging over the void.
 * Every tower block rests on the one below, so the flip leaves it standing; the arm and the loose
 * blocks have nothing beneath them, so they tear away and climb toward the new pull.
 */
function twist(game) {
  game.start();
  game.time = 41;
  const build = [
    [-5, 1, 8, STONE], [-5, 2, 8, STONE], [-5, 3, 8, BRACE], [-5, 4, 8, BRACE],
    [-6, 4, 8, SAND], [-7, 4, 8, SAND], [-8, 4, 8, SAND],
    [-4, 5, 6, DIRT], [-7, 2, 10, GRASS], [-3, 6, 9, STONE],
  ];
  for (const [x, y, z, type] of build) game.world.set(x, y, z, type);
  game.flipGravity();
  game.simulate(0.35);
  // Fan the loose blocks out along their climb so the frozen frame reads as motion.
  game.world.falling.forEach((f, i) => {
    f.off = 0.55 + (i % 5) * 0.42;
    f.vy = 6 + (i % 3);
  });
  game.hud.setGravity(1);
  game.hud.setCaption(TWIST_CAPTION);
  game.hud.hideCard();
  game.view.setSky('day');
  game.camera = { pos: { x: 21, y: 6, z: 26 }, look: { x: 1, y: 4, z: 3 }, fov: 64 };
}

/** The goal: the beacon with five sockets filled, a carried core in hand, and the remaining count on the HUD. */
function goal(game) {
  game.start();
  game.world.gravity = -1;
  for (let i = 0; i < 5; i += 1) game.world.beacon.setCoreInSocket(i);
  game.crystals = 1;
  game.selected = 0;
  game.time = 34;
  game.player.pos = { x: 8, y: 1.01, z: 8 };
  game.player.vel = { x: 0, y: 0, z: 0 };
  game.player.yaw = Math.PI * 0.25;
  game.player.pitch = 0.1;
  game.player.grounded = true;
  game.hud.setCores(5);
  game.hud.setCrystals(1);
  game.hud.selectSlot(0);
  game.hud.setCaption(GOAL_CAPTION);
  game.hud.hideCard();
  game.view.setSky('day');
  game.camera = null;
}

/** The fall: the islands still lit from below, the card over them, and the run's cores and time. */
function lost(game) {
  game.start();
  for (let i = 0; i < 3; i += 1) game.world.beacon.setCoreInSocket(i);
  game.world.gravity = -1;
  game.crystals = 2;
  game.time = 134;
  game.deaths = 1;
  game.mode = 'lost';
  game.player.vel = { x: 0, y: 0, z: 0 };
  game.hud.setCores(3);
  game.hud.setTime(134);
  game.hud.setDeaths(1);
  game.hud.setGravity(-1);
  game.hud.setCaption('');
  game.hud.showCard('lost', 'YOU FELL OUT OF THE SKY', 'CORES 3/8 · TIME 2:14', 'R to restart');
  game.view.setSky('void');
  game.camera = { pos: { x: 2, y: -30, z: 27 }, look: { x: 0, y: -4, z: 0 }, fov: 64 };
}

/**
 * Stage one named scene on the game. Unknown names fall back to the cover, and the caller freezes
 * whatever is on screen afterwards.
 */
export function stageShot(name, game) {
  if (name === 'twist') twist(game);
  else if (name === 'goal') goal(game);
  else if (name === 'lost') lost(game);
  else cover(game);
  game.animTime = 3.2;
  game.view.syncBlocks();
  game.view.render(game);
}

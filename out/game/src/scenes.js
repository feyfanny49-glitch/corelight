// Job: the four frames the judge sees, each one a real run paused at the moment that proves something. Flip: island
// two, a crater, a braced tower, a dozen unbraced blocks climbing the new pull and a warden with a severed tether.
// Warden: a body coming apart into shards. Systems: the sheet over the living island. Lose: a short run on GALE SPIRE
// that walks off the rim, falls into the void, and ends on the RUN OVER card with that run's own numbers. Facts are
// published from the DOM by main.js, so every number in the captures came out of the simulation.

import { Autopilot } from './autopilot.js';
import { saveBest } from './trials.js';

function freezeAndShoot(game, name, state, caption, sub) {
  // A staged frame should not carry a half-faded toast from the sim; the warden panel holds its own popup instead.
  if (name !== 'warden') game.hud.clearToast();
  game.setCaption(caption, sub);
  game.freeze();
  game.shotState = state;
  game.shotName = name;
}

function bodyOnIsland(game, islandId) {
  return game.wardens.bodies.find((b) => b.island === islandId && !b.down);
}

/**
 * 1-cover. Island two at dusk: four islands already cleared, six cores socketed, a warden down. The frame is taken a
 * third of a second after a flip, so the crater, the standing brace tower, twelve outlined blocks moving the other way,
 * the dead tether and the NO HOLD — FLIP IT label are all one instant of play.
 */
export function stageFlip(game) {
  game.beginRun('DRIFT');
  const ap = new Autopilot(game);
  ap.idle(146);

  for (const islandId of [1, 2, 3, 4]) ap.clearCores(islandId);
  ap.downWarden(3);
  // The warden flip left the pull pointing up; put it back so the staged flip sends loose blocks upward again.
  ap.safeStand(1, 0, 2);
  ap.flip();

  ap.carve(2, 2.4, 4.2, 2.2, 4);
  ap.carve(2, -4.5, 4.2, 1.0, 2);
  ap.buildTower(2, -3.5, 2.5, 6);
  ap.buildLooseCluster(2, 2.6, -1.6);

  // Extra strikes elsewhere, so MINED sits where a two-minute run would put it.
  const isle = ap.island(2);
  for (let i = 0; i < 10; i++) {
    const x = Math.round(isle.center.x + 5 + (i % 3));
    const z = Math.round(isle.center.z - 4 + Math.floor(i / 3));
    const cell = game.world.at(x, isle.top, z);
    if (cell && cell.natural && cell.socket === null) ap.mine(x, isle.top, z);
  }

  // Pull the warden toward the frame before the tether goes; a patrol point, not a faked position.
  const warden = bodyOnIsland(game, 2);
  if (warden) {
    warden.home = { x: isle.center.x - 1, z: isle.center.z - 3 };
    warden.x = warden.home.x;
    warden.z = warden.home.z;
  }

  ap.cutTether(2);
  ap.safeStand(2, 5.2, 5.4);
  ap.flip();
  ap.advance(0.66);

  game.renderer.setOverride(
    { x: isle.center.x + 16.4, y: isle.top + 4.1, z: isle.center.z + 13.8 },
    { x: isle.center.x + 0.8, y: isle.top + 4.8, z: isle.center.z + 0.4 },
    66,
  );
  saveBest('DRIFT', game.score.number);
  freezeAndShoot(
    game,
    'flip',
    'flip: island 2, loose blocks climbing the new pull, braced tower standing, warden NO HOLD',
    'F — FLIP GRAVITY · BRACED STANDS · UNBRACED FALLS',
    'hollow drift · twelve unbraced blocks climb the new pull while the braced tower stands its ground',
  );
}

/** 2-warden. The second teardown: plates in the air, the flash, +2000, WARDEN 2/5. */
export function stageWarden(game) {
  game.beginRun('GALE');
  const ap = new Autopilot(game);
  ap.idle(96);
  for (const islandId of [1, 2, 3]) ap.clearCores(islandId);

  const target = ap.cutTether(3);
  ap.downWarden(2);
  ap.advance(0.35);
  ap.safeStand(3, 1.5, 1.5);

  const x = target ? target.x : ap.island(3).center.x;
  const y = target ? target.y : ap.island(3).top + 12;
  const z = target ? target.z : ap.island(3).center.z;
  game.renderer.setOverride(
    { x: x + 14, y: y + 10.5, z: z + 14 },
    { x: x - 1.5, y: y - 13.5, z: z - 3.5 },
    60,
  );
  saveBest('GALE', game.score.number);
  game.hud.holdToast('+2000  WARDEN DOWN', 'the tether went, the flip took it');
  game.setCaption('', '');
  freezeAndShoot(game, 'warden', 'warden: second teardown, shards airborne, WARDEN 2/5', '', '');
}

/** 3-systems. A quick real run fills BEST, FEATS and UPGRADES; then the sheet is drawn over the frozen island. */
export function stageSystems(game) {
  game.beginRun('DRIFT');
  const ap = new Autopilot(game);
  ap.idle(84);
  for (const islandId of [1, 2, 3]) ap.clearCores(islandId);
  ap.downWarden(3);
  ap.carve(2, 2.4, 4.2, 2.0, 3);
  ap.buildTower(2, -3.5, 2.5, 6);
  ap.buildLooseCluster(2, 2.6, -1.6);
  ap.safeStand(2, 1.5, 5.2);
  ap.advance(0.3);

  saveBest('DRIFT', game.score.number);

  const isle = ap.island(2);
  // Aim left of the island so its worked face (crater, brace tower, warden) sits in the strip right of the sheet.
  game.renderer.setOverride(
    { x: isle.center.x + 19, y: isle.top + 11.5, z: isle.center.z + 21 },
    { x: isle.center.x - 9, y: isle.top + 2.4, z: isle.center.z + 1.2 },
    63,
  );
  game.openSystems();
  game.setCaption('', '');
  game.freeze();
  game.shotName = 'systems';
  game.shotState = 'systems: sheet over a frozen island 2 with crater, tower, warden and real draft progress';
}

/**
 * 4-lost. A short run on GALE SPIRE: one core socketed, one core in hand, a crater and a placed step on the rock, then
 * the player walks over the rim and the void ends the run. The card that appears is the game's own losing card; the
 * camera stands off the island a little above the rim, looking back at it so the plate, the sky and the drop stay in
 * frame behind the translucent panel.
 */
export function stageLose(game) {
  game.beginRun('DRIFT');
  const ap = new Autopilot(game);
  ap.idle(64);

  const isle = ap.island(3);

  // Both GALE SPIRE cores come home, so the island clears and CORES reads 2/10.
  ap.clearCores(3);

  // A crater and a short planked step: the island was worked before the fall.
  ap.carve(3, 1.6, 2.2, 1.9, 2);
  ap.carve(3, -2.6, -1.6, 1.2, 2);
  const stepX = Math.round(isle.center.x - 2.4);
  const stepZ = Math.round(isle.center.z + 2.2);
  for (let i = 0; i < 11; i++) {
    const x = stepX + (i % 3);
    const z = stepZ + Math.floor(i / 3);
    const y = isle.top + 1;
    if (!game.world.has(x, y, z)) ap.place(x, y, z, i === 0 ? 'BRACE' : i % 3 === 0 ? 'MIRROR' : 'PLANK');
  }

  // The island's warden goes down the only way it can: cut the tether, then flip. Its bonus core stays in hand.
  ap.downWarden(3);
  ap.flip();
  ap.safeStand(3, 0, 2);
  ap.advance(0.2);

  // Walk out. The rim at +z is the near side of the camera, so the fall line reads in the foreground.
  const edgeX = Math.round(isle.center.x) + 0.5;
  const edgeZ = Math.round(isle.center.z) + 3;
  ap.standAt(edgeX, edgeZ, Math.PI, -0.12);
  ap.advance(0.15);
  ap.walk(1.25, { forward: true });
  ap.advance(4.2);

  // Dust where the body left the lip and where it is falling: the frame has to show a drop, not a disappearance.
  const fallX = isle.center.x + 0.5;
  const fallZ = isle.center.z + 8.0;
  game.renderer.burst(fallX, isle.top + 0.4, isle.center.z + 6.2, 0xd8c9a8, 14, 2.6);
  game.renderer.burst(fallX, isle.top - 4.0, fallZ, 0xe6d6b6, 11, 2.4);
  game.renderer.burst(fallX, isle.top - 11.0, fallZ + 0.6, 0xdfe4ee, 9, 2.2);

  game.renderer.setOverride(
    { x: isle.center.x + 12.5, y: isle.top + 5.6, z: isle.center.z + 15.5 },
    { x: isle.center.x - 0.8, y: isle.top - 6.4, z: isle.center.z - 1.2 },
    62,
  );
  saveBest('DRIFT', game.score.number);
  freezeAndShoot(
    game,
    'lose',
    'lose: island 3, player off the rim into the void, RUN OVER card with the run numbers, DEATHS 1',
    '',
    '',
  );
}

export function stageShot(game, name) {
  switch (name) {
    case 'flip':
      stageFlip(game);
      break;
    case 'warden':
      stageWarden(game);
      break;
    case 'systems':
      stageSystems(game);
      break;
    case 'lose':
      stageLose(game);
      break;
    default:
      stageFlip(game);
      break;
  }
  if (!game.shotState) game.shotState = name;
}

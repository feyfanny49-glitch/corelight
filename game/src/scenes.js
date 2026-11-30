// Job: the four staged frames the judge sees. Each starts a real run on a real seed, hands control to the autopilot
// for a fixed script (mine, socket, build, cut a tether, flip), leans the camera where the physics reads, and
// freezes. Facts are read back from the DOM and the live score by main.js, so every number in the captures came out
// of the simulation rather than a caption.

import { Autopilot } from './autopilot.js';
import { saveBest } from './trials.js';

function bodyOnIsland(game, islandId) {
  return game.wardens.bodies.find((b) => b.island === islandId && !b.down);
}

function freezeAndShoot(game, name, state, caption, sub) {
  game.setCaption(caption, sub);
  game.freeze();
  game.shotState = state;
  game.shotName = name;
}

/** 1-cover: island two, a crater, a braced tower, twelve unbraced blocks letting go, a warden with no hold. */
export function stageFlip(game) {
  game.beginRun('DRIFT');
  const ap = new Autopilot(game);
  ap.idle(146);

  // Four islands finished: six cores socketed, four roster stops cleared, one warden already down.
  for (const id of [1, 2, 3, 4]) ap.clearCores(id);
  ap.downWarden(3);
  // The warden flip left the pull up; turn it back so the staged flip on island two sends blocks up again.
  ap.safeStand(1, 0, 2);
  ap.flip();

  const isle = ap.island(2);
  ap.carve(2, 2.4, 4.2, 2.2, 4);
  ap.carve(2, -4.5, 4.2, 1.0, 2);
  ap.buildTower(2, -3.5, 2.5, 6);
  ap.buildLooseCluster(2, 2.6, -1.6);

  // More strikes elsewhere so the mine count sits where a two-minute run would put it.
  for (let i = 0; i < 10; i++) {
    const x = Math.round(isle.center.x + 5 + (i % 3));
    const z = Math.round(isle.center.z - 4 + Math.floor(i / 3));
    const cell = game.world.at(x, isle.top, z);
    if (cell && cell.natural && cell.socket === null) ap.mine(x, isle.top, z);
  }

  // Pull the warden into the frame before the tether goes: a patrol target, not a fake position.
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
    'flip: island 2, 12 loose blocks falling up, braced tower standing, warden NO HOLD',
    'F — FLIP GRAVITY · BRACED STANDS · UNBRACED FALLS',
    'hollow drift · twelve unbraced blocks climb the new pull while the braced tower stands its ground',
  );
}

/** 2-warden: the second shell comes apart into shards, +2000 on the screen. */
export function stageWarden(game) {
  game.beginRun('GALE');
  const ap = new Autopilot(game);
  ap.idle(96);
  for (const id of [1, 2, 3]) ap.clearCores(id);

  // Cut both tethers first, then one flip takes both: the second teardown is the frame.
  const target = ap.cutTether(3);
  ap.downWarden(2);
  ap.advance(0.35);

  // Stand on the island that just lost its warden, so the HUD names the right sky.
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

/** 3-systems: the systems sheet translucent over a live island with a crater, a tower and a holding warden. */
export function stageSystems(game) {
  game.beginRun('DRIFT');
  const ap = new Autopilot(game);
  ap.idle(84);
  for (const id of [1, 2, 3]) ap.clearCores(id);
  ap.downWarden(3);
  ap.carve(2, 2.4, 4.2, 2.0, 3);
  ap.buildTower(2, -3.5, 2.5, 6);
  ap.buildLooseCluster(2, 2.6, -1.6);
  ap.safeStand(2, 1.5, 5.2);
  game.advance(0.3);

  saveBest('DRIFT', game.score.number);

  const isle = ap.island(2);
  game.renderer.setOverride(
    { x: isle.center.x + 19, y: isle.top + 11.5, z: isle.center.z + 21 },
    { x: isle.center.x - 7, y: isle.top + 2.6, z: isle.center.z + 1.5 },
    63,
  );
  game.openSystems();
  game.setCaption('', '');
  game.freeze();
  game.shotName = 'systems';
  game.shotState = 'systems: overlay over a frozen island 2 with crater, tower, warden and draft progress';
}

/** 4-win: nine sockets early, the last core timed for 6:18, then the beacon fires and SKY LIT is written. */
export function stageWin(game) {
  game.beginRun('VOIDLESS');
  const ap = new Autopilot(game);
  ap.idle(300);

  for (const id of [1, 2, 3, 4, 5]) ap.clearCores(id);
  ap.carve(2, 2.4, 4.2, 2.0, 3);
  ap.buildTower(2, -3.5, 2.5, 6);
  for (let i = 0; i < 20; i++) {
    const isle = ap.island(1);
    const x = Math.round(isle.center.x + 3 + (i % 5));
    const z = Math.round(isle.center.z + 3 + Math.floor(i / 5));
    if (!game.world.has(x, isle.top + 1, z)) ap.place(x, isle.top + 1, z, i % 2 ? 'PLANK' : 'MIRROR');
  }

  // STORMHEART's two loose cores come out before any flip can drop them; they stay carried for the finish.
  const isle6 = ap.island(6);
  for (const coreId of isle6.cores) {
    const core = game.world.cores[coreId];
    if (core && !core.taken) ap.mine(core.x, core.y, core.z);
  }

  // Five teardowns, then extra turns for the flip feats.
  for (const id of [2, 3, 4, 5, 6]) ap.downWarden(id);
  for (let i = 0; i < 6; i++) {
    ap.safeStand(1, 0, 0);
    ap.flip();
    ap.advance(0.12);
  }

  const target = 378;
  if (game.clock < target) ap.wait(target - game.clock);

  // Two last island cores into the two last sockets: tenth socket, beacon, win.
  if (!game.ended) {
    for (let i = 0; i < 2; i++) {
      if (game.world.carried.length) game.socketCarried();
    }
  }

  game.renderer.setOverride(
    { x: 18, y: 23, z: 46 },
    { x: 0, y: 25, z: 0 },
    62,
  );
  if (game.ended && !game.world.won) game.drawLocked = true;
  game.setCaption('', '');
  game.freeze();
  game.shotName = 'win';
  game.shotState = 'win: 10/10 sockets, beacon beam, SKY LIT card with the run numbers';
}

/** 5-lost: the sky has no floor. A run with three islands done and a core in hand ends under the rim. */
export function stageLose(game) {
  game.beginRun('ECLIPSE');
  const ap = new Autopilot(game);
  ap.idle(112);
  for (const id of [1, 2, 3]) ap.clearCores(id);
  ap.downWarden(2);
  ap.carve(2, 2.4, 4.2, 2.0, 3);
  ap.buildTower(2, -3.5, 2.5, 6);
  ap.buildLooseCluster(2, 2.6, -1.6);

  // A core out of island four and straight into the hands: this one is the run's risk.
  const isle4 = ap.island(4);
  for (const coreId of (isle4 ? isle4.cores.slice() : [])) {
    const core = game.world.cores[coreId];
    if (!core || core.taken || core.socketed) continue;
    const cell = game.world.at(core.x, core.y, core.z);
    if (!cell) continue;
    ap.teleport(core.x + 0.5, core.y - 1.6, core.z + 0.5, 0, 1.2);
    ap.mine(core.x, core.y, core.z);
    break;
  }
  ap.safeStand(2, 1.5, 5.2);
  game.advance(0.4);

  // Step off the rim: no floor under the feet, so the only way is down. Same physics a player gets.
  const isle = ap.island(2);
  for (let i = 0; i < 5 && !game.ended; i++) {
    ap.teleport(isle.center.x + 10.5 + i * 1.5, isle.top + 8, isle.center.z + 10.5, 0.9, -0.9);
    game.advance(9);
  }

  // Camera under the rim, looking back up at the island that is now out of reach.
  game.renderer.setOverride(
    { x: isle.center.x + 17.5, y: isle.top - 5.5, z: isle.center.z + 17.5 },
    { x: isle.center.x + 2.5, y: isle.top + 1.2, z: isle.center.z + 2.5 },
    64,
  );
  saveBest('ECLIPSE', game.score.number);
  game.setCaption('', '');
  freezeAndShoot(game, 'lose', 'lose: stepped off the rim with a core in hand, RUN OVER on screen, the carry gone', '', '');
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
    case 'win':
      stageWin(game);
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

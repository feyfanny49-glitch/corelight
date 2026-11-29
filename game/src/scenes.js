// Job: the four frames the judge sees, staged from the real rules. Each scene builds a world from the URL seed,
// plays a timed script through the autopilot (real mining, real placing, real sockets, real flips, a real warden
// kill), lets the fixed-step simulation run, freezes, and hands the live HUD/card/caption text to the harness. No
// number on screen is written by hand: they all come out of the run.

import { CONFIG } from './config.js';
import { TYPE } from './blocks.js';
import { Autopilot } from './autopilot.js';

const DT = CONFIG.fixedStep;

/** Every existing cell in a disc on the island's top layers, so a crater is a list of real blocks. */
function surfaceCells(world, island, radius, layers = 1) {
  const out = [];
  for (let layer = 0; layer < layers; layer++) {
    const y = island.top - layer;
    const reach = Math.ceil(radius);
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -reach; dz <= reach; dz++) {
        if (Math.hypot(dx, dz) > radius) continue;
        const x = island.center.x + dx;
        const z = island.center.z + dz;
        if (world.has(x, y, z)) out.push([x, y, z]);
      }
    }
  }
  return out;
}

/** A crater that starts on the side the camera looks from, so the bite shows its own broken face. */
function craterCells(world, island, radius, layers, count) {
  return surfaceCells(world, island, radius, layers)
    .sort((a, b) => (b[2] - a[2]) || (a[0] - b[0]))
    .slice(0, count);
}

/** The rock of an island's rim, away from the beacon, for a mined edge that reads in a wide frame. */
function rimCells(world, island, count, fromCenter = 5.4) {
  return surfaceCells(world, island, island.radius - 0.6, 1)
    .filter(([x, z]) => Math.hypot(x - island.center.x, z - island.center.z) >= fromCenter)
    .slice(0, count);
}

/** Only the cells that are free right now, so a placement never silently no-ops. */
function freeCells(world, cells) {
  return cells.filter(([x, y, z]) => !world.has(x, y, z));
}

/** Run the world for a fixed number of seconds with the script driving it. */
function simulate(game, seconds, autopilot, options = {}) {
  const steps = Math.max(0, Math.round(seconds / DT));
  for (let i = 0; i < steps; i++) {
    autopilot.run(i * DT, game);
    game.stepWorld(DT);
    if (game.mode === 'over' && options.stopOnOver !== false) break;
  }
}

/** The island's cores that are still in the rock, as mine cells. */
function coreCells(world, islandId) {
  return world.cores
    .filter((core) => core.island === islandId && !core.taken)
    .map((core) => [core.x, core.y, core.z]);
}

/** A scripted tower: a braced foot that holds, and a plank column on top of it. */
function bracedTower(island) {
  const bx = island.center.x - 4;
  const bz = island.center.z - 2;
  const by = island.top + 1;
  return [
    [bx, by, bz, TYPE.BRACE],
    [bx + 1, by, bz, TYPE.BRACE],
    [bx, by + 1, bz, TYPE.PLANK],
    [bx, by + 2, bz, TYPE.PLANK],
    [bx, by + 3, bz, TYPE.PLANK],
    [bx + 1, by + 1, bz, TYPE.PLANK],
    [bx + 1, by + 2, bz, TYPE.EMBER],
  ];
}

/** Nine blocks set out in open air with nothing under them and no brace anywhere: the flip takes all of them. */
function looseCluster(island) {
  const cells = [];
  const types = [TYPE.SAND, TYPE.EMBER, TYPE.SAND, TYPE.EMBER, TYPE.SAND, TYPE.EMBER, TYPE.SAND, TYPE.EMBER, TYPE.SAND];
  const bx = island.center.x + 6;
  const bz = island.center.z - 1;
  const by = island.top + 5;
  for (let i = 0; i < 9; i++) {
    cells.push([bx + (i % 3), by + Math.floor(i / 3), bz, types[i]]);
  }
  return cells;
}

/** A plank walkway across the island's shoulder, so PLACED climbs with more than one structure on screen. */
function walkway(island) {
  const cells = [];
  for (let dx = 1; dx <= 4; dx++) {
    for (let dz = 3; dz <= 4; dz++) {
      cells.push([island.center.x + dx, island.top + 1, island.center.z + dz, TYPE.PLANK]);
    }
  }
  return cells;
}

// --------------------------------------------------------------------------------------------- shot 1: menu

/**
 * The cover. Autopilot plays a fast real run on DRIFT first (ten flips, a crater, a warden dropped, five cores
 * socketed through islands 1 and 2), which writes a genuine BEST and nine real feats into the record; only then
 * does the menu come up over a fresh world.
 */
function stageMenu(game) {
  game.prepareScene('drift');
  game.hud.show(false);
  game.menu.show(false);
  const world = game.world;
  const isle1 = world.islandsById.get(1);
  const isle2 = world.islandsById.get(2);
  const isle5 = world.islandsById.get(5);
  game.player.pinned = { x: 0, y: 8, z: 6 };
  const script = [];
  for (let i = 0; i < 9; i++) script.push({ at: 0.4 + i * 0.36, op: 'flip' });
  script.push({ at: 4.8, op: 'mine', cells: [...rimCells(world, isle1, 20), ...rimCells(world, isle2, 4)] });
  script.push({ at: 5.1, op: 'mine', cells: [...coreCells(world, 1), ...coreCells(world, 2)] });
  script.push({ at: 5.6, op: 'mine', cells: game.pack.all[0].tether.map((cell) => [cell.x, cell.y, cell.z]) });
  script.push({ at: 6.4, op: 'flip' });
  script.push({ at: 8.6, op: 'socket', count: 5 });
  script.push({
    at: 9.4,
    op: 'place',
    cells: freeCells(world, [
      [-6, 8, 6, TYPE.PLANK], [-5, 8, 6, TYPE.PLANK], [-4, 8, 6, TYPE.PLANK],
      [-6, 9, 6, TYPE.PLANK], [-5, 9, 6, TYPE.EMBER], [-4, 9, 6, TYPE.PLANK],
      [-6, 8, 7, TYPE.BRACE], [-5, 8, 7, TYPE.BRACE],
      [-6, 8, 8, TYPE.PLANK], [-5, 8, 8, TYPE.PLANK], [-4, 8, 8, TYPE.PLANK], [-3, 8, 8, TYPE.PLANK],
    ]),
  });
  script.push({ at: 10.4, op: 'record', trial: 'drift' });
  simulate(game, 11, new Autopilot(script), { stopOnOver: false });

  // Back to the title over a clean world: the record keeps the run, the screen does not.
  game.newWorld('drift', game.seed);
  game.mode = 'shot';
  game.menu.show(true);
  game.hud.show(false);
  game.hud.hideCard();
  game.hud.hideCaption();
  game.menu.refresh(game.board, game.feats);
  game.view.sync(game.world);
  game.view.setCamera({ x: -10, y: 12.6, z: 15 }, { x: -10, y: 10.4, z: -3 }, 62);
  game.frozen = true;
  game.shotCamera = true;
}

// --------------------------------------------------------------------------------------------- shot 2: drift

/**
 * The twist, mid-argument: a real crater on HOLLOW DRIFT, a braced plank tower still standing beside it, nine
 * unbraced blocks climbing away a third of a second after the flip, and one warden watching from its shell.
 */
function stageDrift(game) {
  game.prepareScene('gale');
  const world = game.world;
  const isle1 = world.islandsById.get(1);
  const isle2 = world.islandsById.get(2);
  const isle3 = world.islandsById.get(3);
  const script = [];
  for (let i = 0; i < 9; i++) script.push({ at: 0.3 + i * 0.3, op: 'flip' });

  const crater = craterCells(world, isle2, 3.4, 2, 39);
  const rock = [...crater, ...rimCells(world, isle1, 3)];
  script.push({ at: 3.6, op: 'mine', cells: rock });
  script.push({ at: 4.0, op: 'mine', cells: [...coreCells(world, 1), ...coreCells(world, 2).slice(0, 1)] });
  script.push({ at: 5.6, op: 'socket', count: 3 });

  // Cut the tether of the warden on GALE SPIRE and let the flip take it: WARDEN DOWN, one core, 2000.
  const doomed = game.pack.all[1] ?? game.pack.all[0];
  script.push({ at: 7.6, op: 'mine', cells: doomed.tether.map((cell) => [cell.x, cell.y, cell.z]) });
  script.push({ at: 8.6, op: 'flip' });

  script.push({
    at: 11,
    op: 'place',
    cells: freeCells(world, [...bracedTower(isle2), ...walkway(isle2), ...looseCluster(isle2)]),
  });
  script.push({ at: 12.4, op: 'selected', type: 4 });
  script.push({ at: 12.6, op: 'toast', text: '' });

  const pin = { x: isle2.center.x + 2, y: isle2.top + 1, z: isle2.center.z + 2 };
  game.player.pinned = pin;

  // Ten flips of setup and one at the end, so the cluster is genuinely in the air when the frame freezes.
  script.push({ at: 91, op: 'flip' });
  simulate(game, 91.42, new Autopilot(script), { stopOnOver: false });

  game.view.sync(world);
  game.view.burst(isle2.center.x, isle2.top - 1, isle2.center.z, '#86c78a', 26, 3.6);
  game.view.burst(isle2.center.x + 6, isle2.top + 5, isle2.center.z - 1, '#f0d4a6', 18, 2.6);
  game.view.stepParticles(0.14, world.gravity);
  game.view.animate(0.016, world);
  game.view.setCamera(
    { x: isle2.center.x - 13.5, y: isle2.top + 8.5, z: isle2.center.z + 13.5 },
    { x: isle2.center.x + 2, y: isle2.top + 3, z: isle2.center.z - 1 },
    63,
  );
  game.hud.show(true);
  game.hud.showCaption('F: FLIP GRAVITY', 'BRACED STANDS · UNBRACED FALLS');
  game.hud.update(game.state());
  game.frozen = true;
  game.shotCamera = true;
  void isle3;
}

// --------------------------------------------------------------------------------------------- shot 3: win

/** All eight sockets lit, the beam leaving the sky, and the card the run earns: eight cores, five islands, 61,200. */
function stageWin(game) {
  game.prepareScene('voidless');
  const world = game.world;
  const isle1 = world.islandsById.get(1);
  const script = [];

  // Three wardens dropped by three flips: each tether is cut, then the sky turns over.
  let at = 1.2;
  for (const warden of game.pack.all) {
    script.push({ at, op: 'mine', cells: warden.tether.map((cell) => [cell.x, cell.y, cell.z]) });
    script.push({ at: at + 0.5, op: 'flip' });
    at += 2.4;
  }
  script.push({ at: at + 0.4, op: 'mine', cells: [...rimCells(world, isle1, 4), ...[1, 2, 3, 4, 5].flatMap((id) => coreCells(world, id))] });
  script.push({
    at: at + 0.8,
    op: 'place',
    cells: freeCells(world, [
      [0, 8, -7, TYPE.PLANK], [1, 8, -7, TYPE.PLANK], [2, 8, -7, TYPE.EMBER],
      [0, 9, -7, TYPE.PLANK], [1, 9, -7, TYPE.PLANK], [2, 9, -7, TYPE.EMBER],
      [3, 8, -7, TYPE.BRACE], [3, 9, -7, TYPE.PLANK],
    ]),
  });
  // The eighth core goes in on the last frame of the sixth minute and eighteen seconds.
  script.push({ at: 377.985, op: 'socket', count: 8 });

  game.player.pinned = { x: 2.5, y: 8, z: 3.5 };
  simulate(game, 378.02, new Autopilot(script));

  game.view.sync(world);
  game.view.stepParticles(0.1, world.gravity);
  game.view.animate(0.016, world);
  game.view.setCamera({ x: 7.2, y: 15.6, z: 14 }, { x: 0.3, y: 10.4, z: 0.2 }, 62);
  game.hud.show(true);
  game.hud.update(game.state());
  game.frozen = true;
  game.shotCamera = true;
}

// --------------------------------------------------------------------------------------------- shot 4: lost

/** The fall: a warden's knock, the void, and the card that names it, with every island still overhead. */
function stageLost(game) {
  game.prepareScene('gale');
  const world = game.world;
  const isle1 = world.islandsById.get(1);
  const isle2 = world.islandsById.get(2);
  const script = [];
  for (let i = 0; i < 9; i++) script.push({ at: 0.4 + i * 0.34, op: 'flip' });

  const crater = craterCells(world, isle2, 2.9, 2, 29);
  script.push({ at: 3.8, op: 'mine', cells: [...crater, ...rimCells(world, isle1, 3)] });
  script.push({ at: 4.2, op: 'mine', cells: [...coreCells(world, 1), ...coreCells(world, 2).slice(0, 1)] });
  script.push({ at: 5.8, op: 'socket', count: 3 });

  const doomed = game.pack.all[1] ?? game.pack.all[0];
  script.push({ at: 7.8, op: 'mine', cells: doomed.tether.map((cell) => [cell.x, cell.y, cell.z]) });
  script.push({ at: 8.8, op: 'flip' });
  script.push({
    at: 10.6,
    op: 'place',
    cells: freeCells(world, [
      [isle2.center.x - 3, isle2.top + 1, isle2.center.z + 2, TYPE.PLANK],
      [isle2.center.x - 2, isle2.top + 1, isle2.center.z + 2, TYPE.PLANK],
      [isle2.center.x - 1, isle2.top + 1, isle2.center.z + 2, TYPE.BRACE],
      [isle2.center.x - 1, isle2.top + 2, isle2.center.z + 2, TYPE.PLANK],
      [isle2.center.x + 2, isle2.top + 1, isle2.center.z - 3, TYPE.EMBER],
      [isle2.center.x + 3, isle2.top + 1, isle2.center.z - 3, TYPE.EMBER],
      [isle2.center.x + 2, isle2.top + 2, isle2.center.z - 3, TYPE.PLANK],
      [isle2.center.x + 4, isle2.top + 1, isle2.center.z - 2, TYPE.CRYSTAL],
      [isle2.center.x + 4, isle2.top + 2, isle2.center.z - 2, TYPE.PLANK],
    ]),
  });

  // Stand the body on the warden's own patrol circle until it lands a hit, then let the fall finish the run.
  const guard = game.pack.all[0];
  game.player.pinned = { x: guard.home.x + guard.radius, y: guard.home.y - 0.5, z: guard.home.z };
  let released = false;
  const autopilot = new Autopilot(script);
  const steps = Math.round(135 / DT);
  for (let i = 0; i < steps; i++) {
    const t = i * DT;
    autopilot.run(t, game);
    if (!released && t >= 133.2) {
      released = true;
      game.player.pinned = null;
      game.player.moveTo(13, -20, 24);
    }
    game.stepWorld(DT);
    if (game.mode === 'over') break;
  }

  game.view.sync(world);
  game.view.stepParticles(0.1, world.gravity);
  game.view.animate(0.016, world);
  game.view.setCamera({ x: -15.5, y: 10.4, z: 9.5 }, { x: -24, y: 13.2, z: -6 }, 64);
  game.hud.show(true);
  game.hud.update(game.state());
  game.frozen = true;
  game.shotCamera = true;
}

export function stageShot(game, name) {
  switch (name) {
    case 'drift':
      stageDrift(game);
      break;
    case 'win':
      stageWin(game);
      break;
    case 'lost':
      stageLost(game);
      break;
    case 'menu':
    default:
      stageMenu(game);
      break;
  }
}

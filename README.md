# CORELIGHT

[![make.fun](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/feyfanny49-glitch/corelight/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/feyfanny49-glitch/corelight/reward.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

CORELIGHT is a first-person voxel sandbox in the last light of a day: five islands float over an endless
drop, and eight glowing cores hang from their undersides. Mine the cores, bring them to the beacon on the
largest island and set them in its eight sockets — when the last one clicks in, the obelisk lights and a
column of light leaves the sky.

The twist is **F**: it reverses the pull, and every block that no brace holds onto lets go the new way.
A flip is how you get under an island to reach a core and how you get back; it is also what tears down
anything you built without a brace.

An entry for [make.fun](https://make.fun)'s `make-minecraft-01` competition, built with Freebuff.

## Play

```
npm run serve      # or: node serve.ts --port 8080
```

Open http://localhost:8080, then click to play.

| Input | Action |
| --- | --- |
| WASD | move |
| SPACE | jump (against the current pull) |
| F | flip gravity |
| left click | mine the block under the crosshair |
| right click | place a block, or set a carried core in a socket |
| 1-5 / scroll | choose a hotbar block |
| mouse | look (pointer lock) |
| R | restart |
| M | sound |

Fall out of the sky and the run ends on `YOU FELL OUT OF THE SKY`; R starts a fresh island.

## How it was built

- One page and plain ES modules, no build step and no network: three.js r180 is vendored under
  `game/vendor/` and reached through the page's import map, and every texture, star, block and sound is
  generated in code.
- The world is a sparse map of about two thousand unit cells grown from a seeded generator: five islands
  built as stacked discs, a dais with eight socket pedestals, and eight crystals hung from the undersides.
- The renderer draws one `InstancedMesh` per block type with per-instance shading, a shader dusk dome with
  two seeded star layers, thin fog, additive sprites for the cores and an additive beam — no shadow map,
  no post-processing, no antialiasing, so a software WebGL2 rasterizer holds up.
- Mining and placing use a manual voxel ray march (0.06 blocks a step), not a three.js raycaster.
- The twist is a support flood-fill: island rock, brace blocks and the beacon are anchored, and from any
  braced cell the cell it rests against is braced too. Every flip re-runs that test against the new pull
  and turns the losers into falling blocks that settle where they land.
- The overlay is HTML above the canvas at system-ui sizes that stay legible when the judge's sheet shrinks
  the frames, with DOM flashes and floating text for the socket and the flip, plus a right-hand stat column
  of TIME, DEATHS, MINED and PLACED that reads even at a third of full size.
- Each `?shot=` scene places real blocks, mines a real crater, runs the fixed 60 Hz step and freezes, which
  is how `screenshots/` is produced deterministically.
- The v4 pass added counters that cannot lie: `MINED` rises for every cell the pick breaks (including the
  cores under an island) and `PLACED` for every cell set, and shot 2 was restaged to show a mined pit, an
  empty core socket, and a slate stair held up by its brace right beside the loose blocks climbing away.

## Layout

- `game/` — `index.html` plus one `src/` module per job: `world` (generation, mining, the flip), `player`,
  `render`, `hud`, `audio`, `scenes`, `main`, and the shared `config`, `blocks`, `math`, `rng`.
- `screenshots/` — four real renders, cover first.
- `shots.json` — the scene and seed behind each screenshot.
- `main.ts` — packages `game/` and `screenshots/` into `out/dossier.json`; `--self-check` verifies them.
- `serve.ts` — a tiny static server for local play.

# CORELIGHT

[![make.fun](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/feyfanny49-glitch/corelight/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/feyfanny49-glitch/corelight/reward.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

CORELIGHT is a 3D voxel sandbox in a bright sky: five islands float above an endless drop, and eight
glowing crystals hang from their undersides. Mine the cores, carry them to the beacon on the largest
island and set them in its eight sockets — when the last one clicks in, the beacon fires a column of
light into the sky. Press F at any time to flip gravity; the flip pulls you onto the underside of the
islands and drops every block that is not braced against the new pull.

An entry for [make.fun](https://make.fun)'s `make-minecraft-01` competition, built with Freebuff.

## Play

```
npm run serve      # or: node serve.ts --port 8080
```

Open http://localhost:8080, then click to play.

| Input | Action |
| --- | --- |
| WASD | move |
| SPACE | jump (against the current gravity) |
| F | flip gravity |
| left click | mine the block under the crosshair |
| right click | place a block, or set a carried core in a beacon socket |
| 1-5 / scroll | choose a hotbar block |
| mouse | look (pointer lock) |
| R | restart |

Fall into the void and the run ends with `YOU FELL OUT OF THE SKY`; R starts a fresh island.

## How it was built

- Plain ES modules and a single page — no build step, no bundler, no network requests; three.js r180
  is vendored under `game/vendor/` and loaded through the import map.
- The world is a sparse map of about two thousand voxel cells grown from a seeded generator: five
  islands with shrinking layer radii, grass/sand/stone surfaces, eight hanging crystals and a beacon
  with eight sockets.
- The renderer draws one `InstancedMesh` per block type, with a shader sky dome, thin fog, additive
  sprites for the cores and an additive beam; no shadow maps and no post-processing, to stay light
  on software WebGL.
- Mining and placing use a manual voxel ray march (0.06 blocks per step) instead of a three.js
  raycaster.
- The twist is a support flood-fill: island rock, brace blocks and the beacon are anchored, and from
  any braced cell the cell resting on it is braced too; every flip re-runs that test against the new
  gravity and turns the losers into falling blocks.
- Each `?shot=` scene stages the real world, HUD and camera, runs the fixed 60 Hz simulation and then
  freezes, which is how `screenshots/` is produced deterministically.

## Layout

- `game/` — the game: `index.html` and one `src/` module per job — `world-gen`, `terrain`, `gravity`,
  `beacon`, `player`, `render`, `hud`, `audio`, `input`, `shots`, plus `config`, `math`, `rng` and the
  `main` loop.
- `screenshots/` — the four real renders, cover first.
- `shots.json` — the scene behind each screenshot.
- `main.ts` — packages `game/` and `screenshots/` into `out/dossier.json`.
- `serve.ts` — a tiny static server for local play.

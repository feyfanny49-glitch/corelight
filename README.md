# CORELIGHT

[![make.fun](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/feyfanny49-glitch/corelight/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/feyfanny49-glitch/corelight/reward.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

Eight glowing cores hang under five islands in the last light of a day. Mine them out of the rock, carry
them to the beacon on the biggest island and click them into its eight sockets. On the eighth the obelisk
lights and a beam leaves the sky.

The twist is **F**. It reverses the pull, and every block that no brace reaches lets go the new way. A flip
is how you get under an island to reach a core and how you get back up; it is also what takes your tower
apart if you built it without a brace at its foot.

An entry for [make.fun](https://make.fun)'s `make-minecraft-01` competition, built with Freebuff.

## Play

```
npm run serve      # or: node serve.ts --port 8080
```

Open http://localhost:8080 and click to play.

| Input | Action |
| --- | --- |
| WASD | move |
| SPACE | jump, against the current pull |
| F | flip gravity |
| left click | mine the block under the crosshair |
| right click | place a block, or set a carried core in a socket |
| 1-5 / scroll | choose a hotbar block |
| mouse | look (pointer lock) |
| R | restart |
| M | sound |

Fall past the islands and the run ends on `YOU FELL OUT OF THE SKY`; R starts again. The HUD keeps the
numbers that matter: `CORES x/8`, `GRAVITY UP` or `GRAVITY DOWN`, `TIME`, `DEATHS`, `MINED` and `PLACED`,
where the last two only move when a block is really broken or really set.

## How it was built

- One page of plain ES modules with no build step and no network request: three.js r180 is vendored under
  `game/vendor/` and reached through the page's import map, and every texture, star, block face and sound is
  generated in code.
- The world is a sparse map of about 2,400 unit cells grown from one seeded generator: five stacked-disc
  islands, a stone dais with eight socket pedestals and a six-block obelisk, and the cores hung underneath.
- Each block type is one `InstancedMesh` with its face brightness baked into vertex colours, so there is no
  lighting pass at all; a shader dusk dome, two seeded star layers, thin fog and additive sprites for the
  cores carry the look. No shadow map, no post-processing and no antialiasing keep a software rasterizer alive.
- The flip is a support flood-fill: the island keel, brace blocks, the beacon and the sockets are anchors,
  ordinary blocks spread support sideways and against gravity, and anchors spread it all six ways. Every
  flip turns the cells the fill misses into falling bodies that settle where they land.
- Mining and placing use a manual voxel ray march at 0.055 of a block, never a raycaster against instances.
- The overlay is DOM above the canvas in large system-ui type, with a floating `+1 CORE x/8`, a flash on the
  flip, and the MINED and PLACED counters the entry is judged on.
- Each `?shot=` scene mines a real crater, places a real tower and its loose cluster, runs the 60 Hz step and
  freezes, which is how the four frames in `screenshots/` are produced.

## Layout

- `game/` — `index.html` plus one module per job: `world` (generation, mining, the flip), `player`,
  `render`, `hud`, `audio`, `scenes`, `main`, and the shared `config`, `blocks`, `math` and `rng`.
- `screenshots/` — four real renders, cover first.
- `shots.json` — the scene and seed behind each screenshot.
- `main.ts` — packages `game/` and `screenshots/` into `out/dossier.json`; `--self-check` verifies them.
- `serve.ts` — a small static server for local play.

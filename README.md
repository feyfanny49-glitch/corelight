# CORELIGHT

[![make.fun](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/feyfanny49-glitch/corelight/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/feyfanny49-glitch/corelight/reward.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

Five storm islands at dusk, eight cyan cores buried under their rock, and one beacon on the biggest island
with eight empty sockets. Mine the cores out, carry them home, click them in. On the eighth the obelisk fires
and a beam leaves the sky.

The twist is **F**. It turns gravity over, and everything that is not part of a **brace** lets go the new way.
A flip drops you up under an island to the cores no stair reaches, brings you back, takes a tower you built
loose, and is the only way to kill a warden: cut the brace that moors its shell, then turn the sky over.

Four trials (CALM · DRIFT · GALE · VOIDLESS), three wardens, twelve block types, fifteen feats and a live score.
An entry for [make.fun](https://make.fun)'s `make-minecraft-01` competition, built with Freebuff.

## Play

```
npm run serve      # or: node serve.ts --port 8080
```

Open http://localhost:8080, pick a trial with 1-4 and click to play.

| Input | Action |
| --- | --- |
| WASD | move |
| SPACE | jump, against the current pull |
| F | flip gravity — braced stands, unbraced falls |
| left click | mine the block under the crosshair |
| right click | place a block, or click a carried core into a socket |
| 1-9 / scroll / Q | pick one of the twelve blocks (two hotbar pages) |
| mouse | look (pointer lock) |
| R | restart the trial |
| ESC | pause |
| M | sound |

The HUD keeps the run honest: `ISLAND k/5`, `CORES x/8`, `MINED`, `PLACED`, `DEATHS`, `TIME`, `SCORE`,
`CHAIN`, `WARDEN n/3` and `FEATS x/15`. Fall out of the sky, or get shoved off by a warden, and the run ends
on `THE WARDEN TOOK THE SKY` or `YOU FELL OUT OF THE SKY` with the numbers that got you there; R retries.

## Systems in v6

- **Five named islands** — LANTERN ROCK (the beacon), HOLLOW DRIFT, GALE SPIRE, RUST SHOAL and THE UNMOORED,
  whose single core hangs free of the rock and drifts the moment gravity turns.
- **Three wardens** — an eye under eight mineable shell blocks, moored by a brace tether. They patrol, shove
  you off the rim, and fall for +2000 and a core when a flip catches them unmoored.
- **Four trials** with stored BEST scores, **fifteen feats** with their own record, a **five-island roster**
  that remembers what you cleared, and a score built from cores, chains (x2/x3/x4+), islands, wardens, deaths
  and the time left on the clock.
- **Twelve blocks** — SLATE, SAND, TURF, MOSS, BRACE, GLASS, EMBER, ICE, RUST, SHELL, PLANK, CRYSTAL — all
  selectable, all with their own face colours and glow.

## How it was built

- One page of plain ES modules, no build step and no network request: three.js r180 is vendored under
  `game/vendor/` and reached through the page's import map, and every texture, star, cloud, face shade and
  sound is generated in code.
- The world is a sparse map of about 2,200 unit cells grown from one seeded generator: five noisy discs whose
  rock is all anchor, so a flip never takes an island, a slate dais with eight sockets and an obelisk, and the
  eight cores hung underneath (the last one floating free of the rock).
- Each block type is one `InstancedMesh` with its face brightness baked into vertex colours and a per-cell tint,
  so there is no lighting pass; a shader dusk dome, storm-cloud sprites, two star layers, fog, rain and dust
  carry the look. No shadow map, no post-processing, no antialiasing — a software rasterizer has to hold 60 fps.
- The flip is two support floods: a brace bolts its whole structure in every direction, island rock holds what
  sits over it, and every cell neither flood reaches becomes a falling body that settles where it lands.
- A warden is moored by brace cells; mine them, and the next flip drops the eye for a core and 2000 points.
- Mining and placing are a manual voxel ray march at 0.06 of a block, never a raycaster against instances.
- The overlay is DOM above the canvas in large system-ui type: a systems menu, a live progress stack, toasts,
  captions and end cards.
- Each `?shot=` scene plays a timed autopilot through the same world API the player uses — real craters, real
  towers, real sockets, real flips — simulates at a fixed 60 Hz and freezes, which is how the four frames in
  `screenshots/` were produced.

## Layout

- `game/` — `index.html` plus one module per job: `world` (islands, mining, the flip), `player`, `wardens`,
  `render`, `hud`, `menu`, `audio`, `score`, `feats`, `trials`, `autopilot`, `scenes`, `main`, and the shared
  `config`, `blocks`, `math`, `rng`.
- `screenshots/` — four real renders, cover first.
- `shots.json` — the scene and seed behind each screenshot.
- `main.ts` — packages `game/` and `screenshots/` into `out/dossier.json`; `--self-check` verifies them.
- `serve.ts` — a small static server for local play.

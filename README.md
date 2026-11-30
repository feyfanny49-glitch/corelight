# CORELIGHT

[![make.fun](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/feyfanny49-glitch/corelight/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/feyfanny49-glitch/corelight/reward.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

Six storm islands at dusk, ten cyan cores under their rock, and a beacon on the largest island with ten empty sockets.
Mine the cores out, carry them home, click them in. On the tenth the obelisk fires and a beam leaves the sky.

The twist is **F**. It turns gravity over, and everything that is not held lets go the new way: a braced tower stands,
an unbraced stack climbs away, the underside of an island becomes a floor, and a warden whose tether you cut falls the
other way and comes apart.

**v8** keeps every v6/v7 system — six named islands with their own weather fronts, five wardens with visible tethers
and a HOLD / NO HOLD readout, sixteen block types, eighteen feats, five trials with stored bests, sixteen drafted
upgrades, live scoring — and keeps the proof in the pictures. The cover is a live gameplay frame: a crater, a braced
tower, twelve outlined blocks moving the other way, a warden with a cut tether. The fourth panel is the other ending:
a short run that walks off the rim, falls into the void, and ends on a **RUN OVER** card carrying that run's own
reason, score, mined, placed and time, with `DEATHS 1` on the HUD. Falling out of the sky is a real way to lose, and
it is in the screenshot sheet.

An entry for [make.fun](https://make.fun)'s `make-minecraft-01` competition, built with Freebuff.

## Play

```
npm run serve      # or: node serve.ts --port 8080
```

Open http://localhost:8080, pick a trial with 1-5, then click to play.

| Input | Action |
| --- | --- |
| WASD | move |
| SPACE | jump, against the current pull |
| F | flip gravity — braced stands, unbraced falls |
| left click | mine the block under the crosshair |
| right click | place a block, or socket a carried core |
| 1-9 / scroll / Q | pick one of the sixteen blocks (two hotbar pages) |
| TAB | systems overlay over the live world |
| Y | STORM EYE, once drafted, clears the sky for 30s |
| R | restart the trial |
| ESC | pause |
| M | sound |

The HUD keeps the run honest: `ISLAND k/6`, the island's name and front, `CORES x/10`, `MINED`, `PLACED`, `DEATHS`,
`TIME`, `SCORE`, `CHAIN xN`, `FEATS k/18`, `WARDEN k/5` with `HOLDING` or `NO HOLD — FLIP IT`, `UPGRADES k/16`, and a
six-stop route ribbon. Fall out of the sky and the run ends on the card that shows what actually happened; R retries.

## Systems

- **Six islands, six fronts** — LANTERN ROCK holds the beacon; HOLLOW DRIFT, GALE SPIRE, RUST SHOAL, EMBER WAKE and
  STORMHEART climb in danger. STORMHEART's cores float free of the rock: a flip drops them unless you have taken them.
- **Five wardens** — an eye under seven to ten mineable plates, moored by a visible brace tether. Mine the tether and the
  HUD turns red; flip and the warden falls, breaks into eight to twelve shards, pays +2000 and a core. STORMHEART is
  wider and winds up a telegraphed charge for one full second before it lunges.
- **Sixteen upgrades** — MINE SPEED, FLIP COOLDOWN, CORE MAGNET, CHAIN KEEPER, BRACE TOOL, WARDEN HOOK, DOUBLE CORE, SOFT
  LANDING, TIME WARP, SHARD PICKUP, STORM EYE, EXTRA SOCKET, REINFORCE, SCANNER, COMBO FUSE and VOID WINGS, each one read
  by the module that owns its effect.
- **Five trials** — CALM / DRIFT / GALE / VOIDLESS / ECLIPSE, each with its warden count, its death rule, and a BEST
  score in localStorage. ECLIPSE brings night and earlier charges.
- **Sixteen blocks** — SLATE, SAND, TURF, MOSS, BRACE, GLASS, EMBER, ICE, RUST, SHELL, PLANK, CRYSTAL, MIRROR, PLASMA,
  REEF, SCORCH, all selectable and all with their own face colours and glow.

## How it was built

- Plain ES modules with no build step and no network request: three.js r180 is vendored under `game/vendor/` and the
  page's import map points there; every texture, star, cloud, face shade and sound is generated in code.
- The archipelago is a sparse voxel map grown from one seed: six noisy discs and keels, a slate dais with ten sockets and
  an obelisk, ten cores, and five warden bodies with shell cells and brace tethers.
- Support is two floods: braces bolt their built structure in every direction, anchors hold cells away from the current
  pull. A flip re-runs the flood, and every cell it no longer reaches becomes a falling body that settles where it lands.
- Blocks draw as one InstancedMesh per type with face brightness baked into vertex colours, so there is no lighting pass;
  a shader dusk dome, storm sprites, fog, rain, dust, streaks and dashed amber outlines carry the physics read.
- Mining and placing use a manual voxel ray march at 0.06 of a block, never a raycaster against instances.
- The overlay is DOM above the canvas: live counters, a route ribbon, toasts, the systems sheet, the draft and both cards.
- Each `?shot=` scene plays a fixed autopilot script through the same world API the player uses — real craters, real
  towers, real sockets, real tether cuts, a real walk off the rim — at a fixed 60 Hz, then freezes and publishes
  `window.__shotFacts` so every number in the sheet can be checked.

## Layout

- `game/` — `index.html` plus one module per job: `world`, `player`, `wardens`, `drafts`, `render`, `hud`, `menu`,
  `audio`, `score`, `feats`, `trials`, `autopilot`, `scenes`, `main`, and the shared `config`, `blocks`, `math`, `rng`.
- `screenshots/` — four real renders: flip cover, warden teardown, systems sheet, losing frame.
- `shots.json` — the scene and seed behind each screenshot.
- `main.ts` — packages `game/` and `screenshots/` into `out/dossier.json`; `--self-check` verifies them.
- `serve.ts` — a small static server for local play.

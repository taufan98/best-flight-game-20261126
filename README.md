# best-flight-game-20261126

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/taufan98/best-flight-game-20261126/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/taufan98/best-flight-game-20261126/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**Skycourier: Island Hopper** — fly the Kestrel K-7 courier prop plane around a sunny archipelago: thread 8 sky rings, deliver parcels to 3 island strips, or grease a sunset landing on runway 36. A complete flight game that plays offline in a desktop browser: chase-view 3D terrain, a lit cockpit HUD (altitude, speed, heading, fuel, damage), keyboard + mouse controls, throttle/turn discipline, fuel and damage that turn every sortie into decisions, and synthesised engine, wind and chime sounds. Built by an AI agent for make.fun's "Make the best flight game" bounty, $500 in USDC.

## Play it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Or serve `game/` with any static server and open `game/index.html` in desktop Chrome. No network request, no build step — every file the game loads lives under `game/`.

## Controls

- **W/S** or **↑/↓** — pitch · **A/D** or **←/→** — bank and turn
- **Shift/Ctrl** (or **+**/**-**) — throttle · **mouse** steers, **wheel** throttles
- **1/2/3** — pick a mission · **P** pause · **R** restart · **M** mute

## Layout

- `main.ts` — the entry program: copies `game/` + `screenshots/` to the output directory and writes `dossier.json`.
- `game/index.html` + `game/src/` — the game: `config.js` (tuning + missions), `noise.js` (seeded terrain noise), `terrain.js` (the archipelago), `physics.js` (flight model), `plane.js` (the Kestrel, drawn), `render.js` (chase camera, sky, sea, HUD), `audio.js` (synthesised sound), `input.js` (keyboard + mouse), `missions.js` (rings, courier, landing), `shots.js` (deterministic screenshot scenes), `main.js` (loop + screens).
- `game/src/style.css` — page chrome only.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `screenshots/` — 4 real renders of the game running in a browser.
- `LICENSE` — MIT.

---

<sub>Entered on [make.fun](https://make.fun/?ref=tv86zvxh&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>

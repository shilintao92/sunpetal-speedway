# sunpetal-speedway

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/lintao92/sunpetal-speedway/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/lintao92/sunpetal-speedway/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Sunpetal Speedway** is a complete kart grand prix in the browser: eight karts
on a meadow circuit, three laps, drift-charged mini-turbos, position-weighted
items (turbo pepper, homing acorn, peel, bubble shield, comet), coins, boost
pads and a dirt shortcut through the orchard hairpin. Seven AI rivals with
distinct temperaments race the line, drift the hairpins and spend their items;
a results table with lap times closes every race. All art and sound are
generated in code — no assets, no network requests, no build step.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Controls: arrow keys or WASD to drive, hold Shift/Space to drift and release
for a mini-turbo, E to use an item, hold the mouse to steer toward the
pointer, P pause, M mute, R restart.

## Layout

- `game/` — the game itself: `index.html` plus ES modules in `game/src/`
  (`config`, `track`, `kart`, `ai`, `items`, `race`, `render`, `hud`,
  `input`, `audio`, `shots`, `main`), one job each.
- `screenshots/` — four renders of the game (grid, race, items, finish),
  reproducible via `?shot=grid|play|items|finish&seed=1`.
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored make.fun
  library in `vendor/`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>

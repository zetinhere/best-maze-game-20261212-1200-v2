# Echo Twin — Two Moths, One Set of Keys

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/zetinhere/best-maze-game-20261212-1200-v2/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/zetinhere/best-maze-game-20261212-1200-v2/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

A twin-maze game for the [make.fun best maze game bounty](https://make.fun/c/best-maze-game-20261212-1200).

**One set of keys moves two moths.** Sol, in the teal maze, follows your keys exactly.
Luna, in the rust maze, is mirrored left-to-right: press → and she flies ←.
Fetch each moth's shard to unlock its green door, then roost both moths at their
doors — a moth that ends a move on its open door is home and stops answering the
keys, so the endgame is guiding the second moth alone.

Every cell you enter (and can see into) fills the **atlas** at the bottom, the run is
**timed and counted** against a proven par, and eight chapters add one idea at a time:
shards, ring portals, river currents, shutter gates that flip every few moves, frost
slicks that will not let a moth stop, and the Mirror Charm, which swaps which moth is
mirrored. Every generated level is proven solvable by a breadth-first search over the
joint state of both moths before it is shown — the same search powers the hint key.

## Play

Static files, no build step, no network:

```sh
node serve.ts        # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`.

- **Arrows / WASD / click the pad** — move both moths
- **Space** — spend a Mirror Charm (swap who is mirrored)
- **H** — hint (a shortest next step, +5 seconds) · **Z** — undo
- **R** — restart · **Shift+R** — fresh mazes · **P** — pause · **M** — sound · **?** — help

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/` modules split by job:
  `maze.js` generation + joint-state rules, `levels.js`, `render.js`, `main.js`,
  `input.js`, `audio.js` synthesized sound, `shots.js` screenshot staging)
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to `/output` and
  writes `dossier.json` with the vendored `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game (cover first)
- `test/` — logic tests: `node --test test/maze.test.mjs`

MIT licensed. Original idea, art, names and synthesized sounds; no libraries.

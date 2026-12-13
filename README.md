# Thornbanner Tactics

[![make.fun competition](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/chuen4802-rgb/thornbanner-tactics/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/chuen4802-rgb/thornbanner-tactics/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

Five sworn blades against the briar-host. **Thornbanner Tactics** is a complete
turn-based tactics game in plain static files: a 12x9 grid, terrain that changes
every plan, a full combat forecast before you commit, and an enemy host that
focus-fires, uses cover and skills, and answers every phase.

## The game

- **Three chapters, three objectives** — rout the host at Thornwood Crossing,
  hold the Banner Camp for 6 turns, then bring down the Thorn Warlord himself.
  Easy / Normal / Hard scales the enemy host.
- **Five classes, five silhouettes** — Knight (Aegis Wall shield), Archer
  (Piercing Shot, range 2-4), Mage (3x3 Fireball that burns, friendly fire
  included), Cleric (Mend + cleanse), Scout (backstab crits, Venom Fang poison).
  The briar-host fields raiders, hedge ogres, hexers, bowmen and a boss whose
  Thorn Nova punishes clumped formations.
- **Terrain decides battles** — thornwood costs 2 to enter and grants +2 defence
  / +20 evasion, high ground grants +15 hit and +1 range to bows and magic,
  roads cost half movement, rivers block, and the banner camp heals 6 HP a phase.
- **No blind commits** — blue move wash, red strike wash, dotted path preview,
  and a forecast panel showing damage, hit chance, crit chance, the counterattack
  and lethal markers. Every miss is explained in the battle log ("the thornwood
  swallowed the blow"). Moves can be undone before acting; Wait grants Guard.
- **Status warfare** — poison, burn, shield, stun and guard, with icons, turn
  counts and phase-start ticking. Turn-order chips show who has acted.
- **Feel** — hand-drawn canvas units with distinct weapons, lunges, arrows and
  ember projectiles, particles, floating damage, screen shake, and fully
  synthesised WebAudio sound plus a quiet plucked-string loop (M mutes).
- **Keyboard + mouse** — click to select/move/strike, Tab next unit, Space wait,
  E end turn, U undo, A attack, S skill, Esc cancel, H help.

## Run it

Static files, no build step, no network requests, zero libraries:

```sh
node serve.ts        # then open http://localhost:8080
```

or serve `game/` with any static HTTP server and open `game/index.html` in
desktop Chrome. Screenshot scenes: `?shot=cover`, `?shot=title`,
`?shot=battle`, `?shot=victory` (see `shots.json`).

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` with the vendored
`vendor/makefun-game.ts`:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/tactics-out node main.ts
```

## Source layout

One file, one job, under `game/src/`:

| File | Job |
| --- | --- |
| `config.js` | Board geometry, palette, difficulty, seeded RNG |
| `terrain.js` | The six ground types and their rules |
| `units.js` | Classes, stats, skills, traits, status definitions |
| `maps.js` | The three chapters: terrain rows and placements |
| `state.js` | Battle state, queries, win/lose checks |
| `pathfinding.js` | Dijkstra movement ranges, paths, attack geometry |
| `combat.js` | Forecast, resolution, counters, status ticking |
| `ai.js` | Enemy planning: focus fire, skills, cover, advance |
| `render.js` | Canvas terrain, range washes, unit silhouettes |
| `effects.js` | Particles, projectiles, lunges, floating text |
| `audio.js` | Synthesised sound effects and music loop |
| `ui.js` | DOM HUD: turn order, unit card, forecast, log, sheets |
| `input.js` | Mouse and keyboard intents |
| `shots.js` | Deterministic screenshot scenes |
| `main.js` | Turn flow, selection modes, render loop |

MIT licensed — see `LICENSE`.

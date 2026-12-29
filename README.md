# Button & Broom — a curling club game

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/gavinyu1031-eng/makefun-button-and-broom/rank.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/gavinyu1031-eng/makefun-button-and-broom/reward.svg)](https://make.fun/c/best-curling-game-20261228-2125)

Built for the [make.fun "best curling game" bounty](https://make.fun/c/best-curling-game-20261228-2125).
Join make.fun and build your own entry: https://make.fun

## The game

Button & Broom is a complete curling match on one top-down sheet: you
play **Amber** against a **Teal** rival skip over 4 or 8 ends, 8 stones
per team per end, with the hammer, hog-line and back-line rules, end
scoring (only the team closest to the button scores, one point per
stone closer than the rival's best), blank ends keeping the hammer, and
an extra end if the match is tied.

- **Real curling physics:** sliding friction on pebbled ice, the
  sideways curl that bends a turning stone (stronger as it slows),
  elastic stone-on-stone collisions, guards, freezes, takeouts, peels
  and hit-and-rolls.
- **Sweeping that matters:** scrub the mouse (or hold S / J–K) while
  your stone slides and the two sweepers polish the ice ahead of it —
  brush trail, ice spray and all — carrying it farther and straighter.
- **A rival that thinks:** the teal skip reads the house, proposes
  draws, guards, freezes, takeouts and peels, simulates each with the
  same physics you play under, and picks the best. Three difficulties
  (Rookie / Club / Skip) set its execution error.
- **Shot calling:** a dotted preview shows your line and curl, the
  weight meter is marked GUARD / DRAW / HIT / PEEL, the counting stones
  glow gold with a SHOT tag, and HINT asks your skip for the call.
- **Controls:** mouse aim, A/D handle, hold mouse or SPACE to charge
  weight and release to deliver, arrow keys for fine aim, ENTER to
  deliver, H help, P pause, M mute, R restart.
- **Sound:** synthesized WebAudio — stone rumble, granite clacks,
  broom swishes, crowd swells. No assets, fully offline.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

`main.ts` hands the entry in: it copies `game/` and `screenshots/` to
`/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the
vendored make.fun library.

## Layout

- `game/src/config.js` — sheet geometry, teams, difficulties, palette
- `game/src/physics.js` — friction, curl, sweeping, collisions, scoring
- `game/src/ai.js` — the rival skip: candidate shots, simulation, choice
- `game/src/render.js` — arena, ice, house, stones, sweepers, HUD, screens
- `game/src/input.js` — keyboard/mouse, scrub-to-sweep tracking
- `game/src/audio.js` — synthesized rumble, clacks, swishes, crowd
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — match state machine and turn flow
- `game/src/rng.js` — seeded RNG

MIT licensed. Original idea, art, names and synthesized sound.

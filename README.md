# Frostbound

A sliding ice puzzle for the browser: you are a small flame that cannot stop until something stops it.

![Level 19: the flame, the lit hearth, two sliding blocks and holes left by cracked ice](docs/screenshot.png)

Collect every ember, then slide into the hearth to light it. Later rooms add cracked ice that breaks behind you, one-way tiles, and blocks that slide when you run into them and can fill a hole in the ice.

## Controls

| Action | Keyboard | Touch or mouse |
| --- | --- | --- |
| Slide | Arrows or WASD | Swipe, or tap the side you want to go to |
| Undo | Z, U or Backspace | Undo button |
| Restart | R | Restart button |
| Hint | H | Hint button |
| Pause | Esc or P | Pause button |
| Sound | M | Sound button |

## Features

- 20 levels in four chapters, one new mechanic per chapter
- Unlimited undo, move counter, par and up to three stars per level
- Hints that show the best next move from any position, or tell you that the position cannot be won any more
- Progress saved in the browser
- Works from small phones to desktop; art is drawn on canvas and sound is synthesized with WebAudio, so there are no asset files
- TypeScript with no runtime dependencies

## Run it

Needs Node.js 24.

```sh
npm install
npm run dev      # http://localhost:5182
npm test         # unit tests, including a solve of every level
npm run build    # typecheck and build into dist/
```

## How it works

**Rules as a pure function.** [`rules.ts`](src/core/rules.ts) has one main function, `move(level, state, dir)`. It never changes the state it gets: it returns a new one, together with the path travelled and a list of events such as "ember collected at step 3". Undo is therefore just a list of old states, kept in [`game.ts`](src/core/game.ts).

**Solver.** [`solver.ts`](src/core/solver.ts) runs a breadth-first search over those same states. Every move costs one, so the first win it reaches is a shortest solution, and if it runs out of new positions there is no solution. Positions are compared by a short text key made of the player, embers, blocks, cracks and holes. It is used in three places:

- **Tests.** [`levels.test.ts`](tests/levels.test.ts) solves all 20 levels and fails if one is unsolvable or if its written par is not the optimal number of moves.
- **Hints.** The search can be paused. The game gives it at most about 6 ms per frame, so the animation keeps running while it thinks.
- **Title screen.** The level playing itself behind the title is following the solver's answer.

**Animation.** The rules decide the whole move at once. [`playback.ts`](src/ui/playback.ts) then replays it over time and releases each event when the flame gets there, which triggers sparks and sound in [`board.ts`](src/ui/board.ts). A key pressed during a slide is queued and speeds up the current one.

**Light.** [`renderer.ts`](src/ui/renderer.ts) paints the board in daylight colours, then multiplies it by a small "light map" that is cold blue everywhere and warm around fires.

**Levels.** Maps are plain text in [`levels.ts`](src/core/levels.ts), with the legend in [`level.ts`](src/core/level.ts). The first level of each chapter was drawn by hand to teach its mechanic. The other maps were chosen from the output of [`mine-levels.ts`](tools/mine-levels.ts), a seeded generator that scatters pieces over hand-drawn rooms, solves the result and removes every piece that does not change par. Try it with `npm run mine -- finale 7`.

## Project structure

```
src/core/    rules, solver, levels, progress (no DOM, fully testable)
src/ui/      renderer, animation, particles, sound, input, dialogs
src/main.ts  screens, hints and the main loop
tests/       unit tests
tools/       level generator
```

## License

[MIT](LICENSE)

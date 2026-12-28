import { describe, expect, it } from 'vitest';
import { Game, starsFor } from '../src/core/game.ts';
import { LEVELS } from '../src/core/levels.ts';
import { Progress } from '../src/core/progress.ts';

const memoryStore = (initial?: string) => {
  let value = initial ?? null;
  return { getItem: () => value, setItem: (_key: string, next: string) => void (value = next) };
};

describe('Game', () => {
  it('undoes every move back to the start', () => {
    const game = new Game(LEVELS[2]!);
    const states = [game.state];
    for (const dir of ['right', 'left', 'down', 'right'] as const) {
      if (game.play(dir)) states.push(game.state);
    }
    expect(game.moves).toBe(states.length - 1);
    while (states.length > 1) {
      states.pop();
      expect(game.undo()).toBe(true);
      expect(game.state).toBe(states.at(-1));
    }
    expect(game.undo()).toBe(false);
  });

  it('does not count moves that change nothing', () => {
    const game = new Game(LEVELS[0]!);
    expect(game.play('up')).toBeNull();
    expect(game.moves).toBe(0);
  });

  it('can undo drowning', () => {
    const game = new Game(LEVELS[5]!);
    game.play('right');
    game.play('left');
    expect(game.state.status).toBe('lost');
    game.undo();
    expect(game.state.status).toBe('playing');
  });

  it('withholds the third star after a hint until the level is restarted', () => {
    const game = new Game(LEVELS[0]!);
    game.markHinted();
    game.play('right');
    game.play('down');
    expect(game.stars).toBe(2);
    game.restart();
    game.play('right');
    game.play('down');
    expect(game.stars).toBe(3);
  });

  it('rates by distance from par', () => {
    expect([10, 11, 15, 16].map((moves) => starsFor(moves, 10, false))).toEqual([3, 2, 2, 1]);
  });
});

describe('Progress', () => {
  it('keeps the best result and survives a reload', () => {
    const store = memoryStore();
    const progress = new Progress(store);
    progress.save(0, 5, 1);
    progress.save(0, 2, 3);
    progress.save(0, 9, 1);
    expect(new Progress(store).get(0)).toEqual({ moves: 2, stars: 3 });
  });

  it('opens three unfinished levels at a time', () => {
    const progress = new Progress(null);
    const open = () => LEVELS.map((_, i) => i).filter((i) => progress.isUnlocked(i));
    expect(open()).toEqual([0, 1, 2]);
    progress.save(1, 4, 3);
    expect(open()).toEqual([0, 1, 2, 3]);
    expect(progress.nextLevel(LEVELS.length)).toBe(0);
  });

  it('ignores damaged saves', () => {
    for (const bad of ['{', '{}', '[[0,null]]', '[["a",{"moves":1,"stars":3}]]', '[[0,{"moves":1,"stars":7}]]', '[null]']) {
      expect(new Progress(memoryStore(bad)).totalStars).toBe(0);
    }
  });
});

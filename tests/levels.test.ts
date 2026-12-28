import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game.ts';
import { parseLevel } from '../src/core/level.ts';
import { LEVELS } from '../src/core/levels.ts';
import { initialState } from '../src/core/rules.ts';
import { solve } from '../src/core/solver.ts';

describe('levels', () => {
  it('has 20 levels with different names and maps', () => {
    expect(LEVELS).toHaveLength(20);
    expect(new Set(LEVELS.map((l) => l.name)).size).toBe(20);
    expect(new Set(LEVELS.map((l) => l.map)).size).toBe(20);
  });

  it('introduces mechanics one chapter at a time', () => {
    const firstWith = (tiles: string) =>
      LEVELS.findIndex((l) => [...l.map].some((char) => tiles.includes(char)));
    expect(firstWith('%')).toBe(5);
    expect(firstWith('<>^v')).toBe(10);
    expect(firstWith('O')).toBe(15);
  });

  it.each(LEVELS.map((info, i) => [i + 1, info.name, info] as const))(
    'level %i, %s: is solvable and par is optimal',
    (_number, _name, info) => {
      const level = parseLevel(info.map);
      const result = solve(level, initialState(level));
      if (result.kind !== 'solved') throw new Error('Unsolvable level');
      expect(result.moves).toHaveLength(info.par);

      // Replay the solution through the real game, so solver and play cannot disagree.
      const game = new Game(info);
      for (const dir of result.moves) expect(game.play(dir)).not.toBeNull();
      expect(game.state.status).toBe('won');
      expect(game.stars).toBe(3);
    },
  );
});

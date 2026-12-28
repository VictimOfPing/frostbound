import { describe, expect, it } from 'vitest';
import { parseLevel, type Dir } from '../src/core/level.ts';
import { LEVELS } from '../src/core/levels.ts';
import { initialState, move } from '../src/core/rules.ts';
import { Search, solve, stateKey } from '../src/core/solver.ts';

const start = (map: string) => {
  const level = parseLevel(map);
  return [level, initialState(level)] as const;
};

describe('solver', () => {
  it('finds the shortest solution', () => {
    expect(solve(...start('P..*\n....\n...E'))).toEqual({ kind: 'solved', moves: ['right', 'down'] });
  });

  it('recognises an unsolvable position', () => {
    expect(solve(...start('P#*E'))).toEqual({ kind: 'unsolvable' });
  });

  it('needs no moves when the level is already won and gives up when it is lost', () => {
    const [level, state] = start('PE');
    expect(solve(level, { ...state, status: 'won' })).toEqual({ kind: 'solved', moves: [] });
    expect(solve(level, { ...state, status: 'lost' })).toEqual({ kind: 'unsolvable' });
  });

  it('gives the same answer in small slices as in one go', () => {
    const [level, state] = start(LEVELS.at(-1)!.map);
    const sliced = new Search(level, state);
    let slices = 1;
    while (!sliced.run(5)) slices++;
    expect(slices).toBeGreaterThan(1);
    expect(sliced.run(5)).toEqual(solve(level, state));
  });

  it('recognises a position reached by another route, and one that only looks alike', () => {
    const [level, state] = start('P..#E\n%..##\n...##');
    const after = (...dirs: Dir[]) =>
      stateKey(dirs.reduce((s, dir) => move(level, s, dir)!.state, state));
    expect(after('right', 'left')).toBe(stateKey(state));
    // Same square, but the cracked tile is gone.
    expect(after('down', 'right', 'up', 'left')).not.toBe(stateKey(state));
  });
});

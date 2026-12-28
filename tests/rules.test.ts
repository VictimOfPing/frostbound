import { describe, expect, it } from 'vitest';
import { parseLevel, type Dir } from '../src/core/level.ts';
import { initialState, move, type Move } from '../src/core/rules.ts';

/** Plays moves on a map and returns the last one. Fails if any of them does nothing. */
function play(map: string, ...dirs: Dir[]) {
  const level = parseLevel(map);
  let state = initialState(level);
  let last: Move | null = null;
  for (const dir of dirs) {
    last = move(level, state, dir);
    if (!last) throw new Error(`Move ${dir} did nothing`);
    state = last.state;
  }
  return { level, state, last: last!, types: last!.events.map((e) => e.type) };
}

describe('parsing', () => {
  it('rejects unknown tiles and a missing or double start and exit', () => {
    expect(() => parseLevel('P?E')).toThrow(/Unknown tile/);
    expect(() => parseLevel('..E')).toThrow(/one P/);
    expect(() => parseLevel('PPE')).toThrow(/one P/);
    expect(() => parseLevel('P..')).toThrow(/one E/);
  });

  it('treats short rows as outside the room', () => {
    const level = parseLevel('P.E\n#');
    expect(level.solid).toEqual([false, false, false, true, true, true]);
  });
});

describe('sliding', () => {
  it('slides until rock and picks up embers on the way', () => {
    const { state, last } = play('P.*.#E', 'right');
    expect(state.player).toBe(3);
    expect(state.embers).toEqual([]);
    expect(last.path).toEqual([0, 1, 2, 3]);
    expect(last.events).toEqual([{ type: 'ember', cell: 2, step: 2 }]);
  });

  it('stops at the edge of the map', () => {
    expect(play('EP..', 'right').state.player).toBe(3);
  });

  it('returns null when nothing would change', () => {
    const level = parseLevel('P#E');
    expect(move(level, initialState(level), 'right')).toBeNull();
  });

  it('never mutates the state it starts from', () => {
    const level = parseLevel('P%*O..E');
    const before = initialState(level);
    const copy = structuredClone(before);
    move(level, before, 'right');
    expect(before).toEqual(copy);
  });
});

describe('hearth', () => {
  it('is slid over while embers are left', () => {
    const { state } = play('P.E.*', 'right');
    expect(state).toMatchObject({ player: 4, status: 'playing' });
  });

  it('catches the player once all embers are collected', () => {
    const { state } = play('P*E..', 'right');
    expect(state).toMatchObject({ player: 2, status: 'won' });
  });
});

describe('cracked ice', () => {
  it('breaks behind the player and drowns them on the second pass', () => {
    expect(play('P%.#E', 'right').state).toMatchObject({ cracks: [], water: [1], status: 'playing' });
    expect(play('P%.#E', 'right', 'left').state).toMatchObject({ player: 1, status: 'lost' });
  });

  it('holds while the player is standing on it', () => {
    expect(play('P.%#E', 'right').state).toMatchObject({ player: 2, cracks: [2], water: [] });
    expect(play('P.%#E', 'right', 'left').state).toMatchObject({ player: 0, cracks: [], water: [2] });
  });

  it('allows no more moves after drowning', () => {
    const { level, state } = play('P%.#E', 'right', 'left');
    expect(move(level, state, 'right')).toBeNull();
  });
});

describe('one-way tiles', () => {
  it('can be entered along the arrow only', () => {
    expect(play('P.>.#E', 'right').state.player).toBe(3);
    const level = parseLevel('E.>P');
    expect(move(level, initialState(level), 'left')).toBeNull();
  });

  it('can be left in any direction', () => {
    expect(play('P.>#E', 'right', 'left').state.player).toBe(0);
  });
});

describe('blocks', () => {
  it('slide when hit, while the player stops next to where they were', () => {
    const { state, last } = play('P.O..#E', 'right');
    expect(state).toMatchObject({ player: 1, blocks: [4] });
    expect(last.blockPath).toEqual([2, 3, 4]);
    expect(last.events).toEqual([{ type: 'push', cell: 2, step: 1 }]);
  });

  it('can be pushed from the cell next to them', () => {
    expect(play('PO..#E', 'right').state).toMatchObject({ player: 0, blocks: [3] });
  });

  it('act as walls when they cannot move', () => {
    const { state, last } = play('P..O#E', 'right');
    expect(state).toMatchObject({ player: 2, blocks: [3] });
    expect(last.blockPath).toBeNull();
  });

  it('are stopped by other blocks, arrows and the hearth, but not by embers', () => {
    expect(play('PO.O#E', 'right').state.blocks).toEqual([2, 3]);
    expect(play('PO.<#E', 'right').state.blocks).toEqual([2]);
    expect(play('PO.E', 'right').state.blocks).toEqual([2]);
    expect(play('PO*.#E', 'right').state).toMatchObject({ blocks: [3], embers: [2] });
  });

  it('break cracked ice', () => {
    expect(play('PO%.#E', 'right').state).toMatchObject({ blocks: [3], cracks: [], water: [2] });
  });

  it('fill open water and turn it into plain ice', () => {
    const level = parseLevel('PO..#E');
    const flooded = { ...initialState(level), water: [2] };
    const plugged = move(level, flooded, 'right')!;
    expect(plugged.state).toMatchObject({ blocks: [], water: [] });
    expect(plugged.events.at(-1)).toEqual({ type: 'plug', cell: 2, step: 1 });
    expect(move(level, plugged.state, 'right')!.state).toMatchObject({ player: 3, status: 'playing' });
  });
});

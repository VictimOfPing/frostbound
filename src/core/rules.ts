import { neighbour, type Cell, type Dir, type Level } from './level.ts';

/**
 * Everything that can change during play. States are never mutated: a move returns a new one.
 * That makes undo a list of old states, and lets the solver explore without copying.
 * The cell lists are always kept sorted, so equal positions are written the same way.
 */
export interface State {
  readonly player: Cell;
  readonly embers: readonly Cell[];
  readonly blocks: readonly Cell[];
  /** Cracked tiles that still hold. */
  readonly cracks: readonly Cell[];
  /** Cracked tiles that broke. A block sliding in fills the hole and turns it into plain ice. */
  readonly water: readonly Cell[];
  readonly status: 'playing' | 'won' | 'lost';
}

/** Something that happened during a move. `step` counts the cells travelled so far. */
export interface MoveEvent {
  readonly type: 'ember' | 'crack' | 'splash' | 'plug' | 'push' | 'win';
  readonly cell: Cell;
  readonly step: number;
}

/** The next state plus what the renderer needs to animate the way there. */
export interface Move {
  readonly state: State;
  readonly dir: Dir;
  /** Cells the player crossed, including the starting one. */
  readonly path: readonly Cell[];
  /** The same for the pushed block, if any. It starts when the player reaches the end of `path`. */
  readonly blockPath: readonly Cell[] | null;
  readonly events: readonly MoveEvent[];
}

export function initialState(level: Level): State {
  return {
    player: level.start,
    embers: level.embers,
    blocks: level.blocks,
    cracks: level.cracks,
    water: [],
    status: 'playing',
  };
}

const without = (cells: readonly Cell[], cell: Cell) => cells.filter((c) => c !== cell);
const withCell = (cells: readonly Cell[], cell: Cell) => [...cells, cell].sort((a, b) => a - b);

/** Can something sliding in `dir` enter this cell, looking only at the terrain? */
function isOpen(level: Level, cell: Cell | null, dir: Dir): cell is Cell {
  if (cell === null || level.solid[cell]) return false;
  const arrow = level.oneWay.get(cell);
  return arrow === undefined || arrow === dir;
}

/** Slides the player. Returns null when the move would change nothing. */
export function move(level: Level, from: State, dir: Dir): Move | null {
  if (from.status !== 'playing') return null;

  let { player, embers, blocks, cracks, water } = from;
  let status: State['status'] = 'playing';
  const path: Cell[] = [player];
  const events: MoveEvent[] = [];
  let blockPath: Cell[] | null = null;

  /** Cracked ice carries one crossing: it breaks as soon as whatever stood on it leaves. */
  const leave = (cell: Cell, step: number) => {
    if (!cracks.includes(cell)) return;
    cracks = without(cracks, cell);
    water = withCell(water, cell);
    events.push({ type: 'crack', cell, step });
  };

  while (status === 'playing') {
    const next = neighbour(level, player, dir);
    if (next !== null && blocks.includes(next)) {
      blockPath = slideBlock(next);
      break;
    }
    if (!isOpen(level, next, dir)) break;

    leave(player, path.length);
    player = next;
    path.push(player);
    const step = path.length - 1;

    if (embers.includes(player)) {
      embers = without(embers, player);
      events.push({ type: 'ember', cell: player, step });
    }
    if (water.includes(player)) {
      status = 'lost';
      events.push({ type: 'splash', cell: player, step });
    } else if (player === level.exit && embers.length === 0) {
      // Once lit, the hearth catches the player. Until then it is just another tile to slide over.
      status = 'won';
      events.push({ type: 'win', cell: player, step });
    }
  }

  /** A block slides by the same rules, but the hearth and other blocks stop it. */
  function slideBlock(start: Cell): Cell[] | null {
    const slide: Cell[] = [start];
    const firstStep = path.length - 1;
    let block = start;
    blocks = without(blocks, start);
    for (;;) {
      const next = neighbour(level, block, dir);
      if (!isOpen(level, next, dir) || next === level.exit || blocks.includes(next)) break;
      if (slide.length === 1) events.push({ type: 'push', cell: start, step: firstStep });
      leave(block, firstStep + slide.length);
      block = next;
      slide.push(block);
      if (water.includes(block)) {
        water = without(water, block);
        events.push({ type: 'plug', cell: block, step: firstStep + slide.length - 1 });
        return slide;
      }
    }
    blocks = withCell(blocks, block);
    return slide.length > 1 ? slide : null;
  }

  if (path.length === 1 && !blockPath) return null;
  return { state: { player, embers, blocks, cracks, water, status }, dir, path, blockPath, events };
}

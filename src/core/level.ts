/**
 * Levels are written as text maps, one character per cell:
 *
 *   #  rock             .  ice            P  player start
 *   *  ember            E  hearth (exit)  %  cracked ice
 *   O  sliding block    ^ v < >  one-way  (space)  nothing, outside the room
 */
export type Dir = 'up' | 'down' | 'left' | 'right';

export const DIRS: readonly Dir[] = ['up', 'right', 'down', 'left'];

export const DELTA: Readonly<Record<Dir, readonly [dx: number, dy: number]>> = {
  up: [0, -1],
  right: [1, 0],
  down: [0, 1],
  left: [-1, 0],
};

const ARROWS: Readonly<Record<string, Dir>> = { '^': 'up', v: 'down', '<': 'left', '>': 'right' };

/** A cell is a single number: y * width + x. It makes states small and cheap to compare. */
export type Cell = number;

/** The parts of a level that never change while playing. */
export interface Level {
  readonly width: number;
  readonly height: number;
  /** solid[cell] is true for rock and for anything outside the room. */
  readonly solid: readonly boolean[];
  /** oneWay[cell] is the only direction in which that cell can be entered. */
  readonly oneWay: ReadonlyMap<Cell, Dir>;
  readonly exit: Cell;
  readonly start: Cell;
  readonly embers: readonly Cell[];
  readonly blocks: readonly Cell[];
  readonly cracks: readonly Cell[];
}

export function parseLevel(map: string): Level {
  const rows = map.replace(/^\n+|\s+$/g, '').split('\n');
  const height = rows.length;
  const width = Math.max(...rows.map((row) => row.length));

  const solid: boolean[] = [];
  const oneWay = new Map<Cell, Dir>();
  const starts: Cell[] = [];
  const exits: Cell[] = [];
  const embers: Cell[] = [];
  const blocks: Cell[] = [];
  const cracks: Cell[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = y * width + x;
      const char = rows[y]?.[x] ?? ' ';
      solid.push(char === '#' || char === ' ');
      const arrow = ARROWS[char];
      if (arrow) oneWay.set(cell, arrow);
      else if (char === 'P') starts.push(cell);
      else if (char === 'E') exits.push(cell);
      else if (char === '*') embers.push(cell);
      else if (char === 'O') blocks.push(cell);
      else if (char === '%') cracks.push(cell);
      else if (!'#. '.includes(char)) throw new Error(`Unknown tile "${char}" at ${x},${y}`);
    }
  }

  const [start] = starts;
  const [exit] = exits;
  if (start === undefined || starts.length > 1) throw new Error('A level needs exactly one P');
  if (exit === undefined || exits.length > 1) throw new Error('A level needs exactly one E');
  return { width, height, solid, oneWay, exit, start, embers, blocks, cracks };
}

/** The neighbouring cell in a direction, or null at the edge of the map. */
export function neighbour(level: Level, cell: Cell, dir: Dir): Cell | null {
  const [dx, dy] = DELTA[dir];
  const x = (cell % level.width) + dx;
  const y = Math.floor(cell / level.width) + dy;
  return x < 0 || y < 0 || x >= level.width || y >= level.height ? null : y * level.width + x;
}

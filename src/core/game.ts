import { parseLevel, type Dir, type Level } from './level.ts';
import type { LevelInfo } from './levels.ts';
import { initialState, move, type Move, type State } from './rules.ts';

export type Stars = 0 | 1 | 2 | 3;

/** One attempt at a level: the current state and every state before it. */
export class Game {
  readonly info: LevelInfo;
  readonly level: Level;
  private history: State[];
  private hinted = false;

  constructor(info: LevelInfo) {
    this.info = info;
    this.level = parseLevel(info.map);
    this.history = [initialState(this.level)];
  }

  get state(): State {
    return this.history[this.history.length - 1]!;
  }

  /** Undone moves do not count, so this is simply how long the history is. */
  get moves(): number {
    return this.history.length - 1;
  }

  get usedHint(): boolean {
    return this.hinted;
  }

  play(dir: Dir): Move | null {
    const result = move(this.level, this.state, dir);
    if (result) this.history.push(result.state);
    return result;
  }

  undo(): boolean {
    if (this.moves === 0) return false;
    this.history.pop();
    return true;
  }

  restart(): void {
    this.history = [initialState(this.level)];
    this.hinted = false;
  }

  /** Remembers that a move was given away. Restarting clears it. */
  markHinted(): void {
    this.hinted = true;
  }

  get stars(): Stars {
    return this.state.status === 'won' ? starsFor(this.moves, this.info.par, this.hinted) : 0;
  }
}

/** Three stars for an optimal solution without hints, two for coming close, one for finishing. */
export function starsFor(moves: number, par: number, hinted: boolean): Stars {
  if (moves <= par && !hinted) return 3;
  return moves <= Math.ceil(par * 1.5) ? 2 : 1;
}

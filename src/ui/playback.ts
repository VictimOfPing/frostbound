import type { Cell } from '../core/level.ts';
import type { Move, MoveEvent, State } from '../core/rules.ts';

/** What the renderer shows at one instant. Positions are in cells and can be fractional. */
export interface View {
  readonly player: { readonly x: number; readonly y: number };
  readonly blocks: readonly { readonly x: number; readonly y: number }[];
  readonly embers: readonly Cell[];
  readonly cracks: readonly Cell[];
  readonly water: readonly Cell[];
  readonly status: State['status'];
}

export function viewOf(state: State, width: number): View {
  const at = (cell: Cell) => ({ x: cell % width, y: Math.floor(cell / width) });
  return { ...state, player: at(state.player), blocks: state.blocks.map(at) };
}

const PLAYER_BASE_MS = 70;
const PLAYER_MS_PER_CELL = 42;
const BLOCK_BASE_MS = 110;
const BLOCK_MS_PER_CELL = 45;

/**
 * Plays a finished move back over time. The rules have already decided the outcome: this only
 * works out how far along the path things are, and which events are due.
 */
export class Playback {
  readonly move: Move;
  private readonly before: State;
  private readonly width: number;
  private readonly playerSteps: number;
  private readonly blockSteps: number;
  private readonly playerMs: number;
  private readonly blockMs: number;
  private time = 0;
  private fired = 0;

  constructor(before: State, move: Move, width: number) {
    this.before = before;
    this.move = move;
    this.width = width;
    this.playerSteps = move.path.length - 1;
    this.blockSteps = move.blockPath ? move.blockPath.length - 1 : 0;
    this.playerMs = this.playerSteps ? PLAYER_BASE_MS + PLAYER_MS_PER_CELL * this.playerSteps : 0;
    this.blockMs = this.blockSteps ? BLOCK_BASE_MS + BLOCK_MS_PER_CELL * this.blockSteps : 0;
  }

  get done(): boolean {
    return this.time >= this.playerMs + this.blockMs;
  }

  /** True while the player itself is still sliding, as opposed to the block it pushed. */
  get playerMoving(): boolean {
    return this.time < this.playerMs;
  }

  /** Moves time forward and returns the events that happened meanwhile. */
  advance(ms: number): readonly MoveEvent[] {
    this.time += ms;
    const { events } = this.move;
    const from = this.fired;
    while (this.fired < events.length && events[this.fired]!.step <= this.step + 1e-6) this.fired++;
    return events.slice(from, this.fired);
  }

  /** Cells travelled so far: first the player's, then the block's. */
  private get step(): number {
    if (this.done) return this.playerSteps + this.blockSteps;
    if (this.playerMoving) return this.playerSteps * (this.time / this.playerMs) ** 1.25;
    const t = (this.time - this.playerMs) / this.blockMs;
    return this.playerSteps + this.blockSteps * (1 - (1 - t) ** 2);
  }

  view(): View {
    const { path, blockPath } = this.move;
    let { embers, cracks, water, blocks } = this.before;
    let plugged = false;
    for (const { type, cell } of this.move.events.slice(0, this.fired)) {
      if (type === 'ember') embers = embers.filter((c) => c !== cell);
      if (type === 'crack') {
        cracks = cracks.filter((c) => c !== cell);
        water = [...water, cell];
      }
      if (type === 'plug') {
        water = water.filter((c) => c !== cell);
        plugged = true;
      }
    }
    if (blockPath) blocks = blocks.filter((c) => c !== blockPath[0]);

    const resting = viewOf({ ...this.before, embers, cracks, water, blocks }, this.width);
    const moving = blockPath && !plugged ? [this.along(blockPath, this.step - this.playerSteps)] : [];
    return {
      ...resting,
      player: this.along(path, this.step),
      blocks: [...resting.blocks, ...moving],
      status: this.done ? this.move.state.status : 'playing',
    };
  }

  private along(path: readonly Cell[], step: number): { x: number; y: number } {
    const s = Math.max(0, Math.min(step, path.length - 1));
    const a = path[Math.floor(s)]!;
    const b = path[Math.ceil(s)]!;
    const t = s - Math.floor(s);
    const w = this.width;
    const ay = Math.floor(a / w);
    const by = Math.floor(b / w);
    return { x: (a % w) + ((b % w) - (a % w)) * t, y: ay + (by - ay) * t };
  }
}

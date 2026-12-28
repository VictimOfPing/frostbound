import { DIRS, type Dir, type Level } from './level.ts';
import { move, type State } from './rules.ts';

export type SearchResult =
  | { readonly kind: 'solved'; readonly moves: readonly Dir[] }
  | { readonly kind: 'unsolvable' };

interface Node {
  readonly state: State;
  readonly parent: Node | null;
  readonly dir: Dir | null;
}

/** Two states with the same key are the same position. */
export function stateKey(state: State): string {
  return [state.player, state.embers, state.blocks, state.cracks, state.water].join('|');
}

/**
 * Breadth-first search over game states.
 *
 * Every move costs 1, so positions are visited in order of distance and the first win found is
 * an optimal solution. The set of reachable positions is finite, so if the queue runs empty
 * there is no solution at all.
 *
 * The search can be paused: `run(n)` looks at n positions and returns null if there is more to
 * do. The game calls it once per frame, so a hint never freezes the animation.
 */
export class Search {
  private readonly level: Level;
  private readonly queue: Node[];
  private readonly seen: Set<string>;
  private head = 0;
  private result: SearchResult | null = null;

  constructor(level: Level, from: State) {
    this.level = level;
    this.queue = [{ state: from, parent: null, dir: null }];
    this.seen = new Set([stateKey(from)]);
    if (from.status === 'won') this.result = { kind: 'solved', moves: [] };
    if (from.status === 'lost') this.result = { kind: 'unsolvable' };
  }

  /** How many different positions have been discovered so far. */
  get size(): number {
    return this.seen.size;
  }

  run(budget: number): SearchResult | null {
    for (let i = 0; i < budget && !this.result; i++) {
      // A moving head index instead of queue.shift(), which would be O(n) on every step.
      const node = this.queue[this.head++];
      if (!node) this.result = { kind: 'unsolvable' };
      else this.expand(node);
    }
    return this.result;
  }

  private expand(node: Node): void {
    for (const dir of DIRS) {
      const next = move(this.level, node.state, dir)?.state;
      if (!next || next.status === 'lost') continue;
      const child: Node = { state: next, parent: node, dir };
      if (next.status === 'won') {
        this.result = { kind: 'solved', moves: movesTo(child) };
        return;
      }
      const key = stateKey(next);
      if (this.seen.has(key)) continue;
      this.seen.add(key);
      this.queue.push(child);
    }
  }
}

/** Walks the parent links back to the start to recover the moves. */
function movesTo(node: Node): Dir[] {
  const moves: Dir[] = [];
  for (let n: Node | null = node; n?.dir; n = n.parent) moves.push(n.dir);
  return moves.reverse();
}

/** Runs a search to the end in one go. Used by the tests and the level tool. */
export function solve(level: Level, from: State): SearchResult {
  const search = new Search(level, from);
  let result = search.run(Infinity);
  while (!result) result = search.run(Infinity);
  return result;
}

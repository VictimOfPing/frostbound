import type { Stars } from './game.ts';

const KEY = 'frostbound.progress.v1';

/** How many unfinished levels are open at a time, so one hard level never blocks the game. */
const OPEN_AHEAD = 3;

export interface LevelRecord {
  readonly moves: number;
  readonly stars: Stars;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Best result per level, saved in localStorage. Works without saving if storage is blocked. */
export class Progress {
  private readonly store: Store | null;
  private readonly records: Map<number, LevelRecord>;

  constructor(store: Store | null) {
    this.store = store;
    this.records = read(store);
  }

  get(index: number): LevelRecord | undefined {
    return this.records.get(index);
  }

  get totalStars(): number {
    return [...this.records.values()].reduce((sum, record) => sum + record.stars, 0);
  }

  isUnlocked(index: number): boolean {
    let unfinishedBefore = 0;
    for (let i = 0; i < index; i++) if (!this.records.has(i)) unfinishedBefore++;
    return this.records.has(index) || unfinishedBefore < OPEN_AHEAD;
  }

  /** The first unfinished level, or 0 when everything is done. */
  nextLevel(count: number): number {
    for (let i = 0; i < count; i++) if (!this.records.has(i)) return i;
    return 0;
  }

  /** Moves and stars are kept separately: the shortest run may have been a hinted one. */
  save(index: number, moves: number, stars: Stars): void {
    const old = this.records.get(index);
    this.records.set(index, {
      moves: Math.min(moves, old?.moves ?? Infinity),
      stars: Math.max(stars, old?.stars ?? 0) as Stars,
    });
    try {
      this.store?.setItem(KEY, JSON.stringify([...this.records]));
    } catch {
      // Storage full or blocked: the game goes on, only this save is lost.
    }
  }
}

function read(store: Store | null): Map<number, LevelRecord> {
  const records = new Map<number, LevelRecord>();
  try {
    const data: unknown = JSON.parse(store?.getItem(KEY) ?? '[]');
    if (!Array.isArray(data)) return records;
    for (const [index, record] of data as [unknown, Partial<LevelRecord> | null][]) {
      const { moves, stars } = record ?? {};
      if (!Number.isInteger(index) || !Number.isInteger(moves)) continue;
      if (stars !== 1 && stars !== 2 && stars !== 3) continue;
      records.set(index as number, { moves: moves as number, stars });
    }
  } catch {
    // Damaged data: start fresh.
  }
  return records;
}

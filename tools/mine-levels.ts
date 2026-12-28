/**
 * Level search tool: `npm run mine -- <recipe> [seed] [attempts]`
 *
 * Scatters pieces over a hand-drawn room, solves the result, and keeps the few candidates where
 * the pieces matter. It only proposes: the levels in src/core/levels.ts were picked from its
 * output by hand, ordered and named.
 */
import { parseLevel } from '../src/core/level.ts';
import { initialState, move } from '../src/core/rules.ts';
import { solve, Search } from '../src/core/solver.ts';

interface Recipe {
  readonly room: string;
  /** How many of each tile to scatter over the free cells. */
  readonly pieces: Readonly<Record<string, number>>;
  readonly par: readonly [min: number, max: number];
}

const ROOMS = {
  small: `
#######
#.....#
#.....#
#.....#
#.....#
#.....#
#######`,
  notch: `
 ######
##....##
#......#
#......#
#......#
##....##
 ######`,
  tall: `
#######
#.....#
#.....##
#......#
#......#
##.....#
 #.....#
 #######`,
  cross: `
  #####
  #...#
###...###
#.......#
#.......#
#.......#
###...###
  #...#
  #####`,
  hall: `
#########
#.......#
#.......#
#.......#
#.......#
#.......#
#.......#
#########`,
  bend: `
######
#....#
#....####
#.......#
#.......#
#.......#
####....#
   #....#
   ######`,
  arch: `
 #######
##.....##
#.......#
#.......#
#...#...#
#..###..#
#..# #..#
#### ####`,
  big: `
#########
#.......#
#.......#
#.......#
#.......#
#.......#
#.......#
#.......#
#.......#
#########`,
};

const RECIPES: Readonly<Record<string, Recipe>> = {
  gentle: { room: ROOMS.small, pieces: { '#': 3, '*': 1 }, par: [4, 4] },
  first: { room: ROOMS.small, pieces: { '#': 3, '*': 1 }, par: [4, 6] },
  walls: { room: ROOMS.tall, pieces: { '#': 5, '*': 2 }, par: [7, 9] },
  walls2: { room: ROOMS.cross, pieces: { '#': 5, '*': 3 }, par: [8, 11] },
  thin: { room: ROOMS.small, pieces: { '#': 3, '*': 2, '%': 3 }, par: [5, 6] },
  cracks: { room: ROOMS.notch, pieces: { '#': 3, '*': 2, '%': 5 }, par: [6, 8] },
  cracks2: { room: ROOMS.bend, pieces: { '#': 4, '*': 3, '%': 7 }, par: [8, 11] },
  cracks3: { room: ROOMS.arch, pieces: { '#': 3, '*': 3, '%': 8 }, par: [9, 12] },
  vane: { room: ROOMS.notch, pieces: { '#': 2, '*': 2, '^': 1, '>': 1, '<': 1 }, par: [5, 6] },
  arrows: { room: ROOMS.small, pieces: { '#': 2, '*': 2, '^': 1, v: 1, '<': 1, '>': 1 }, par: [6, 9] },
  arrows2: { room: ROOMS.hall, pieces: { '#': 4, '*': 3, '^': 2, v: 1, '<': 1, '>': 2 }, par: [9, 12] },
  arrows3: { room: ROOMS.cross, pieces: { '#': 3, '*': 3, '^': 1, v: 1, '<': 1, '>': 1, '%': 5 }, par: [9, 13] },
  shove: { room: ROOMS.small, pieces: { '#': 2, '*': 2, O: 1 }, par: [5, 7] },
  plug: { room: ROOMS.bend, pieces: { '#': 3, '*': 2, O: 2, '%': 5 }, par: [8, 11] },
  blocks: { room: ROOMS.notch, pieces: { '#': 2, '*': 2, O: 1 }, par: [6, 9] },
  blocks2: { room: ROOMS.tall, pieces: { '#': 3, '*': 2, O: 2 }, par: [8, 11] },
  blocks3: { room: ROOMS.hall, pieces: { '#': 3, '*': 3, O: 2, '%': 5 }, par: [9, 13] },
  finale: { room: ROOMS.big, pieces: { '#': 6, '*': 4, O: 2, '%': 5, '^': 1, v: 1, '<': 1, '>': 1 }, par: [12, 16] },
};

/** Small seeded generator (mulberry32), so every run can be repeated. */
function randomFrom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function scatter(recipe: Recipe, random: () => number): string {
  const chars = [...recipe.room];
  const free = chars.flatMap((char, i) => (char === '.' ? [i] : []));
  for (const [char, count] of Object.entries({ P: 1, E: 1, ...recipe.pieces })) {
    for (let i = 0; i < count; i++) {
      const [index] = free.splice(Math.floor(random() * free.length), 1);
      if (index !== undefined) chars[index] = char;
    }
  }
  return chars.join('');
}

/** Number of moves in the best solution, or Infinity. */
function parOf(map: string): number {
  const level = parseLevel(map);
  const result = solve(level, initialState(level));
  return result.kind === 'solved' ? result.moves.length : Infinity;
}

/** Turns every piece that does not affect par back into plain ice, so nothing left is filler. */
function prune(map: string, room: string, par: number): string {
  let pruned = map;
  for (let i = 0; i < room.length; i++) {
    // Only what was scattered on free ice is a candidate: the outline of the room stays.
    if (room[i] !== '.' || !'#%^v<>O'.includes(pruned[i]!)) continue;
    const simpler = pruned.slice(0, i) + '.' + pruned.slice(i + 1);
    if (parOf(simpler) === par) pruned = simpler;
  }
  return pruned;
}

/** Pushes and filled holes along the best solution, and how many positions the search saw. */
function describe(map: string): { pushes: number; plugs: number; positions: number; text: string } {
  const level = parseLevel(map);
  const search = new Search(level, initialState(level));
  const result = search.run(Infinity);
  let state = initialState(level);
  let pushes = 0;
  let plugs = 0;
  const moves = result?.kind === 'solved' ? result.moves : [];
  for (const dir of moves) {
    const next = move(level, state, dir)!;
    pushes += next.events.filter((e) => e.type === 'push').length;
    plugs += next.events.filter((e) => e.type === 'plug').length;
    state = next.state;
  }
  return { pushes, plugs, positions: search.size, text: moves.map((m) => m[0]).join('') };
}

const [name = 'first', seed = '1', attempts = '20000'] = process.argv.slice(2);
const recipe = RECIPES[name];
if (!recipe) throw new Error(`Unknown recipe. Try: ${Object.keys(RECIPES).join(', ')}`);

const random = randomFrom(Number(seed));
const kinds = Object.keys(recipe.pieces).filter((kind) => kind !== '#' && kind !== '*');
const found: { map: string; par: number; score: number; note: string }[] = [];

for (let i = 0; i < Number(attempts); i++) {
  const raw = scatter(recipe, random);
  const par = parOf(raw);
  if (par < recipe.par[0] || par > recipe.par[1]) continue;
  const map = prune(raw, recipe.room, par);
  const special = [...map].filter((char) => '%^v<>O'.includes(char)).length;
  if (kinds.length > 0 && special < 2 && !map.includes('O')) continue;
  if (kinds.includes('O') && !map.includes('O')) continue;
  const { pushes, plugs, positions, text } = describe(map);
  if (map.includes('O') && pushes < 2) continue;
  found.push({
    map,
    par,
    score: par + special * 0.5 + pushes * 0.5 + plugs * 2 + Math.log2(positions) * 0.5,
    note: `par ${par}  pushes ${pushes}  plugs ${plugs}  positions ${positions}  ${text}`,
  });
}

found.sort((a, b) => b.score - a.score);
for (const { map, note } of found.slice(0, 6)) console.log(`${map}\n${note}\n`);
console.log(`${found.length} candidates from ${attempts} attempts`);

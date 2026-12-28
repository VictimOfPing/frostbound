/**
 * The 20 levels. The tile legend is in level.ts.
 *
 * `par` is the length of the shortest solution. It is not trusted: tests/levels.test.ts solves
 * every map and fails if a level cannot be finished or if its par is not optimal.
 */
export interface LevelInfo {
  readonly name: string;
  readonly par: number;
  /** One line shown under the board when a level brings something new. */
  readonly tip?: string;
  readonly map: string;
}

export const LEVELS: readonly LevelInfo[] = [
  // --- Rock ---
  {
    name: 'First Slide',
    par: 2,
    tip: 'You slide until something stops you. Collect the ember, then enter the hearth.',
    map: `
#######
#P...*#
#.....#
#.....#
#.....#
#....E#
#######`,
  },
  {
    name: 'Long Way Round',
    par: 4,
    tip: 'The hearth only catches you once every ember is collected.',
    map: `
#######
#.E#..#
#.....#
#..P..#
#..*..#
#.....#
#######`,
  },
  {
    name: 'Cold Corner',
    par: 6,
    map: `
#######
#.....#
##..P*#
#....##
#.....#
#.#.E.#
#######`,
  },
  {
    name: 'Four Stones',
    par: 6,
    map: `
#######
#..#..#
#.....#
#.P...#
#.*.E.#
#...#.#
#######`,
  },
  {
    name: 'Drift',
    par: 9,
    map: `
#######
#..#..#
#...P.##
#......#
#......#
##.*...#
 #E.#.*#
 #######`,
  },

  // --- Cracked ice ---
  {
    name: 'Thin Ice',
    par: 4,
    tip: 'Cracked ice carries you once, then it is open water. Water puts you out.',
    map: `
#######
#P.%.*#
#.....#
#E#####
#######`,
  },
  {
    name: 'No Way Back',
    par: 6,
    map: `
#######
#....##
#.P...#
#.*...#
#*%...#
#%...E#
#######`,
  },
  {
    name: 'Mirror Pond',
    par: 8,
    map: `
 ######
##....##
#%...P%#
#*#...*#
#%E...%#
##....##
 ######`,
  },
  {
    name: 'Three Planks',
    par: 11,
    map: `
######
#.*.##
#....####
#%%%P..*#
#.E.....#
#.*#....#
####....#
   #....#
   ######`,
  },
  {
    name: 'The Arch',
    par: 12,
    map: `
 #######
##..*.%##
#.%..#E.#
#...%.*.#
#...#.P.#
#..####.#
#..# #.*#
#### ####`,
  },

  // --- One-way tiles ---
  {
    name: 'Windward',
    par: 3,
    tip: 'Arrows let you in from one side only. From any other side they are a wall.',
    map: `
#######
#P.>.*#
#.....#
#.#.E##
#######`,
  },
  {
    name: 'Weathervane',
    par: 6,
    map: `
 ######
##....##
#..E>*.#
#.<...P#
#...^.*#
##....##
 ######`,
  },
  {
    name: 'Turnstile',
    par: 9,
    map: `
#######
#<....#
#...*v#
#...*^#
#.P.#.#
#>...E#
#######`,
  },
  {
    name: 'Crosswinds',
    par: 12,
    map: `
#########
##.*..^.#
#.>..#..#
#.....*.#
#..<E...#
#P*.>..^#
#.....#.#
#########`,
  },
  {
    name: 'Compass Room',
    par: 13,
    map: `
  #####
  #..##
###..*###
#...#%Pv#
#.<*.*.E#
#..%....#
###..^###
  #...#
  #####`,
  },

  // --- Sliding blocks ---
  {
    name: 'Shove',
    par: 3,
    tip: 'Run into a block to send it sliding. Then use it as a wall.',
    map: `
#######
#P.O..#
#...*.#
#.....#
#...E.#
#######`,
  },
  {
    name: 'Moving Day',
    par: 7,
    map: `
#######
#.*.P.#
#*E...#
#...O.#
##....#
#.....#
#######`,
  },
  {
    name: 'Cornerstone',
    par: 9,
    map: `
 ######
##....##
#......#
##.OP..#
#...*.*#
###..E##
 ######`,
  },
  {
    name: 'Stepping Stone',
    par: 11,
    tip: 'A block that slides into open water fills the hole for good.',
    map: `
######
#...E#
#....####
##.O%.*.#
#..O%...#
#.%.*P..#
#####...#
   #....#
   ######`,
  },
  {
    name: 'Last Light',
    par: 16,
    map: `
#########
#.*..<..#
#...#...#
#..#E..##
#.*.%..*#
#^...#.%#
#..OO...#
#...*..P#
#.v...%.#
#########`,
  },
];

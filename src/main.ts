import { Game } from './core/game.ts';
import type { Dir } from './core/level.ts';
import { LEVELS } from './core/levels.ts';
import { Progress } from './core/progress.ts';
import { initialState, move } from './core/rules.ts';
import { Search, solve, type SearchResult } from './core/solver.ts';
import { Sound } from './ui/audio.ts';
import { Board } from './ui/board.ts';
import { icon, type IconName } from './ui/icons.ts';
import { listen, type Command } from './ui/input.ts';
import { renderLevelSelect } from './ui/level-select.ts';
import { Panel } from './ui/panel.ts';
import { Snow } from './ui/particles.ts';
import { Renderer } from './ui/renderer.ts';

type ScreenName = 'title' | 'levels' | 'game';

const MUTE_KEY = 'frostbound.muted';
/** Time per frame the hint search may use. A frame lasts 16 ms, so drawing stays smooth. */
const SEARCH_MS = 6;
const DEMO_LEVEL = 7;
const DEMO_PAUSE = 0.55;

const find = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** localStorage, or null where the browser blocks it. */
function openStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const storage = openStorage();
const progress = new Progress(storage);
const sound = new Sound(storage?.getItem(MUTE_KEY) === '1');
const renderer = new Renderer(find<HTMLCanvasElement>('scene'));
const snow = new Snow();
const panel = new Panel();

let screen: ScreenName = 'title';
let levelIndex = 0;
let board = new Board(new Game(LEVELS[0]!), sound);
let search: Search | null = null;
/** The panel that follows a win or a loss, after a moment to enjoy the scene. */
let panelTimer = 0;

// --- Screens -----------------------------------------------------------------------------------

function show(next: ScreenName): void {
  screen = next;
  document.body.dataset.screen = next;
  window.clearTimeout(panelTimer);
  search = null;
  if (next === 'levels') {
    renderLevelSelect(find('chapters'), LEVELS, progress, startLevel);
    find('total-stars').innerHTML = `${progress.totalStars} / ${LEVELS.length * 3} ${icon('star')}`;
  }
  if (next === 'title') {
    const started = progress.totalStars > 0;
    find('play').textContent = started ? `Play level ${progress.nextLevel(LEVELS.length) + 1}` : 'Play';
  }
}

function startLevel(index: number): void {
  levelIndex = index;
  const info = LEVELS[index]!;
  board = new Board(new Game(info), sound);
  board.onSettled = afterMove;
  find('level-name').textContent = `${index + 1}. ${info.name}`;
  find('par').textContent = String(info.par);
  show('game');
  refresh();
}

/** Brings the numbers, buttons and message under the board up to date. */
function refresh(): void {
  const { game } = board;
  const best = progress.get(levelIndex)?.moves;
  find('moves').textContent = String(game.moves);
  find('best').textContent = best === undefined ? '-' : String(best);
  find<HTMLButtonElement>('undo').disabled = game.moves === 0;
  find<HTMLButtonElement>('restart').disabled = game.moves === 0;
  say(game.moves === 0 ? (game.info.tip ?? '') : '');
}

function say(text: string, warning = false): void {
  const message = find('message');
  message.textContent = text;
  message.classList.toggle('warn', warning);
}

// --- Playing -----------------------------------------------------------------------------------

function slide(dir: Dir): void {
  if (screen !== 'game' || panel.open) return;
  search = null;
  board.slide(dir);
}

function afterMove(): void {
  const { game } = board;
  if (game.state.status === 'won') progress.save(levelIndex, game.moves, game.stars);
  refresh();
  if (game.state.status === 'won') {
    panelTimer = window.setTimeout(showWin, 1100);
  } else if (game.state.status === 'lost') {
    panelTimer = window.setTimeout(showLoss, 800);
  }
}

function undo(): void {
  // A finished level stays finished: from there you go on or play it again.
  if (board.game.state.status === 'won') return;
  window.clearTimeout(panelTimer);
  search = null;
  if (board.undo()) sound.undo();
  refresh();
}

function restart(): void {
  window.clearTimeout(panelTimer);
  search = null;
  board.restart();
  sound.undo();
  refresh();
}

function askHint(): void {
  if (board.busy || board.game.state.status !== 'playing' || search) return;
  search = new Search(board.game.level, board.game.state);
}

function showHint(result: SearchResult): void {
  const { game } = board;
  if (result.kind === 'unsolvable') {
    say('The hearth is out of reach from here. Undo a few moves or restart.', true);
    return;
  }
  const dir = result.moves[0]!;
  const left = result.moves.length;
  const preview = move(game.level, game.state, dir)!;
  // A pushed block may leave the player where it is, so the arrow then shows the block's way.
  board.hint = preview.path.length > 1 ? preview.path : preview.blockPath;
  game.markHinted();
  say(`Slide ${dir}. ${left === 1 ? 'That is the last move.' : `${left} moves to go.`}`);
}

// --- Panels ------------------------------------------------------------------------------------

const levelsAction = { label: 'All levels', run: () => show('levels') };
const restartAction = { label: 'Restart', run: restart };

function showPause(): void {
  if (panel.open || board.game.state.status !== 'playing') return;
  panel.show({
    title: 'Paused',
    text: `Level ${levelIndex + 1}, ${board.game.info.name}`,
    actions: [
      { label: 'Resume', run: () => {} },
      restartAction,
      { label: sound.muted ? 'Turn sound on' : 'Turn sound off', run: toggleMute },
      levelsAction,
    ],
    onEscape: () => {},
  });
}

function showWin(): void {
  const { game } = board;
  const { par } = game.info;
  const extra = game.moves - par;
  const again = { label: 'Play again', run: restart };
  const next = { label: 'Next level', run: () => startLevel(levelIndex + 1) };
  const isLast = levelIndex === LEVELS.length - 1;

  let text = `${game.moves} moves, and par is ${par}.`;
  if (extra === 0) text = `${par} moves. It cannot be done in fewer.`;
  if (extra === 0 && game.usedHint) text += '\nSolve it without hints for the third star.';
  if (isLast) text += `\nThat was the last level. You have ${progress.totalStars} of ${LEVELS.length * 3} stars.`;

  panel.show({
    title: 'The hearth is lit',
    text,
    stars: game.stars,
    actions: isLast ? [levelsAction, again] : [next, again, levelsAction],
    onEscape: levelsAction.run,
  });
  for (let i = 0; i < game.stars; i++) window.setTimeout(() => sound.star(i), 200 + i * 180);
}

function showLoss(): void {
  panel.show({
    title: 'The water put you out',
    text: 'Broken ice does not carry you a second time.',
    actions: [{ label: 'Undo last move', run: undo }, restartAction, levelsAction],
    onEscape: undo,
  });
}

// --- Input -------------------------------------------------------------------------------------

function toggleMute(): void {
  sound.muted = !sound.muted;
  try {
    storage?.setItem(MUTE_KEY, sound.muted ? '1' : '0');
  } catch {
    // Not saved, but the setting still holds for this visit.
  }
  showMute();
}

function showMute(): void {
  const button = find('mute');
  button.innerHTML = icon(sound.muted ? 'muted' : 'sound');
  button.setAttribute('aria-label', sound.muted ? 'Turn sound on' : 'Turn sound off');
}

const COMMANDS: Readonly<Record<Command, () => void>> = {
  undo,
  restart,
  hint: askHint,
  pause: showPause,
  mute: toggleMute,
};

function runCommand(command: Command): void {
  if (command === 'mute') return toggleMute();
  if (screen === 'levels' && command === 'pause') return show('title');
  if (screen !== 'game') return;
  if (panel.open) {
    if (command === 'pause') return panel.escape();
    // Undo and restart also work straight from the lose panel.
    if (board.game.state.status !== 'lost' || (command !== 'undo' && command !== 'restart')) return;
    panel.close();
  }
  COMMANDS[command]();
}

document.querySelectorAll<HTMLElement>('[data-icon]').forEach((element) => {
  element.innerHTML = icon(element.dataset.icon as IconName);
});
showMute();

const onClick = (id: string, run: () => void) => find(id).addEventListener('click', run);
onClick('play', () => startLevel(progress.nextLevel(LEVELS.length)));
onClick('open-levels', () => show('levels'));
onClick('levels-back', () => show('title'));
onClick('to-levels', () => show('levels'));
for (const command of ['undo', 'restart', 'hint', 'pause', 'mute'] as const) {
  onClick(command, () => runCommand(command));
}

listen(find('board'), {
  onMove: slide,
  onCommand: runCommand,
  playerPosition: () => {
    const { level, state } = board.game;
    const { cell, x, y } = Renderer.layout(level, find('board').getBoundingClientRect());
    return {
      x: x + ((state.player % level.width) + 0.5) * cell,
      y: y + (Math.floor(state.player / level.width) + 0.5) * cell,
    };
  },
});

document.addEventListener('pointerdown', () => sound.unlock());
document.addEventListener('keydown', () => sound.unlock());
document.addEventListener('click', (event) => {
  if (event.target instanceof Element && event.target.closest('button')) sound.click();
});
window.addEventListener('resize', () => renderer.resize());

// --- Title screen demo -------------------------------------------------------------------------

/** The solver plays one level over and over behind the title. */
const demo = new Board(new Game(LEVELS[DEMO_LEVEL]!), null);
const demoResult = solve(demo.game.level, initialState(demo.game.level));
const demoMoves = demoResult.kind === 'solved' ? demoResult.moves : [];
let demoWait = 1;

function updateDemo(dt: number): void {
  demo.update(dt);
  if (demo.busy) return;
  demoWait -= dt;
  if (demoWait > 0) return;
  const next = demoMoves[demo.game.moves];
  if (next) demo.slide(next);
  else demo.restart();
  demoWait = demo.game.moves === demoMoves.length ? 2.2 : DEMO_PAUSE;
}

// --- Main loop ---------------------------------------------------------------------------------

function runSearch(): void {
  const deadline = performance.now() + SEARCH_MS;
  while (search && performance.now() < deadline) {
    const result = search.run(50);
    if (!result) continue;
    search = null;
    showHint(result);
  }
}

const stages = {
  title: document.querySelector('[data-stage="title"]')!,
  game: find('board'),
};
let last = performance.now();

function frame(now: number): void {
  // Capped, so coming back to a background tab does not jump ahead.
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  runSearch();
  if (screen === 'title') updateDemo(dt);
  if (screen === 'game' && !panel.open) board.update(dt);
  snow.update(dt, window.innerHeight);

  const active = screen === 'title' ? demo : screen === 'game' ? board : null;
  const stage = screen === 'levels' ? null : stages[screen];
  renderer.draw(active && stage ? active.scene(stage.getBoundingClientRect()) : null, snow, now / 1000);
  requestAnimationFrame(frame);
}

show('title');
requestAnimationFrame(frame);

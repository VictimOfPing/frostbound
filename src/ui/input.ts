import type { Dir } from '../core/level.ts';

export type Command = 'undo' | 'restart' | 'hint' | 'pause' | 'mute';

const MOVE_KEYS: Readonly<Record<string, Dir>> = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

const COMMAND_KEYS: Readonly<Record<string, Command>> = {
  KeyZ: 'undo', KeyU: 'undo', Backspace: 'undo',
  KeyR: 'restart',
  KeyH: 'hint',
  Escape: 'pause', KeyP: 'pause',
  KeyM: 'mute',
};

/** How far a finger has to travel before it counts as a swipe rather than a tap. */
const SWIPE_PX = 24;

interface Handlers {
  onMove(dir: Dir): void;
  onCommand(command: Command): void;
  /** Window position of the player, so that a tap means "go that way". */
  playerPosition(): { x: number; y: number };
}

function dominant(dx: number, dy: number): Dir {
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

/** Keyboard on the whole window; swipes, drags and taps on `surface`. */
export function listen(surface: HTMLElement, handlers: Handlers): void {
  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const dir = MOVE_KEYS[event.code];
    const command = COMMAND_KEYS[event.code];
    if (dir) {
      event.preventDefault();
      if (!event.repeat) handlers.onMove(dir);
    } else if (command) {
      event.preventDefault();
      // Holding undo rewinds. The other commands fire once per press.
      if (!event.repeat || command === 'undo') handlers.onCommand(command);
    }
  });

  let origin: { id: number; x: number; y: number } | null = null;
  surface.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || origin) return;
    origin = { id: event.pointerId, x: event.clientX, y: event.clientY };
    surface.setPointerCapture(event.pointerId);
  });
  // The move starts as soon as the swipe is long enough, without waiting for the finger to lift.
  surface.addEventListener('pointermove', (event) => {
    if (origin?.id !== event.pointerId) return;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    if (Math.hypot(dx, dy) < SWIPE_PX) return;
    origin = null;
    handlers.onMove(dominant(dx, dy));
  });
  surface.addEventListener('pointerup', (event) => {
    if (origin?.id !== event.pointerId) return;
    origin = null;
    const player = handlers.playerPosition();
    const dx = event.clientX - player.x;
    const dy = event.clientY - player.y;
    if (Math.hypot(dx, dy) > SWIPE_PX / 2) handlers.onMove(dominant(dx, dy));
  });
  surface.addEventListener('pointercancel', () => (origin = null));
}

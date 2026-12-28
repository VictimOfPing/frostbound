import { type Cell, type Dir } from '../core/level.ts';
import type { Game } from '../core/game.ts';
import type { Move, MoveEvent } from '../core/rules.ts';
import type { Sound } from './audio.ts';
import { Particles } from './particles.ts';
import { Playback, viewOf } from './playback.ts';
import type { Frame, Scene } from './renderer.ts';

/** Playback speed while another move is waiting, so quick players are never held back. */
const HURRY = 2.5;

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

/**
 * A game shown on screen: runs moves through the rules, plays them back, and adds the sparks,
 * sounds and shakes. Used both for playing and, without sound, for the demo on the title screen.
 */
export class Board {
  readonly game: Game;
  hint: readonly Cell[] | null = null;
  /** Called when a move has finished playing. */
  onSettled: ((move: Move) => void) | null = null;

  private readonly sound: Sound | null;
  private readonly particles = new Particles();
  private playback: Playback | null = null;
  private queued: Dir | null = null;
  private facing: Dir = 'down';
  private stretch = 0;
  private shake = 0;
  private time = 0;

  constructor(game: Game, sound: Sound | null) {
    this.game = game;
    this.sound = sound;
  }

  get busy(): boolean {
    return this.playback !== null;
  }

  /** Slides now, or right after the current slide if one is still playing. */
  slide(dir: Dir): void {
    if (this.playback) {
      this.queued = dir;
      return;
    }
    const before = this.game.state;
    if (before.status !== 'playing') return;
    this.facing = dir;
    const move = this.game.play(dir);
    if (!move) {
      this.stretch = -0.12;
      this.sound?.refuse();
      return;
    }
    this.hint = null;
    this.playback = new Playback(before, move, this.game.level.width);
    if (move.path.length > 1) this.sound?.slide(move.path.length - 1);
  }

  undo(): boolean {
    this.stop();
    return this.game.undo();
  }

  restart(): void {
    this.stop();
    this.game.restart();
    this.facing = 'down';
  }

  private stop(): void {
    this.playback = null;
    this.queued = null;
    this.hint = null;
    this.stretch = 0;
    this.particles.clear();
  }

  update(dt: number): void {
    this.time += dt;
    this.particles.update(dt);
    this.shake = Math.max(0, this.shake - dt * 4);

    const { playback } = this;
    if (!playback) {
      this.stretch *= Math.exp(-14 * dt);
      return;
    }

    const wasMoving = playback.playerMoving;
    const events = playback.advance(dt * 1000 * (this.queued ? HURRY : 1));
    for (const event of events) this.celebrate(event);
    if (playback.playerMoving) {
      this.stretch += (0.3 - this.stretch) * Math.min(1, dt * 16);
      const { x, y } = playback.view().player;
      if (Math.random() < dt * 40) {
        this.particles.burst(x, y + 0.2, { count: 1, speed: 0.5, color: '#ff9a30', size: 0.05, glow: true });
      }
    } else if (wasMoving && playback.move.state.status === 'playing') {
      this.stretch = -0.22;
      const { x, y } = playback.view().player;
      this.particles.burst(x, y + 0.2, { count: 5, speed: 1.6, color: '#f1f8fc', size: 0.05, life: 0.4 });
      this.sound?.bump();
    }

    if (!playback.done) return;
    const { move } = playback;
    this.playback = null;
    this.onSettled?.(move);
    const next = this.queued;
    this.queued = null;
    if (next && !this.playback) this.slide(next);
  }

  /** Sparks and sound for something that happened during the slide. */
  private celebrate({ type, cell }: MoveEvent): void {
    const { level, state } = this.game;
    const x = cell % level.width;
    const y = Math.floor(cell / level.width);
    switch (type) {
      case 'ember':
        this.particles.burst(x, y, { count: 14, speed: 3, color: '#ffb04a', gravity: -1.5, glow: true });
        this.sound?.ember(level.embers.length - state.embers.length - 1);
        break;
      case 'crack':
        this.particles.burst(x, y, { count: 10, speed: 2.2, color: '#e6f5fc', gravity: 3, size: 0.07 });
        this.sound?.crack();
        break;
      case 'push':
        this.particles.burst(x, y, { count: 6, speed: 1.8, color: '#d3f3ff', size: 0.05 });
        this.shake = 0.4;
        this.sound?.push();
        break;
      case 'plug':
        this.particles.burst(x, y, { count: 16, speed: 2.4, color: '#8fd3ee', gravity: 4 });
        this.shake = 0.6;
        this.sound?.plug();
        break;
      case 'splash':
        this.particles.burst(x, y, { count: 16, speed: 2.6, color: '#5aa5cc', gravity: 5 });
        this.particles.burst(x, y, { count: 14, speed: 0.9, color: 'rgba(241,248,252,0.55)', gravity: -1.6, size: 0.16, life: 1.4 });
        this.shake = 0.7;
        this.sound?.splash();
        break;
      case 'win':
        this.particles.burst(x, y, { count: 40, speed: 4.5, color: '#ff8a2b', gravity: -2.5, life: 1.3, glow: true });
        this.particles.burst(x, y, { count: 24, speed: 2.5, color: '#ffe09a', gravity: -3, life: 1.6, size: 0.05, glow: true });
        this.sound?.win();
    }
  }

  scene(frame: Frame): Scene {
    const { level, state } = this.game;
    const strength = calm.matches ? 0 : this.shake * 0.07;
    return {
      level,
      frame,
      view: this.playback?.view() ?? viewOf(state, level.width),
      particles: this.particles,
      time: this.time,
      facing: this.facing,
      stretch: this.stretch,
      shake: { x: Math.sin(this.time * 71) * strength, y: Math.sin(this.time * 97) * strength },
      hint: this.hint,
    };
  }
}

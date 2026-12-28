import { DELTA, type Cell, type Dir, type Level } from '../core/level.ts';
import type { Particles, Snow } from './particles.ts';
import type { View } from './playback.ts';

/** The window rectangle the board is fitted into. */
export interface Frame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Scene {
  readonly level: Level;
  readonly view: View;
  readonly frame: Frame;
  readonly particles: Particles;
  /** Seconds, for idle animation. */
  readonly time: number;
  readonly facing: Dir;
  /** Stretch along the direction of travel: above 0 while sliding, below 0 when hitting something. */
  readonly stretch: number;
  /** Offset in cells. */
  readonly shake: { readonly x: number; readonly y: number };
  /** Cells the hinted move would cross. */
  readonly hint: readonly Cell[] | null;
}

const COLOR = {
  skyTop: '#0c1a33',
  skyBottom: '#27507a',
  ice: ['#b0c3d3', '#a4b8ca'],
  iceLine: '#dfecf5',
  crack: '#3d6f92',
  water: '#0e3350',
  waterLight: '#2d6d92',
  snow: '#fbfdff',
  snowShade: '#cbdcec',
  rock: '#4b617d',
  rockDark: '#354863',
  block: '#c3f0fc',
  blockEdge: '#f4fdff',
  blockSide: '#4a9dc6',
  arrow: '#1f5788',
  shadow: 'rgba(16, 42, 72, 0.35)',
  ink: '#3a1408',
} as const;

const TILTS: Readonly<Record<Dir, number>> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

/** A fixed random number in 0..1 for a cell, so decoration does not flicker between frames. */
function noise(cell: number, salt: number): number {
  const n = Math.sin(cell * 127.1 + salt * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Uneven brightness of a fire, around 1. */
const flicker = (time: number, seed = 0) =>
  1 + Math.sin(time * 9 + seed) * 0.05 + Math.sin(time * 23 + seed * 2) * 0.03;

/**
 * Draws the whole window: night sky, board, snow and light.
 *
 * Light works in two layers. The scene is painted in plain daylight colours, then multiplied by
 * a "light map" that is cold blue everywhere and warm around fires. That is what makes the ice
 * near an ember look warm while the far corners stay cold.
 */
export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly lightMap = document.createElement('canvas');
  private readonly light: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private scale = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.light = this.lightMap.getContext('2d')!;
    this.resize();
  }

  resize(): void {
    this.scale = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * this.scale);
    this.canvas.height = Math.round(this.height * this.scale);
    // Light is soft, so a quarter of the resolution is enough.
    this.lightMap.width = Math.ceil(this.width / 4);
    this.lightMap.height = Math.ceil(this.height / 4);
  }

  /** Where the board goes inside its frame: cell size and top left corner, in window pixels. */
  static layout(level: Level, frame: Frame): { cell: number; x: number; y: number } {
    const cell = Math.max(8, Math.floor(Math.min(frame.width / level.width, frame.height / (level.height + 0.3), 78)));
    return {
      cell,
      x: Math.round(frame.x + (frame.width - cell * level.width) / 2),
      y: Math.round(frame.y + (frame.height - cell * (level.height - 0.3)) / 2),
    };
  }

  draw(scene: Scene | null, snow: Snow, time: number): void {
    const { ctx } = this;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    this.drawSky();
    if (scene) {
      const { cell, x, y } = Renderer.layout(scene.level, scene.frame);
      ctx.save();
      ctx.translate(x + scene.shake.x * cell, y + scene.shake.y * cell);
      this.drawBoard(scene, cell);
      ctx.restore();
      this.drawLight(scene, cell, x, y);
      ctx.save();
      ctx.translate(x + scene.shake.x * cell, y + scene.shake.y * cell);
      this.drawFires(scene, cell);
      scene.particles.draw(ctx, cell);
      ctx.restore();
    }
    snow.draw(ctx, this.width, this.height, time);
  }

  private drawSky(): void {
    const { ctx, width, height } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, COLOR.skyTop);
    sky.addColorStop(1, COLOR.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
  }

  // --- Board, in daylight colours -------------------------------------------------------------

  private drawBoard(scene: Scene, cell: number): void {
    const { level, view } = scene;
    for (let i = 0; i < level.solid.length; i++) {
      if (!level.solid[i]) this.drawFloor(scene, i, cell);
    }

    // Row by row from the back, because rocks and blocks are tall and overlap the row behind.
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const i = y * level.width + x;
        if (level.solid[i] && this.touchesRoom(level, x, y)) this.drawRock(level, x, y, cell);
      }
      for (const block of view.blocks) if (Math.round(block.y) === y) this.drawBlock(block.x, block.y, cell);
    }
  }

  private isSolid(level: Level, x: number, y: number): boolean {
    return x < 0 || y < 0 || x >= level.width || y >= level.height || level.solid[y * level.width + x]!;
  }

  /** Rock is only drawn next to ice, so the space outside the room stays open sky. */
  private touchesRoom(level: Level, x: number, y: number): boolean {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) if (!this.isSolid(level, x + dx, y + dy)) return true;
    }
    return false;
  }

  private drawFloor({ level, view, time }: Scene, i: Cell, cell: number): void {
    const { ctx } = this;
    const col = i % level.width;
    const row = Math.floor(i / level.width);
    ctx.save();
    ctx.translate(col * cell, row * cell);
    // One pixel of overlap hides seams between tiles.
    ctx.fillStyle = COLOR.ice[(col + row) % 2]!;
    ctx.fillRect(0, 0, cell + 1, cell + 1);

    if (view.water.includes(i)) this.drawWater(i, cell, time);
    else {
      this.drawScratches(i, cell);
      if (view.cracks.includes(i)) this.drawCracks(i, cell);
      const arrow = level.oneWay.get(i);
      if (arrow) this.drawArrow(arrow, cell, time);
    }
    if (i === level.exit) this.drawHearth(cell);
    ctx.restore();
  }

  private drawScratches(i: Cell, cell: number): void {
    const { ctx } = this;
    ctx.strokeStyle = COLOR.iceLine;
    ctx.lineWidth = Math.max(1, cell * 0.025);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let n = 0; n < 2; n++) {
      const x = (0.15 + noise(i, n) * 0.5) * cell;
      const y = (0.3 + noise(i, n + 5) * 0.5) * cell;
      const length = (0.1 + noise(i, n + 9) * 0.18) * cell;
      ctx.moveTo(x, y);
      ctx.lineTo(x + length, y - length);
    }
    ctx.stroke();
  }

  private drawCracks(i: Cell, cell: number): void {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(61, 111, 146, 0.28)';
    ctx.beginPath();
    ctx.roundRect(cell * 0.06, cell * 0.06, cell * 0.88, cell * 0.88, cell * 0.16);
    ctx.fill();
    ctx.strokeStyle = COLOR.crack;
    ctx.lineWidth = Math.max(1.5, cell * 0.045);
    ctx.lineJoin = 'round';
    const cx = (0.42 + noise(i, 1) * 0.16) * cell;
    const cy = (0.42 + noise(i, 2) * 0.16) * cell;
    ctx.beginPath();
    for (let arm = 0; arm < 5; arm++) {
      const angle = ((arm + noise(i, arm + 3) * 0.6) / 5) * Math.PI * 2;
      const bend = angle + (noise(i, arm + 11) - 0.5) * 1.3;
      const mx = cx + Math.cos(angle) * cell * 0.2;
      const my = cy + Math.sin(angle) * cell * 0.2;
      ctx.moveTo(cx, cy);
      ctx.lineTo(mx, my);
      ctx.lineTo(mx + Math.cos(bend) * cell * 0.19, my + Math.sin(bend) * cell * 0.19);
    }
    ctx.stroke();
  }

  private drawWater(i: Cell, cell: number, time: number): void {
    const { ctx } = this;
    // A jagged hole: points around a circle at fixed random distances.
    ctx.fillStyle = COLOR.water;
    ctx.beginPath();
    for (let n = 0; n < 11; n++) {
      const angle = (n / 11) * Math.PI * 2;
      const r = cell * (0.4 + noise(i, n) * 0.11);
      ctx.lineTo(cell / 2 + Math.cos(angle) * r, cell / 2 + Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = COLOR.iceLine;
    ctx.lineWidth = Math.max(1, cell * 0.04);
    ctx.stroke();
    ctx.strokeStyle = COLOR.waterLight;
    for (let n = 0; n < 2; n++) {
      const phase = (time * 0.35 + n * 0.5 + noise(i, 3)) % 1;
      ctx.globalAlpha = 1 - phase;
      ctx.beginPath();
      ctx.ellipse(cell / 2, cell / 2, cell * 0.3 * phase, cell * 0.24 * phase, 0, 0, 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawArrow(dir: Dir, cell: number, time: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(cell / 2, cell / 2);
    ctx.rotate(TILTS[dir]);
    ctx.fillStyle = 'rgba(225, 244, 252, 0.4)';
    ctx.beginPath();
    ctx.roundRect(-cell * 0.44, -cell * 0.44, cell * 0.88, cell * 0.88, cell * 0.12);
    ctx.fill();
    ctx.strokeStyle = COLOR.arrow;
    ctx.lineWidth = cell * 0.1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let n = 0; n < 2; n++) {
      const x = (n - 0.72) * cell * 0.3;
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(time * 4 - n * 1.4);
      ctx.beginPath();
      ctx.moveTo(x, -cell * 0.22);
      ctx.lineTo(x + cell * 0.2, 0);
      ctx.lineTo(x, cell * 0.22);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHearth(cell: number): void {
    const { ctx } = this;
    ctx.fillStyle = COLOR.shadow;
    ctx.beginPath();
    ctx.ellipse(cell / 2, cell * 0.56, cell * 0.44, cell * 0.38, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#33292f';
    ctx.beginPath();
    ctx.ellipse(cell / 2, cell * 0.52, cell * 0.34, cell * 0.28, 0, 0, 7);
    ctx.fill();
    for (let n = 0; n < 9; n++) {
      const angle = (n / 9) * Math.PI * 2;
      ctx.fillStyle = n % 2 ? '#7d879a' : '#929cae';
      ctx.beginPath();
      ctx.ellipse(
        cell / 2 + Math.cos(angle) * cell * 0.36, cell * 0.52 + Math.sin(angle) * cell * 0.31,
        cell * 0.115, cell * 0.095, 0, 0, 7,
      );
      ctx.fill();
    }
    ctx.strokeStyle = '#7a4b30';
    ctx.lineWidth = cell * 0.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cell * 0.35, cell * 0.6);
    ctx.lineTo(cell * 0.65, cell * 0.46);
    ctx.moveTo(cell * 0.35, cell * 0.46);
    ctx.lineTo(cell * 0.65, cell * 0.6);
    ctx.stroke();
  }

  private drawRock(level: Level, x: number, y: number, cell: number): void {
    const { ctx } = this;
    const lift = Math.round(cell * 0.24);
    const px = x * cell;
    const py = y * cell;
    const up = this.isSolid(level, x, y - 1) && this.isDrawn(level, x, y - 1);
    const down = this.isSolid(level, x, y + 1) && this.isDrawn(level, x, y + 1);
    const left = this.isSolid(level, x - 1, y) && this.isDrawn(level, x - 1, y);
    const right = this.isSolid(level, x + 1, y) && this.isDrawn(level, x + 1, y);
    // Corners are round only where the rock ends, so neighbouring cells melt into one ridge.
    const r = cell * 0.3;
    const radius = (a: boolean, b: boolean) => (a || b ? 0 : r);
    const top = [radius(up, left), radius(up, right)];
    const bottom = [radius(down, right), radius(down, left)];

    if (!down) {
      if (!this.isSolid(level, x, y + 1)) {
        // Ice behind the rounded foot of the rock.
        ctx.fillStyle = COLOR.ice[(x + y) % 2]!;
        ctx.fillRect(px, py + cell / 2, cell, cell / 2);
      }
      ctx.fillStyle = COLOR.shadow;
      ctx.beginPath();
      ctx.roundRect(px, py + cell * 0.3, cell, cell * 0.8, [0, 0, ...bottom]);
      ctx.fill();
      ctx.fillStyle = COLOR.rock;
      ctx.beginPath();
      ctx.roundRect(px, py, cell + (right ? 1 : 0), cell, [0, 0, ...bottom]);
      ctx.fill();
      ctx.fillStyle = COLOR.rockDark;
      for (let n = 0; n < 2; n++) {
        const notch = (0.18 + noise(y * 31 + x, n) * 0.55) * cell;
        ctx.fillRect(px + notch, py + cell * 0.8, cell * 0.05, cell * 0.2 * (0.5 + noise(x * 17 + y, n) * 0.4));
      }
    }
    const height = cell + (down ? 1 : 0);
    ctx.fillStyle = COLOR.snowShade;
    ctx.beginPath();
    ctx.roundRect(px, py - lift, cell + (right ? 1 : 0), height, [...top, ...bottom]);
    ctx.fill();
    ctx.fillStyle = COLOR.snow;
    const inset = cell * 0.07;
    ctx.beginPath();
    ctx.roundRect(
      px + (left ? 0 : inset), py - lift + (up ? 0 : inset * 0.6),
      cell - (left ? 0 : inset) - (right ? -1 : inset), height - (up ? 0 : inset * 0.6) - (down ? 0 : inset * 1.4),
      [...top, ...bottom],
    );
    ctx.fill();
  }

  private isDrawn(level: Level, x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < level.width && y < level.height && this.touchesRoom(level, x, y);
  }

  private drawBlock(x: number, y: number, cell: number): void {
    const { ctx } = this;
    const lift = cell * 0.2;
    const pad = cell * 0.07;
    const size = cell - pad * 2;
    ctx.save();
    ctx.translate(x * cell + pad, y * cell + pad);
    ctx.fillStyle = COLOR.shadow;
    ctx.beginPath();
    ctx.roundRect(-pad * 0.4, pad, size + pad * 0.8, size + pad * 0.5, cell * 0.14);
    ctx.fill();
    ctx.fillStyle = COLOR.blockSide;
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, cell * 0.12);
    ctx.fill();
    ctx.fillStyle = COLOR.block;
    ctx.beginPath();
    ctx.roundRect(0, -lift, size, size, cell * 0.12);
    ctx.fill();
    ctx.strokeStyle = COLOR.blockEdge;
    ctx.lineWidth = Math.max(1.5, cell * 0.05);
    ctx.stroke();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(size * 0.22, size * 0.5 - lift);
    ctx.lineTo(size * 0.5, size * 0.22 - lift);
    ctx.moveTo(size * 0.42, size * 0.58 - lift);
    ctx.lineTo(size * 0.58, size * 0.42 - lift);
    ctx.stroke();
    ctx.restore();
  }

  private drawHint(path: readonly Cell[], level: Level, cell: number, time: number): void {
    const { ctx } = this;
    const center = (c: Cell) => [((c % level.width) + 0.5) * cell, (Math.floor(c / level.width) + 0.5) * cell] as const;
    const [x0, y0] = center(path[0]!);
    const [x1, y1] = center(path[path.length - 1]!);
    const angle = Math.atan2(y1 - y0, x1 - x0);
    ctx.save();
    ctx.strokeStyle = '#ffb04a';
    ctx.lineWidth = cell * 0.11;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([cell * 0.01, cell * 0.24]);
    ctx.lineDashOffset = -time * cell * 0.7;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.translate(x1, y1);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-cell * 0.05, -cell * 0.2);
    ctx.lineTo(cell * 0.17, 0);
    ctx.lineTo(-cell * 0.05, cell * 0.2);
    ctx.stroke();
    ctx.restore();
  }

  // --- Light and fire -------------------------------------------------------------------------

  private drawLight({ level, view, time }: Scene, cell: number, x: number, y: number): void {
    const { light } = this;
    const { width, height } = this.lightMap;
    light.setTransform(1, 0, 0, 1, 0, 0);
    light.globalCompositeOperation = 'source-over';
    light.fillStyle = '#8199cf';
    light.fillRect(0, 0, width, height);
    light.setTransform(width / this.width, 0, 0, height / this.height, 0, 0);

    const glow = (cx: number, cy: number, cells: number, strength: number) => {
      const px = x + (cx + 0.5) * cell;
      const py = y + (cy + 0.5) * cell;
      const r = cells * cell;
      const gradient = light.createRadialGradient(px, py, 0, px, py, r);
      gradient.addColorStop(0, `rgba(255, 204, 146, ${strength})`);
      gradient.addColorStop(0.45, `rgba(255, 168, 116, ${strength * 0.6})`);
      gradient.addColorStop(1, 'rgba(230, 140, 130, 0)');
      light.fillStyle = gradient;
      light.fillRect(px - r, py - r, r * 2, r * 2);
    };

    for (const ember of view.embers) {
      glow(ember % level.width, Math.floor(ember / level.width), 1.6 * flicker(time, ember), 0.8);
    }
    if (view.embers.length === 0) {
      glow(level.exit % level.width, Math.floor(level.exit / level.width), 3.4 * flicker(time, 5), 0.95);
    }
    if (view.status !== 'lost') {
      const collected = level.embers.length - view.embers.length;
      glow(view.player.x, view.player.y, (2.3 + collected * 0.35) * flicker(time), 0.95);
    }

    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.lightMap, 0, 0, this.width, this.height);
    ctx.restore();
  }

  /** Things that give off light are drawn after the light map, so they stay bright. */
  private drawFires(scene: Scene, cell: number): void {
    const { ctx } = this;
    const { level, view, time } = scene;
    if (scene.hint) this.drawHint(scene.hint, level, cell, time);
    const covered = (c: Cell) =>
      view.blocks.some((b) => Math.round(b.y) * level.width + Math.round(b.x) === c);

    for (const ember of view.embers) {
      if (covered(ember)) continue;
      ctx.save();
      ctx.translate(((ember % level.width) + 0.5) * cell, (Math.floor(ember / level.width) + 0.5) * cell);
      this.drawEmber(cell, time + ember);
      ctx.restore();
    }
    if (view.embers.length === 0) {
      ctx.save();
      ctx.translate(((level.exit % level.width) + 0.5) * cell, (Math.floor(level.exit / level.width) + 0.66) * cell);
      this.drawFlame(cell * 0.62 * (view.status === 'won' ? 1.7 : 1), time * 1.2);
      ctx.restore();
    }
    if (view.status === 'playing') {
      ctx.save();
      ctx.translate((view.player.x + 0.5) * cell, (view.player.y + 0.5) * cell);
      this.drawPlayer(scene, cell);
      ctx.restore();
    }
  }

  private drawEmber(cell: number, time: number): void {
    const { ctx } = this;
    const bob = Math.sin(time * 2.4) * cell * 0.03;
    const r = cell * 0.17 * flicker(time);
    ctx.fillStyle = COLOR.shadow;
    ctx.beginPath();
    ctx.ellipse(0, cell * 0.26, cell * 0.15, cell * 0.06, 0, 0, 7);
    ctx.fill();
    ctx.translate(0, bob);
    ctx.rotate(Math.PI / 4 + Math.sin(time * 1.3) * 0.12);
    const layer = (size: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-size, -size, size * 2, size * 2, size * 0.5);
      ctx.fill();
    };
    layer(r, '#d8431a');
    layer(r * 0.72, '#ff8a2b');
    layer(r * 0.38, '#ffe09a');
  }

  /** A flame standing on the origin, about `size` wide and a little taller. */
  private drawFlame(size: number, time: number): void {
    const { ctx } = this;
    const layer = (scale: number, color: string, phase: number) => {
      const w = size * 0.5 * scale;
      const h = size * 1.15 * scale * flicker(time, phase);
      const lean = Math.sin(time * 5 + phase) * size * 0.08;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(lean, -h);
      ctx.bezierCurveTo(w * 0.5 + lean * 0.5, -h * 0.62, w, -h * 0.42, w * 0.8, -h * 0.12);
      ctx.quadraticCurveTo(w * 0.45, size * 0.08, 0, size * 0.08);
      ctx.quadraticCurveTo(-w * 0.45, size * 0.08, -w * 0.8, -h * 0.12);
      ctx.bezierCurveTo(-w, -h * 0.42, -w * 0.5 + lean * 0.5, -h * 0.62, lean, -h);
      ctx.fill();
    };
    layer(1, '#e8501c', 0);
    layer(0.74, '#ff9a30', 2);
    layer(0.44, '#ffe7a6', 4);
  }

  /** The player is a small living flame: it looks where it is going and stretches as it slides. */
  private drawPlayer({ facing, stretch, time, level, view }: Scene, cell: number): void {
    const { ctx } = this;
    const [dx, dy] = DELTA[facing];
    ctx.fillStyle = COLOR.shadow;
    ctx.beginPath();
    ctx.ellipse(0, cell * 0.32, cell * 0.27, cell * 0.09, 0, 0, 7);
    ctx.fill();

    ctx.translate(0, cell * 0.32);
    const along = 1 + stretch;
    const across = 1 - stretch * 0.6;
    ctx.scale(dx ? along : across, dy ? along : across);
    ctx.transform(1, 0, dx * stretch * 0.9, 1, 0, 0);
    const collected = level.embers.length - view.embers.length;
    this.drawFlame(cell * (0.72 + collected * 0.025), time);

    // Now and then it blinks.
    const blink = time % 3.4 < 0.12 ? 0.15 : 1;
    ctx.fillStyle = COLOR.ink;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(
        side * cell * 0.085 + dx * cell * 0.05, -cell * 0.17 + dy * cell * 0.035,
        cell * 0.036, cell * 0.06 * blink, 0, 0, 7,
      );
      ctx.fill();
    }
  }
}

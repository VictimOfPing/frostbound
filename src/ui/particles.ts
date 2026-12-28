interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  readonly life: number;
  readonly size: number;
  readonly color: string;
  readonly gravity: number;
  readonly glow: boolean;
}

export interface Burst {
  readonly count: number;
  readonly speed: number;
  readonly color: string;
  readonly size?: number;
  readonly life?: number;
  /** Positive falls, negative rises. In cells per second squared. */
  readonly gravity?: number;
  readonly glow?: boolean;
}

/** Short-lived sparks, ice chips and steam. All positions are in cells, not pixels. */
export class Particles {
  private list: Particle[] = [];

  burst(x: number, y: number, b: Burst): void {
    for (let i = 0; i < b.count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = b.speed * (0.3 + Math.random() * 0.7);
      this.list.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        life: (b.life ?? 0.6) * (0.6 + Math.random() * 0.4),
        size: (b.size ?? 0.08) * (0.6 + Math.random() * 0.8),
        color: b.color,
        gravity: b.gravity ?? 0,
        glow: b.glow ?? false,
      });
    }
  }

  clear(): void {
    this.list = [];
  }

  update(dt: number): void {
    for (const p of this.list) {
      p.age += dt;
      p.vy += p.gravity * dt;
      const drag = Math.exp(-2.5 * dt);
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  /** Expects a context already translated to the board, with `cell` pixels per cell. */
  draw(ctx: CanvasRenderingContext2D, cell: number): void {
    ctx.save();
    for (const p of this.list) {
      const left = 1 - p.age / p.life;
      ctx.globalCompositeOperation = p.glow ? 'lighter' : 'source-over';
      ctx.globalAlpha = left;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc((p.x + 0.5) * cell, (p.y + 0.5) * cell, p.size * cell * (p.glow ? left : 1), 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Snow drifting over the whole window. Flakes are kept in 0..1 so resizing needs no work. */
export class Snow {
  private readonly flakes = Array.from({ length: 90 }, () => ({
    x: Math.random(),
    y: Math.random(),
    depth: 0.3 + Math.random() * 0.7,
    phase: Math.random() * 7,
  }));

  update(dt: number, height: number): void {
    for (const flake of this.flakes) {
      flake.y += (dt * 34 * flake.depth) / height;
      if (flake.y > 1.02) flake.y = -0.02;
    }
  }

  draw(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    ctx.fillStyle = '#e4f1fa';
    for (const { x, y, depth, phase } of this.flakes) {
      ctx.globalAlpha = 0.45 * depth;
      const sway = Math.sin(time * 0.6 + phase) * 14 * depth;
      ctx.beginPath();
      ctx.arc(x * width + sway, y * height, 0.7 + 1.6 * depth, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

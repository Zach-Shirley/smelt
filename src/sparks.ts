// Spark particles over the board. Coordinates passed in are fractions of the board size.
interface P { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; }

const HEAT = ['#ffd9a0', '#ffb347', '#ff7a2f', '#ffffff', '#fff0b0'];

export class Sparks {
  private ps: P[] = [];
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private pad = 40;
  constructor(private canvas: HTMLCanvasElement, private board: HTMLElement) {
    this.ctx = canvas.getContext('2d')!;
    new ResizeObserver(() => this.resize()).observe(board);
    this.resize();
  }
  private resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.board.clientWidth + this.pad * 2, h = this.board.clientHeight + this.pad * 2;
    this.canvas.width = w * dpr; this.canvas.height = h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  burst(fx: number, fy: number, tier: number, color?: string) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const x = this.pad + fx * this.board.clientWidth, y = this.pad + fy * this.board.clientHeight;
    const n = Math.min(10 + tier * 4, 60);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * (2 + tier * 0.4);
      this.ps.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5, life: 0, max: 30 + Math.random() * 30,
        color: color ?? HEAT[Math.floor(Math.random() * HEAT.length)], size: 1 + Math.random() * 2 });
    }
    this.loop();
  }
  celebrate() {
    for (let i = 0; i < 8; i++) setTimeout(() => this.burst(Math.random(), Math.random() * 0.6, 8), i * 120);
  }
  private loop() {
    if (this.raf) return;
    const step = () => {
      const c = this.ctx;
      c.clearRect(0, 0, this.canvas.width, this.canvas.height);
      c.globalCompositeOperation = 'lighter';
      this.ps = this.ps.filter(p => p.life < p.max);
      for (const p of this.ps) {
        p.life++; p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.vx *= 0.98;
        const a = 1 - p.life / p.max;
        c.globalAlpha = a;
        c.strokeStyle = p.color; c.lineWidth = p.size;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 2, p.y - p.vy * 2); c.stroke();
      }
      c.globalAlpha = 1;
      if (this.ps.length) this.raf = requestAnimationFrame(step);
      else { this.raf = 0; c.clearRect(0, 0, this.canvas.width, this.canvas.height); }
    };
    this.raf = requestAnimationFrame(step);
  }
}

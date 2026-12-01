/*
 * RDG scatter plot renderer (Canvas 2D).
 * X axis = sign(λ2)ρ (func1), Y axis = RDG (func2).
 * Points are coloured by func1 using a blue–green–red scale, matching the
 * usual VMD/gnuplot NCI convention (blue = attractive, green = vdW, red = repulsive).
 */

export interface ScatterConfig {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  colorMin: number; // func1 value mapped to the blue end
  colorMax: number; // func1 value mapped to the red end
  pointSize: number;
}

export const DEFAULT_SCATTER: ScatterConfig = {
  xMin: -0.05,
  xMax: 0.05,
  yMin: 0,
  yMax: 2.0,
  colorMin: -0.04,
  colorMax: 0.04,
  pointSize: 1.5,
};

const MARGIN = { left: 64, right: 72, top: 16, bottom: 48 };

/** Blue -> green -> red color map over [0,1]. Returns "rgb(r,g,b)". */
export function nciColor(t: number): [number, number, number] {
  const c = Math.max(0, Math.min(1, t));
  // 0 = blue, 0.5 = green, 1 = red
  if (c < 0.5) {
    const u = c / 0.5;
    return [Math.round(0 + u * 0), Math.round(120 + u * 135), Math.round(255 - u * 100)];
  }
  const u = (c - 0.5) / 0.5;
  return [Math.round(0 + u * 230), Math.round(255 - u * 200), Math.round(155 - u * 155)];
}

export class ScatterPlot {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private x: Float32Array<ArrayBufferLike> = new Float32Array(0);
  private y: Float32Array<ArrayBufferLike> = new Float32Array(0);
  private cfg: ScatterConfig = { ...DEFAULT_SCATTER };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
  }

  setData(x: Float32Array<ArrayBufferLike>, y: Float32Array<ArrayBufferLike>): void {
    this.x = x;
    this.y = y;
    this.draw();
  }

  setConfig(cfg: Partial<ScatterConfig>): void {
    this.cfg = { ...this.cfg, ...cfg };
    this.draw();
  }

  getConfig(): ScatterConfig {
    return { ...this.cfg };
  }

  hasData(): boolean {
    return this.x.length > 0;
  }

  resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w === 0 || h === 0) return;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  draw(width?: number, height?: number): void {
    const ctx = this.ctx;
    const w = width ?? this.canvas.clientWidth;
    const h = height ?? this.canvas.clientHeight;
    if (w === 0 || h === 0) return;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);

    const plot = {
      x: MARGIN.left,
      y: MARGIN.top,
      w: w - MARGIN.left - MARGIN.right,
      h: h - MARGIN.top - MARGIN.bottom,
    };
    const { xMin, xMax, yMin, yMax, colorMin, colorMax, pointSize } = this.cfg;

    const sx = (v: number) => plot.x + ((v - xMin) / (xMax - xMin)) * plot.w;
    const sy = (v: number) => plot.y + plot.h - ((v - yMin) / (yMax - yMin)) * plot.h;

    // Grid + frame
    ctx.strokeStyle = "#e0e0e0";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#333";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const xTicks = 5;
    for (let k = 0; k <= xTicks; k++) {
      const v = xMin + ((xMax - xMin) * k) / xTicks;
      const px = sx(v);
      ctx.beginPath();
      ctx.moveTo(px, plot.y);
      ctx.lineTo(px, plot.y + plot.h);
      ctx.stroke();
      ctx.fillText(v.toFixed(3), px, plot.y + plot.h + 6);
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const yTicks = 4;
    for (let k = 0; k <= yTicks; k++) {
      const v = yMin + ((yMax - yMin) * k) / yTicks;
      const py = sy(v);
      ctx.beginPath();
      ctx.moveTo(plot.x, py);
      ctx.lineTo(plot.x + plot.w, py);
      ctx.stroke();
      ctx.fillText(v.toFixed(2), plot.x - 6, py);
    }
    ctx.strokeStyle = "#333";
    ctx.strokeRect(plot.x, plot.y, plot.w, plot.h);

    // Axis titles
    ctx.fillStyle = "#222";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.font = "12px sans-serif";
    ctx.fillText("sign(λ₂)ρ (a.u.)", plot.x + plot.w / 2, h - 10);
    ctx.save();
    ctx.translate(14, plot.y + plot.h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("RDG", 0, 0);
    ctx.restore();

    // Points (clip to plot area)
    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x, plot.y, plot.w, plot.h);
    ctx.clip();
    const span = colorMax - colorMin || 1;
    const r = pointSize;
    for (let k = 0; k < this.x.length; k++) {
      const px = sx(this.x[k]);
      const py = sy(this.y[k]);
      const [cr, cg, cb] = nciColor((this.x[k] - colorMin) / span);
      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.fillRect(px - r / 2, py - r / 2, r, r);
    }
    ctx.restore();

    // Colour bar
    this.drawColorBar(ctx, w, plot);
  }

  private drawColorBar(ctx: CanvasRenderingContext2D, w: number, plot: { y: number; h: number }): void {
    const barW = 14;
    const barX = w - MARGIN.right + 20;
    const barY = plot.y;
    const barH = plot.h;
    const steps = 64;
    for (let s = 0; s < steps; s++) {
      const t = 1 - s / (steps - 1); // top = colorMax (red)
      const [r, g, b] = nciColor(t);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(barX, barY + (s / steps) * barH, barW, barH / steps + 1);
    }
    ctx.strokeStyle = "#333";
    ctx.strokeRect(barX, barY, barW, barH);
    ctx.fillStyle = "#222";
    ctx.font = "10px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(this.cfg.colorMax.toFixed(3), barX + barW + 4, barY);
    ctx.fillText("0", barX + barW + 4, barY + barH / 2);
    ctx.fillText(this.cfg.colorMin.toFixed(3), barX + barW + 4, barY + barH);
  }

  /** Return a PNG data URL at an optional resolution scale. */
  toPNG(scale = 2): string {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const off = document.createElement("canvas");
    off.width = Math.round(w * scale);
    off.height = Math.round(h * scale);
    const octx = off.getContext("2d")!;
    octx.scale(scale, scale);
    // temporarily render into the offscreen context at logical size (w,h)
    const realCtx = this.ctx;
    this.ctx = octx;
    this.draw(w, h);
    this.ctx = realCtx;
    return off.toDataURL("image/png");
  }
}

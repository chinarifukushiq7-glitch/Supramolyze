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
  /** Font size scale for axis labels, titles and colour-bar text (1 = default). */
  fontScale: number;
}

export const DEFAULT_SCATTER: ScatterConfig = {
  xMin: -0.05,
  xMax: 0.05,
  yMin: 0,
  yMax: 2.0,
  colorMin: -0.04,
  colorMax: 0.04,
  pointSize: 1.5,
  fontScale: 1.0,
};

import { nciColor01, nciColorSigned } from "./nciColorMap";

const MARGIN = { left: 64, right: 72, top: 16, bottom: 48 };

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

    const { xMin, xMax, yMin, yMax, colorMin, colorMax, pointSize, fontScale } = this.cfg;
    const fs = fontScale;
    const tickFont = Math.round(11 * fs);
    const titleFont = Math.round(13 * fs);

    // Expand the margins with the font size so larger text is not clipped.
    // The right margin must hold the whole colour-bar block (gap + bar + gap +
    // the widest label, e.g. "-0.040"), all scaled by the font size, so the
    // text never spills past the canvas edge into the sidebar.
    const left = MARGIN.left + (fs - 1) * 36;
    const bottom = MARGIN.bottom + (fs - 1) * 30;
    const barGap = 14 * fs;
    const barW = 14 * fs;
    const labelGap = 4 * fs;
    const labelW = 52 * fs; // room for "-0.040"-style labels at the bar font size
    const right = Math.max(MARGIN.right, barGap + barW + labelGap + labelW + 8);
    const plot = {
      x: left,
      y: MARGIN.top,
      w: Math.max(40, w - left - right),
      h: h - MARGIN.top - bottom,
    };

    const sx = (v: number) => plot.x + ((v - xMin) / (xMax - xMin)) * plot.w;
    const sy = (v: number) => plot.y + plot.h - ((v - yMin) / (yMax - yMin)) * plot.h;

    // Grid
    ctx.strokeStyle = "#e0e0e0";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#000";
    ctx.font = `${tickFont}px sans-serif`;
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
    ctx.strokeStyle = "#000";
    ctx.strokeRect(plot.x, plot.y, plot.w, plot.h);

    // Axis titles (black)
    ctx.fillStyle = "#000";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.font = `bold ${titleFont}px sans-serif`;
    ctx.fillText("sign(λ₂)ρ (a.u.)", plot.x + plot.w / 2, h - Math.round(8 * fs));
    ctx.save();
    ctx.translate(Math.round(16 * fs), plot.y + plot.h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("RDG", 0, 0);
    ctx.restore();

    // Points (clip to plot area)
    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x, plot.y, plot.w, plot.h);
    ctx.clip();
    const r = pointSize;
    for (let k = 0; k < this.x.length; k++) {
      const px = sx(this.x[k]);
      const py = sy(this.y[k]);
      const [cr, cg, cb] = nciColorSigned(this.x[k], colorMin, colorMax);
      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.fillRect(px - r / 2, py - r / 2, r, r);
    }
    ctx.restore();

    // Colour bar (to the right of the plot area)
    this.drawColorBar(ctx, plot, fs);
  }

  private drawColorBar(
    ctx: CanvasRenderingContext2D,
    plot: { x: number; y: number; w: number; h: number },
    fs: number,
  ): void {
    const barW = Math.round(14 * fs);
    const barX = plot.x + plot.w + Math.round(14 * fs);
    const barY = plot.y;
    const barH = plot.h;
    const steps = 64;
    for (let s = 0; s < steps; s++) {
      const t = 1 - s / (steps - 1); // top = colorMax (red)
      const [r, g, b] = nciColor01(t);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(barX, barY + (s / steps) * barH, barW, barH / steps + 1);
    }
    ctx.strokeStyle = "#000";
    ctx.strokeRect(barX, barY, barW, barH);
    ctx.fillStyle = "#000";
    ctx.font = `${Math.round(10 * fs)}px sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const tx = barX + barW + Math.round(4 * fs);
    ctx.fillText(this.cfg.colorMax.toFixed(3), tx, barY);
    ctx.fillText("0", tx, barY + barH / 2);
    ctx.fillText(this.cfg.colorMin.toFixed(3), tx, barY + barH);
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

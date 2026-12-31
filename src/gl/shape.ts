/** Canvas drawing for shape layers and masks. Both use the outlines in core/paths, so a mask and a shape of the same kind match exactly. */
import { val } from '../core/anim';
import { at3, type M3 } from '../core/matrix';
import { deform, drawn, outline, pathAt, trimPath, type Contour } from '../core/paths';
import type { Clip, Mask, ShapeData } from '../core/types';

const rgba = (h: string, a: number) => { const n = parseInt(h.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const trace = (cs: Contour[], sx: number, sy: number): Path2D => { const p = new Path2D(); for (const c of cs) { p.moveTo(c.p[0] * sx, c.p[1] * sy); for (let i = 2; i < c.p.length; i += 2) p.lineTo(c.p[i] * sx, c.p[i + 1] * sy); if (c.closed) p.closePath(); } return p; };
export function sizeCanvas(cv: HTMLCanvasElement, W: number, H: number): CanvasRenderingContext2D { const g = cv.getContext('2d')!; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } else { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.clearRect(0, 0, W, H); } return g; }

/** Contours of a mask in frame pixels. `at` places masks that move with their clip. */
export function maskContours(m: Mask, t: number, W: number, H: number, at: M3 | null = null): Contour[] { const l = own(m, t, W, H); return at && m.stick ? l.map((c) => { const p = new Array(c.p.length); for (let i = 0; i < c.p.length; i += 2) { const [x, y] = at3(at, c.p[i] - W / 2, c.p[i + 1] - H / 2); p[i] = x + W / 2; p[i + 1] = y + H / 2; } return { p, closed: c.closed }; }) : l; }
function own(m: Mask, t: number, W: number, H: number): Contour[] {
  if (m.shape === 'path') return drawn(pathAt(m.path, m.pts, t), !m.open).map((c) => ({ ...c, p: c.p.map((v, i) => v * (i % 2 ? H : W)) }));
  const w = (val(m.w, t) * W) / 2, h = (val(m.h, t) * H) / 2, a = (val(m.rot, t) * Math.PI) / 180, k = Math.cos(a), s = Math.sin(a), x = val(m.x, t) * W, y = val(m.y, t) * H, S = Math.min(W, H);
  const ux = m.shape === 'linear' || m.shape === 'band' ? S / 2 : w, uy = m.shape === 'linear' ? S / 2 : h;
  return outline(m.shape, { sides: m.sides, inner: m.inner, round: m.round, aspect: Math.abs(ux / (uy || 1)) }).map((c) => { const p = new Array(c.p.length); for (let i = 0; i < c.p.length; i += 2) { const px = c.p[i] * ux, py = c.p[i + 1] * uy; p[i] = x + px * k - py * s; p[i + 1] = y + px * s + py * k; } return { p, closed: c.closed }; });
}
let scratch: HTMLCanvasElement | null = null, big: HTMLCanvasElement | null = null;
/** One mask's coverage, white with alpha. Feathering is a blur, so an edge at the frame border needs room outside the frame. */
function one(cv: HTMLCanvasElement, m: Mask, t: number, W: number, H: number, at: M3 | null) {
  const S = Math.min(W, H), fe = Math.max(0, val(m.feather, t)) * S * 0.5, ex = val(m.expand, t) * S, pad = fe > 0.4 ? Math.ceil(fe * 2.6) : 0, g = sizeCanvas(cv, W, H), work = pad ? (big ??= document.createElement('canvas')) : cv, q = pad ? sizeCanvas(work, W + pad * 2, H + pad * 2) : g;
  if (pad) q.translate(pad, pad); const path = trace(maskContours(m, t, W, H, at), 1, 1); q.fillStyle = '#fff'; q.strokeStyle = '#fff'; q.lineJoin = 'round'; q.fill(path, 'evenodd');
  if (Math.abs(ex) > 0.3) { q.lineWidth = Math.abs(ex) * 2; if (ex < 0) q.globalCompositeOperation = 'destination-out'; q.stroke(path); q.globalCompositeOperation = 'source-over'; }
  if (m.invert) { q.globalCompositeOperation = 'source-out'; q.fillRect(-pad, -pad, W + pad * 2, H + pad * 2); q.globalCompositeOperation = 'source-over'; }
  if (pad) { g.filter = `blur(${fe}px)`; g.drawImage(work, -pad, -pad); g.filter = 'none'; }
}
const moving = (m: Mask) => !!m.path?.length || [m.x, m.y, m.w, m.h, m.rot, m.feather, m.expand, m.opacity].some((v) => typeof v !== 'number');
export const maskKey = (l: Mask[], t: number, at: M3 | null) => JSON.stringify([l, l.some(moving) ? t : 0, l.some((m) => m.stick) ? at : 0]);
/** All of a clip's masks combined, or a single one for an effect that is limited to it. */
export function drawMasks(cv: HTMLCanvasElement, l: Mask[], t: number, W: number, H: number, at: M3 | null = null) {
  const g = sizeCanvas(cv, W, H), s = (scratch ??= document.createElement('canvas')); let first = true;
  for (const m of l) {
    one(s, m, t, W, H, at); const op = Math.max(0, Math.min(1, val(m.opacity, t)));
    if (first && (m.mode === 'subtract' || m.mode === 'intersect')) { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); } first = false;
    if (m.mode === 'intersect' && op < 1) { const x = s.getContext('2d')!; x.globalCompositeOperation = 'destination-over'; x.globalAlpha = 1 - op; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }
    g.globalCompositeOperation = m.mode === 'subtract' ? 'destination-out' : m.mode === 'intersect' ? 'destination-in' : m.mode === 'difference' ? 'xor' : 'source-over'; g.globalAlpha = m.mode === 'intersect' ? 1 : op; g.drawImage(s, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
}

const parts = (d: ShapeData, t: number, S: number, frameW: number, frameH: number): { cs: Contour[]; w: number; h: number } => {
  if (d.shape === 'path') return { cs: drawn(d.pts, !d.open).map((c) => ({ ...c, p: c.p.map((v, i) => ((v - 0.5) * (i % 2 ? frameH : frameW)) / (S / 2)) })), w: S / 2, h: S / 2 };
  const w = (val(d.w, t) * S) / 2, h = (val(d.h, t) * S) / 2; return { cs: outline(d.shape, { sides: d.sides, inner: d.inner, round: d.round, aspect: Math.abs(w / (h || 1)) }), w, h };
};
const live = (o: object) => Object.values(o).some((v) => v && typeof v === 'object' && !Array.isArray(v));
export const shapeStill = (c: Clip) => !live(c.shape!) && !live(c.tf) && !(val(c.shape!.rough, 0) && c.shape!.roughRate);
/** Half size of a shape in frame pixels, for handles and picking. */
export function shapeBounds(c: Clip, t: number, W: number, H: number): { w: number; h: number; cx: number; cy: number } {
  const S = Math.min(W, H), d = c.shape!, { cs, w, h } = parts(d, t, S, W, H); if (d.shape !== 'path') return { w: Math.abs(w * 2), h: Math.max(Math.abs(h * 2), S * 0.02), cx: 0, cy: 0 }; let a = 1e9, b = 1e9, x = -1e9, y = -1e9; for (const q of cs) for (let i = 0; i < q.p.length; i += 2) { a = Math.min(a, q.p[i] * w); x = Math.max(x, q.p[i] * w); b = Math.min(b, q.p[i + 1] * h); y = Math.max(y, q.p[i + 1] * h); } return { w: Math.max(4, x - a), h: Math.max(4, y - b), cx: (a + x) / 2, cy: (b + y) / 2 };
}
export function drawShape(cv: HTMLCanvasElement, c: Clip, t: number, fps: number, W: number, H: number) {
  const g = sizeCanvas(cv, W, H), d = c.shape!, S = Math.min(W, H), pt = S / 1080, f = c.tf, { cs: raw, w, h } = parts(d, t, S, W, H); if (!raw.length || !w || (!h && d.shape !== 'line')) return;
  const beat = d.roughRate ? Math.floor((t / fps) * d.roughRate + 1e-6) : 0; let cs = deform(raw, val(d.rough, t), val(d.twist, t), val(d.pucker, t), beat);
  const full = trace(cs, w, h || 1), a = val(d.trimA, t), b = val(d.trimB, t), part = a <= 0 && b >= 1 ? null : trimPath(cs.map((x) => ({ ...x, p: x.p.map((v, i) => v * (i % 2 ? h || 1 : w)) })), a, b, val(d.trimO, t)), line = part ? trace(part, 1, 1) : full, lw = Math.max(0, val(d.stroke, t)) * pt;
  g.translate(W / 2 + val(f.x, t) * W, H / 2 + val(f.y, t) * H); g.rotate((val(f.rot, t) * Math.PI) / 180); g.scale(val(f.sx, t) * (f.flipH ? -1 : 1), val(f.sy, t) * (f.flipV ? -1 : 1)); g.translate(-val(f.ax, t) * W, -val(f.ay, t) * H);
  let fill: string | CanvasGradient = rgba(d.fill, d.fillAlpha);
  if (d.grad === 'linear') { const r = (d.gradAngle * Math.PI) / 180, x = Math.cos(r) * w, y = Math.sin(r) * (h || w); fill = g.createLinearGradient(-x, -y, x, y); } else if (d.grad === 'radial') fill = g.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, h)); if (typeof fill !== 'string') { fill.addColorStop(0, rgba(d.fill, d.fillAlpha)); fill.addColorStop(1, rgba(d.fill2, d.fillAlpha)); }
  const open = cs.every((x) => !x.closed), n = Math.max(1, Math.min(80, Math.round(d.copies))), ring = val(d.radial, t) * S, sx = val(d.cx, t) * S, sy = val(d.cy, t) * S, cr = (val(d.crot, t) * Math.PI) / 180, k = Math.max(0.001, val(d.cscale, t));
  g.lineJoin = 'round'; g.lineCap = d.cap; if (d.dash > 0) g.setLineDash([d.dash * pt, Math.max(0.5, d.gap || d.dash) * pt]);
  for (let i = n - 1; i >= 0; i--) {
    g.save(); g.globalAlpha = Math.max(0, 1 - (d.cfade * i) / n); if (ring) { g.rotate((Math.PI * 2 * i) / n + cr * (t / fps)); g.translate(0, -ring); } else { g.translate(sx * i, sy * i); g.rotate(cr * i); } g.scale(k ** i, k ** i);
    if (d.shadow > 0) { g.shadowColor = `rgba(0,0,0,${0.65 * d.shadow})`; g.shadowBlur = 40 * d.shadow * pt; g.shadowOffsetY = 14 * d.shadow * pt; } else if (d.glow > 0) { g.shadowColor = d.glowColor; g.shadowBlur = 90 * d.glow * pt; }
    if (d.fillOn && !open) { g.fillStyle = fill; g.fill(part && !lw ? line : full, 'evenodd'); if (d.glow > 0.5) g.fill(full, 'evenodd'); }
    if (lw > 0) { if (d.fillOn && !open) g.shadowColor = 'transparent'; g.lineWidth = lw; g.strokeStyle = d.strokeColor; g.stroke(line); if (d.glow > 0.5) g.stroke(line); }
    g.restore();
  }
}

/** Outline geometry for masks and shape layers. Everything becomes polylines, so trimming, roughening and repeating work on any shape. */
import { ease } from './anim';
import type { Ease, Outline, PathKey } from './types';

/** One contour as x,y pairs. Unit shapes fill -1..1 on both axes, y down. */
export type Contour = { p: number[]; closed: boolean };
export type OutlineOpts = { sides?: number; inner?: number; round?: number; /** width / height, so rounded corners stay round */ aspect?: number };
export const OUTLINES: [Outline, string][] = [['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['tri', 'Triangle'], ['polygon', 'Polygon'], ['star', 'Star'], ['heart', 'Heart'], ['ring', 'Ring'], ['pie', 'Pie slice'], ['crescent', 'Crescent'], ['drop', 'Drop'], ['leaf', 'Leaf'], ['blob', 'Blob'], ['cloud', 'Cloud'], ['burst', 'Burst'], ['gear', 'Gear'], ['cross', 'Cross'], ['arrow', 'Arrow'], ['chevron', 'Chevron'], ['bubble', 'Speech bubble'], ['bolt', 'Bolt'], ['para', 'Slanted box'], ['trapezoid', 'Trapezoid'], ['band', 'Band'], ['linear', 'Straight edge'], ['line', 'Line'], ['wave', 'Wave line'], ['spiral', 'Spiral'], ['path', 'Drawn path']];
export const isOpen = (o: Outline) => o === 'line' || o === 'wave' || o === 'spiral';

const TAU = Math.PI * 2;
const poly = (p: number[]): Contour[] => [{ p, closed: true }];
const polar = (n: number, r: (a: number, i: number) => number, from = -Math.PI / 2, to = from + TAU): number[] => { const o: number[] = []; for (let i = 0; i < n; i++) { const a = from + ((to - from) * i) / n, q = r(a, i); o.push(Math.cos(a) * q, Math.sin(a) * q); } return o; };
/** Cubic curves as [x0,y0, c1x,c1y,c2x,c2y,x,y, ...]. */
function curves(c: number[], n = 20): number[] { const o = [c[0], c[1]]; let x = c[0], y = c[1]; for (let i = 2; i + 5 < c.length; i += 6) { for (let j = 1; j <= n; j++) { const t = j / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t; o.push(a * x + b * c[i] + d * c[i + 2] + e * c[i + 4], a * y + b * c[i + 1] + d * c[i + 3] + e * c[i + 5]); } x = c[i + 4]; y = c[i + 5]; } return o; }
/** Stretch points so they fill -1..1 exactly. */
function fit(p: number[]): number[] { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } const w = Math.max(1e-6, c - a), h = Math.max(1e-6, d - b); return p.map((v, i) => (i % 2 ? ((v - b) / h) * 2 - 1 : ((v - a) / w) * 2 - 1)); }

/** Round the corners of a closed polyline. `r` is 0..1 of half the shorter edge at each corner. */
export function rounded(p: number[], r: number, aspect = 1): number[] {
  if (r <= 0) return p; const n = p.length / 2, o: number[] = [], P = (i: number) => [p[((i + n) % n) * 2] * aspect, p[((i + n) % n) * 2 + 1]];
  for (let i = 0; i < n; i++) { const [x, y] = P(i), [ax, ay] = P(i - 1), [bx, by] = P(i + 1), da = Math.hypot(ax - x, ay - y), db = Math.hypot(bx - x, by - y), k = Math.min(da, db) * 0.5 * r; if (k < 1e-6) { o.push(x / aspect, y); continue; } const sx = x + ((ax - x) / da) * k, sy = y + ((ay - y) / da) * k, ex = x + ((bx - x) / db) * k, ey = y + ((by - y) / db) * k; const straight = Math.abs(((ax - x) / da) * ((by - y) / db) - ((ay - y) / da) * ((bx - x) / db)) < 1e-3; if (straight) { o.push(x / aspect, y); continue; } const c = 0.5523; for (let j = 0; j <= 10; j++) { const t = j / 10, u = 1 - t, q1x = sx + (x - sx) * c, q1y = sy + (y - sy) * c, q2x = ex + (x - ex) * c, q2y = ey + (y - ey) * c; o.push((u ** 3 * sx + 3 * u * u * t * q1x + 3 * u * t * t * q2x + t ** 3 * ex) / aspect, u ** 3 * sy + 3 * u * u * t * q1y + 3 * u * t * t * q2y + t ** 3 * ey); } }
  return o;
}

export function outline(kind: Outline, q: OutlineOpts = {}): Contour[] {
  const n = Math.max(3, Math.round(q.sides ?? 6)), k = Math.max(0.02, Math.min(0.98, q.inner ?? 0.45)), r = q.round ?? 0, as = q.aspect ?? 1, R = (p: number[]) => poly(rounded(p, r, as));
  switch (kind) {
    case 'rect': return R([-1, -1, 1, -1, 1, 1, -1, 1]);
    case 'ellipse': return poly(polar(96, () => 1));
    case 'tri': return R([0, -1, 1, 1, -1, 1]);
    case 'polygon': return R(fit(polar(n, () => 1)));
    case 'star': return R(fit(polar(n * 2, (_a, i) => (i % 2 ? k : 1))));
    case 'heart': return poly(fit(curves([0, 0.95, -0.2, 0.72, -1, 0.2, -1, -0.38, -1, -0.8, -0.72, -1, -0.48, -1, -0.24, -1, -0.06, -0.84, 0, -0.62, 0.06, -0.84, 0.24, -1, 0.48, -1, 0.72, -1, 1, -0.8, 1, -0.38, 1, 0.2, 0.2, 0.72, 0, 0.95])));
    case 'ring': return [{ p: polar(96, () => 1), closed: true }, { p: polar(96, () => k), closed: true }];
    case 'pie': return poly([0, 0, ...polar(80, () => 1, -Math.PI / 2, -Math.PI / 2 + TAU * k), Math.cos(-Math.PI / 2 + TAU * k), Math.sin(-Math.PI / 2 + TAU * k)]);
    case 'crescent': { const d = 0.25 + k * 0.7, a = Math.acos(d / 2), o = polar(80, () => 1, a, TAU - a), i = polar(80, () => 1, Math.PI + a, Math.PI - a); return poly(fit([...o, ...i.map((v, j) => (j % 2 ? v : v + d))])); }
    case 'drop': return poly(fit(curves([0, -1, 0.1, -0.55, 0.72, -0.1, 0.72, 0.36, 0.72, 0.74, 0.4, 1, 0, 1, -0.4, 1, -0.72, 0.74, -0.72, 0.36, -0.72, -0.1, -0.1, -0.55, 0, -1])));
    case 'leaf': return poly(fit(curves([-1, 1, -1, 0, -0.4, -1, 1, -1, 1, 0.4, 0, 1, -1, 1])));
    case 'blob': return poly(fit(polar(96, (a) => 0.82 + 0.13 * Math.sin(a * 3 + n) + 0.08 * Math.sin(a * 5 + n * 2.3))));
    case 'cloud': { const c: [number, number, number][] = [[-0.55, 0.2, 0.45], [-0.2, -0.3, 0.55], [0.4, -0.12, 0.46], [0.66, 0.3, 0.36]], o: number[] = []; for (let i = 0; i < 120; i++) { const a = -Math.PI / 2 + (TAU * i) / 120, dx = Math.cos(a), dy = Math.sin(a); let far = 0; for (const [x, y, s] of c) { const b = x * dx + (y - 0.1) * dy, d = b * b - (x * x + (y - 0.1) ** 2 - s * s); if (d >= 0) far = Math.max(far, b + Math.sqrt(d)); } o.push(dx * far, Math.min(0.56, dy * far)); } return poly(fit(o)); }
    case 'burst': return poly(fit(polar(Math.max(8, n * 2) * 2, (_a, i) => (i % 2 ? 0.45 + k * 0.5 : 1))));
    case 'gear': { const t = Math.max(6, n), o: number[] = []; for (let i = 0; i < t; i++) for (const [f, q1] of [[0, 1], [0.32, 1], [0.44, 0.78], [0.88, 0.78]]) { const a = -Math.PI / 2 + (TAU * (i + f)) / t; o.push(Math.cos(a) * q1, Math.sin(a) * q1); } return [{ p: fit(o), closed: true }, { p: polar(64, () => k * 0.7), closed: true }]; }
    case 'cross': { const a = k * 0.8; return R([-a, -1, a, -1, a, -a, 1, -a, 1, a, a, a, a, 1, -a, 1, -a, a, -1, a, -1, -a, -a, -a]); }
    case 'arrow': return R([-1, -k * 0.8, 0.1, -k * 0.8, 0.1, -1, 1, 0, 0.1, 1, 0.1, k * 0.8, -1, k * 0.8]);
    case 'chevron': return R([-1, -1, 0.1, -1, 1, 0, 0.1, 1, -1, 1, -0.1, 0]);
    case 'bubble': { const b = rounded([-1, -1, 1, -1, 1, 0.55, -1, 0.55], Math.max(0.4, r), as * 1.29), o: number[] = []; let done = false; for (let i = 0; i < b.length; i += 2) { o.push(b[i], b[i + 1]); const j = (i + 2) % b.length; if (!done && b[i + 1] > 0.54 && b[j + 1] > 0.54 && b[i] > 0 && b[j] < 0) { o.push(-0.15, 0.55, -0.6, 1, -0.5, 0.55); done = true; } } return poly(o); }
    case 'bolt': return poly([0.25, -1, -0.75, 0.12, -0.08, 0.12, -0.3, 1, 0.75, -0.25, 0.08, -0.25, 0.5, -1].map((v, i) => (i % 2 ? v : v / 0.75)));
    case 'para': return R([-1 + k, -1, 1, -1, 1 - k, 1, -1, 1]);
    case 'trapezoid': return R([-1 + k, -1, 1 - k, -1, 1, 1, -1, 1]);
    case 'linear': return poly([-40, 0, 40, 0, 40, 80, -40, 80]);
    case 'band': return poly([-40, -1, 40, -1, 40, 1, -40, 1]);
    case 'line': return [{ p: [-1, 0, 1, 0], closed: false }];
    case 'wave': { const o: number[] = []; for (let i = 0; i <= 160; i++) o.push((i / 80 - 1), -Math.sin((i / 160) * TAU * n * 0.5)); return [{ p: o, closed: false }]; }
    case 'spiral': { const o: number[] = [], t = 1 + n * 0.5; for (let i = 0; i <= 240; i++) { const u = i / 240, a = u * TAU * t; o.push(Math.cos(a) * u, Math.sin(a) * u); } return [{ p: o, closed: false }]; }
    default: return [];
  }
}
/** Flatten a drawn path (six numbers a corner). */
export function drawn(pts: number[], closed = true, n = 18): Contour[] {
  const m = pts.length / 6; if (m < 2) return []; const o: number[] = [pts[0], pts[1]];
  for (let i = 0; i < (closed ? m : m - 1); i++) { const a = i * 6, b = ((i + 1) % m) * 6, x0 = pts[a], y0 = pts[a + 1], x3 = pts[b], y3 = pts[b + 1], flat = !pts[a + 4] && !pts[a + 5] && !pts[b + 2] && !pts[b + 3]; if (flat) { o.push(x3, y3); continue; } const x1 = x0 + pts[a + 4], y1 = y0 + pts[a + 5], x2 = x3 + pts[b + 2], y2 = y3 + pts[b + 3]; for (let j = 1; j <= n; j++) { const t = j / n, u = 1 - t; o.push(u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3, u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3); } }
  if (closed) o.length -= 2; return [{ p: o, closed }];
}
/** Shape of an animated path at a time. Paths with different corner counts switch instead of blending. */
export function pathAt(keys: PathKey[] | undefined, still: number[], t: number): number[] {
  if (!keys?.length) return still; if (t <= keys[0].t) return keys[0].pts; const l = keys[keys.length - 1]; if (t >= l.t) return l.pts; let i = 0; while (keys[i + 1].t <= t) i++; const a = keys[i], b = keys[i + 1], u = ease(a.e as Ease, (t - a.t) / Math.max(1, b.t - a.t)); if (a.pts.length !== b.pts.length) return u < 1 ? a.pts : b.pts; return a.pts.map((v, j) => v + (b.pts[j] - v) * u);
}
export const lengthOf = (c: Contour) => { let s = 0; const p = c.p, n = p.length; for (let i = 2; i < n; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); if (c.closed && n > 4) s += Math.hypot(p[0] - p[n - 2], p[1] - p[n - 1]); return s; };
/** Keep only part of each contour. a and b run 0..1; the offset may wrap round a closed shape. */
export function trimPath(cs: Contour[], a: number, b: number, off = 0): Contour[] {
  if (a > b) [a, b] = [b, a]; a = Math.max(0, a); b = Math.min(1, b); if (b - a >= 0.99999) return cs; if (b - a <= 1e-5) return [];
  const out: Contour[] = [];
  for (const c of cs) { const L = lengthOf(c), p = c.closed ? [...c.p, c.p[0], c.p[1]] : c.p; const cut = (s: number, e: number) => { const o: number[] = []; let d = 0; for (let i = 2; i < p.length; i += 2) { const x0 = p[i - 2], y0 = p[i - 1], x1 = p[i], y1 = p[i + 1], l = Math.hypot(x1 - x0, y1 - y0), n = d + l; if (n >= s && d <= e && l > 0) { const u = Math.max(0, (s - d) / l), v = Math.min(1, (e - d) / l); if (!o.length) o.push(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u); o.push(x0 + (x1 - x0) * v, y0 + (y1 - y0) * v); } d = n; } return o; };
    let s = a + off, e = b + off; const f = Math.floor(s); s -= f; e -= f; if (!c.closed) { const o = cut(Math.min(1, a + off) * L, Math.min(1, Math.max(0, b + off)) * L); if (o.length > 2) out.push({ p: o, closed: false }); continue; }
    if (e <= 1) out.push({ p: cut(s * L, e * L), closed: false }); else out.push({ p: [...cut(s * L, L), ...cut(0, (e - 1) * L).slice(2)], closed: false }); }
  return out.filter((c) => c.p.length > 2);
}
/** Evenly spaced points, so roughening does not depend on how a shape was built. */
export function resample(c: Contour, n: number): Contour { const L = lengthOf(c), p = c.closed ? [...c.p, c.p[0], c.p[1]] : c.p, o: number[] = []; let d = 0, i = 2; const m = c.closed ? n : n - 1; for (let j = 0; j < n; j++) { const s = (L * j) / m; for (;;) { const l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); if (d + l >= s - 1e-9 || i + 2 >= p.length) { const u = l > 0 ? Math.min(1, (s - d) / l) : 0; o.push(p[i - 2] + (p[i] - p[i - 2]) * u, p[i - 1] + (p[i + 1] - p[i - 1]) * u); break; } d += l; i += 2; } } return { p: o, closed: c.closed }; }
/** Path operators: rough edges, twist, and pulling corners in or out. */
export function deform(cs: Contour[], rough: number, twist: number, pucker: number, seed: number): Contour[] {
  if (!rough && !twist && !pucker) return cs; const h = (n: number) => { const x = Math.sin(n * 91.7 + seed * 47.3) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  return cs.map((c) => { const q = resample(c, 160); return { ...q, p: q.p.map((_, i) => { const j = i >> 1, x = q.p[j * 2], y = q.p[j * 2 + 1], r = Math.hypot(x, y); let nx = x, ny = y; if (pucker) { const k = Math.pow(Math.max(1e-4, r), pucker * 1.2); nx *= k; ny *= k; } if (twist) { const a = (twist * Math.PI) / 180 * r, cc = Math.cos(a), s = Math.sin(a); [nx, ny] = [nx * cc - ny * s, nx * s + ny * cc]; } if (rough) { const u = j / 4, a = Math.floor(u), f = u - a, g = f * f * (3 - 2 * f), w = q.closed ? 40 : 1e9; nx += rough * 0.25 * (h(a % w) * (1 - g) + h((a + 1) % w) * g); ny += rough * 0.25 * (h((a % w) + 500) * (1 - g) + h(((a + 1) % w) + 500) * g); } return i % 2 ? ny : nx; }) }; });
}
/** Even-odd point test, for picking shapes in the monitor. */
export function inside(cs: Contour[], x: number, y: number): boolean { let on = false; for (const { p } of cs) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) on = !on; return on; }

/** Point tracking on small grey pictures: a patch is followed from frame to frame by normalised correlation, then refined below a pixel. */
export type Gray = { w: number; h: number; d: Uint8Array };
export type TrackPoint = { x: number; y: number; /** 0..1, how well the patch still matches */ ok: number };
type Patch = { r: number; v: Float32Array; sd: number };

const px = (g: Gray, x: number, y: number) => { x = x < 0 ? 0 : x > g.w - 1.001 ? g.w - 1.001 : x; y = y < 0 ? 0 : y > g.h - 1.001 ? g.h - 1.001 : y; const i = x | 0, j = y | 0, a = x - i, b = y - j, o = j * g.w + i, d = g.d; return (d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + g.w] * (1 - a) + d[o + g.w + 1] * a) * b; };
function patch(g: Gray, x: number, y: number, r: number): Patch { const n = 2 * r + 1, v = new Float32Array(n * n); let s = 0; for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) s += v[k] = px(g, x + i - r, y + j - r); s /= v.length; let q = 0; for (let k = 0; k < v.length; k++) { v[k] -= s; q += v[k] * v[k]; } return { r, v, sd: Math.sqrt(q) }; }
function score(g: Gray, p: Patch, x: number, y: number): number { const n = 2 * p.r + 1, whole = Number.isInteger(x) && Number.isInteger(y) && x >= p.r && y >= p.r && x < g.w - p.r && y < g.h - p.r; let s = 0, q = 0, c = 0; for (let j = 0, k = 0; j < n; j++) { let o = (y - p.r + j) * g.w + x - p.r; for (let i = 0; i < n; i++, k++, o++) { const a = whole ? g.d[o] : px(g, x + i - p.r, y + j - p.r); s += a; q += a * a; c += a * p.v[k]; } } const va = Math.sqrt(Math.max(0, q - (s * s) / p.v.length)); return va < 1e-3 || p.sd < 1e-3 ? 0 : c / (va * p.sd); }
export function half(g: Gray): Gray { const w = g.w >> 1, h = g.h >> 1, d = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * 2 * g.w + x * 2; d[y * w + x] = (g.d[o] + g.d[o + 1] + g.d[o + g.w] + g.d[o + g.w + 1] + 2) >> 2; } return { w, h, d }; }
function search(g: Gray, p: Patch, x: number, y: number, R: number): [number, number, number] { let bx = Math.round(x), by = Math.round(y), b = -2; const cx = bx, cy = by; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const s = score(g, p, cx + i, cy + j) - (i * i + j * j) * 2e-5; if (s > b) { b = s; bx = cx + i; by = cy + j; } } return [bx, by, b]; }
/** Peak of the correlation surface from its neighbours. */
function refine(g: Gray, p: Patch, x: number, y: number): [number, number, number] { const c = score(g, p, x, y), l = score(g, p, x - 1, y), r = score(g, p, x + 1, y), u = score(g, p, x, y - 1), d = score(g, p, x, y + 1), fx = l + r - 2 * c, fy = u + d - 2 * c; let nx = x + (Math.abs(fx) > 1e-9 ? Math.max(-0.5, Math.min(0.5, (l - r) / (2 * fx))) : 0), ny = y + (Math.abs(fy) > 1e-9 ? Math.max(-0.5, Math.min(0.5, (u - d) / (2 * fy))) : 0), b = score(g, p, nx, ny); for (const st of [0.25, 0.12, 0.06]) for (const [i, j] of [[-st, 0], [st, 0], [0, -st], [0, st]]) { const s = score(g, p, nx + i, ny + j); if (s > b) { b = s; nx += i; ny += j; } } return [nx, ny, b]; }

/**
 * Follow a point through frames in either direction. Positions are fractions of the picture. The first patch is kept as the
 * reference, so slow drift is pulled back; a second, recent patch copes with the subject changing shape.
 */
export class Tracker {
  private first: Patch; private recent: Patch; private low: Patch; private x: number; private y: number; private vx = 0; private vy = 0; lost = false; at: TrackPoint;
  constructor(g: Gray, x: number, y: number, private size = 0.05, private reach = 0.09) { this.x = x * g.w; this.y = y * g.h; const r = Math.max(5, Math.min(22, Math.round((size * Math.min(g.w, g.h)) / 1.4))); this.first = this.recent = patch(g, this.x, this.y, r); const l = half(half(g)); this.low = patch(l, this.x / 4, this.y / 4, Math.max(3, Math.round(r / 2.5))); this.at = { x, y, ok: 1 }; }
  /** False when the starting area is flat, with nothing to hold on to. */
  usable() { return this.first.sd / Math.sqrt(this.first.v.length) > 3; }
  step(g: Gray): TrackPoint {
    if (this.lost) return (this.at = { ...this.at, ok: 0 });
    const l = half(half(g)), R = Math.max(4, Math.round((this.reach * Math.min(l.w, l.h)))), px0 = this.x + this.vx, py0 = this.y + this.vy; const [lx, ly, ls] = search(l, this.low, px0 / 4, py0 / 4, R);
    // start again from the coarse match, and also from where motion says it should be
    let best: [number, number, number] = [px0, py0, -2]; for (const [sx, sy] of [[lx * 4, ly * 4], [px0, py0]]) { const a = search(g, this.recent, sx, sy, 5); if (a[2] > best[2]) best = a; } let [x, y, s] = refine(g, this.recent, best[0], best[1]);
    const f = search(g, this.first, x, y, 2), [fx, fy, fs] = refine(g, this.first, f[0], f[1]); if (fs > 0.86 && Math.hypot(fx - x, fy - y) < 3) { x = fx; y = fy; s = Math.max(s, fs); }
    if (s < 0.55 || x < 0 || y < 0 || x > g.w || y > g.h) { this.lost = true; return (this.at = { ...this.at, ok: Math.max(0, s) }); }
    this.vx = (x - this.x) * 0.7 + this.vx * 0.3; this.vy = (y - this.y) * 0.7 + this.vy * 0.3; this.x = x; this.y = y; if (fs < 0.92) { this.recent = patch(g, x, y, this.recent.r); if (ls < 0.9) this.low = patch(l, x / 4, y / 4, this.low.r); }
    return (this.at = { x: x / g.w, y: y / g.h, ok: s });
  }
}
/** The strongest corner near a point, so a rough click still lands on something that can be followed. */
export function goodPoint(g: Gray, x: number, y: number, reach = 0.02): { x: number; y: number } { const R = Math.max(2, Math.round(reach * Math.min(g.w, g.h))), X = Math.round(x * g.w), Y = Math.round(y * g.h); let b = -1, bx = X, by = Y; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const s = corner(g, X + i, Y + j) / (1 + (i * i + j * j) / (R * R)); if (s > b) { b = s; bx = X + i; by = Y + j; } } return { x: bx / g.w, y: by / g.h }; }
export function corner(g: Gray, x: number, y: number): number { let a = 0, b = 0, c = 0; if (x < 6 || y < 6 || x > g.w - 7 || y > g.h - 7) return 0; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const o = (y + j) * g.w + x + i, gx = g.d[o + 1] - g.d[o - 1], gy = g.d[o + g.w] - g.d[o - g.w]; a += gx * gx; b += gy * gy; c += gx * gy; } const t = a + b, d = Math.sqrt((a - b) ** 2 + 4 * c * c); return (t - d) / 2; }
/** Spread-out corners across the picture, for stabilising without choosing points. */
export function autoPoints(g: Gray, n = 24): { x: number; y: number }[] { const cols = 6, rows = Math.ceil(n / cols), o: { x: number; y: number; s: number }[] = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { let b = 0, bx = 0, by = 0; for (let y = Math.round((g.h * (j + 0.08)) / rows); y < (g.h * (j + 0.92)) / rows; y += 3) for (let x = Math.round((g.w * (i + 0.08)) / cols); x < (g.w * (i + 0.92)) / cols; x += 3) { const s = corner(g, x, y); if (s > b) { b = s; bx = x; by = y; } } if (b > 900) o.push({ x: bx / g.w, y: by / g.h, s: b }); } return o; }
export type Motion = { dx: number; dy: number; scale: number; rot: number };
/** Best shift, zoom and turn that carries points A onto points B, ignoring the ones that moved differently. */
export function fitMotion(A: { x: number; y: number }[], B: { x: number; y: number }[], aspect: number): Motion {
  let idx = A.map((_, i) => i); let m: Motion = { dx: 0, dy: 0, scale: 1, rot: 0 }; if (!A.length) return m;
  // start from the pair of points most others agree with, so people walking through the shot do not pull the answer
  if (A.length >= 6) {
    let best = Infinity, keep: number[] | null = null; const n = A.length;
    for (let k = 0; k < 80; k++) { const i = (k * 7) % n, j = (i + 1 + ((k * 13) % (n - 1))) % n; if (i === j) continue; const x = (A[j].x - A[i].x) * aspect, y = A[j].y - A[i].y, u = (B[j].x - B[i].x) * aspect, v = B[j].y - B[i].y, q = x * x + y * y; if (q < 0.01) continue; const c = (x * u + y * v) / q, d = (x * v - y * u) / q, tx = B[i].x * aspect - (c * A[i].x * aspect - d * A[i].y), ty = B[i].y - (d * A[i].x * aspect + c * A[i].y), e = A.map((a, z) => Math.hypot(c * a.x * aspect - d * a.y + tx - B[z].x * aspect, d * a.x * aspect + c * a.y + ty - B[z].y)), m1 = [...e].sort((a, b) => a - b)[n >> 1]; if (m1 < best) { best = m1; const lim = Math.max(0.0015, m1 * 2.5); keep = e.map((_, z) => z).filter((z) => e[z] <= lim); } }
    if (keep && keep.length >= 4) idx = keep;
  }
  for (let pass = 0; pass < 4; pass++) {
    const n = idx.length; let ax = 0, ay = 0, bx = 0, by = 0; for (const i of idx) { ax += A[i].x * aspect; ay += A[i].y; bx += B[i].x * aspect; by += B[i].y; } ax /= n; ay /= n; bx /= n; by /= n; let s1 = 0, s2 = 0, q = 0; for (const i of idx) { const x = A[i].x * aspect - ax, y = A[i].y - ay, u = B[i].x * aspect - bx, v = B[i].y - by; s1 += x * u + y * v; s2 += x * v - y * u; q += x * x + y * y; }
    const rot = n > 1 && q > 1e-6 ? Math.atan2(s2, s1) : 0, scale = n > 1 && q > 1e-6 ? Math.hypot(s1, s2) / q : 1, c = Math.cos(rot) * scale, s = Math.sin(rot) * scale, tx = bx - (c * ax - s * ay), ty = by - (s * ax + c * ay), err = (i: number) => { const x = A[i].x * aspect, y = A[i].y; return Math.hypot(c * x - s * y + tx - B[i].x * aspect, s * x + c * y + ty - B[i].y); };
    // describe the shift about the middle of the picture
    const mx = aspect / 2, my = 0.5; m = { dx: (c * mx - s * my + tx - mx) / aspect, dy: s * mx + c * my + ty - my, scale, rot: (rot * 180) / Math.PI }; if (n < 4) break; const e = A.map((_, i) => err(i)), srt = [...e].sort((a, b) => a - b), lim = Math.max(0.0015, srt[srt.length >> 1] * 2.5), next = A.map((_, i) => i).filter((i) => e[i] <= lim); if (next.length < 3 || next.length === idx.length) break; idx = next;
  }
  return m;
}
/** Compose two movements about the picture's middle: first a, then b. */
export function compose(a: Motion, b: Motion, A: number): Motion { const r = (b.rot * Math.PI) / 180, c = Math.cos(r) * b.scale, s = Math.sin(r) * b.scale; return { dx: (c * a.dx * A - s * a.dy) / A + b.dx, dy: s * a.dx * A + c * a.dy + b.dy, scale: a.scale * b.scale, rot: a.rot + b.rot }; }
/** Smooth a path with a Gaussian window; used to keep the intended camera move and drop the shake. */
export function smooth(v: number[], sigma: number): number[] { const R = Math.ceil(sigma * 2.5); return v.map((_, i) => { let s = 0, w = 0; for (let j = -R; j <= R; j++) { const k = Math.max(0, Math.min(v.length - 1, i + j)), g = Math.exp((-0.5 * j * j) / (sigma * sigma)); s += v[k] * g; w += g; } return s / w; }); }
/** Drop samples a straight line already covers, so a track leaves tidy keyframes. */
export function thin(pts: { t: number; v: number }[], tol: number): { t: number; v: number }[] { if (pts.length < 3) return pts; const keep = new Set([0, pts.length - 1]), go = (a: number, b: number) => { let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const u = (pts[i].t - pts[a].t) / (pts[b].t - pts[a].t), e = Math.abs(pts[a].v + (pts[b].v - pts[a].v) * u - pts[i].v); if (e > m) { m = e; k = i; } } if (m > tol && k > 0) { keep.add(k); go(a, k); go(k, b); } }; go(0, pts.length - 1); return pts.filter((_, i) => keep.has(i)); }

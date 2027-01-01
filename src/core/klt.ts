/** Many points at once: corners are found across the picture and followed from frame to frame with sub-pixel accuracy, for solving the camera. */
import type { Gray } from './track';
type F = { w: number; h: number; d: Float32Array }; export type Pyr = F[];
/** One point followed through the shot. `xy` holds x, y in pixels for each frame from `from`. */
export type Trail = { from: number; xy: number[] };
const blur = (a: Float32Array, w: number, h: number) => { const t = new Float32Array(a.length), o = new Float32Array(a.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, l = x ? a[i - 1] : a[i], r = x < w - 1 ? a[i + 1] : a[i]; t[i] = (l + 2 * a[i] + r) * 0.25; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, u = y ? t[i - w] : t[i], d = y < h - 1 ? t[i + w] : t[i]; o[i] = (u + 2 * t[i] + d) * 0.25; } return o; };
export function pyramid(g: Gray, levels = 5): Pyr { const o: Pyr = [{ w: g.w, h: g.h, d: blur(Float32Array.from(g.d), g.w, g.h) }]; while (o.length < levels && Math.min(o[o.length - 1].w, o[o.length - 1].h) > 48) { const p = o[o.length - 1], b = blur(p.d, p.w, p.h), w = p.w >> 1, h = p.h >> 1, d = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * 2 * p.w + x * 2; d[y * w + x] = (b[i] + b[i + 1] + b[i + p.w] + b[i + p.w + 1]) * 0.25; } o.push({ w, h, d }); } return o; }
const at = (f: F, x: number, y: number) => { const X = x < 0 ? 0 : x > f.w - 1.001 ? f.w - 1.001 : x, Y = y < 0 ? 0 : y > f.h - 1.001 ? f.h - 1.001 : y, i = X | 0, j = Y | 0, a = X - i, b = Y - j, o = j * f.w + i, d = f.d; return (d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + f.w] * (1 - a) + d[o + f.w + 1] * a) * b; };
const R = 9, N = 2 * R + 1, M = N * N, T = new Float32Array(M), GX = new Float32Array(M), GY = new Float32Array(M), WT = Float32Array.from({ length: M }, (_, k) => { const i = (k % N) - R, j = Math.floor(k / N) - R; return Math.exp(-(i * i + j * j) / (2 * (R * 0.62) ** 2)); });
/** Where the patch round (x, y) in A went in B. Starts from (u, v). Brightness and contrast may change. Null when lost. */
export function flowTo(A: Pyr, B: Pyr, x: number, y: number, u = x, v = y, top = A.length - 1): [number, number, number] | null {
  let dx = u - x, dy = v - y, err = 1; for (let l = top; l >= 0; l--) {
    const s = 1 / 2 ** l, a = A[l], b = B[l], off = (1 - s) * 0.5, cx = x * s - off, cy = y * s - off; let gx = dx * s, gy = dy * s, mean = 0, W = 0, h11 = 0, h12 = 0, h22 = 0; for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const px = cx + i - R, py = cy + j - R; T[k] = at(a, px, py); GX[k] = (at(a, px + 1, py) - at(a, px - 1, py)) * 0.5; GY[k] = (at(a, px, py + 1) - at(a, px, py - 1)) * 0.5; mean += T[k] * WT[k]; W += WT[k]; } mean /= W; let sa = 0; for (let k = 0; k < M; k++) { const w = WT[k]; h11 += w * GX[k] * GX[k]; h12 += w * GX[k] * GY[k]; h22 += w * GY[k] * GY[k]; sa += w * (T[k] - mean) ** 2; } const det = h11 * h22 - h12 * h12; if (det < 1e-3 || sa < 1e-3) { if (l) continue; return null; }
    for (let it = 0; it < (l ? 8 : 18); it++) { let mb = 0, sb = 0, sc = 0; for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const q = at(b, cx + gx + i - R, cy + gy + j - R), w = WT[k]; mb += w * q; sb += w * q * q; sc += w * q * (T[k] - mean); } mb /= W; const vb = Math.max(1e-6, sb - W * mb * mb), gain = Math.sqrt(sa / vb); err = 1 - sc / Math.sqrt(sa * vb); let b1 = 0, b2 = 0; const G = Math.max(0.5, Math.min(2, gain)); for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const e = T[k] - mean - (at(b, cx + gx + i - R, cy + gy + j - R) - mb) * G, w = WT[k]; b1 += w * e * GX[k]; b2 += w * e * GY[k]; } const ux = (h22 * b1 - h12 * b2) / det, uy = (h11 * b2 - h12 * b1) / det; gx += ux; gy += uy; if (ux * ux + uy * uy < (l ? 1e-3 : 1e-6)) break; }
    dx = gx / s; dy = gy / s; if (!Number.isFinite(dx + dy) || Math.hypot(dx, dy) > A[0].w) return null;
  } const X = x + dx, Y = y + dy; return X < 2 || Y < 2 || X > A[0].w - 3 || Y > A[0].h - 3 ? null : [X, Y, err];
}
/** Corners at least `gap` pixels apart and away from points already followed. */
export function corners(p: Pyr, want: number, have: [number, number][], gap: number): [number, number][] {
  const f = p[0], W = f.w, H = f.h, gx = new Float32Array(W * H), gy = new Float32Array(W * H); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; gx[i] = f.d[i + 1] - f.d[i - 1]; gy[i] = f.d[i + W] - f.d[i - W]; }
  const list: [number, number, number][] = [], E = 12; for (let y = E; y < H - E; y += 2) for (let x = E; x < W - E; x += 2) { let a = 0, b = 0, c = 0; for (let j = -3; j <= 3; j++) for (let i = (y + j) * W + x - 3, e = i + 7; i < e; i++) { const u = gx[i], v = gy[i]; a += u * u; b += v * v; c += u * v; } const s = (a + b - Math.sqrt((a - b) ** 2 + 4 * c * c)) / 2; if (s > 700) list.push([x, y, s]); }
  // share points between areas, so one busy corner does not take them all
  const C = 8, cell = (x: number, y: number) => Math.min(C - 1, Math.floor((x / W) * C)) + C * Math.min(C - 1, Math.floor((y / H) * C)), cap = Math.ceil((want + have.length) / 28), full = new Int32Array(C * C), grid = new Map<number, [number, number][]>(), G = Math.max(4, gap), key = (x: number, y: number) => Math.floor(x / G) + 4096 * Math.floor(y / G), put = (x: number, y: number) => { const k = key(x, y); grid.set(k, [...(grid.get(k) ?? []), [x, y]]); full[cell(x, y)]++; }, free = (x: number, y: number) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const q of grid.get(key(x, y) + i + 4096 * j) ?? []) if ((q[0] - x) ** 2 + (q[1] - y) ** 2 < G * G) return false; return true; }; for (const [x, y] of have) put(x, y);
  list.sort((a, b) => b[2] - a[2]); const o: [number, number][] = []; for (const [x, y] of list) { if (o.length >= want) break; if (full[cell(x, y)] >= cap || !free(x, y)) continue; put(x, y); o.push([x, y]); } return o;
}
/** Feed frames in order; read `trails` at the end. */
export class Follower {
  trails: Trail[] = []; private live: { t: Trail; x: number; y: number; vx: number; vy: number; ref: Pyr; rx: number; ry: number }[] = []; private prev: Pyr | null = null; private n = 0;
  constructor(private want = 320, private skip: (x: number, y: number, frame: number) => boolean = () => false) {}
  get alive() { return this.live.length; }
  step(g: Gray) {
    const p = pyramid(g), gap = Math.sqrt((g.w * g.h) / this.want) * 0.45; if (this.prev) {
      const keep: typeof this.live = []; for (const l of this.live) { const a = flowTo(this.prev, p, l.x, l.y, l.x + l.vx, l.y + l.vy, l.vx || l.vy ? 3 : undefined); if (!a || a[2] > 0.25) continue; const b = flowTo(p, this.prev, a[0], a[1], l.x, l.y, 1); if (!b || Math.hypot(b[0] - l.x, b[1] - l.y) > 0.6) continue; let [x, y] = a;
        // compare with the picture from when this point was last refreshed, which stops slow drift
        if (l.ref !== this.prev) { const r = flowTo(l.ref, p, l.rx, l.ry, x, y, 0); if (r && r[2] < 0.06 && Math.hypot(r[0] - x, r[1] - y) < 1.5) { x = r[0]; y = r[1]; } else { l.ref = p; l.rx = x; l.ry = y; } } if (this.skip(x, y, this.n)) continue; l.vx = x - l.x; l.vy = y - l.y; l.x = x; l.y = y; l.t.xy.push(x, y); keep.push(l); }
      this.live = keep; }
    if (this.live.length < this.want * 0.8 || this.n % 8 === 0) for (const [x, y] of corners(p, this.want - this.live.length, this.live.map((l) => [l.x, l.y]), gap)) { if (this.skip(x, y, this.n)) continue; const t: Trail = { from: this.n, xy: [x, y] }; this.trails.push(t); this.live.push({ t, x, y, vx: 0, vy: 0, ref: p, rx: x, ry: y }); } this.prev = p; this.n++;
  }
}

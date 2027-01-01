/** Offline audio processing at 48 kHz stereo. Plain functions on Float32Arrays, so preview, export and tests share them. */
export const SR = 48000;
export type Stereo = [Float32Array, Float32Array];
export const silent = (n: number): Stereo => [new Float32Array(n), new Float32Array(n)];
export const db = (x: number) => 10 ** (x / 20);
export const toDb = (x: number) => 20 * Math.log10(Math.max(1e-9, x));
export const peak = (b: Stereo) => { let m = 0; for (const c of b) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > m) m = a; } return m; };
export const rms = (b: Stereo) => { let s = 0; for (const c of b) for (let i = 0; i < c.length; i++) s += c[i] * c[i]; return Math.sqrt(s / Math.max(1, b[0].length * 2)); };
export function rng(seed: number) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// ---------------------------------------------------------------- filters
type Bq = [number, number, number, number, number];
export function biquad(type: string, freq: number, q = 0.707, gain = 0): Bq {
  const w = (2 * Math.PI * Math.min(freq, SR * 0.49)) / SR, c = Math.cos(w), s = Math.sin(w), a = s / (2 * q), A = 10 ** (gain / 40), r = 2 * Math.sqrt(A) * a;
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  switch (type) {
    case 'lp': b0 = b2 = (1 - c) / 2; b1 = 1 - c; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; break;
    case 'hp': b0 = b2 = (1 + c) / 2; b1 = -1 - c; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; break;
    case 'bp': b0 = a; b2 = -a; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; break;
    case 'notch': b0 = b2 = 1; b1 = a1 = -2 * c; a0 = 1 + a; a2 = 1 - a; break;
    case 'peak': b0 = 1 + a * A; b1 = a1 = -2 * c; b2 = 1 - a * A; a0 = 1 + a / A; a2 = 1 - a / A; break;
    case 'ls': b0 = A * (A + 1 - (A - 1) * c + r); b1 = 2 * A * (A - 1 - (A + 1) * c); b2 = A * (A + 1 - (A - 1) * c - r); a0 = A + 1 + (A - 1) * c + r; a1 = -2 * (A - 1 + (A + 1) * c); a2 = A + 1 + (A - 1) * c - r; break;
    case 'hs': b0 = A * (A + 1 + (A - 1) * c + r); b1 = -2 * A * (A - 1 + (A + 1) * c); b2 = A * (A + 1 + (A - 1) * c - r); a0 = A + 1 - (A - 1) * c + r; a1 = 2 * (A - 1 - (A + 1) * c); a2 = A + 1 - (A - 1) * c - r; break;
    case 'ap': b0 = 1 - a; b1 = a1 = -2 * c; b2 = 1 + a; a0 = 1 + a; a2 = 1 - a; break;
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
export function filt(x: Float32Array, c: Bq): Float32Array {
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = c[0] * x[i] + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = Math.abs(v) < 1e-20 ? 0 : v; y[i] = v; }
  return y;
}
export const each = (b: Stereo, f: (x: Float32Array, ch: number) => Float32Array): Stereo => [f(b[0], 0), f(b[1], 1)];

// ---------------------------------------------------------------- FFT
const tw = new Map<number, [Float64Array, Float64Array, Uint32Array]>();
function tables(n: number) { let t = tw.get(n); if (!t) { const c = new Float64Array(n / 2), s = new Float64Array(n / 2), r = new Uint32Array(n), bits = Math.log2(n); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos((2 * Math.PI * i) / n); s[i] = Math.sin((2 * Math.PI * i) / n); } for (let i = 0; i < n; i++) { let v = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) v |= 1 << (bits - 1 - b); r[i] = v; } t = [c, s, r]; tw.set(n, t); } return t; }
export function fft(re: Float64Array, im: Float64Array, inv = false): void {
  const n = re.length, [c, s, r] = tables(n);
  for (let i = 0; i < n; i++) if (r[i] > i) { let t = re[i]; re[i] = re[r[i]]; re[r[i]] = t; t = im[i]; im[i] = im[r[i]]; im[r[i]] = t; }
  for (let size = 2; size <= n; size *= 2) { const h = size / 2, st = n / size; for (let i = 0; i < n; i += size) for (let j = 0, k = 0; j < h; j++, k += st) { const wr = c[k], wi = inv ? s[k] : -s[k], a = i + j, b = a + h, xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; } }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
/** Overlap-add spectral processing. fn edits the bins in place. */
export function stft(x: Float32Array, N: number, hop: number, fn: (re: Float64Array, im: Float64Array, frame: number) => void): Float32Array {
  const y = new Float32Array(x.length), w = new Float64Array(N), re = new Float64Array(N), im = new Float64Array(N); let sum = 0;
  for (let i = 0; i < N; i++) { w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N); sum += w[i] * w[i]; }
  const g = hop / sum;
  for (let p = -N + hop, f = 0; p < x.length; p += hop, f++) {
    for (let i = 0; i < N; i++) { re[i] = (x[p + i] ?? 0) * w[i]; im[i] = 0; }
    fft(re, im); fn(re, im, f);
    for (let i = 1; i < N / 2; i++) { re[N - i] = re[i]; im[N - i] = -im[i]; }
    im[0] = im[N / 2] = 0; fft(re, im, true);
    for (let i = 0; i < N; i++) if (p + i >= 0 && p + i < y.length) y[p + i] += re[i] * w[i] * g;
  }
  return y;
}

// ---------------------------------------------------------------- time and pitch
const cubic = (x: Float32Array, t: number) => { const i = Math.floor(t), f = t - i, a = x[i - 1] ?? 0, b = x[i] ?? 0, c = x[i + 1] ?? 0, d = x[i + 2] ?? 0; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };
/** Read a source along an arbitrary time map (samples to samples). Pitch follows speed. */
export function varispeed(src: Stereo, n: number, map: (i: number) => number, maxRate: number): Stereo {
  const s = maxRate > 1.15 ? each(src, (x) => filt(filt(x, biquad('lp', (SR * 0.46) / maxRate, 0.54)), biquad('lp', (SR * 0.46) / maxRate, 1.31))) : src;
  const out = silent(n), G = 32; let a = map(0);
  for (let i = 0; i < n; i += G) { const b = map(i + G), d = (b - a) / G; for (let j = 0; j < G && i + j < n; j++) { const t = a + d * j; out[0][i + j] = cubic(s[0], t); out[1][i + j] = cubic(s[1], t); } a = b; }
  return out;
}
/** Waveform-similarity overlap-add along a time map: speed changes, pitch stays. Handles reverse and holds. */
export function stretch(src: Stereo, n: number, map: (i: number) => number): Stereo {
  const N = 2048, H = N / 2, S = 640, out = silent(n), len = src[0].length, mono = new Float32Array(len), win = new Float32Array(N);
  for (let i = 0; i < len; i++) mono[i] = (src[0][i] + src[1][i]) * 0.5;
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / N);
  let prev = -1, pdir = 1;
  for (let o = -H; o < n; o += H) {
    const c = o + H, t0 = map(c), dir = map(c + 64) - map(c - 64) < -1 ? -1 : 1; let at = Math.round(t0) - dir * H;
    if (prev >= 0 && dir === pdir) {
      const nat = prev + dir * H; let best = -Infinity, bd = 0;
      const score = (d: number, st: number) => { let s = 0, e = 1e-6; for (let i = 0; i < H; i += st) { const a = mono[nat + dir * i] ?? 0, b = mono[at + d + dir * i] ?? 0; s += a * b; e += b * b; } return s / Math.sqrt(e); };
      for (let d = -S; d <= S; d += 8) { const s = score(d, 8) - Math.abs(d) * 1e-7; if (s > best) { best = s; bd = d; } }
      const mid = bd; best = -Infinity; for (let d = mid - 8; d <= mid + 8; d += 1) { const s = score(d, 4); if (s > best) { best = s; bd = d; } }
      at += bd;
    }
    for (let i = 0; i < N; i++) { const k = o + i; if (k < 0 || k >= n) continue; const q = at + dir * i; if (q >= 0 && q < len) { out[0][k] += src[0][q] * win[i]; out[1][k] += src[1][q] * win[i]; } }
    prev = Math.max(0, at); pdir = dir;
  }
  return out;
}
export function pitchShift(b: Stereo, semi: number): Stereo {
  if (!semi) return b;
  const r = 2 ** (semi / 12), n = b[0].length, m = Math.ceil(n * r) + 4;
  return varispeed(stretch(b, m, (i) => i / r), n, (i) => i * r, r);
}

// ---------------------------------------------------------------- dynamics
export function envelope(b: Stereo, att: number, rel: number): Float32Array {
  const n = b[0].length, e = new Float32Array(n), a = Math.exp(-1 / (att * SR)), r = Math.exp(-1 / (rel * SR)); let v = 0;
  for (let i = 0; i < n; i++) { const x = Math.max(Math.abs(b[0][i]), Math.abs(b[1][i])); v = x > v ? a * v + (1 - a) * x : r * v + (1 - r) * x; e[i] = v; }
  return e;
}
const applyGain = (b: Stereo, g: (i: number) => number): Stereo => { const o = silent(b[0].length); for (let i = 0; i < b[0].length; i++) { const k = g(i); o[0][i] = b[0][i] * k; o[1][i] = b[1][i] * k; } return o; };
export function compress(b: Stereo, thresh: number, ratio: number, att: number, rel: number, makeup: number, knee = 6): Stereo {
  const e = envelope(b, att, rel); const mk = db(makeup);
  return applyGain(b, (i) => { const x = toDb(e[i]) - thresh; const over = x < -knee / 2 ? 0 : x > knee / 2 ? x : (x + knee / 2) ** 2 / (2 * knee); return db(-over * (1 - 1 / ratio)) * mk; });
}
/** Look-ahead limiter. Output never passes the ceiling. */
export function limit(b: Stereo, ceilDb = -1, rel = 0.12): Stereo {
  const n = b[0].length, c = db(ceilDb), L = 240, need = new Float32Array(n + L).fill(1);
  let hot = false;
  for (let i = 0; i < n; i++) { const x = Math.max(Math.abs(b[0][i]), Math.abs(b[1][i])); if (x > c) { need[i] = c / x; hot = true; } }
  if (!hot) return b;
  // sliding minimum over the look-ahead, release smoothing, then a box average the same length: the average of minima is always <= the need at that sample
  const mn = new Float32Array(n + L), dq = new Int32Array(n + L); let h = 0, t = 0;
  for (let i = 0; i < n + L; i++) { while (t > h && need[dq[t - 1]] >= need[i]) t--; dq[t++] = i; if (dq[h] <= i - L) h++; mn[i] = need[dq[h]]; }
  const r = Math.exp(-1 / (rel * SR)); let g = 1; for (let i = 0; i < n + L; i++) { g = Math.min(mn[i], 1 - (1 - g) * r); mn[i] = g; }
  const out = silent(n); let sum = 0; for (let i = 0; i < L; i++) sum += i === 0 ? mn[0] : mn[i];
  for (let i = 0; i < n; i++) { const k = Math.min(sum / L, need[i]); out[0][i] = b[0][i] * k; out[1][i] = b[1][i] * k; sum += mn[i + L] - mn[i]; }
  return out;
}
/** Integrated loudness, ITU-R BS.1770 K-weighting with gating. */
export function lufs(b: Stereo): number {
  const k = each(b, (x) => filt(filt(x, biquad('hs', 1681.97, 0.7072, 4)), biquad('hp', 38.13, 0.5))), B = Math.round(SR * 0.4), H = B >> 2, p: number[] = [];
  for (let i = 0; i + B <= Math.max(B, k[0].length); i += H) { let s = 0; for (const c of k) for (let j = i; j < Math.min(c.length, i + B); j++) s += c[j] * c[j]; p.push(s / B); }
  const L = (x: number) => -0.691 + 10 * Math.log10(Math.max(1e-12, x)), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const g1 = p.filter((x) => L(x) > -70); if (!g1.length) return -70;
  const th = L(mean(g1)) - 10; return L(mean(g1.filter((x) => L(x) > th)));
}

// ---------------------------------------------------------------- effects
export type NodeDef = { name: string; ps: Record<string, [label: string, min: number, max: number, def: number]>; run: (b: Stereo, p: Record<string, number>) => Stereo };
const F: (l: string, a: number, b: number, d: number) => [string, number, number, number] = (l, a, b, d) => [l, a, b, d];
const wet = (a: Stereo, b: Stereo, m: number): Stereo => { const o = silent(a[0].length); for (let c = 0; c < 2; c++) for (let i = 0; i < a[0].length; i++) o[c][i] = a[c][i] * (1 - m) + (b[c][i] ?? 0) * m; return o; };
const add = (a: Stereo, b: Stereo, m: number): Stereo => { const o = silent(a[0].length); for (let c = 0; c < 2; c++) for (let i = 0; i < a[0].length; i++) o[c][i] = a[c][i] + (b[c][i] ?? 0) * m; return o; };
function modDelay(b: Stereo, base: number, depth: number, rate: number, fb: number, spread: number): Stereo {
  return each(b, (x, ch) => { const n = x.length, M = Math.ceil((base + depth) * SR) + 8, buf = new Float32Array(M), y = new Float32Array(n); for (let i = 0; i < n; i++) { const d = (base + depth * (0.5 + 0.5 * Math.sin((2 * Math.PI * rate * i) / SR + ch * spread))) * SR, r = i - d, k = Math.floor(r), f = r - k, a = k >= 0 ? buf[k % M] : 0, c = k + 1 >= 0 ? buf[(k + 1) % M] : 0, v = a + (c - a) * f; y[i] = v; buf[i % M] = x[i] + v * fb; } return y; });
}
function reverb(b: Stereo, size: number, decay: number, damp: number, pre: number, width: number): Stereo {
  const n = b[0].length, D = [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116].map((d) => Math.round(d * (0.5 + size * 1.6))), P = Math.round(pre * SR), out = silent(n);
  for (let ch = 0; ch < 2; ch++) {
    const lines = D.map((d) => new Float32Array(d + ch * 23)), st = new Float32Array(8), y = out[ch];
    const inp = b[ch], oth = b[1 - ch];
    for (let i = 0; i < n; i++) { const x = i >= P ? (inp[i - P] * 0.75 + oth[i - P] * 0.25) * 0.03 : 0; let s = 0; for (let k = 0; k < 8; k++) { const l = lines[k], j = i % l.length, v = l[j]; st[k] = v * (1 - damp) + st[k] * damp; const fb = 10 ** ((-3 * l.length) / (decay * SR)); l[j] = x + st[k] * fb; s += v; } y[i] = s; }
    for (const d of [556, 441, 341, 225]) { const l = new Float32Array(d + ch * 23); for (let i = 0; i < n; i++) { const j = i % l.length, v = l[j], z = y[i] + v * 0.5; l[j] = z; y[i] = v - z * 0.5; } }
  }
  for (let i = 0; i < n; i++) { const m = (out[0][i] + out[1][i]) / 2, s = ((out[0][i] - out[1][i]) / 2) * width; out[0][i] = m + s; out[1][i] = m - s; }
  return out;
}
export const NODES: Record<string, NodeDef> = {
  hp: { name: 'Low cut', ps: { freq: F('Frequency', 20, 4000, 90), q: F('Slope', 0.3, 4, 0.7) }, run: (b, p) => each(b, (x) => filt(filt(x, biquad('hp', p.freq, p.q)), biquad('hp', p.freq, 0.6))) },
  lp: { name: 'High cut', ps: { freq: F('Frequency', 200, 20000, 9000), q: F('Slope', 0.3, 4, 0.7) }, run: (b, p) => each(b, (x) => filt(filt(x, biquad('lp', p.freq, p.q)), biquad('lp', p.freq, 0.6))) },
  bp: { name: 'Band', ps: { freq: F('Frequency', 100, 8000, 1500), q: F('Width', 0.3, 8, 1) }, run: (b, p) => each(b, (x) => filt(x, biquad('bp', p.freq, p.q))) },
  low: { name: 'Low shelf', ps: { freq: F('Frequency', 40, 600, 110), gain: F('Gain', -18, 18, 5) }, run: (b, p) => each(b, (x) => filt(x, biquad('ls', p.freq, 0.8, p.gain))) },
  high: { name: 'High shelf', ps: { freq: F('Frequency', 1500, 16000, 7000), gain: F('Gain', -18, 18, 3) }, run: (b, p) => each(b, (x) => filt(x, biquad('hs', p.freq, 0.8, p.gain))) },
  peak: { name: 'Bell EQ', ps: { freq: F('Frequency', 40, 16000, 2500), gain: F('Gain', -18, 18, 3), q: F('Width', 0.2, 8, 1) }, run: (b, p) => each(b, (x) => filt(x, biquad('peak', p.freq, p.q, p.gain))) },
  comp: { name: 'Compressor', ps: { thresh: F('Threshold', -50, 0, -20), ratio: F('Ratio', 1, 20, 3), attack: F('Attack ms', 0.1, 100, 8), release: F('Release ms', 10, 800, 120), makeup: F('Make-up', 0, 18, 4) }, run: (b, p) => compress(b, p.thresh, p.ratio, p.attack / 1000, p.release / 1000, p.makeup) },
  limit: { name: 'Limiter', ps: { drive: F('Drive', 0, 18, 3), ceil: F('Ceiling', -12, 0, -1) }, run: (b, p) => limit(applyGain(b, () => db(p.drive)), p.ceil) },
  gate: { name: 'Noise gate', ps: { thresh: F('Threshold', -70, -10, -42), range: F('Reduction', 3, 60, 30), release: F('Release ms', 20, 600, 140) }, run: (b, p) => { const e = envelope(b, 0.002, p.release / 1000), lo = db(-p.range); let g = 1; return applyGain(b, (i) => { const t = e[i] > db(p.thresh) ? 1 : lo; g += (t - g) * (t > g ? 0.01 : 0.0004); return g; }); } },
  deess: { name: 'De-esser', ps: { freq: F('Frequency', 3000, 10000, 6200), amount: F('Amount', 0, 1, 0.6), thresh: F('Threshold', -50, -10, -34) }, run: (b, p) => { const s = each(b, (x) => filt(x, biquad('hp', p.freq, 0.8))), e = envelope(s, 0.001, 0.06), o = silent(b[0].length); for (let i = 0; i < o[0].length; i++) { const over = Math.max(0, toDb(e[i]) - p.thresh), g = 1 - db(-over * p.amount); o[0][i] = b[0][i] - s[0][i] * g; o[1][i] = b[1][i] - s[1][i] * g; } return o; } },
  denoise: { name: 'Noise reduction', ps: { amount: F('Amount', 0, 1, 0.7), smooth: F('Smoothing', 0, 1, 0.5) }, run: (b, p) => each(b, (x) => {
    const N = 2048, K = N / 2 + 1, mags: Float32Array[] = []; stft(x, N, 512, (re, im) => { const m = new Float32Array(K); for (let k = 0; k < K; k++) m[k] = Math.hypot(re[k], im[k]); mags.push(m); });
    const noise = new Float32Array(K), col = new Float32Array(mags.length); for (let k = 0; k < K; k++) { for (let f = 0; f < mags.length; f++) col[f] = mags[f][k]; noise[k] = col.slice().sort()[Math.floor(col.length * 0.15)] * 1.6; }
    const g = new Float32Array(K).fill(1), fl = db(-6 - 24 * p.amount); return stft(x, N, 512, (re, im) => { for (let k = 0; k < K; k++) { const m = Math.hypot(re[k], im[k]), s = Math.max(0, 1 - (noise[k] * (0.6 + 1.6 * p.amount)) / (m + 1e-9)), t = Math.max(fl, s * s * (3 - 2 * s)); g[k] += (t - g[k]) * (t > g[k] ? 0.8 : 0.5 - 0.35 * p.smooth); re[k] *= g[k]; im[k] *= g[k]; } }); }) },
  reverb: { name: 'Reverb', ps: { size: F('Size', 0.05, 1, 0.5), decay: F('Decay s', 0.2, 8, 1.8), damp: F('Damping', 0, 0.9, 0.35), pre: F('Pre-delay', 0, 0.15, 0.015), mix: F('Mix', 0, 1, 0.3), width: F('Width', 0, 1.5, 1) }, run: (b, p) => { const w = reverb(b, p.size, p.decay, p.damp, p.pre, p.width), o = silent(b[0].length); for (let c = 0; c < 2; c++) for (let i = 0; i < o[c].length; i++) o[c][i] = b[c][i] * (1 - p.mix * 0.7) + w[c][i] * p.mix * 3; return o; } },
  delay: { name: 'Delay', ps: { time: F('Time s', 0.01, 1.2, 0.3), fb: F('Feedback', 0, 0.92, 0.4), mix: F('Mix', 0, 1, 0.35), tone: F('Tone Hz', 500, 16000, 5000), ping: F('Ping-pong', 0, 1, 0) }, run: (b, p) => { const n = b[0].length, d = Math.max(1, Math.round(p.time * SR)), l = new Float32Array(n), r = new Float32Array(n), a = 1 - Math.exp((-2 * Math.PI * p.tone) / SR); let zl = 0, zr = 0; const o = silent(n); for (let i = 0; i < n; i++) { const pl = i >= d ? l[i - d] : 0, pr = i >= d ? r[i - d] : 0; zl += (pl - zl) * a; zr += (pr - zr) * a; const m = (b[0][i] + b[1][i]) / 2; l[i] = (p.ping > 0.5 ? m : b[0][i]) + (p.ping > 0.5 ? zr : zl) * p.fb; r[i] = p.ping > 0.5 ? zl * Math.max(0.5, p.fb) : b[1][i] + zr * p.fb; o[0][i] = b[0][i] + zl * p.mix; o[1][i] = b[1][i] + zr * p.mix; } return o; } },
  chorus: { name: 'Chorus', ps: { rate: F('Rate', 0.05, 8, 0.8), depth: F('Depth ms', 0.2, 12, 4), mix: F('Mix', 0, 1, 0.5) }, run: (b, p) => wet(b, modDelay(b, 0.012, p.depth / 1000, p.rate, 0, 1.6), p.mix) },
  flanger: { name: 'Flanger', ps: { rate: F('Rate', 0.02, 4, 0.25), depth: F('Depth ms', 0.2, 6, 3), fb: F('Feedback', 0, 0.9, 0.6), mix: F('Mix', 0, 1, 0.5) }, run: (b, p) => wet(b, modDelay(b, 0.0007, p.depth / 1000, p.rate, p.fb, 0.8), p.mix) },
  phaser: { name: 'Phaser', ps: { rate: F('Rate', 0.02, 5, 0.4), depth: F('Depth', 0, 1, 0.8), mix: F('Mix', 0, 1, 0.5) }, run: (b, p) => wet(b, each(b, (x, ch) => { const y = new Float32Array(x.length), z = new Float32Array(6); let l = 0; for (let i = 0; i < x.length; i++) { const f = 300 + 2600 * p.depth * (0.5 + 0.5 * Math.sin((2 * Math.PI * p.rate * i) / SR + ch * 0.7)), t = Math.tan((Math.PI * f) / SR), a = (t - 1) / (t + 1); let v = x[i] + l * 0.45; for (let k = 0; k < 6; k++) { const o = a * v + z[k]; z[k] = v - a * o; v = o; } l = v; y[i] = v; } return y; }), p.mix) },
  tremolo: { name: 'Tremolo', ps: { rate: F('Rate', 0.2, 20, 5), depth: F('Depth', 0, 1, 0.6), pan: F('Pan motion', 0, 1, 0) }, run: (b, p) => each(b, (x, ch) => x.map((v, i) => v * (1 - p.depth * (0.5 + 0.5 * Math.sin((2 * Math.PI * p.rate * i) / SR + ch * Math.PI * p.pan))))) },
  ring: { name: 'Ring modulator', ps: { freq: F('Frequency', 10, 2000, 60), mix: F('Mix', 0, 1, 0.7) }, run: (b, p) => wet(b, each(b, (x) => x.map((v, i) => v * Math.sin((2 * Math.PI * p.freq * i) / SR) * 1.3)), p.mix) },
  drive: { name: 'Distortion', ps: { amount: F('Amount', 0, 1, 0.5), tone: F('Tone Hz', 800, 16000, 6000), mix: F('Mix', 0, 1, 1) }, run: (b, p) => { const g = 1 + p.amount * p.amount * 40, k = 1 / Math.tanh(1 + g * 0.35); return wet(b, each(b, (x) => filt(x.map((v) => Math.tanh(v * g + 0.12 * p.amount) * k * (0.75 - 0.3 * p.amount) - 0.1 * p.amount * 0.5), biquad('lp', p.tone, 0.7)).map((v) => v)), p.mix); } },
  crush: { name: 'Bit crusher', ps: { bits: F('Bits', 2, 14, 7), rate: F('Sample rate', 1500, 24000, 9000), mix: F('Mix', 0, 1, 1) }, run: (b, p) => { const q = 2 ** (p.bits - 1), st = SR / p.rate; return wet(b, each(b, (x) => { const y = new Float32Array(x.length); let h = 0, c = 0; for (let i = 0; i < x.length; i++) { if (c <= 0) { h = Math.round(x[i] * q) / q; c += st; } c--; y[i] = h; } return y; }), p.mix); } },
  pitch: { name: 'Pitch', ps: { semi: F('Semitones', -24, 24, 5), mix: F('Mix', 0, 1, 1) }, run: (b, p) => (p.mix >= 1 ? pitchShift(b, p.semi) : wet(b, pitchShift(b, p.semi), p.mix)) },
  octave: { name: 'Harmony', ps: { semi: F('Semitones', -24, 24, -12), level: F('Level', 0, 1, 0.5) }, run: (b, p) => add(applyGain(b, () => 0.85), pitchShift(b, p.semi), p.level) },
  robot: { name: 'Robot', ps: { mix: F('Mix', 0, 1, 1), pitch: F('Buzz Hz', 40, 300, 94) }, run: (b, p) => { const hop = Math.max(128, Math.round(SR / p.pitch)); const N = 1024; return wet(b, each(b, (x) => { const y = new Float32Array(x.length), re = new Float64Array(N), im = new Float64Array(N); for (let q = 0; q < x.length; q += hop) { for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N); re[i] = (x[q + i - N / 2] ?? 0) * w; im[i] = 0; } fft(re, im); for (let i = 0; i < N; i++) { re[i] = Math.hypot(re[i], im[i]); im[i] = 0; } fft(re, im, true); for (let i = 0; i < N; i++) { const j = (i + N / 2) % N, w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N), k = q + i - N / 2; if (k >= 0 && k < y.length) y[k] += re[j] * w * 1.1; } } return y; }), p.mix); } },
  whisper: { name: 'Whisper', ps: { mix: F('Mix', 0, 1, 1) }, run: (b, p) => { const r = rng(7); return wet(b, each(b, (x) => stft(x, 512, 128, (re, im) => { for (let k = 0; k <= 256; k++) { const m = Math.hypot(re[k], im[k]) * (k < 6 ? 0.2 : 1.7), a = r() * 6.2832; re[k] = m * Math.cos(a); im[k] = m * Math.sin(a); } })), p.mix); } },
  wide: { name: 'Stereo width', ps: { amount: F('Width', 0, 2.5, 1.6), haas: F('Offset ms', 0, 25, 0) }, run: (b, p) => { const n = b[0].length, o = silent(n), d = Math.round((p.haas / 1000) * SR), lo = [filt(b[0], biquad('lp', 160)), filt(b[1], biquad('lp', 160))]; for (let i = 0; i < n; i++) { const r = d && i >= d ? b[1][i - d] : d ? 0 : b[1][i], m = (b[0][i] + r) / 2, s = ((b[0][i] - r) / 2) * p.amount, ls = ((lo[0][i] - lo[1][i]) / 2) * Math.max(0, p.amount - 1); o[0][i] = m + s - ls; o[1][i] = m - s + ls; } return o; } },
  mono: { name: 'Mono', ps: { amount: F('Amount', 0, 1, 1) }, run: (b, p) => { const m = b[0].map((v, i) => (v + b[1][i]) / 2); return wet(b, [m, m], p.amount); } },
  reverse: { name: 'Reverse', ps: { mix: F('Mix', 0, 1, 1) }, run: (b, p) => wet(b, each(b, (x) => x.slice().reverse()), p.mix) },
  stutter: { name: 'Stutter', ps: { rate: F('Repeats per second', 2, 32, 8), hold: F('Repeat count', 2, 8, 4), duty: F('Gate', 0.2, 1, 0.8) }, run: (b, p) => { const g = Math.round(SR / p.rate), h = Math.round(p.hold), o = silent(b[0].length); for (let i = 0; i < o[0].length; i++) { const blk = Math.floor(i / (g * h)) * g * h, k = i % g, e = k < g * p.duty ? Math.min(1, k / 90, (g * p.duty - k) / 90) : 0; o[0][i] = (b[0][blk + k] ?? 0) * e; o[1][i] = (b[1][blk + k] ?? 0) * e; } return o; } },
  wow: { name: 'Tape wobble', ps: { depth: F('Depth', 0, 1, 0.4), rate: F('Rate', 0.1, 8, 0.8) }, run: (b, p) => { const d = p.depth * 0.004 * SR; return varispeed(b, b[0].length, (i) => i - d - d * (Math.sin((2 * Math.PI * p.rate * i) / SR) * 0.7 + Math.sin((2 * Math.PI * p.rate * 3.7 * i) / SR) * 0.3), 1); } },
  dust: { name: 'Vinyl crackle', ps: { amount: F('Crackle', 0, 1, 0.4), hiss: F('Hiss', 0, 1, 0.2) }, run: (b, p) => { const r = rng(11), o = silent(b[0].length); for (let c = 0; c < 2; c++) { let z = 0, y = 0; for (let i = 0; i < o[c].length; i++) { if (r() < 0.00035 * p.amount) z = (r() - 0.5) * (0.3 + r() * 0.7) * p.amount; z *= 0.86; y += ((r() - 0.5) * 0.03 * p.hiss - y) * 0.5; o[c][i] = b[c][i] + z + y; } } return o; } },
  tapestop: { name: 'Tape stop', ps: { time: F('Stop time s', 0.2, 3, 1), at: F('Position', 0, 1, 1) }, run: (b, p) => { const n = b[0].length, T = Math.min(n, p.time * SR), s = Math.max(0, (n - T) * p.at), o = varispeed(b, n, (i) => (i < s ? i : i < s + T ? s + (i - s) - (i - s) ** 2 / (2 * T) : s + T / 2), 1); for (let c = 0; c < 2; c++) for (let i = Math.floor(s); i < n; i++) { const k = (i - s) / T; o[c][i] *= k >= 1 ? 0 : Math.min(1, (1 - k) * 4); } return o; } },
  sweep: { name: 'Filter sweep', ps: { from: F('From Hz', 80, 18000, 300), to: F('To Hz', 80, 18000, 16000), res: F('Resonance', 0.4, 6, 1.4), high: F('High-pass', 0, 1, 0) }, run: (b, p) => each(b, (x) => { const y = new Float32Array(x.length); let l = 0, bd = 0; for (let i = 0; i < x.length; i++) { const f = p.from * (p.to / p.from) ** (i / x.length), g = 2 * Math.sin((Math.PI * Math.min(f, 7800)) / SR), q = 1 / p.res; for (let k = 0; k < 2; k++) { const h = x[i] - l - q * bd; bd += g * h * 0.5; l += g * bd * 0.5; if (k) y[i] = p.high > 0.5 ? h : l; } } return y; }) },
  norm: { name: 'Loudness', ps: { target: F('Target LUFS', -30, -8, -14), ceil: F('Peak limit', -6, 0, -1) }, run: (b, p) => { const l = lufs(b); return l <= -69 ? b : limit(applyGain(b, () => db(Math.min(30, p.target - l))), p.ceil); } },
  gain: { name: 'Gain', ps: { gain: F('Gain', -30, 24, 0) }, run: (b, p) => applyGain(b, () => db(p.gain)) },
  excite: { name: 'Exciter', ps: { amount: F('Amount', 0, 1, 0.4), freq: F('Frequency', 1500, 9000, 3500) }, run: (b, p) => add(b, each(b, (x) => filt(filt(x, biquad('hp', p.freq)).map((v) => Math.tanh(v * 6) * 0.22), biquad('hp', p.freq))), p.amount) },
  sub: { name: 'Sub bass', ps: { amount: F('Amount', 0, 1, 0.5), freq: F('Frequency', 40, 140, 80) }, run: (b, p) => add(b, each(b, (x) => { const l = filt(filt(x, biquad('lp', p.freq * 1.6)), biquad('lp', p.freq * 1.6)); let s = 1, pv = 0; const y = new Float32Array(x.length), e = new Float32Array(x.length); let v = 0; for (let i = 0; i < x.length; i++) { if (pv <= 0 && l[i] > 0) s = -s; pv = l[i]; v += (Math.abs(l[i]) - v) * 0.004; e[i] = v; y[i] = s * v; } return filt(filt(y, biquad('lp', p.freq)), biquad('lp', p.freq)).map((q) => q * 2.4); }), p.amount) },
  vocalcut: { name: 'Vocal remover', ps: { amount: F('Amount', 0, 1, 1), low: F('Keep below Hz', 60, 400, 160) }, run: (b, p) => { const lo = each(b, (x) => filt(x, biquad('lp', p.low))), o = silent(b[0].length); for (let i = 0; i < o[0].length; i++) { const s = (b[0][i] - b[1][i]) * 0.8, m = (lo[0][i] + lo[1][i]) / 2; o[0][i] = b[0][i] * (1 - p.amount) + (s + m) * p.amount; o[1][i] = b[1][i] * (1 - p.amount) + (-s + m) * p.amount; } return o; } },
  gater: { name: 'Rhythm gate', ps: { bpm: F('BPM', 60, 200, 120), pattern: F('Pattern', 1, 6, 1), depth: F('Depth', 0, 1, 0.95), smooth: F('Smooth ms', 1, 40, 6) }, run: (b, p) => { const P = ['x.x.x.x.x.x.x.x.', 'x..x..x.x..x..x.', 'xx.xx.xxx.xx.xx.', 'x...x...x...x.x.', 'xxx.xxx.xxx.xxxx', 'x.xx.x.xx.xx.x.x'][Math.max(0, Math.min(5, Math.round(p.pattern) - 1))], st = (60 / p.bpm / 4) * SR, a = 1 - Math.exp(-1 / ((p.smooth / 1000) * SR)); let g = 1; return applyGain(b, (i) => { const t = P[Math.floor(i / st) % 16] === 'x' ? 1 : 1 - p.depth; g += (t - g) * a; return g; }); } },
  vibrato: { name: 'Vibrato', ps: { rate: F('Rate', 0.5, 12, 5.5), depth: F('Depth ms', 0.1, 6, 1.6) }, run: (b, p) => modDelay(b, 0.0005, p.depth / 1000, p.rate, 0, 0) },
  orbit: { name: 'Orbit', ps: { rate: F('Turns per second', 0.03, 2, 0.14), depth: F('Depth', 0, 1, 0.9) }, run: (b, p) => { const n = b[0].length, o = silent(n), m = new Float32Array(n), w = 2 * Math.PI * p.rate; for (let i = 0; i < n; i++) m[i] = (b[0][i] + b[1][i]) / 2; const dull = filt(m, biquad('lp', 2600, 0.7)); for (let i = 0; i < n; i++) { const a = (w * i) / SR, x = Math.sin(a) * p.depth, back = (0.5 - 0.5 * Math.cos(a)) * p.depth * 0.6, v = m[i] * (1 - back) + dull[i] * back, d = Math.round(Math.abs(x) * 0.0006 * SR), late = i >= d ? m[i - d] * (1 - back) + dull[i - d] * back : 0; const l = Math.sqrt((1 - x) / 2) * 1.35, r = Math.sqrt((1 + x) / 2) * 1.35; o[0][i] = (x > 0 ? late : v) * l; o[1][i] = (x > 0 ? v : late) * r; } return o; } },
  wah: { name: 'Auto wah', ps: { sens: F('Sensitivity', 0, 1, 0.6), res: F('Resonance', 1, 10, 4), mix: F('Mix', 0, 1, 0.85) }, run: (b, p) => { const e = envelope(b, 0.008, 0.12); return wet(b, each(b, (x) => { const y = new Float32Array(x.length); let l = 0, d = 0; for (let i = 0; i < x.length; i++) { const f = Math.min(5200, 260 + e[i] * 9000 * p.sens), g = 2 * Math.sin((Math.PI * f) / SR); l += g * d; const h = x[i] - l - d / p.res; d += g * h; y[i] = d * 0.9; } return y; }), p.mix); } },
  shimmer: { name: 'Shimmer', ps: { decay: F('Decay s', 0.5, 8, 4), mix: F('Mix', 0, 1, 0.45), semi: F('Pitch', 0, 24, 12) }, run: (b, p) => { const w = reverb(b, 0.8, p.decay, 0.2, 0.02, 1.3), s = reverb(pitchShift(w, p.semi), 0.9, p.decay, 0.25, 0.03, 1.3); return add(applyGain(b, () => 1 - p.mix * 0.35), add(w, s, 0.8), p.mix); } },
  backverb: { name: 'Reverse reverb', ps: { decay: F('Length s', 0.3, 5, 1.6), mix: F('Mix', 0, 1, 0.6) }, run: (b, p) => { const r = each(b, (x) => x.slice().reverse()), w = reverb(r, 0.7, p.decay, 0.3, 0, 1.2); return add(applyGain(b, () => 1 - p.mix * 0.3), each(w, (x) => x.slice().reverse()), p.mix); } },
  pump: { name: 'Sidechain pump', ps: { bpm: F('BPM', 60, 200, 120), depth: F('Depth', 0, 1, 0.7), shape: F('Release', 0.3, 3, 1.2) }, run: (b, p) => { const T = (60 / p.bpm) * SR; return applyGain(b, (i) => 1 - p.depth * (1 - Math.min(1, (i % T) / (T * 0.7)) ** p.shape)); } },
};
export function runChain(b: Stereo, chain: { node: string; p: Record<string, number> }[], mix = 1): Stereo {
  let o = b;
  for (const c of chain) {
    const n = NODES[c.node]; if (!n) throw new Error(`Unknown audio effect "${c.node}"`);
    o = n.run(o, Object.fromEntries(Object.entries(n.ps).map(([k, d]) => [k, c.p[k] ?? d[3]])));
  }
  return mix >= 0.999 ? o : wet(b, o, Math.max(0, mix));
}

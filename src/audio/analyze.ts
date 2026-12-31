/** Beat, silence and montage analysis on decoded audio. */
import { fft, SR, type Stereo } from './dsp';

const HOP = 512, N = 1024, RATE = SR / HOP;
/** Onset strength from log-magnitude spectral flux. */
export function onsets(b: Stereo): Float32Array {
  const n = Math.max(1, Math.floor((b[0].length - N) / HOP)), out = new Float32Array(n), re = new Float64Array(N), im = new Float64Array(N); let prev = new Float32Array(N / 2);
  const w = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  for (let f = 0; f < n; f++) {
    for (let i = 0; i < N; i++) { re[i] = ((b[0][f * HOP + i] + b[1][f * HOP + i]) / 2) * w[i]; im[i] = 0; }
    fft(re, im); const cur = new Float32Array(N / 2); let s = 0;
    for (let k = 1; k < N / 2; k++) { cur[k] = Math.log1p(60 * Math.hypot(re[k], im[k]) / 40); const d = cur[k] - prev[k]; if (d > 0) s += d * (k < 6 ? 2.2 : 1); }
    out[f] = f ? s : 0; prev = cur;
  }
  // subtract the local average so level changes do not hide beats
  const o = new Float32Array(n), W = Math.round(RATE * 0.4); let sum = 0; const q: number[] = [];
  for (let i = 0; i < n + W; i++) { if (i < n) { sum += out[i]; q.push(out[i]); } if (q.length > 2 * W || i >= n) sum -= q.shift() ?? 0; const j = i - W; if (j >= 0 && j < n) o[j] = Math.max(0, out[j] - sum / Math.max(1, q.length)); }
  return o;
}
export type Beats = { bpm: number; beats: number[]; confidence: number };
/** Tempo from onset autocorrelation, then dynamic-programming beat tracking (after Ellis, 2007). Times in seconds. */
export function detectBeats(b: Stereo): Beats {
  const o = onsets(b), n = o.length; let mean = 0, sd = 0; for (const v of o) mean += v / n; for (const v of o) sd += (v - mean) ** 2 / n; sd = Math.sqrt(sd) || 1;
  let top = 0; for (let i = 4; i < n; i++) if (o[i] > top) top = o[i];
  if (n < RATE * 1.5 || top < 2) return { bpm: 0, beats: [], confidence: 0 };
  const e = o.map((v) => v / sd), lo = Math.floor((60 / 200) * RATE), hi = Math.ceil((60 / 55) * RATE); let ac0 = 0; for (const v of e) ac0 += v * v;
  const ac = (l: number) => { let s = 0; for (let i = l; i < n; i++) s += e[i] * e[i - l]; return s / ac0; };
  let best = 0, lag = lo; const A: number[] = [];
  for (let l = lo; l <= Math.min(n - 1, hi * 4 + 1); l++) A[l] = ac(l);
  const at = (l: number) => { const i = Math.floor(l), f = l - i; return (A[i] ?? 0) * (1 - f) + (A[i + 1] ?? 0) * f; };
  for (let l = lo; l <= hi; l += 0.25) { const bpm = (60 * RATE) / l, s = (at(l) + 0.5 * at(l * 2) + 0.6 * at(l * 4)) * Math.exp(-0.5 * (Math.log2(bpm / 122) / 0.95) ** 2); if (s > best) { best = s; lag = l; } }
  const score = new Float64Array(n), from = new Int32Array(n).fill(-1), tight = 90; let mx = 0;
  for (let i = 0; i < n; i++) { let bs = 0, bj = -1; for (let j = Math.max(0, Math.round(i - 2 * lag)); j <= i - lag / 2; j++) { const s = score[j] - tight * Math.log((i - j) / lag) ** 2; if (s > bs) { bs = s; bj = j; } } score[i] = e[i] + bs; from[i] = bj; if (score[i] > mx) mx = score[i]; }
  let end = n - 1; for (let i = n - 1; i > n - 1 - lag * 1.5 && i >= 0; i--) if (score[i] > score[end]) end = i;
  const f: number[] = []; for (let i = end; i >= 0; i = from[i]) f.unshift(i);
  // drop beats that sit in silence at either end
  const loud = (i: number) => { let m = 0; for (let k = Math.max(0, i - 3); k <= Math.min(n - 1, i + 3); k++) m = Math.max(m, e[k]); return m > 0.5; };
  while (f.length && !loud(f[0])) f.shift(); while (f.length && !loud(f[f.length - 1])) f.pop();
  const beats = f.map((i) => { let k = i; for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) if (e[j] > e[k]) k = j; return Math.max(0, (k * HOP + N * 0.62) / SR); });
  const iv = beats.slice(1).map((t, i) => t - beats[i]), avg = beats.length > 1 ? (beats[beats.length - 1] - beats[0]) / (beats.length - 1) : 0; void iv;
  return { bpm: avg ? Math.round((60 / avg) * 10) / 10 : 0, beats, confidence: Math.max(0, Math.min(1, best * 1.6)) };
}
/** Silent stretches as [start, end] seconds. */
export function silences(b: Stereo, threshDb = -40, minSec = 0.45): [number, number][] {
  const H = 480, th = 10 ** (threshDb / 20), out: [number, number][] = []; let s = -1; const n = Math.floor(b[0].length / H);
  for (let i = 0; i <= n; i++) { let m = 0; if (i < n) { for (let j = i * H; j < (i + 1) * H; j++) m += b[0][j] ** 2 + b[1][j] ** 2; m = Math.sqrt(m / (2 * H)); } const q = i < n && m < th; if (q && s < 0) s = i; if (!q && s >= 0) { const a = (s * H) / SR, z = (i * H) / SR; if (z - a >= minSec) out.push([a, z]); s = -1; } }
  return out;
}
/** Loudness of eight bands (bass to treble), 0..1, sampled `rate` times a second. Each band is scaled to its own loudest moment so quiet treble still moves. */
export function bandLevels(b: Stereo, rate = 60): number[][] {
  const n = Math.max(1, Math.floor((b[0].length / SR) * rate)), re = new Float64Array(2048), im = new Float64Array(2048), edges = [20, 60, 120, 250, 500, 1200, 2800, 6500, 16000].map((f) => Math.max(1, Math.round((f * 2048) / SR))), out: number[][] = [], top = new Array(8).fill(1e-6);
  for (let f = 0; f < n; f++) { const c = Math.round((f * SR) / rate); for (let i = 0; i < 2048; i++) { const j = c + i - 1024; re[i] = ((b[0][j] ?? 0) + (b[1][j] ?? 0)) * 0.5 * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 2048)); im[i] = 0; } fft(re, im); const v = edges.slice(0, 8).map((e, k) => { let s = 0; for (let i = e; i < Math.max(e + 1, edges[k + 1]); i++) s += re[i] ** 2 + im[i] ** 2; return Math.sqrt(s); }); v.forEach((x, k) => { if (x > top[k]) top[k] = x; }); out.push(v); }
  const loud = Math.max(...top); const res = out.map((v) => v.map((x, k) => (top[k] < loud * 1e-4 ? 0 : Math.pow(Math.min(1, x / top[k]), 0.7))));
  // quick to rise, slower to fall
  for (let f = 1; f < res.length; f++) for (let k = 0; k < 8; k++) res[f][k] = Math.max(res[f][k], res[f - 1][k] - 4.5 / rate); return res;
}

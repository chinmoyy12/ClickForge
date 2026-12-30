/** Sound effects made from scratch: noise, oscillators, filters and envelopes. No samples, so nothing to license. */
import { biquad, filt, limit, NODES, rng, silent, SR, type Stereo } from './dsp';
import { SFX2 } from './sfx2';
export type P = { dur: number; pitch: number; bright: number; tail: number };
export const SFX_PARAMS: Record<keyof P, [string, number, number, number]> = { dur: ['Length s', 0.05, 6, 0.8], pitch: ['Pitch', 0.25, 4, 1], bright: ['Brightness', 0, 1, 0.5], tail: ['Room', 0, 1, 0.2] };
/** State-variable filter with a moving cutoff. */
export function svf(x: Float32Array, f: (k: number) => number, q: number, mode: 0 | 1 | 2): Float32Array { const y = new Float32Array(x.length); let l = 0, b = 0; for (let i = 0; i < x.length; i++) { const g = 2 * Math.sin((Math.PI * Math.min(7500, f(i / x.length))) / SR) * 0.5; let h = 0; for (let k = 0; k < 2; k++) { h = x[i] - l - b / q; b += g * h; l += g * b; } y[i] = mode === 0 ? l : mode === 1 ? b : h; } return y; }
export const osc = (n: number, f: (k: number) => number, w: (p: number) => number = Math.sin) => { const y = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { y[i] = w(p); p += (2 * Math.PI * f(i / n)) / SR; } return y; };
export const saw = (p: number) => ((p / Math.PI) % 2) - 1;
export type G = (n: number, p: P, r: () => number) => Stereo;
export const noise = (n: number, r: () => number) => { const y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = r() * 2 - 1; return y; };
export const env = (x: Float32Array, e: (k: number, t: number) => number) => x.map((v, i) => v * e(i / x.length, i / SR));
export const sum = (...a: Float32Array[]) => { const y = new Float32Array(Math.max(...a.map((x) => x.length))); for (const x of a) for (let i = 0; i < x.length; i++) y[i] += x[i]; return y; };
export const pan = (x: Float32Array, p: (k: number) => number): Stereo => { const o = silent(x.length); for (let i = 0; i < x.length; i++) { const a = ((p(i / x.length) + 1) * Math.PI) / 4; o[0][i] = x[i] * Math.cos(a) * 1.3; o[1][i] = x[i] * Math.sin(a) * 1.3; } return o; };
export const bell = (k: number, c: number, s: number) => Math.exp(-(((k - c) / s) ** 2));
export const SFX: Record<string, G> = {
  whoosh: (n, p, r) => pan(env(svf(noise(n, r), (k) => (260 + 3200 * p.bright * 1.6 * bell(k, 0.55, 0.26)) * p.pitch, 1.5, 1), (k) => bell(k, 0.55, 0.22) * 1.5), (k) => k * 1.6 - 0.8),
  swoosh: (n, p, r) => pan(sum(env(svf(noise(n, r), (k) => (1200 + 5200 * p.bright * k) * p.pitch, 2.2, 1), (k) => Math.sin(Math.PI * Math.min(1, k * 1.05)) ** 2 * (1 - k * 0.3) * 1.3), env(osc(n, (k) => (700 - 380 * k) * p.pitch), (k) => bell(k, 0.4, 0.2) * 0.06)), (k) => 0.7 - k * 1.4),
  riser: (n, p, r) => { const s = env(svf(sum(osc(n, (k) => 110 * p.pitch * 2 ** (k * 2), saw), osc(n, (k) => 110.7 * p.pitch * 2 ** (k * 2), saw), osc(n, (k) => 165 * p.pitch * 2 ** (k * 2), saw)), (k) => 200 + 6000 * k * k * (0.3 + p.bright), 1.6, 0), (k) => k ** 1.7 * 0.32), w = env(svf(noise(n, r), (k) => 400 + 7000 * k * k, 1.2, 1), (k) => k ** 2.4 * 0.9); return pan(env(sum(s, w), (k) => (k > 0.985 ? (1 - k) / 0.015 : 1)), (k) => Math.sin(k * 26) * 0.35 * k); },
  downer: (n, p, r) => pan(sum(env(osc(n, (k) => 700 * p.pitch * 2 ** (-k * 4.5), saw), (k) => (1 - k) ** 1.4 * 0.35), env(svf(noise(n, r), (k) => 6000 * (1 - k) ** 2 * (0.3 + p.bright) + 120, 1.2, 0), (k) => (1 - k) ** 2 * 0.6)), () => 0),
  impact: (n, p, r) => pan(sum(env(osc(n, (k) => (46 + 150 * Math.exp((-k * n) / SR / 0.035)) * p.pitch), (_, t) => Math.exp(-t * 4.2) * 1.15), env(filt(noise(n, r), biquad('lp', 500 + 7000 * p.bright)), (_, t) => Math.exp(-t * 24) * 0.7), env(filt(noise(n, r), biquad('lp', 320)), (_, t) => Math.exp(-t * 3.2) * 0.8)), () => 0),
  boom: (n, p, r) => pan(sum(env(osc(n, (k) => (30 + 34 * Math.exp((-k * n) / SR / 0.16)) * p.pitch), (_, t) => Math.min(1, t * 90) * Math.exp(-t * 1.7) * 1.1), env(filt(noise(n, r), biquad('lp', 150 + 500 * p.bright)), (_, t) => Math.exp(-t * 2.1) * 1.1)), () => 0),
  click: (n, p, r) => pan(sum(env(osc(n, () => 2100 * p.pitch), (_, t) => Math.exp(-t * 480) * 0.7), env(filt(noise(n, r), biquad('hp', 2500 + 3000 * p.bright)), (_, t) => Math.exp(-t * 900) * 0.8)), () => 0),
  shutter: (n, p, r) => { const x = filt(noise(n, r), biquad('bp', 2600 * p.pitch * (0.7 + p.bright * 0.6), 0.8)); const hit = (t: number, a: number, d: number) => (t >= a ? Math.exp(-(t - a) * d) : 0); return pan(sum(env(x, (_, t) => hit(t, 0, 260) * 1.3 + hit(t, 0.035, 160) * 0.5 + hit(t, 0.085, 210) * 1.5), env(osc(n, () => 340 * p.pitch), (_, t) => (hit(t, 0, 90) + hit(t, 0.085, 100)) * 0.25)), () => 0.1); },
  pop: (n, p) => pan(env(osc(n, (k) => (320 + 1300 * Math.min(1, ((k * n) / SR) * 16)) * p.pitch), (_, t) => Math.min(1, t * 900) * Math.exp(-t * (34 + 30 * p.bright)) * 0.9), () => 0),
  glitch: (n, p, r) => { const y = new Float32Array(n); let i = 0; while (i < n) { const L = Math.floor(SR * (0.008 + r() * 0.05)), k = r(), f = 80 * 2 ** (r() * 6) * p.pitch, g = r() < 0.25 ? 0 : 0.5; let h = 0; for (let j = 0; j < L && i + j < n; j++) { if (k < 0.35) { if (j % Math.max(1, Math.floor(20 * r())) === 0) h = r() * 2 - 1; } else if (k < 0.75) h = Math.sin((2 * Math.PI * f * j) / SR) > 0 ? 0.8 : -0.8; else h = r() * 2 - 1; y[i + j] = h * g; } i += L; } return pan(filt(y, biquad('lp', 3000 + 12000 * p.bright)), (k) => Math.sin(k * 40) * 0.6); },
  ding: (n, p) => pan(sum(...[1, 2.76, 5.4, 8.93].map((h, i) => env(osc(n, () => 1040 * h * p.pitch), (_, t) => Math.min(1, t * 1500) * Math.exp(-t * (3.2 + i * 3)) * 0.42 * (i ? p.bright / i : 1)))), () => 0),
  sparkle: (n, p, r) => { const o = silent(n), sc = [1, 1.125, 1.25, 1.5, 1.667, 2, 2.25, 2.5, 3]; for (let q = 0; q < 14; q++) { const s = Math.floor(n * (q / 15) * 0.8), f = 1500 * p.pitch * sc[Math.min(8, Math.floor(q * 0.62 + r() * 2))], a = r(); for (let i = s; i < n; i++) { const t = (i - s) / SR, v = Math.sin(2 * Math.PI * f * t) * Math.min(1, t * 800) * Math.exp(-t * 11) * 0.2 * (0.6 + p.bright); o[0][i] += v * (1 - a); o[1][i] += v * a; } } return o; },
  key: (n, p, r) => pan(sum(env(filt(noise(n, r), biquad('bp', 3300 * p.pitch, 1.3)), (_, t) => Math.exp(-t * 330) * 1.8 + (t > 0.055 ? Math.exp(-(t - 0.055) * 420) * 0.8 : 0)), env(osc(n, () => 190 * p.pitch), (_, t) => Math.exp(-t * 120) * 0.35)), () => 0.05),
  heartbeat: (n, p) => pan(env(osc(n, () => 52 * p.pitch), (_, t) => { const a = t % 0.9, g = (x: number) => (x < 0 ? 0 : Math.min(1, x * 70) * Math.exp(-x * 17)); return g(a) * 1.2 + g(a - 0.27) * 0.85; }), () => 0),
  subdrop: (n, p) => pan(env(osc(n, (k) => (92 - 64 * k ** 0.6) * p.pitch), (k) => Math.min(1, k * 60) * (1 - k) ** 0.8 * 1.05).map((v) => Math.tanh(v * (1 + p.bright)) * 0.95), () => 0),
  rewind: (n, p, r) => pan(sum(env(osc(n, (k) => (500 + 1700 * k + 380 * Math.sin(k * 150)) * p.pitch, saw), (k) => Math.sin(Math.PI * k) * 0.16), env(svf(noise(n, r), (k) => 1000 + 4500 * k, 2, 1), (k) => Math.sin(Math.PI * k) * (0.6 + 0.4 * Math.sin(k * 260)) * 0.7)), (k) => Math.sin(k * 30) * 0.4),
};
export function synth(type: string, p: Record<string, number>, seed: number, samples: number): Stereo {
  const g = SFX[type] ?? SFX2[type]; if (!g) throw new Error(`Unknown sound "${type}"`);
  const q = Object.fromEntries(Object.entries(SFX_PARAMS).map(([k, d]) => [k, p[k] ?? d[3]])) as P, n = Math.max(64, Math.min(samples, Math.round(q.dur * SR)));
  const dry = g(n, q, rng(seed + 1)), o = silent(samples);
  if (SFX2[type]) { let m = 0; for (const c of dry) for (const v of c) if (Math.abs(v) > m) m = Math.abs(v); if (m > 0.01) { const k = 0.8 / m; for (const c of dry) for (let i = 0; i < c.length; i++) c[i] *= k; } }
  o[0].set(dry[0].subarray(0, samples)); o[1].set(dry[1].subarray(0, samples));
  const f = Math.min(200, n >> 2); for (let i = 0; i < f; i++) for (let c = 0; c < 2; c++) o[c][n - 1 - i] *= i / f;
  return limit(q.tail > 0.01 ? NODES.reverb.run(o, { size: 0.6, decay: 0.6 + q.tail * 2.4, damp: 0.4, pre: 0.01, mix: q.tail * 0.45, width: 1.2 }) : o, -1.5);
}

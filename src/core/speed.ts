import { ease } from './anim';
import { TICKS, type Clip, type Rational, type Speed, type SpeedPoint } from './types';

/**
 * Speed curves. `points` give speed over normalised *output* time. The running integral of that curve, scaled
 * so its extent equals the clip's source range, is the time remap. That one rule covers constant speed, ramps,
 * reverse (negative speed), forward/back sections and freezes (speed 0).
 */
const N = 1024;
export type Curve = { P: Float64Array; min: number; range: number; v0: number; v1: number; flat: number | null };
const cache = new WeakMap<SpeedPoint[], Curve>();

export function speedAt(points: SpeedPoint[], t: number): number {
  if (t <= points[0].t) return points[0].v;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    if (t < b.t) return a.v + (b.v - a.v) * ease(a.e, (t - a.t) / Math.max(1e-9, b.t - a.t));
  }
  return points[points.length - 1].v;
}
export function curve(points: SpeedPoint[]): Curve {
  let c = cache.get(points);
  if (c) return c;
  const P = new Float64Array(N + 1);
  const flat = points.every((p) => p.v === points[0].v) ? points[0].v : null;
  let min = 0, max = 0;
  for (let i = 1; i <= N; i++) {
    P[i] = P[i - 1] + (flat !== null ? flat : (speedAt(points, (i - 1) / N) + 4 * speedAt(points, (i - 0.5) / N) + speedAt(points, i / N)) / 6) / N;
    if (P[i] < min) min = P[i];
    if (P[i] > max) max = P[i];
  }
  c = { P, min, range: max - min, v0: points[0].v, v1: points[points.length - 1].v, flat };
  cache.set(points, c);
  return c;
}
const integral = (c: Curve, t: number) => {
  if (t <= 0) return t * c.v0;
  if (t >= 1) return c.P[N] + (t - 1) * c.v1;
  const x = t * N, i = Math.floor(x);
  return c.P[i] + (c.P[Math.min(N, i + 1)] - c.P[i]) * (x - i);
};
export const constSpeed = (v: number): SpeedPoint[] => [{ t: 0, v, e: 'linear' }, { t: 1, v, e: 'linear' }];
export const isUnity = (s: Speed) => s.points.every((p) => p.v === 1);
export const isFreeze = (s: Speed) => curve(s.points).range < 1e-6;
export const fpsOf = (r: Rational) => r.n / r.d;

/** Output length in seconds for a source range in seconds. */
export function outSeconds(points: SpeedPoint[], srcSec: number): number {
  const r = curve(points).range;
  return r < 1e-6 ? srcSec : srcSec / r;
}
export function durFrames(speed: Speed, srcLen: number, fps: Rational): number {
  return Math.max(1, Math.round((outSeconds(speed.points, srcLen / TICKS) * fps.n) / fps.d));
}
/** Source time in seconds shown `local` seconds into the clip. Local time outside the clip extrapolates (used by transition handles). */
export function srcTime(clip: Clip, local: number, fps: Rational): number {
  const sIn = clip.srcIn / TICKS;
  const c = curve(clip.speed.points);
  if (c.flat === 1) return sIn + local;
  const durSec = (clip.dur * fps.d) / fps.n;
  if (c.range < 1e-6) return sIn;
  return sIn + (clip.srcLen / TICKS) * ((integral(c, local / durSec) - c.min) / c.range);
}
/** Instantaneous speed (source seconds per output second). */
export function speedNow(clip: Clip, local: number, fps: Rational): number {
  const c = curve(clip.speed.points);
  if (c.flat !== null) return c.flat;
  const durSec = (clip.dur * fps.d) / fps.n;
  return (speedAt(clip.speed.points, local / durSec) * (clip.srcLen / TICKS)) / Math.max(1e-6, c.range) / durSec;
}
/** Part of a speed curve between two normalised times, renormalised to 0..1. */
export function sliceCurve(points: SpeedPoint[], a: number, b: number): SpeedPoint[] {
  const c = curve(points);
  if (c.flat !== null) return constSpeed(c.flat);
  const out: SpeedPoint[] = [];
  const cuts = new Set<number>([a, b]);
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.t > a && p.t < b) cuts.add(p.t);
    const q = points[i + 1];
    if (q && p.e !== 'linear' && p.e !== 'hold') for (let j = 1; j < 12; j++) { const t = p.t + ((q.t - p.t) * j) / 12; if (t > a && t < b) cuts.add(t); }
  }
  const at = [...cuts].sort((x, y) => x - y);
  at.forEach((t) => {
    const src = points.filter((p) => p.t <= t + 1e-9).pop() ?? points[0];
    out.push({ t: (t - a) / (b - a), v: speedAt(points, Math.min(t, 1)), e: src.e === 'hold' ? 'hold' : 'linear' });
  });
  return out;
}
/** Source extent (ticks) covered by clip frames [a, b). */
export function srcExtent(clip: Clip, a: number, b: number, fps: Rational): [number, number] {
  let lo = Infinity, hi = -Infinity;
  const c = curve(clip.speed.points), steps = c.flat !== null ? 1 : 256;
  for (let i = 0; i <= steps; i++) {
    const s = srcTime(clip, ((a + ((b - a) * i) / steps) * fps.d) / fps.n, fps);
    if (s < lo) lo = s;
    if (s > hi) hi = s;
  }
  return [Math.round(lo * TICKS), Math.round(hi * TICKS)];
}

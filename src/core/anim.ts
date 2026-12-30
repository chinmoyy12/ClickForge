import type { Anim, Ease, Key, ParamValue } from './types';

/** Solve a CSS-style cubic bezier for x and return y. y may overshoot 0..1. */
export function bezier(x1: number, y1: number, x2: number, y2: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 24; i++) {
    const fx = ((ax * t + bx) * t + cx) * t - x;
    if (Math.abs(fx) < 1e-7) break;
    if (fx > 0) hi = t; else lo = t;
    const d = (3 * ax * t + 2 * bx) * t + cx;
    const n = d > 1e-6 ? t - fx / d : t;
    t = n > lo && n < hi ? n : (lo + hi) / 2;
  }
  return ((ay * t + by) * t + cy) * t;
}

export const EASES: Record<string, [number, number, number, number]> = {
  linear: [0, 0, 1, 1], in: [0.42, 0, 1, 1], out: [0, 0, 0.58, 1], inOut: [0.45, 0, 0.55, 1],
  expoIn: [0.7, 0, 0.84, 0], expoOut: [0.16, 1, 0.3, 1], expoInOut: [0.87, 0, 0.13, 1],
  backOut: [0.34, 1.56, 0.64, 1], backIn: [0.36, 0, 0.66, -0.56],
};

export function ease(e: Ease, x: number): number {
  if (e === 'hold') return x >= 1 ? 1 : 0;
  if (e === 'linear') return x;
  if (e === 'bounceOut') {
    const n = 7.5625, d = 2.75;
    if (x < 1 / d) return n * x * x;
    if (x < 2 / d) { x -= 1.5 / d; return n * x * x + 0.75; }
    if (x < 2.5 / d) { x -= 2.25 / d; return n * x * x + 0.9375; }
    x -= 2.625 / d; return n * x * x + 0.984375;
  }
  if (e === 'elasticOut') return x <= 0 ? 0 : x >= 1 ? 1 : 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  const b = Array.isArray(e) ? e : EASES[e];
  return b ? bezier(b[0], b[1], b[2], b[3], x) : x;
}

export const isAnim = (v: ParamValue | undefined): v is { k: Key[] } => typeof v === 'object' && v !== null && !Array.isArray(v) && 'k' in v;

/** Value of an animatable number at frame `t` (fractional frames allowed). */
export function val(a: Anim, t: number): number {
  if (typeof a === 'number') return a;
  const k = a.k;
  if (!k.length) return 0;
  if (t <= k[0].t) return k[0].v;
  const last = k[k.length - 1];
  if (t >= last.t) return last.v;
  let lo = 0, hi = k.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (k[m].t <= t) lo = m; else hi = m; }
  const a0 = k[lo], b0 = k[hi], span = b0.t - a0.t;
  return span <= 0 ? b0.v : a0.v + (b0.v - a0.v) * ease(a0.e, (t - a0.t) / span);
}

/** Set a value: replaces a constant, or writes a key at `t` when the value is animated. */
export function setVal(a: Anim, t: number, v: number): Anim {
  if (typeof a === 'number') return v;
  return putKey(a, t, v);
}
export function putKey(a: Anim, t: number, v: number, e?: Ease): Anim {
  t = Math.round(t);
  const k = typeof a === 'number' ? [] : a.k.slice();
  const i = k.findIndex((x) => x.t === t);
  if (i >= 0) k[i] = { t, v, e: e ?? k[i].e };
  else { k.push({ t, v, e: e ?? 'inOut' }); k.sort((p, q) => p.t - q.t); }
  return { k };
}
export function dropKey(a: Anim, t: number): Anim {
  if (typeof a === 'number') return a;
  const k = a.k.filter((x) => x.t !== Math.round(t));
  return k.length ? { k } : val(a, t);
}
export const shiftAnim = (a: Anim, by: number): Anim => (typeof a === 'number' || !by ? a : { k: a.k.map((x) => ({ ...x, t: x.t + by })) });
export const scaleAnimTime = (a: Anim, s: number): Anim => {
  if (typeof a === 'number' || s === 1) return a;
  const m = new Map<number, Key>();
  for (const x of a.k) { const t = Math.round(x.t * s); m.set(t, { ...x, t }); }
  return { k: [...m.values()].sort((p, q) => p.t - q.t) };
};

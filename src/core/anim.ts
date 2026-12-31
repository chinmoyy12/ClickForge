import type { Anim, Ease, Key, Mod, ParamValue } from './types';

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
/** True when the value moves because of keyframes, not only modifiers. */
export const isKeyed = (v: ParamValue | undefined): boolean => isAnim(v) && !(v.x?.length && v.k.length === 1 && v.k[0].t === 0);

const keyed = (k: Key[], t: number): number => {
  if (!k.length) return 0;
  if (t <= k[0].t) return k[0].v;
  const last = k[k.length - 1];
  if (t >= last.t) return last.v;
  let lo = 0, hi = k.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (k[m].t <= t) lo = m; else hi = m; }
  const a0 = k[lo], b0 = k[hi], span = b0.t - a0.t;
  return span <= 0 ? b0.v : a0.v + (b0.v - a0.v) * ease(a0.e, (t - a0.t) / span);
};

/** Modifiers change an animated value without adding keyframes: wiggle, loops, bounce and so on. `amp` parameters use the units of the value. */
export type ModDef = { name: string; desc: string; time?: boolean; ps: [key: string, label: string, min: number, max: number, def: number, step?: number][] };
export const MODS: Record<string, ModDef> = {
  wiggle: { name: 'Wiggle', desc: 'Smooth random drift', ps: [['amp', 'Amount', 0, 1, 0.1], ['freq', 'Changes a second', 0.1, 15, 2], ['detail', 'Detail', 1, 4, 1, 1], ['seed', 'Variation', 0, 50, 1, 1]] },
  jitter: { name: 'Jitter', desc: 'Jumps to a new random value and holds it', ps: [['amp', 'Amount', 0, 1, 0.1], ['freq', 'Jumps a second', 0.5, 30, 8], ['seed', 'Variation', 0, 50, 1, 1]] },
  sine: { name: 'Sway', desc: 'Swings evenly back and forth', ps: [['amp', 'Amount', 0, 1, 0.1], ['freq', 'Swings a second', 0.05, 10, 0.5], ['phase', 'Start point', 0, 1, 0]] },
  triangle: { name: 'Zigzag', desc: 'Moves back and forth at a steady rate', ps: [['amp', 'Amount', 0, 1, 0.1], ['freq', 'Times a second', 0.05, 10, 0.5], ['phase', 'Start point', 0, 1, 0]] },
  square: { name: 'Switch', desc: 'Flips between two values', ps: [['amp', 'Amount', 0, 1, 0.1], ['freq', 'Times a second', 0.1, 15, 2], ['duty', 'Time spent on', 0.05, 0.95, 0.5]] },
  saw: { name: 'Ramp and reset', desc: 'Climbs, then snaps back', ps: [['amp', 'Amount', 0, 1, 0.1], ['freq', 'Times a second', 0.05, 10, 1]] },
  spin: { name: 'Keep moving', desc: 'Adds a steady change every second', ps: [['amp', 'Change a second', 0, 1, 0.1]] },
  pulse: { name: 'Heartbeat', desc: 'Sharp kick that fades, at a set tempo', ps: [['amp', 'Amount', 0, 1, 0.1], ['bpm', 'Beats a minute', 30, 220, 120, 1], ['decay', 'Fade speed', 1, 20, 7]] },
  bounce: { name: 'Bounce', desc: 'Bounces when it reaches the last keyframe', ps: [['elastic', 'Bounciness', 0.1, 0.9, 0.55], ['gravity', 'Weight', 0.5, 10, 3]] },
  overshoot: { name: 'Overshoot', desc: 'Swings past each keyframe, then settles', ps: [['freq', 'Swings a second', 0.5, 8, 3], ['decay', 'Settle speed', 1, 15, 5], ['gain', 'Amount', 0, 2, 0.6]] },
  settle: { name: 'Fade movement out', desc: 'Movement added by the modifiers above dies away', ps: [['rate', 'Fade speed', 0.1, 10, 1]] },
  build: { name: 'Fade movement in', desc: 'Movement added by the modifiers above grows', ps: [['secs', 'Seconds', 0.1, 10, 1]] },
  scale: { name: 'Multiply', desc: 'Multiplies the value', ps: [['by', 'Times', -4, 4, 1.5]] },
  clamp: { name: 'Limit', desc: 'Keeps the value between two limits', ps: [['lo', 'Lowest', 0, 1, 0], ['hi', 'Highest', 0, 1, 1]] },
  snap: { name: 'Snap to steps', desc: 'Rounds to even steps', ps: [['step', 'Step', 0.001, 1, 0.1]] },
  cycle: { name: 'Loop', desc: 'Repeats the keyframes for ever', time: true, ps: [] },
  pingpong: { name: 'Loop back and forth', desc: 'Plays the keyframes forwards, then backwards', time: true, ps: [] },
  offset: { name: 'Loop and build', desc: 'Repeats the keyframes, each time from where the last ended', time: true, ps: [] },
  carry: { name: 'Carry on', desc: 'Keeps going at the final speed', time: true, ps: [] },
  steps: { name: 'Choppy time', desc: 'Updates only a few times a second', time: true, ps: [['fps', 'Updates a second', 1, 30, 8, 1]] },
  delay: { name: 'Delay', desc: 'Runs late by a set time', time: true, ps: [['secs', 'Seconds', 0, 5, 0.2]] },
  smooth: { name: 'Smooth', desc: 'Averages nearby moments, softening sharp corners', time: true, ps: [['secs', 'Over seconds', 0.02, 2, 0.2]] },
};
const rnd = (n: number, seed: number) => { const x = Math.sin(n * 127.1 + seed * 311.7 + 74.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
const noise = (x: number, seed: number) => { const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10); return rnd(i, seed) * (1 - u) + rnd(i + 1, seed) * u; };
/** Keyframes seen through the time modifiers (loops, delay, choppy time). */
function timed(k: Key[], x: Mod[], t: number, upto = x.length): number {
  for (let i = upto - 1; i >= 0; i--) {
    const m = x[i], first = k[0]?.t ?? 0, last = k[k.length - 1]?.t ?? 0, span = last - first;
    switch (m.m) {
      case 'steps': { const s = m.f / Math.max(0.5, m.p.fps); t = Math.floor((t + m.o) / s + 1e-6) * s - m.o; break; }
      case 'delay': t -= m.p.secs * m.f; break;
      case 'cycle': if (span > 0 && t > last) t = first + ((t - first) % span); break;
      case 'pingpong': if (span > 0 && t > last) { const u = (t - first) % (2 * span); t = first + (u > span ? 2 * span - u : u); } break;
      case 'offset': if (span > 0 && t > last) { const n = Math.floor((t - first) / span); return timed(k, x, first + ((t - first) % span), i) + n * (keyed(k, last) - keyed(k, first)); } break;
      case 'carry': if (span > 0 && t > last) return keyed(k, last) + (keyed(k, last) - keyed(k, last - 1)) * (t - last); break;
      case 'smooth': { const w = Math.max(1, m.p.secs * m.f); let s = 0; for (let j = 0; j <= 8; j++) s += timed(k, x, t + (j / 8 - 0.5) * w, i); return s / 9; }
    }
  }
  return keyed(k, t);
}
/** Value of an animatable number at frame `t` (fractional frames allowed). */
export function val(a: Anim, t: number): number {
  if (typeof a === 'number') return a;
  if (!a.x?.length) return keyed(a.k, t);
  const k = a.k, x = a.x.filter((m) => !m.off), base = timed(k, x, t); let v = base;
  for (const m of x) {
    const q = m.p, s = (t + m.o) / m.f, n = m.p.seed ?? 0;
    switch (m.m) {
      case 'wiggle': { let amp = 1, sum = 0, tot = 0, fr = q.freq; for (let i = 0; i < (q.detail || 1); i++) { sum += amp * noise(s * fr + 50, n + i * 17); tot += amp; amp *= 0.5; fr *= 2; } v += (q.amp * sum) / tot; break; }
      case 'jitter': v += q.amp * rnd(Math.floor(s * q.freq + 1e-6), n + 3); break;
      case 'sine': v += q.amp * Math.sin((s * q.freq + (q.phase || 0)) * 2 * Math.PI); break;
      case 'triangle': { const u = (((s * q.freq + (q.phase || 0) + 0.25) % 1) + 1) % 1; v += q.amp * (1 - 4 * Math.abs(u - 0.5)); break; }
      case 'square': v += (((s * q.freq) % 1) + 1) % 1 < q.duty ? 0 : q.amp; break;
      case 'saw': v += q.amp * ((((s * q.freq) % 1) + 1) % 1); break;
      case 'spin': v += q.amp * s; break;
      case 'pulse': { const u = (((s * q.bpm) / 60) % 1 + 1) % 1; v += q.amp * Math.exp((-u * 60 * q.decay) / q.bpm); break; }
      case 'bounce': { const l = k[k.length - 1]; if (!l || t <= l.t || k.length < 2) break; const d = l.v - k[k.length - 2].v, far = Math.abs(d); if (far < 1e-9) break; const g = q.gravity * 10 * far; let u = (t - l.t) / m.f, w = Math.sqrt(2 * g * far) * q.elastic; for (let i = 0; i < 14; i++) { const air = (2 * w) / g; if (air < 0.02) { w = 0; break; } if (u < air) break; u -= air; w *= q.elastic; } if (w > 0) v -= Math.sign(d) * Math.max(0, w * u - 0.5 * g * u * u); break; }
      case 'overshoot': { let i = -1; for (let j = 0; j < k.length; j++) if (k[j].t <= t) i = j; if (i < 1) break; const c = k[i], d = c.v - k[i - 1].v, u = (t - c.t) / m.f, sp = Math.abs(keyed(k, c.t - 0.01) - c.v) > 1e-9 ? 1 : 0.6; v += d * q.gain * sp * 0.5 * Math.sin(u * q.freq * 2 * Math.PI) * Math.exp(-u * q.decay); break; }
      case 'settle': v = base + (v - base) * Math.exp(-q.rate * Math.max(0, s)); break;
      case 'build': v = base + (v - base) * Math.max(0, Math.min(1, s / q.secs)); break;
      case 'scale': v *= q.by; break;
      case 'clamp': v = Math.max(Math.min(q.lo, q.hi), Math.min(Math.max(q.lo, q.hi), v)); break;
      case 'snap': if (q.step > 0) v = Math.round(v / q.step) * q.step; break;
    }
  }
  return v;
}
export const mod = (m: string, p: Record<string, number>, fps: number): Mod => ({ m, p: { ...Object.fromEntries((MODS[m]?.ps ?? []).map((q) => [q[0], q[4]])), ...p }, f: fps, o: 0 });
/** Add a modifier, replacing one of the same kind. */
export const addMod = (a: Anim, m: Mod): Anim => { const b = typeof a === 'number' ? { k: [{ t: 0, v: a, e: 'linear' as Ease }] } : a; return { ...b, x: [...(b.x ?? []).filter((q) => q.m !== m.m), m] }; };
/** Remove modifiers; a value left with a single key at 0 becomes a plain number again. */
export const dropMods = (a: Anim, keep: (m: Mod) => boolean = () => false): Anim => { if (typeof a === 'number' || !a.x) return a; const x = a.x.filter(keep); if (x.length) return { ...a, x }; return a.k.length === 1 && a.k[0].t === 0 ? a.k[0].v : { k: a.k }; };

/** Set a value: replaces a constant, or writes a key at `t` when the value is animated. */
export function setVal(a: Anim, t: number, v: number): Anim {
  if (typeof a === 'number') return v;
  // a value that only has modifiers keeps its base as one key at 0
  if (!isKeyed(a)) return { ...a, k: [{ ...a.k[0], v: +(a.k[0].v + v - val(a, t)).toFixed(6) }] };
  return putKey(a, t, +(v - (a.x ? val(a, t) - keyed(a.k, t) : 0)).toFixed(6));
}
export function putKey(a: Anim, t: number, v: number, e?: Ease): Anim {
  t = Math.round(t);
  const k = typeof a === 'number' || !isKeyed(a) ? [] : a.k.slice(), x = typeof a === 'number' ? undefined : a.x;
  const i = k.findIndex((x) => x.t === t);
  if (i >= 0) k[i] = { t, v, e: e ?? k[i].e };
  else { k.push({ t, v, e: e ?? 'inOut' }); k.sort((p, q) => p.t - q.t); }
  return x ? { k, x } : { k };
}
export function dropKey(a: Anim, t: number): Anim {
  if (typeof a === 'number') return a;
  const k = a.k.filter((x) => x.t !== Math.round(t));
  if (!k.length) return a.x ? { k: [{ t: 0, v: keyed(a.k, t), e: 'linear' }], x: a.x } : val(a, t);
  return a.x ? { k, x: a.x } : { k };
}
export const shiftAnim = (a: Anim, by: number): Anim => (typeof a === 'number' || !by ? a : { k: isKeyed(a) ? a.k.map((x) => ({ ...x, t: x.t + by })) : a.k, ...(a.x ? { x: a.x.map((m) => ({ ...m, o: m.o - by })) } : {}) });
export const scaleAnimTime = (a: Anim, s: number): Anim => {
  if (typeof a === 'number' || s === 1) return a;
  const m = new Map<number, Key>();
  for (const x of a.k) { const t = Math.round(x.t * s); m.set(t, { ...x, t }); }
  return { k: [...m.values()].sort((p, q) => p.t - q.t), ...(a.x ? { x: a.x } : {}) };
};

/** Timeline mixer. Clips are processed whole and cached; the mix is computed on a fixed one-second grid, so playback and export get the same samples. */
import { val } from '../core/anim';
import { curve, fpsOf, srcTime } from '../core/speed';
import { projectEnd } from '../core/project';
import type { AudioFx, Clip, Project, Track } from '../core/types';
import { db, limit, runChain, silent, SR, stretch, varispeed, type Stereo } from './dsp';
import './studio';
import { synth } from './sfx';

export const BLOCK = SR;
export type Store = { get(mediaId: string): Stereo | undefined };
type Done = { b: Stereo; /** samples rendered before the clip start */ pre: number };

export const hasSound = (p: Project, c: Clip) => !c.off && !c.audio.mute && (c.kind === 'sfx' || ((c.kind === 'audio' || c.kind === 'video') && !!c.mediaId && !!p.media[c.mediaId]?.hasAudio));
/** Everything that changes a clip's processed samples (gain, pan and fades are applied later). */
const key = (p: Project, c: Clip, pre: number, post: number) => JSON.stringify([c.mediaId, c.srcIn, c.srcLen, c.dur, p.settings.fps, c.speed.points, c.speed.keepPitch, c.audio.fx.filter((f) => f.on).map((f) => [f.chain, f.mix]), c.sfx, pre, post]);

/** Everything that decides how a track sounds before its fader, as text: the project is copied between threads, so objects cannot be compared. */
const trackKey = (p: Project, t: Track) => JSON.stringify([p.settings.fps, projectEnd(p), t.clips.filter((c) => hasSound(p, c)).map((c) => [key(p, c, 0, 0), c.start, c.audio.gain, c.audio.pan, c.audio.fadeIn, c.audio.fadeOut]), t.trans.map((r) => [r.a, r.b, r.dur, r.audioFade]), live(t.fx).map((f) => [f.chain, f.mix])]);
const live = (l?: AudioFx[]) => (l ?? []).filter((f) => f.on && f.mix > 0);
export type Levels = Record<string, Float32Array>;
export class Mixer {
  /** Whole tracks and whole mixes that have effects on them, so reverbs and compressors run through without a seam. */
  private whole = new Map<string, Stereo>();
  /** Highest level of each track per 1/50 s in the last block, after the fader. */ levels: Levels = {};
  private cache = new Map<string, Done>(); private order: string[] = [];
  constructor(private store: Store, private maxSeconds = 1200) {}
  /** Process one clip: source range, speed curve and effects. pre/post are extra frames for transition overlaps. */
  process(p: Project, c: Clip, pre = 0, post = 0): Done | null {
    const k = key(p, c, pre, post), hit = this.cache.get(k);
    if (hit) return hit;
    const fps = fpsOf(p.settings.fps), n = Math.round((c.dur / fps) * SR), a = Math.round((pre / fps) * SR), z = Math.round((post / fps) * SR);
    let b: Stereo;
    if (c.kind === 'sfx') b = synth(c.sfx!.type, c.sfx!.p, c.sfx!.seed, n);
    else {
      const src = this.store.get(c.mediaId!); if (!src) return null;
      const cv = curve(c.speed.points), total = n + a + z, map = (i: number) => srcTime(c, (i - a) / SR, p.settings.fps) * SR;
      if (cv.range < 1e-6) b = silent(total);
      else if (cv.flat === 1) { const s = Math.round(map(0)); b = [new Float32Array(total), new Float32Array(total)]; for (let ch = 0; ch < 2; ch++) for (let i = Math.max(0, -s), e = Math.min(total, src[ch].length - s); i < e; i++) b[ch][i] = src[ch][s + i]; }
      else if (c.speed.keepPitch) b = stretch(src, total, map);
      else b = varispeed(src, total, map, Math.max(...c.speed.points.map((q) => Math.abs(q.v))));
      // holds are silent rather than a stuck grain
      if (cv.flat === null && c.speed.points.some((q) => Math.abs(q.v) < 0.06)) { let g = 1; for (let i = 0; i < total; i++) { if (i % 64 === 0) { const d = Math.abs(map(i + 64) - map(i)) / 64; (g as number) += ((d < 0.04 ? 0 : 1) - g) * 0.2; } b[0][i] *= g; b[1][i] *= g; } }
    }
    for (const f of c.audio.fx) if (f.on) b = runChain(b, f.chain, f.mix);
    for (const ch of b) for (let i = 0; i < ch.length; i++) if (!Number.isFinite(ch[i])) ch[i] = 0;
    const d = { b, pre: c.kind === 'sfx' ? 0 : a };
    this.cache.set(k, d); this.order.push(k);
    let sec = 0; for (let i = this.order.length - 1; i >= 0; i--) { sec += this.cache.get(this.order[i])!.b[0].length / SR; if (sec > this.maxSeconds && i < this.order.length - 1) { this.cache.delete(this.order[i]); this.order.splice(i, 1); } }
    return d;
  }
  private track(p: Project, t: Track, s0: number, len: number): Stereo | null {
    const fps = fpsOf(p.settings.fps); let out: Stereo | null = null;
    t.clips.forEach((c) => {
      const tin = t.trans.find((r) => r.b === c.id), tout = t.trans.find((r) => r.a === c.id);
      const pre = tin?.audioFade ? Math.floor(tin.dur / 2) : 0, post = tout?.audioFade ? Math.ceil(tout.dur / 2) : 0;
      const cs = Math.round((c.start / fps) * SR), cn = Math.round((c.dur / fps) * SR), P = Math.round((pre / fps) * SR), Q = Math.round((post / fps) * SR);
      const lo = Math.max(s0, cs - P), hi = Math.min(s0 + len, cs + cn + Q);
      if (hi <= lo || !hasSound(p, c)) return;
      const d = this.process(p, c, pre, post); if (!d) return;
      out ??= silent(len);
      const g = c.audio.gain, pn = c.audio.pan, moving = typeof g === 'object' || typeof pn === 'object', fi = Math.round((c.audio.fadeIn / fps) * SR), fo = Math.round((c.audio.fadeOut / fps) * SR), IN = Math.round(((tin?.audioFade ? tin.dur : 0) / fps) * SR), OUT = Math.round(((tout?.audioFade ? tout.dur : 0) / fps) * SR), CL = 144;
      let gl = 1, gr = 1;
      const set = (i: number) => { const f = ((i - cs) / SR) * fps, v = val(g, f), x = v <= -59.5 ? 0 : db(v), w = val(pn, f); gl = x * (w > 0 ? Math.cos((w * Math.PI) / 2) : 1); gr = x * (w < 0 ? Math.cos((w * Math.PI) / 2) : 1); };
      set(lo);
      for (let i = lo; i < hi; i++) {
        const k = i - cs, j = k + d.pre; if (j < 0 || j >= d.b[0].length) continue;
        if (moving && (i & 63) === 0) set(i);
        let e = 1;
        if (IN && k < IN - P) e *= Math.sin((Math.PI / 2) * Math.max(0, (k + P) / IN)); else if (!IN && k < CL) e *= k / CL;
        if (OUT && k > cn + Q - OUT) e *= Math.cos((Math.PI / 2) * Math.min(1, (k - (cn + Q - OUT)) / OUT)); else if (!OUT && cn - k < CL) e *= Math.max(0, (cn - k) / CL);
        if (fi && k < fi) e *= Math.sin((Math.PI / 2) * Math.max(0, k / fi)); if (fo && cn - k < fo) e *= Math.sin((Math.PI / 2) * Math.max(0, (cn - k) / fo));
        out[0][i - s0] += d.b[0][j] * e * gl; out[1][i - s0] += d.b[1][j] * e * gr;
      }
    });
    return out;
  }
  private keep(k: string, make: () => Stereo): Stereo { let b = this.whole.get(k); if (b) { this.whole.delete(k); this.whole.set(k, b); return b; } b = make(); this.whole.set(k, b); while (this.whole.size > 8) this.whole.delete(this.whole.keys().next().value!); return b; }
  /** A track with its own effects. */
  private strip(p: Project, t: Track, s0: number, len: number): Stereo | null {
    const fx = live(t.fx); if (!fx.length) return this.track(p, t, s0, len); if (!t.clips.some((c) => hasSound(p, c))) return null;
    const total = Math.round((projectEnd(p) / fpsOf(p.settings.fps)) * SR) + SR * 2, b = this.keep(`t${trackKey(p, t)}`, () => { let b = this.track(p, t, 0, total) ?? silent(total); for (const f of fx) b = clean(runChain(b, f.chain, f.mix)); return b; });
    return cutOut(b, s0, len);
  }
  /** One grid block of the finished mix: tracks, ducking, mix effects, master gain and limiter. */
  block(p: Project, index: number): Stereo {
    const fx = live(p.settings.busFx), PRE = Math.round(SR * 0.6), len = BLOCK + PRE + 480, m = db(p.settings.masterGain); let b: Stereo;
    if (fx.length) { const n = Math.ceil(projectEnd(p) / fpsOf(p.settings.fps)) + 2; const all = this.keep(`m${n}${JSON.stringify([fx.map((f) => [f.chain, f.mix]), p.tracks.map((t) => [trackKey(p, t), t.muted, t.solo, t.duck, t.gain, t.pan])])}`, () => { let o = silent(n * BLOCK); for (let i = 0; i < n; i++) { const x = this.sum(p, i); for (let c = 0; c < 2; c++) o[c].set(x[c].subarray(PRE, PRE + BLOCK), i * BLOCK); } for (const f of fx) o = clean(runChain(o, f.chain, f.mix)); return o; }); this.sum(p, index); b = cutOut(all, index * BLOCK - PRE, len); } else b = this.sum(p, index);
    if (m !== 1) b = [b[0].map((v) => v * m), b[1].map((v) => v * m)]; const o = limit(b, -1, 0.1); return [o[0].slice(PRE, PRE + BLOCK), o[1].slice(PRE, PRE + BLOCK)];
  }
  /** Tracks added together for one block, with the run-in that the limiter needs. */
  private sum(p: Project, index: number): Stereo {
    const PRE = Math.round(SR * 0.6), s0 = index * BLOCK - PRE, len = BLOCK + PRE + 480, solo = p.tracks.some((t) => t.solo);
    const on = p.tracks.filter((t) => !t.muted && (!solo || t.solo)), bufs = on.map((t) => this.strip(p, t, s0, len)), mix = silent(len);
    const ducked = on.some((t) => t.duck > 0);
    let keyEnv: Float32Array | null = null;
    if (ducked) {
      keyEnv = new Float32Array(len); const k = silent(len);
      on.forEach((t, i) => { const b = bufs[i]; if (!t.duck && b) for (let c = 0; c < 2; c++) for (let j = 0; j < len; j++) k[c][j] += b[c][j]; });
      let e = 0, g = 0; const at = Math.exp(-1 / (0.02 * SR)), rl = Math.exp(-1 / (0.15 * SR)), sa = Math.exp(-1 / (0.05 * SR)), sr = Math.exp(-1 / (0.2 * SR));
      for (let j = 0; j < len; j++) { const x = Math.max(Math.abs(k[0][j]), Math.abs(k[1][j])); e = x > e ? at * e + (1 - at) * x : rl * e + (1 - rl) * x; const w = e > 0.02 ? 1 : e > 0.008 ? (e - 0.008) / 0.012 : 0; g = w > g ? sa * g + (1 - sa) * w : sr * g + (1 - sr) * w; keyEnv[j] = g; }
    }
    this.levels = {};
    on.forEach((t, i) => { const b = bufs[i]; if (!b) return; const k = (t.gain ?? 0) <= -59.5 ? 0 : db(t.gain ?? 0), w = t.pan ?? 0, g = [k * (w > 0 ? Math.cos((w * Math.PI) / 2) : 1), k * (w < 0 ? Math.cos((w * Math.PI) / 2) : 1)], lv = (this.levels[t.id] = new Float32Array(50)); for (let j = 0; j < len; j++) { const d = t.duck && keyEnv ? db(-t.duck * keyEnv[j]) : 1, l = b[0][j] * g[0] * d, r = b[1][j] * g[1] * d; mix[0][j] += l; mix[1][j] += r; const q = Math.floor((j - PRE) / 960); if (q >= 0 && q < 50) { const x = Math.max(Math.abs(l), Math.abs(r)); if (x > lv[q]) lv[q] = x; } } });
    return mix;
  }
  /** One clip as it sounds on its own, with its effects but without its volume line. */
  solo(p: Project, c: Clip): Stereo | null { return hasSound(p, c) ? this.process(p, c)?.b ?? null : null; }
  /** Any range, assembled from grid blocks. */
  range(p: Project, start: number, len: number): Stereo {
    const o = silent(len);
    for (let b = Math.floor(start / BLOCK); b * BLOCK < start + len; b++) { const x = this.block(p, b), off = b * BLOCK - start; for (let c = 0; c < 2; c++) for (let i = Math.max(0, -off); i < BLOCK && off + i < len; i++) o[c][off + i] = x[c][i]; }
    return o;
  }
  clear() { this.cache.clear(); this.order = []; this.whole.clear(); }
}
const clean = (b: Stereo): Stereo => { for (const c of b) for (let i = 0; i < c.length; i++) if (!Number.isFinite(c[i])) c[i] = 0; return b; };
const cutOut = (b: Stereo, s0: number, len: number): Stereo => { const o = silent(len), a = Math.max(0, -s0); for (let c = 0; c < 2; c++) o[c].set(b[c].subarray(Math.max(0, s0), Math.max(0, Math.min(b[c].length, s0 + len))), a); return o; };
/** Peaks per 1/100 s for drawing waveforms. */
export function peaks(b: Stereo, per = SR / 100): Uint8Array {
  const n = Math.ceil(b[0].length / per), o = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let m = 0; for (let j = i * per; j < Math.min(b[0].length, (i + 1) * per); j += 3) { const a = Math.max(Math.abs(b[0][j]), Math.abs(b[1][j])); if (a > m) m = a; } o[i] = Math.min(255, Math.round(Math.sqrt(m) * 255)); }
  return o;
}
export function wav(b: Stereo): Uint8Array {
  const n = b[0].length, o = new Uint8Array(44 + n * 4), d = new DataView(o.buffer), s = (p: number, t: string) => { for (let i = 0; i < t.length; i++) o[p + i] = t.charCodeAt(i); };
  s(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, SR, true); d.setUint32(28, SR * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) d.setInt16(44 + i * 4 + c * 2, Math.max(-32768, Math.min(32767, Math.round(b[c][i] * 32767))), true);
  return o;
}

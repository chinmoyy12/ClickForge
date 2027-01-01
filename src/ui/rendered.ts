/**
 * Rendered preview: finished frames kept as compressed pictures, so heavy parts of the edit play smoothly.
 * The line under the ruler shows each part's state: nothing for plain footage, yellow for effects that play live, red for parts too heavy to play live,
 * green for parts already rendered. Red parts render by themselves while you pause; Enter renders everything between the in and out points.
 *
 * A frame is filed under everything that shapes it (the clips, transitions and settings active at that moment). An edit therefore only
 * clears the frames it touches, and undoing an edit brings its rendered frames back.
 */
import { isAnim } from '../core/anim'; import { projectEnd } from '../core/project'; import { fpsOf } from '../core/speed'; import type { Clip, Project } from '../core/types'; import { activePair, Engine } from '../gl/engine'; import { FX } from '../gl/fx'; import { ProxyProvider } from './player'; import { cf, get, set, useStore } from './store'; import EncodeWorker from './encode.worker?worker&inline';
export type State = 'plain' | 'live' | 'heavy' | 'done';
type Seg = { a: number; b: number; key: string; cost: number; flow: number };
const ids = new WeakMap<object, number>(); let nextId = 1; const oid = (o: object) => { let i = ids.get(o); if (!i) ids.set(o, (i = nextId++)); return i; };
/** Rough drawing work for a clip, in units of one plain layer. */
function work(c: Clip): number { let n = c.kind === 'null' || c.kind === 'camera' ? 0 : 1; for (const f of c.fx) if (f.on) for (const o of f.ops) { const d = FX[o.fx]; if (d && !d.time) n += 1 + (d.blur ? 1.2 : 0) + (d.hist ? d.hist : 0); } if (c.mblur) n += 5; if (c.masks.length) n += 0.6; if (c.cut) n += 0.6; if (c.kind === 'text' && c.text && (c.text.anim.in !== 'none' || isAnim(c.tf.x))) n += 1; return n; }
const flows = (c: Clip) => (c.kind === 'video' && c.speed.retime === 'flow' && !c.flowMediaId && !c.speed.points.every((x) => x.v === 1) ? 1 : 0);
const memo = new WeakMap<Project, Seg[]>();
/** The edit cut into stretches that are drawn from the same ingredients. */
export function segments(p: Project): Seg[] {
  const old = memo.get(p); if (old) return old; const end = projectEnd(p), cuts = new Set([0, end]), vis = p.tracks.filter((t) => t.kind !== 'audio' && !t.hidden), add = (x: number) => { if (x > 0 && x < end) cuts.add(x); };
  for (const t of vis) { for (const c of t.clips) { add(c.start); add(c.start + c.dur); } for (const r of t.trans) { const b = t.clips.find((c) => c.id === r.b); if (b) { const s = b.start - Math.floor(r.dur / 2); add(s); add(s + r.dur); } } }
  const S = p.settings, beats = p.markers.filter((m) => m.kind === 'beat').map((m) => m.t).join(), base = `${S.w}x${S.h}@${S.fps.n}/${S.fps.d}${S.bg}#${oid(p.luts)}`, all = new Map(p.tracks.flatMap((t) => t.clips.map((c) => [c.id, c] as const))), at = [...cuts].sort((a, b) => a - b), out: Seg[] = [];
  const beaten = (c: Clip) => c.fx.some((f) => f.on && f.ops.some((o) => 'beat' in o.p || FX[o.fx]?.ps.some((x) => x.k === 'beat'))) || c.kind === 'text';
  for (let i = 0; i + 1 < at.length; i++) {
    const a = at[i]; let key = base, cost = 0, flow = 0, usesBeat = false; const clip = (c: Clip) => { if (c.off) return; key += `.${oid(c)}`; cost += work(c); flow += flows(c); usesBeat ||= beaten(c); let q = c.parent ? all.get(c.parent) : undefined; for (let n = 0; q && n < 12; n++) { key += `^${oid(q)}`; q = q.parent ? all.get(q.parent) : undefined; } };
    for (const t of vis) { const s = activePair(t, a); key += '|'; if (s?.tr) { key += `t${oid(s.tr)}`; clip(s.a!); clip(s.b!); cost += 1.5; } else if (s?.clip) clip(s.clip); } if (usesBeat) key += `~${beats}`; out.push({ a, b: at[i + 1], key, cost, flow });
  }
  memo.set(p, out); return out;
}
const segAt = (p: Project, f: number): Seg | null => { const l = segments(p); let lo = 0, hi = l.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (f < l[m].a) hi = m - 1; else if (f >= l[m].b) lo = m + 1; else return l[m]; } return null; };

class Rendered {
  private store = new Map<string, Blob>(); bytes = 0; budget = 900e6; private pics = new Map<string, ImageBitmap | 'loading'>(); private eng: Engine | null = null; private prov = new ProxyProvider(); private run = 0; private slow = new Set<string>(); private fine = new Set<string>();
  /** Milliseconds per unit of work at the preview size, learned from real frames. */
  private per = 1.5; private perFlow = 7; private idle = 0; private touched = 0; private told = 0; private made: number[] = [];
  constructor() {
    this.prov.budget = 160e6; const busy = () => { this.touched = performance.now(); this.plan(); }; for (const k of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(k, busy, { passive: true, capture: true });
    useStore.subscribe((s, o) => { if (s.project !== o.project || s.playing !== o.playing || s.settings.bgRender !== o.settings.bgRender || s.proxy !== o.proxy) { if (s.project !== o.project || s.playing) { const r = get().rendering; if (r && (r.auto || s.project !== o.project)) this.stop(); } busy(); } });
  }
  height() { const s = get(), { w, h } = s.project.settings, q = s.quality === 'auto' ? Math.min(1080, s.settings.top) : s.quality; return Math.min(q, w, h); }
  private key(s: Seg, f: number) { return `${f}@${this.height()}:${s.key}`; }
  has(p: Project, f: number) { const s = segAt(p, f); return !!s && this.store.has(this.key(s, f)); }
  private limit(p: Project) { return (1000 / fpsOf(p.settings.fps)) * 0.85; }
  state(p: Project, f: number, s = segAt(p, f)): State { if (!s) return 'plain'; if (this.store.has(this.key(s, f))) return 'done'; if (this.fine.has(s.key)) return s.cost > 1.01 || s.flow ? 'live' : 'plain'; if (this.slow.has(s.key) || s.cost * this.per + s.flow * this.perFlow > this.limit(p)) return s.cost > 0 ? 'heavy' : 'plain'; return s.cost > 1.01 || s.flow ? 'live' : 'plain'; }
  /** Playback kept up here, which is better evidence than any estimate. */
  kept(p: Project, f: number) { const s = segAt(p, f); if (s && !this.fine.has(s.key)) { const was = this.state(p, f, s); this.fine.add(s.key); this.slow.delete(s.key); if (was === 'heavy') this.tell(true); } }
  /** Playback fell behind here, so call this stretch heavy whatever the estimate said. */
  struggled(p: Project, f: number) { const s = segAt(p, f); if (s && !this.slow.has(s.key)) { this.slow.add(s.key); this.fine.delete(s.key); this.tell(true); } }
  /** Ready picture for a frame, if there is one. Also starts unpacking the next ones. */
  picture(p: Project, f: number): ImageBitmap | null {
    for (let i = 0; i < 14; i++) { const s = segAt(p, f + i); if (!s) break; const k = this.key(s, f + i), b = this.store.get(k); if (!b || this.pics.has(k)) continue; this.pics.set(k, 'loading'); createImageBitmap(b).then((m) => { if (this.pics.get(k) === 'loading') this.pics.set(k, m); else m.close(); }).catch((e) => { this.pics.delete(k); this.store.delete(k); cf.log('warn', `rendered frame: ${e}`); }); }
    while (this.pics.size > 30) { const [k, m] = this.pics.entries().next().value!; if (m !== 'loading') m.close(); this.pics.delete(k); } const s = segAt(p, f), m = s && this.pics.get(this.key(s, f)); return m && m !== 'loading' ? m : null;
  }
  private put(k: string, b: Blob) { this.store.set(k, b); this.bytes += b.size; while (this.bytes > this.budget) { const [o, x] = this.store.entries().next().value!; this.bytes -= x.size; this.store.delete(o); } }
  clear() { this.stop(); this.store.clear(); this.bytes = 0; for (const m of this.pics.values()) if (m !== 'loading') m.close(); this.pics.clear(); this.slow.clear(); this.tell(true); }
  forget(id: string) { this.prov.forget(id); this.clear(); }
  private tell(now = false) { const t = performance.now(); if (!now && t - this.told < 160) return; this.told = t; set((s) => ({ renderRev: s.renderRev + 1 })); }
  /** After a quiet moment, quietly render what cannot play live, nearest first. */
  private plan() { clearTimeout(this.idle); if (get().settings.bgRender === false) return; this.idle = window.setTimeout(() => { const s = get(); if (s.playing || s.rendering || s.work || s.dialog || document.hidden || Object.values(s.jobs).some((j) => j.state === 'running') || performance.now() - this.touched < 1400) { if (!s.playing && !s.rendering) this.plan(); return; } const l = this.list((x) => x === 'heavy', s.playhead); if (l.length) void this.go(l, true); }, 1500); }
  private list(want: (s: State) => boolean, from: number, range?: [number, number]): number[] { const p = get().project, out: number[] = []; for (const s of segments(p)) for (let f = Math.max(s.a, range?.[0] ?? 0); f < Math.min(s.b, range?.[1] ?? Infinity); f++) if (want(this.state(p, f, s))) out.push(f); const i = out.findIndex((f) => f >= from); return i > 0 ? [...out.slice(i), ...out.slice(0, i)] : out; }
  /** Enter: render everything that has effects, or is heavy, between the in and out points. */
  all() { const s = get(), r = s.project.inOut ?? [0, projectEnd(s.project)], l = this.list((x) => x === 'heavy' || x === 'live', r[0], [r[0], r[1]]); if (!l.length) return false; void this.go(l, false); return true; }
  stop() { this.run++; if (get().rendering) set({ rendering: null }); }
  private packers: Worker[] = []; private jobs = new Map<number, { ok: (b: Blob) => void; no: (e: Error) => void }>(); private job = 0;
  private pack(pic: ImageBitmap): Promise<Blob> {
    if (!this.packers.length) for (let i = 0; i < Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) >> 1)); i++) { const w = new EncodeWorker(); w.onmessage = (e: MessageEvent) => { const j = this.jobs.get(e.data.id); this.jobs.delete(e.data.id); if (e.data.blob) j?.ok(e.data.blob); else j?.no(new Error(e.data.error)); }; this.packers.push(w); }
    const id = ++this.job; return new Promise((ok, no) => { this.jobs.set(id, { ok, no }); this.packers[id % this.packers.length].postMessage({ id, pic }, [pic]); });
  }
  private async go(list: number[], auto: boolean) {
    const me = ++this.run, p = get().project, { w: pw, h: ph } = p.settings, q = this.height(), k = q / Math.min(pw, ph), W = Math.round((pw * k) / 2) * 2, H = Math.round((ph * k) / 2) * 2; set({ rendering: { done: 0, total: list.length, at: list[0], auto, fps: 0 } }); this.made = []; let done = 0, bad: Error | null = null; const flight = new Set<Promise<void>>();
    try {
      const e = (this.eng ??= new Engine(new OffscreenCanvas(W, H), { preserve: true, maxTex: 24 })); if (e.lost) { this.eng = null; throw new Error('The graphics driver restarted.'); } const px = new Uint8Array(4);
      for (let i = 0; i < list.length; i++) {
        const f = list[i], s = segAt(p, f); if (!s) continue; const key = this.key(s, f); if (this.store.has(key)) { done++; continue; }
        // wait for the exact source frames, loading the next few meanwhile; give up on a frame whose preview copy is not ready yet
        const real = (n: { media: { missing?: boolean } }) => !n.media.missing, need = Engine.needs(p, f).filter(real), soon = list.slice(i + 1, i + 7).flatMap((x) => Engine.needs(p, x).filter(real)), t0 = performance.now(); this.prov.want([...need, ...soon]);
        while (need.some((n) => !this.prov.has(n)) && performance.now() - t0 < 4000) { await new Promise((r) => setTimeout(r, 2)); if (me !== this.run) return; if (performance.now() - t0 > 60) this.prov.want([...need, ...soon]); }
        e.resize(W, H); const t = performance.now(), a = e.render(p, f, this.prov); if (e.missed.length || e.inexact) { done++; continue; } e.present(a); e.gl.readPixels(0, 0, 1, 1, e.gl.RGBA, e.gl.UNSIGNED_BYTE, px); const ms = performance.now() - t;
        if (i > 3 && s.flow) this.perFlow += (Math.max(0, ms - s.cost * this.per) / s.flow - this.perFlow) * 0.1; else if (i > 3 && s.cost > 0) this.per += (ms / s.cost - this.per) * 0.1;
        const one: Promise<void> = this.pack((e.canvas as OffscreenCanvas).transferToImageBitmap()).then((b) => { if (me !== this.run) return; this.put(key, b); done++; const n = performance.now(); this.made.push(n); if (this.made.length > 30) this.made.shift(); set({ rendering: { done, total: list.length, at: f, auto, fps: this.made.length > 8 ? ((this.made.length - 1) * 1000) / (n - this.made[0]) : 0 } }); this.tell(); }, (x) => { bad = x as Error; }).finally(() => flight.delete(one)); flight.add(one);
        if (flight.size >= 6) await Promise.race(flight); if (me !== this.run) return; if (bad) throw bad;
        // let the window breathe between frames, and get out of the way at once when someone is working
        await new Promise((r) => setTimeout(r, auto ? Math.min(150, ms) : ms > 40 ? 20 : 0)); if (auto && performance.now() - this.touched < 500) { await Promise.all(flight); if (me === this.run) { set({ rendering: null }); this.tell(true); this.plan(); } return; }
      }
      await Promise.all(flight); if (bad) throw bad;
    } catch (x: any) { cf.log('error', `render preview: ${x.stack ?? x}`); if (!auto) set((s) => ({ toasts: [...s.toasts, { id: nextId++, kind: 'error' as const, text: `The preview could not be rendered: ${x.message}` }] })); }
    if (me === this.run) { set({ rendering: null }); this.tell(true); this.plan(); }
  }
}
export const rendered = new Rendered();

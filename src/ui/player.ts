/** Playback: audio clock drives the picture. Frames come from the proxy cache; sound comes from the same mixer the export uses. */
import { SR } from '../audio/dsp'; import { BLOCK } from '../audio/mix'; import { projectEnd } from '../core/project'; import { fpsOf } from '../core/speed'; import type { Media, Project } from '../core/types';
import { Engine, loadFonts, type FrameProvider, type Need, type Src } from '../gl/engine';
import { cf, get, set, toast, useStore } from './store';
import AudioWorker from '../audio/worker?worker&inline';

export class ProxyProvider implements FrameProvider {
  private cache = new Map<string, ImageBitmap>(); private wait: Need[] = []; private flying = new Set<string>(); private active = 0; private stills = new Map<string, ImageBitmap | 'loading' | 'bad'>(); bytes = 0; onReady: () => void = () => {}; budget = 420e6;
  private k = (m: Media, i: number) => `${m.id}:${i}`;
  has(n: Need) { return n.media.kind === 'image' ? typeof this.stills.get(n.media.id) === 'object' : this.cache.has(this.k(n.media, n.index)); }
  want(list: Need[]) { this.wait = list.filter((n) => !this.has(n) && !this.flying.has(this.k(n.media, n.index)) && !n.media.missing); this.pump(); }
  private pump() {
    while (this.active < 4 && this.wait.length) {
      const m = this.wait[0].media; if (m.kind === 'image') { this.wait.shift(); void this.still(m); continue; }
      const batch: number[] = []; this.wait = this.wait.filter((n) => { if (n.media.id === m.id && batch.length < 5) { batch.push(n.index); return false; } return true; }); batch.forEach((i) => this.flying.add(this.k(m, i))); this.active++;
      const q = get().settings.proxy; void cf.frames(m, q, batch).then(async (l) => { await Promise.all(l.map(async (b, j) => { if (!b) return; try { const bmp = await createImageBitmap(new Blob([b as BlobPart], { type: 'image/jpeg' })); this.put(this.k(m, batch[j]), bmp); } catch (e) { cf.log('warn', `frame ${batch[j]} of ${m.name}: ${e}`); } })); if (l.some(Boolean)) this.onReady(); }).catch((e) => cf.log('warn', String(e))).finally(() => { batch.forEach((i) => this.flying.delete(this.k(m, i))); this.active--; this.pump(); });
    }
  }
  private put(k: string, b: ImageBitmap) { const old = this.cache.get(k); if (old) { this.bytes -= old.width * old.height * 4; old.close(); this.cache.delete(k); } this.cache.set(k, b); this.bytes += b.width * b.height * 4; while (this.bytes > this.budget && this.cache.size > 8) { const [o, x] = this.cache.entries().next().value!; this.bytes -= x.width * x.height * 4; x.close(); this.cache.delete(o); } }
  private async still(m: Media) { if (this.stills.has(m.id)) return; this.stills.set(m.id, 'loading'); try { this.stills.set(m.id, await createImageBitmap(new Blob([(await cf.still(m)) as BlobPart]), { premultiplyAlpha: 'premultiply' })); this.onReady(); } catch (e) { this.stills.set(m.id, 'bad'); cf.log('warn', `${m.name}: ${e}`); } }
  get(m: Media, i: number): { src: Src; exact: boolean } | null {
    if (m.kind === 'image') { const b = this.stills.get(m.id); if (typeof b !== 'object') { void this.still(m); return null; } return { src: { key: `img:${m.id}`, w: b.width, h: b.height, bitmap: b, still: true }, exact: true }; }
    const k = this.k(m, i), b = this.cache.get(k); if (b) { this.cache.delete(k); this.cache.set(k, b); return { src: { key: k, w: b.width, h: b.height, bitmap: b }, exact: true }; }
    for (let d = 1; d < 40; d++) for (const j of [i - d, i + d]) { const x = this.cache.get(this.k(m, j)); if (x) return { src: { key: this.k(m, j), w: x.width, h: x.height, bitmap: x }, exact: false }; } return null;
  }
  forget(id: string) { for (const [k, b] of this.cache) if (k.startsWith(`${id}:`)) { this.bytes -= b.width * b.height * 4; b.close(); this.cache.delete(k); } this.stills.delete(id); }
}

/** Set by the app once both exist, because the rendered preview draws with this player's settings. */
let done: { has(p: Project, f: number): boolean; picture(p: Project, f: number): ImageBitmap | null; struggled(p: Project, f: number): void; kept(p: Project, f: number): void; forget(id: string): void } | null = null;
export const useRendered = (r: typeof done) => { done = r; };

class Player {
  prov = new ProxyProvider(); eng: Engine | null = null; private ctx: AudioContext | null = null; private gain!: GainNode; meterL!: AnalyserNode; meterR!: AnalyserNode; worker = new AudioWorker(); private rev = 0; private nodes = new Map<number, AudioBufferSourceNode>(); private blocks = new Map<number, AudioBuffer>(); private asked = new Set<number>(); private t0 = 0; private from = 0; private raf = 0; private replies = new Map<string, (v: any) => void>(); private loaded = new Set<string>(); private needDraw = true; private lastDraw = -1; private times: number[] = []; private drops = 0; private auto = 1080; private dropAt = 0; private began = 0; private fontKey = ''; listeners = new Set<() => void>(); private sentRev: Project | null = null; private warned = false;
  constructor() {
    this.prov.onReady = () => { this.needDraw = true; this.tick(); };
    this.worker.onmessage = (e: MessageEvent) => { const m = e.data; if (m.type === 'block') { if (m.rev !== this.rev) return; const c = this.audio(), b = c.createBuffer(2, BLOCK, SR); b.copyToChannel(m.l, 0); b.copyToChannel(m.r, 1); this.blocks.set(m.index, b); this.lv.set(m.index, m.levels); if (this.lv.size > 400) this.lv.delete(this.lv.keys().next().value!); this.asked.delete(m.index); this.schedule(); } else if (m.type === 'peaks') set((s) => ({ peaks: { ...s.peaks, [m.id]: m.peaks } })); else if (m.type === 'reply') { this.replies.get(m.key)?.(m.value); this.replies.delete(m.key); } else if (m.type === 'error') { cf.log('error', m.message); if (m.key) { this.replies.get(m.key)?.(null); this.replies.delete(m.key); } if (!this.warned) { this.warned = true; toast('A sound effect could not be processed. The details are in the log.', 'error'); } } };
    useStore.subscribe((s, o) => { if (s.project !== o.project) this.changed(s.project, o.project); if (s.playhead !== o.playhead || s.compare !== o.compare || s.compareX !== o.compareX || s.quality !== o.quality || s.preview !== o.preview) { this.needDraw = true; if (s.playhead !== o.playhead) this.prefetch(s.project, s.playhead, s.playing); this.tick(); } if (s.settings.volume !== o.settings.volume && this.gain) this.gain.gain.value = s.settings.volume ** 2; });
  }
  attach(cv: HTMLCanvasElement) { this.eng = new Engine(cv, { preserve: true, maxTex: 40 }); void loadFonts(null).then(() => { this.needDraw = true; this.tick(); }); this.needDraw = true; this.tick(); }
  private audio() { if (!this.ctx) { this.ctx = new AudioContext({ sampleRate: SR, latencyHint: 'interactive' }); this.gain = this.ctx.createGain(); this.gain.gain.value = get().settings.volume ** 2; const sp = this.ctx.createChannelSplitter(2); this.meterL = this.ctx.createAnalyser(); this.meterR = this.ctx.createAnalyser(); this.meterL.fftSize = this.meterR.fftSize = 1024; this.gain.connect(this.ctx.destination); this.gain.connect(sp); sp.connect(this.meterL, 0); sp.connect(this.meterR, 1); } return this.ctx; }
  ask<T>(type: string, data: object): Promise<T> { const key = `${type}${Math.random()}`; return new Promise((r) => { this.replies.set(key, r); this.worker.postMessage({ type, key, ...data }); }); }
  /** Decode sound for media once. */
  async loadAudio(m: Media) { if (!m.hasAudio || this.loaded.has(m.id) || m.missing) return; this.loaded.add(m.id); try { const buf = await cf.pcm(m); this.worker.postMessage({ type: 'pcm', id: m.id, buf }, [buf]); this.rev++; this.blocks.clear(); this.asked.clear(); } catch (e) { this.loaded.delete(m.id); toast(`The sound in ${m.name} could not be read.`, 'error'); cf.log('warn', String(e)); } }
  resetMedia(id: string) { done?.forget(id); this.loaded.delete(id); this.prov.forget(id); this.eng?.forget(`${id}:`); this.eng?.forget(`img:${id}`); }
  private slim(p: Project) { return { ...p, luts: {}, meshes: {} }; }
  private warmUp = 0;
  private changed(p: Project, o: Project) {
    clearTimeout(this.warmUp); this.warmUp = window.setTimeout(() => this.eng?.warm(get().project), 250);
    this.needDraw = true; const key = p.tracks.flatMap((t) => t.clips.map((c) => (c.text ? c.text.style.font + c.text.style.weight + c.text.style.italic : c.model ? `${c.model.font}${c.model.mesh}` : ''))).join(); if (key !== this.fontKey) { this.fontKey = key; void loadFonts(p).then(() => { this.needDraw = true; this.tick(); }); }
    const sound = (x: Project) => x.tracks.map((t) => (t.kind === 'text' ? 0 : [t.muted, t.solo, t.duck, t.gain, t.pan, t.fx, t.trans, t.clips.map((c) => [c.id, c.kind, c.mediaId, c.start, c.dur, c.srcIn, c.srcLen, c.speed, c.audio, c.sfx, c.off])])), same = p.settings === o.settings && JSON.stringify(sound(p)) === JSON.stringify(sound(o));
    if (!same || !this.sentRev) { this.rev++; this.blocks.clear(); this.asked.clear(); this.worker.postMessage({ type: 'project', project: this.slim(p) }); this.sentRev = p; if (get().playing) this.restart(); else this.warm(); } this.prefetch(p, get().playhead, false); this.tick();
  }
  private warmT = 0; private warm() { clearTimeout(this.warmT); this.warmT = window.setTimeout(() => { const b = Math.floor((get().playhead / fpsOf(get().project.settings.fps)) * SR / BLOCK); this.request(b); this.request(b + 1); }, 350); }
  private request(i: number) { if (i < 0 || this.blocks.has(i) || this.asked.has(i)) return; this.asked.add(i); this.worker.postMessage({ type: 'block', index: i, rev: this.rev }); }
  size(): [number, number] { const { w, h } = get().project.settings, q = get().quality; const short = Math.min(w, h, q === 'auto' ? (get().playing ? Math.min(this.auto, get().settings.top) : 1080) : q), k = short / Math.min(w, h); return [Math.round((w * k) / 2) * 2, Math.round((h * k) / 2) * 2]; }
  /** Frames skipped between draws on a slow machine; loading ahead uses the same stride. */
  private stride = 1;
  prefetch(p: Project, f: number, playing: boolean) { const end = projectEnd(p), list = [...Engine.needs(p, f)]; const n = playing ? 14 : 5, step = playing ? this.stride : 1; for (let i = 1; i <= n; i++) if (f + i * step < end && !(playing && done?.has(p, f + i * step))) list.push(...Engine.needs(p, f + i * step)); if (!playing && f > 0) list.push(...Engine.needs(p, f - 1)); this.prov.want(list); }

  async play() {
    const s = get(), end = projectEnd(s.project); if (!end || s.playing) return; const c = this.audio(); await c.resume(); const range = s.project.inOut; let at = s.playhead; if (at >= end - 1 || (range && s.loop && (at < range[0] || at >= range[1]))) at = range && s.loop ? range[0] : 0;
    /* keep the size that played smoothly, and try one step up after a good while */ if (this.auto < 1080 && performance.now() - this.dropAt > 45000) { this.auto = this.auto < 540 ? 540 : this.auto < 720 ? 720 : 1080; this.dropAt = performance.now(); } set({ playing: true, playhead: at }); this.from = at; this.began = performance.now(); this.times = []; this.drops = 0; this.worker.postMessage({ type: 'project', project: this.slim(s.project) }); this.sentRev = s.project; const fps = fpsOf(s.project.settings.fps), b = Math.floor((at / fps) * SR / BLOCK); this.prefetch(s.project, at, true); for (let i = 0; i < 3; i++) this.request(b + i);
    const t = performance.now(); while ((!this.blocks.has(b) || !this.prov.has(Engine.needs(s.project, at)[0] ?? { media: { kind: 'image', id: '' } as Media, index: 0 }) && Engine.needs(s.project, at).length) && performance.now() - t < 700) await new Promise((r) => setTimeout(r, 15)); if (!get().playing) return; this.t0 = c.currentTime + 0.06; this.schedule(); this.loop();
  }
  private restart() { for (const n of this.nodes.values()) { try { n.stop(); } catch { /* not started yet */ } } this.nodes.clear(); const c = this.audio(); this.from = this.now(); this.t0 = c.currentTime + 0.12; this.schedule(); }
  private now() { const c = this.audio(); return this.from + Math.max(0, c.currentTime - this.t0) * fpsOf(get().project.settings.fps); }
  private schedule() {
    if (!get().playing || !this.t0) return; const c = this.audio(), fps = fpsOf(get().project.settings.fps), pos = (this.now() / fps) * SR, b = Math.floor(pos / BLOCK), start = this.from / fps;
    for (let i = b; i < b + 4; i++) { const buf = this.blocks.get(i); if (!buf) { this.request(i); continue; } if (this.nodes.has(i)) continue; const n = c.createBufferSource(); n.buffer = buf; n.connect(this.gain); const when = this.t0 + (i * BLOCK) / SR - start, late = c.currentTime - when; if (late > BLOCK / SR) continue; n.start(Math.max(when, c.currentTime), Math.max(0, late)); n.onended = () => { this.nodes.delete(i); this.blocks.delete(i - 6); }; this.nodes.set(i, n); }
  }
  private loop = () => {
    cancelAnimationFrame(this.raf); if (!get().playing) return; const s = get(), end = projectEnd(s.project), r = s.project.inOut, stop = r && s.loop ? r[1] : end, f = Math.floor(this.now());
    if (f >= stop) { if (s.loop) { this.pause(false); set({ playhead: r ? r[0] : 0 }); void this.play(); } else { this.pause(); set({ playhead: Math.max(0, end - 1) }); } return; }
    if (f !== s.playhead) { const skip = f - s.playhead - 1; if (skip > 0) this.drops += skip; this.stride = Math.max(1, Math.min(12, Math.round(this.stride * 0.7 + (skip + 1) * 0.3))); set({ playhead: f }); } this.schedule(); this.raf = requestAnimationFrame(this.loop);
  };
  pause(round = true) { if (!get().playing) return; set({ playing: false }); cancelAnimationFrame(this.raf); for (const n of this.nodes.values()) { try { n.stop(); } catch { /* not started yet */ } } this.nodes.clear(); this.t0 = 0; if (round) this.needDraw = true; this.tick(); }
  toggle() { if (get().playing) this.pause(); else void this.play(); }
  seek(f: number) { const p = get().project, was = get().playing; if (was) this.pause(); set({ playhead: Math.max(0, Math.min(Math.max(0, projectEnd(p)), Math.round(f))) }); if (was) void this.play(); }
  /** Keep the last picture while the next one is still loading, so a cut never flashes black. */
  private held = 0; private hold(p: Project, f: number) {
    const s = get(), late = this.lastDraw >= 0 && Engine.needs(p, f).some((n) => !n.media.missing && !s.proxy[n.media.id]?.error && (n.media.kind === 'image' || s.proxy[n.media.id]?.p >= 1) && !this.prov.get(n.media, n.index)); if (!late) { this.held = 0; return false; }
    const t = performance.now(); if (!this.held) this.held = t; if (t - this.held > 3000) return false; if (!s.playing) { this.prefetch(p, f, false); window.setTimeout(() => { this.needDraw = true; this.tick(); }, 60); } return true;
  }
  private queued = false; tick() { if (this.queued) return; this.queued = true; requestAnimationFrame(() => { this.queued = false; this.draw(); }); }
  private draw() {
    const e = this.eng, s = get(); if (!e || !this.needDraw || e.lost) return; this.needDraw = false; const ready = s.playing && !s.compare ? done?.picture(s.project, s.playhead) : null; if (ready) { const [w, h] = this.size(); e.resize(w, h); e.show(ready); this.count(s.playhead, 0); this.held = 0; this.lastDraw = s.playhead; this.listeners.forEach((l) => l()); return; } if (this.hold(s.project, Math.min(s.playhead, Math.max(0, projectEnd(s.project) - 1)))) return; const [w, h] = this.size(); e.resize(w, h); const t = performance.now(), f = Math.min(s.playhead, Math.max(0, projectEnd(s.project) - 1));
    try { const a = e.render(s.project, f, this.prov); e.present(a); const wait = [...e.missed]; const inexact = e.inexact; if (s.compare) { const b = e.render(s.project, f, this.prov, { bypassFx: true }); e.present(b, 0, s.compareX); } if (!s.playing && (wait.length || inexact)) this.prefetch(s.project, f, false); if (wait.length || inexact) setTimeout(() => { if (!get().playing) { this.prefetch(get().project, get().playhead, false); } }, 250); } catch (x: any) { cf.log('error', `preview: ${x.stack}`); toast(`Preview problem: ${x.message}`, 'error'); }
    if (s.playing) { e.gl.flush(); this.count(f, performance.now() - t); }
    this.lastDraw = f; this.listeners.forEach((l) => l());
  }
  /** Playback speed over the last frames; steps the preview size down, or marks the stretch as heavy, when it falls behind. */
  private count(f: number, ms: number) {
    const s = get(); this.times.push(performance.now()); while (this.times.length > 45) this.times.shift(); if (this.times.length <= 20 || this.times.length % 15 || performance.now() - this.began < 1500) return; const fps = ((this.times.length - 1) * 1000) / (this.times[this.times.length - 1] - this.times[0]), want = fpsOf(s.project.settings.fps); set({ perf: { fps: Math.min(fps, want), ms, drop: this.drops } }); if (!ms) return; if (fps >= want * 0.94) done?.kept(s.project, f); if (fps >= want * 0.85) return; done?.struggled(s.project, f);
    if (s.quality === 'auto' && this.auto > 360) { const now = Math.min(this.auto, s.settings.top); this.auto = now > 720 ? 720 : now > 540 ? 540 : 360; this.times = []; this.dropAt = performance.now(); if (!s.lookDown) set({ lookDown: true }); }
  }
  /** Draw the current frame repeatedly at each size and wait for the graphics card, to learn what this computer can play. */
  async measure(): Promise<{ h: number; fps: number }[] | null> {
    const e = this.eng, s = get(); if (!e || !projectEnd(s.project) || s.playing) return null; const { w: pw, h: ph } = s.project.settings, px = new Uint8Array(4), f = Math.min(s.playhead, projectEnd(s.project) - 1), out: { h: number; fps: number }[] = [];
    for (const q of [360, 540, 720, 1080]) { const k = q / Math.min(pw, ph), done = () => e.gl.readPixels(0, 0, 1, 1, e.gl.RGBA, e.gl.UNSIGNED_BYTE, px); e.resize(Math.round((pw * k) / 2) * 2, Math.round((ph * k) / 2) * 2); for (let i = 0; i < 3; i++) { e.present(e.render(s.project, f, this.prov)); } done(); const t = performance.now(); let n = 0; while (n < 30 && performance.now() - t < 700) { e.present(e.render(s.project, f, this.prov)); done(); n++; } out.push({ h: q, fps: (n * 1000) / (performance.now() - t) }); await new Promise((r) => setTimeout(r, 20)); if (out[out.length - 1].fps < 8) break; }
    for (const q of [540, 720, 1080]) if (!out.some((x) => x.h === q)) out.push({ h: q, fps: 0 }); this.needDraw = true; this.tick(); return out;
  }
  /** Paused frames always use full quality again. */
  sharpen() { this.needDraw = true; this.tick(); }
  private lv = new Map<number, Record<string, Float32Array>>();
  /** Level of one track right now, for the mixer. */
  trackLevel(id: string): number { const s = get(); if (!s.playing) return 0; const t = s.playhead / fpsOf(s.project.settings.fps), b = Math.floor((t * SR) / BLOCK), l = this.lv.get(b)?.[id]; return l ? l[Math.min(49, Math.floor((t * SR - b * BLOCK) / 960))] : 0; }
  levels(): [number, number] { if (!this.ctx || !get().playing) return [0, 0]; const d = new Float32Array(1024), f = (a: AnalyserNode) => { a.getFloatTimeDomainData(d); let m = 0; for (const x of d) if (Math.abs(x) > m) m = Math.abs(x); return m; }; return [f(this.meterL), f(this.meterR)]; }
}
export const player = new Player();

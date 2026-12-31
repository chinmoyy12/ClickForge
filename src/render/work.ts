/** Long picture jobs that must not hold up the editor: following points, measuring camera movement and cutting out people. Runs in its own hidden window. */
import { ipcRenderer } from 'electron';
import fs from 'node:fs'; import path from 'node:path';
import type { ChildProcess } from 'node:child_process';
import type { Media } from '../core/types';
import { autoPoints, fitMotion, goodPoint, Tracker, type Gray, type Motion, type TrackPoint } from '../core/track';
import { MediaError, start } from '../main/ff'; import { even, fitShort, seekTo, videoFilter } from '../main/ffargs';

export type Work =
  | { type: 'points'; media: Media; from: number; count: number; /** source frame the points were placed on */ at: number; pts: { x: number; y: number }[] }
  | { type: 'motion'; media: Media; from: number; count: number; at: number; /** area of the picture to follow; the whole picture when missing */ area?: { x: number; y: number; w: number; h: number } }
  | { type: 'person'; media: Media; from: number; count: number; out: string; assets: string };
export type PointsResult = { from: number; pts: TrackPoint[][] };
let stop = false;

/** Raw frames in order from ffmpeg. */
class Frames {
  private c: ChildProcess; private buf: Buffer[] = []; private have = 0; private eof = false; private wake: (() => void) | null = null; private err = '';
  constructor(m: Media, from: number, count: number, w: number, h: number, private fmt: 'gray' | 'rgba') { this.size = w * h * (fmt === 'gray' ? 1 : 4); this.c = start('ffmpeg', ['-v', 'error', ...seekTo(m, from), '-i', m.path, '-map', '0:v:0', '-an', '-sn', '-vf', `${videoFilter(m as any, w, h, 'bt601')},format=${fmt}`, '-frames:v', String(count), '-f', 'rawvideo', 'pipe:1']); this.c.stdout!.on('data', (d: Buffer) => { this.buf.push(d); this.have += d.length; if (this.have > this.size * 6) this.c.stdout!.pause(); this.wake?.(); }); this.c.stderr!.on('data', (d) => (this.err = (this.err + d).slice(-2000))); const end = () => { this.eof = true; this.wake?.(); }; this.c.on('close', end); this.c.on('error', end); void this.fmt; }
  size: number; private last: Uint8Array | null = null;
  async next(): Promise<Uint8Array> { while (this.have < this.size && !this.eof) { this.c.stdout!.resume(); await new Promise<void>((r) => (this.wake = r)); this.wake = null; } if (stop) throw new MediaError('Stopped.'); if (this.have < this.size) { if (this.last) return this.last; throw new MediaError(this.err.trim().split('\n').pop() || 'The video could not be read.'); } const o = new Uint8Array(this.size); let n = 0; while (n < this.size) { const b = this.buf[0], k = Math.min(b.length, this.size - n); o.set(k === b.length ? b : b.subarray(0, k), n); n += k; if (k === b.length) this.buf.shift(); else this.buf[0] = b.subarray(k); } this.have -= this.size; return (this.last = o); }
  close() { if (this.c.exitCode === null) this.c.kill('SIGKILL'); }
}
const breathe = () => new Promise((r) => setTimeout(r));
async function grays(m: Media, from: number, count: number, report: (p: number) => void): Promise<Gray[]> { const [w, h] = fitShort(m.w, m.h, count > 1500 ? 270 : 360), f = new Frames(m, from, count, w, h, 'gray'), o: Gray[] = []; try { for (let i = 0; i < count; i++) { o.push({ w, h, d: await f.next() }); if (i % 20 === 0) { report((i / count) * 0.4); await breathe(); } } } finally { f.close(); } return o; }

async function points(j: Extract<Work, { type: 'points' }>, report: (p: number) => void): Promise<PointsResult> {
  const g = await grays(j.media, j.from, j.count, report), s = Math.max(0, Math.min(j.count - 1, j.at - j.from)), out: TrackPoint[][] = []; let n = 0;
  for (const q of j.pts) { const p = goodPoint(g[s], q.x, q.y, 0.012), l: TrackPoint[] = new Array(j.count), first = new Tracker(g[s], p.x, p.y); if (!first.usable()) throw new MediaError('There is nothing to follow at that spot: it is too plain. Pick a corner, an eye or a printed mark.'); l[s] = { x: p.x, y: p.y, ok: 1 }; const run = async (t: Tracker, dir: 1 | -1) => { for (let i = s + dir; i >= 0 && i < j.count; i += dir) { l[i] = t.step(g[i]); if (++n % 12 === 0) { report(0.4 + (0.6 * n) / (j.count * j.pts.length)); await breathe(); if (stop) throw new MediaError('Stopped.'); } } }; await run(first, 1); await run(new Tracker(g[s], p.x, p.y), -1);
    // what was clicked is what should be followed, even though a nearby corner did the work
    out.push(l.map((v) => ({ x: v.x + q.x - p.x, y: v.y + q.y - p.y, ok: v.ok }))); }
  return { from: j.from, pts: out };
}
/** Compose two movements about the picture's middle: first a, then b. */
export function then(a: Motion, b: Motion, A: number): Motion { const r = (b.rot * Math.PI) / 180, c = Math.cos(r) * b.scale, s = Math.sin(r) * b.scale; return { dx: (c * a.dx * A - s * a.dy) / A + b.dx, dy: s * a.dx * A + c * a.dy + b.dy, scale: a.scale * b.scale, rot: a.rot + b.rot }; }
async function motion(j: Extract<Work, { type: 'motion' }>, report: (p: number) => void): Promise<Motion[]> {
  const g = await grays(j.media, j.from, j.count, report), s = Math.max(0, Math.min(j.count - 1, j.at - j.from)), A = g[0].w / g[0].h, out: Motion[] = new Array(j.count), zero: Motion = { dx: 0, dy: 0, scale: 1, rot: 0 }; let n = 0; out[s] = zero;
  const seeds = (f: Gray, m: Motion) => { if (!j.area) return autoPoints(f, 30); const a = j.area, cx = a.x + a.w / 2, cy = a.y + a.h / 2, r = (m.rot * Math.PI) / 180, k = m.scale, px = (cx - 0.5) * A, py = cy - 0.5, X = (Math.cos(r) * px * k - Math.sin(r) * py * k) / A + 0.5 + m.dx, Y = Math.sin(r) * px * k + Math.cos(r) * py * k + 0.5 + m.dy, w = a.w * k, h = a.h * k, o: { x: number; y: number }[] = []; const x0 = Math.max(0.01, X - w / 2), y0 = Math.max(0.01, Y - h / 2), x1 = Math.min(0.99, X + w / 2), y1 = Math.min(0.99, Y + h / 2); if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return []; for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) o.push(goodPoint(f, x0 + ((u + 0.5) / 4) * (x1 - x0), y0 + ((v + 0.5) / 4) * (y1 - y0), Math.max(0.01, Math.min(x1 - x0, y1 - y0) / 9))); return o; };
  const run = async (dir: 1 | -1) => {
    let base = zero, start0 = seeds(g[s], zero), t = start0.map((q) => new Tracker(g[s], q.x, q.y, j.area ? 0.035 : 0.045)).filter((q) => q.usable()), a0 = t.map((q) => q.at), since = 0; if (t.length < (j.area ? 1 : 4)) throw new MediaError(j.area ? 'The area is too plain to follow. Cover something with more detail.' : 'This clip has too little detail to measure camera movement.');
    for (let i = s + dir; i >= 0 && i < j.count; i += dir) {
      t.forEach((q) => q.step(g[i])); const ok = t.map((_, k) => k).filter((k) => !t[k].lost); let m = ok.length ? fitMotion(ok.map((k) => a0[k]), ok.map((k) => t[k].at), A) : zero; if (j.area && ok.length < 3) m = { ...m, scale: 1, rot: 0 }; out[i] = ok.length ? then(base, m, A) : out[i - dir]; since++;
      // take fresh points when many have gone, or when the view has moved on
      if (ok.length < Math.max(j.area ? 4 : 8, t.length * 0.5) || since > 90) { const fresh = seeds(g[i], out[i]).map((q) => new Tracker(g[i], q.x, q.y, j.area ? 0.035 : 0.045)).filter((q) => q.usable()); if (fresh.length >= Math.max(2, ok.length * 0.6)) { base = out[i]; t = fresh; a0 = t.map((q) => q.at); since = 0; } }
      if (++n % 6 === 0) { report(0.4 + (0.6 * n) / j.count); await breathe(); if (stop) throw new MediaError('Stopped.'); }
    }
  }; await run(1); await run(-1); return out;
}

/** Edge-aware smoothing (guided filter): the coarse mask snaps to hair, hands and clothing edges in the picture. */
export function guided(I: Float32Array, p: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const n = w * h, tmp = new Float32Array(n), box = (a: Float32Array) => { const o = new Float32Array(n); for (let y = 0; y < h; y++) { let s = 0; const q = y * w; for (let x = -r; x < w; x++) { if (x + r < w) s += a[q + x + r]; if (x - r - 1 >= 0) s -= a[q + x - r - 1]; if (x >= 0) tmp[q + x] = s / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1); } } const col = new Float32Array(w); for (let y = -r; y < h; y++) { if (y + r < h) for (let x = 0, q = (y + r) * w; x < w; x++, q++) col[x] += tmp[q]; if (y - r - 1 >= 0) for (let x = 0, q = (y - r - 1) * w; x < w; x++, q++) col[x] -= tmp[q]; if (y >= 0) { const k = 1 / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1); for (let x = 0, q = y * w; x < w; x++, q++) o[q] = col[x] * k; } } return o; };
  const Ip = new Float32Array(n), II = new Float32Array(n); for (let i = 0; i < n; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; } const mI = box(I), mp = box(p), mIp = box(Ip), mII = box(II), a = new Float32Array(n), b = new Float32Array(n); for (let i = 0; i < n; i++) { a[i] = (mIp[i] - mI[i] * mp[i]) / (mII[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i]; } const ma = box(a), mb = box(b), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = ma[i] * I[i] + mb[i]; return o;
}
/** MediaPipe Selfie Segmentation (Apache-2.0), loaded from files on this computer. */
async function segmenter(dir: string) {
  const url: Record<string, string> = {}; for (const f of fs.readdirSync(dir)) url[f] = URL.createObjectURL(new Blob([fs.readFileSync(path.join(dir, f))], { type: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' }));
  // its loader picks a Node code path when it sees Node, so hide that while it starts
  const w = window as any, keep = { process: w.process, require: w.require, module: w.module, exports: w.exports }; for (const k of Object.keys(keep)) w[k] = undefined;
  try { await new Promise<void>((ok, no) => { const s = document.createElement('script'); s.src = url['selfie_segmentation.js']; s.onload = () => ok(); s.onerror = () => no(new Error('The person finder could not start.')); document.head.append(s); }); const S = new w.SelfieSegmentation({ locateFile: (f: string) => url[f] ?? f }); let got: any = null; S.setOptions({ modelSelection: 0, selfieMode: false }); S.onResults((r: any) => { got = r.segmentationMask; }); await S.initialize(); const cv = document.createElement('canvas'); cv.width = cv.height = 64; await S.send({ image: cv }); return async (c: HTMLCanvasElement): Promise<CanvasImageSource> => { await S.send({ image: c }); return got; }; } finally { Object.assign(w, keep); }
}
async function person(j: Extract<Work, { type: 'person' }>, report: (p: number) => void): Promise<{ file: string; found: number }> {
  const seg = await segmenter(j.assets), m = j.media, s = Math.min(1, 432 / Math.min(m.w, m.h)), w = even(m.w * s), h = even(m.h * s), src = new Frames(m, j.from, j.count, w, h, 'rgba'), tmp = `${j.out}.part.mp4`, enc = start('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${w}x${h}`, '-r', `${m.fps.n}/${m.fps.d}`, '-i', 'pipe:0', '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p', '-color_range', 'tv', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-g', '30', tmp]);
  let err = ''; enc.stderr!.on('data', (d) => (err += d)); enc.stdin!.on('error', () => undefined); const closed = new Promise<number>((r) => enc.on('close', (c) => r(c ?? -1)));
  const cv = document.createElement('canvas'), mk = document.createElement('canvas'); cv.width = mk.width = w; cv.height = mk.height = h; const g = cv.getContext('2d')!, k = mk.getContext('2d', { willReadFrequently: true })!, n = w * h, I = new Float32Array(n), P = new Float32Array(n), prev = new Float32Array(n), before = new Float32Array(n); let sum = 0;
  try {
    for (let i = 0; i < j.count; i++) {
      const px = await src.next(); g.putImageData(new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer, px.byteOffset, px.byteLength), w, h), 0, 0); const mask = await seg(cv); k.globalCompositeOperation = 'copy'; k.drawImage(mask, 0, 0, w, h); const q = k.getImageData(0, 0, w, h).data; let moved = 0;
      for (let a = 0, b = 0; a < n; a++, b += 4) { I[a] = (px[b] * 0.3 + px[b + 1] * 0.59 + px[b + 2] * 0.11) / 255; P[a] = q[b] / 255; if ((a & 15) === 0) moved += Math.abs(I[a] - before[a]); before[a] = I[a]; }
      // steady the mask between frames, but let go at a cut
      const hold = i && moved / (n / 16) < 0.08 ? 0.45 : 0; if (hold) for (let a = 0; a < n; a++) { const d = Math.abs(P[a] - prev[a]); P[a] += (prev[a] - P[a]) * hold * (1 - Math.min(1, d * 1.4)); } prev.set(P);
      const o = guided(I, P, w, h, Math.max(4, Math.round(w / 48)), 0.0012), u8 = Buffer.allocUnsafe(n); let c = 0; for (let a = 0; a < n; a++) { let v = (o[a] - 0.12) / 0.76; v = v < 0 ? 0 : v > 1 ? 1 : v; v = v * v * (3 - 2 * v); u8[a] = v * 255; if (v > 0.5) c++; } sum += c / n;
      if (!enc.stdin!.write(u8)) await new Promise<void>((r) => { enc.stdin!.once('drain', r); enc.once('close', () => r()); }); if (i % 8 === 0) report(i / j.count); if (stop) throw new MediaError('Stopped.');
    }
    enc.stdin!.end(); if ((await closed) !== 0) throw new MediaError(`The cut-out could not be written. ${err.trim().split('\n').pop() ?? ''}`); fs.renameSync(tmp, j.out); return { file: j.out, found: sum / j.count };
  } finally { src.close(); if (enc.exitCode === null) { enc.stdin!.destroy(); enc.kill('SIGKILL'); await closed; } fs.rmSync(tmp, { force: true }); }
}
export const runWork = (j: Work, report: (p: number) => void) => (j.type === 'points' ? points(j, report) : j.type === 'motion' ? motion(j, report) : person(j, report));
if (typeof document !== 'undefined' && document.title === 'ClickForge worker') {
  ipcRenderer.on('stop', () => { stop = true; }); ipcRenderer.on('work', (_e, j: Work) => { let at = 0; runWork(j, (p) => { const n = Date.now(); if (n - at > 150) { at = n; ipcRenderer.send('work:progress', p); } }).then((r) => ipcRenderer.send('work:done', { ok: true, value: r })).catch((e) => ipcRenderer.send('work:done', { ok: false, error: e.message, stack: e instanceof MediaError ? '' : e.stack })); }); ipcRenderer.send('work:ready');
}

/** Media cache: seekable JPEG proxies, decoded audio and still conversions, keyed by file identity. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Media } from '../core/types';
import { TICKS } from '../core/types';
import { MediaError, probe, run, start, type Probed } from './ff';
import { fitShort, videoFilter } from './ffargs';

type Proxy = { file: string; fd: number | null; off: number[]; w: number; h: number; done: boolean; failed?: string; promise: Promise<void> };
export class MediaCache {
  private proxies = new Map<string, Proxy>(); private audio = new Map<string, Promise<string>>(); private queue: (() => Promise<void>)[] = []; private busy = 0;
  constructor(public dir: string, private emit: (e: { id: string; done: number; total: number; ready: boolean; error?: string }) => void) { fs.mkdirSync(dir, { recursive: true }); }
  /** Files a project points to live here, so clearing the cache never breaks a project. */
  private keep() { const d = path.join(path.dirname(this.dir), 'derived'); fs.mkdirSync(d, { recursive: true }); return d; }
  key(m: Media) { const s = fs.statSync(m.path); return crypto.createHash('sha1').update(`${m.path}|${s.size}|${Math.round(s.mtimeMs)}`).digest('hex').slice(0, 20); }
  private slot(fn: () => Promise<void>) { return new Promise<void>((ok, no) => { this.queue.push(() => fn().then(ok, no)); this.pump(); }); }
  private pump() { while (this.busy < 2 && this.queue.length) { this.busy++; this.queue.shift()!().finally(() => { this.busy--; this.pump(); }); } }

  /** Start (or reuse) the proxy for a video. Frames can be read while it is still being written. */
  proxy(m: Probed, short: number): Proxy {
    const id = `${m.id}@${short}`; let p = this.proxies.get(id); if (p && !p.failed) return p;
    const base = path.join(this.dir, `${this.key(m)}_${short}`), file = `${base}.mjp`, idx = `${base}.json`, [w, h] = fitShort(m.w, m.h, short);
    p = { file, fd: null, off: [0], w, h, done: false, promise: Promise.resolve() }; this.proxies.set(id, p); const q = p;
    if (fs.existsSync(idx) && fs.existsSync(file)) { try { const j = JSON.parse(fs.readFileSync(idx, 'utf8')); if (j.off.length === m.frames + 1 && fs.statSync(file).size === j.off[m.frames]) { q.off = j.off; q.done = true; q.fd = fs.openSync(file, 'r'); this.emit({ id: m.id, done: m.frames, total: m.frames, ready: true }); return q; } } catch { /* rebuilt below */ fs.rmSync(idx, { force: true }); } }
    q.promise = this.slot(() => new Promise<void>((ok, no) => {
      const out = fs.openSync(file, 'w'); q.fd = fs.openSync(file, 'r');
      const c = start('ffmpeg', ['-v', 'error', '-i', m.path, '-map', '0:v:0', '-an', '-sn', '-vf', `${videoFilter(m, w, h, 'bt601')},format=yuvj420p`, '-frames:v', String(m.frames), '-c:v', 'mjpeg', '-q:v', '4', '-f', 'image2pipe', 'pipe:1']);
      let tail: Buffer = Buffer.alloc(0), pos = 0, err = '', last = 0, prev: Buffer | null = null; c.stderr!.on('data', (d) => (err = (err + d).slice(-4000)));
      const push = (b: Buffer) => { fs.writeSync(out, b, 0, b.length, pos); pos += b.length; q.off.push(pos); prev = b; };
      c.stdout!.on('data', (d: Buffer) => { tail = tail.length ? Buffer.concat([tail, d]) : d; for (;;) { let e = -1, from = 0; for (;;) { const i = tail.indexOf(0xd9, from); if (i < 1) break; if (tail[i - 1] === 0xff && (i + 2 >= tail.length ? false : tail[i + 1] === 0xff && tail[i + 2] === 0xd8)) { e = i; break; } from = i + 1; } if (e < 0) break; push(Buffer.from(tail.subarray(0, e + 1))); tail = tail.subarray(e + 1); } const now = Date.now(); if (now - last > 250) { last = now; this.emit({ id: m.id, done: q.off.length - 1, total: m.frames, ready: false }); } });
      c.on('error', (e) => no(e));
      c.on('close', () => {
        if (tail.length > 4 && tail[tail.length - 1] === 0xd9 && q.off.length <= m.frames) push(tail);
        if (q.off.length === 1) { fs.closeSync(out); q.failed = err.trim().split('\n').pop() || 'no frames could be decoded'; this.emit({ id: m.id, done: 0, total: m.frames, ready: false, error: `${m.name} could not be decoded: ${q.failed}` }); return no(new MediaError(q.failed)); }
        while (q.off.length <= m.frames && prev) push(prev); // short stream: hold the last frame
        fs.closeSync(out); q.done = true; fs.writeFileSync(idx, JSON.stringify({ w, h, off: q.off })); this.emit({ id: m.id, done: m.frames, total: m.frames, ready: true }); ok();
      });
    }));
    q.promise.catch(() => undefined); return q;
  }
  /** JPEG bytes for frames that exist already; missing ones come back null. */
  frames(m: Probed, short: number, list: number[]): (Uint8Array | null)[] {
    const p = this.proxy(m, short); return list.map((i) => { if (p.fd === null || i + 1 >= p.off.length || i < 0) return null; const n = p.off[i + 1] - p.off[i], b = Buffer.allocUnsafe(n); return fs.readSync(p.fd, b, 0, n, p.off[i]) === n ? new Uint8Array(b.buffer, b.byteOffset, n) : null; });
  }
  /** Path of raw 48 kHz stereo 16-bit audio. */
  pcm(m: Media): Promise<string> {
    const k = m.id; let p = this.audio.get(k); if (p) return p;
    const file = path.join(this.dir, `${this.key(m)}.s16`);
    p = fs.existsSync(file) ? Promise.resolve(file) : (async () => { const tmp = `${file}.part`; await run('ffmpeg', ['-v', 'error', '-y', '-i', m.path, '-map', '0:a:0', '-vn', '-af', 'aresample=48000:async=1:first_pts=0', '-ac', '2', '-ar', '48000', '-f', 's16le', tmp]); fs.renameSync(tmp, file); return file; })();
    this.audio.set(k, p); p.catch(() => this.audio.delete(k)); return p;
  }
  /** Stills the browser cannot open (or very large ones) become PNG/JPEG. */
  async still(m: Media): Promise<string> {
    if (/\.(jpe?g|png|webp)$/i.test(m.path) && Math.max(m.w, m.h) <= 4096) return m.path;
    const f = path.join(this.dir, `${this.key(m)}.${m.alpha ? 'png' : 'jpg'}`); if (!fs.existsSync(f)) await run('ffmpeg', ['-v', 'error', '-y', '-i', m.path, '-frames:v', '1', '-vf', "scale='min(4096,iw)':'min(4096,ih)':force_original_aspect_ratio=decrease", '-q:v', '2', f]); return f;
  }
  /** Motion-interpolated copy of a source range at a higher frame rate, for slow motion. */
  async flow(m: Media, srcIn: number, srcLen: number, factor: number, id: string, onPct: (p: number) => void): Promise<Media> {
    const s = srcIn / TICKS, d = srcLen / TICKS, fps = Math.min(240, (m.fps.n / m.fps.d) * factor), f = path.join(this.keep(), `${this.key(m)}_flow_${srcIn}_${srcLen}_${Math.round(fps)}.mp4`);
    if (!fs.existsSync(f)) { const t = f.replace('.mp4', '.part.mp4'); await run('ffmpeg', ['-y', '-ss', s.toFixed(5), '-t', d.toFixed(5), '-i', m.path, '-an', '-vf', `minterpolate=fps=${fps}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`, '-c:v', 'libx264', '-crf', '14', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', t], (e) => { const x = /time=(\d+):(\d+):([\d.]+)/.exec(e); if (x) onPct(Math.min(1, (+x[1] * 3600 + +x[2] * 60 + +x[3]) / d)); }); fs.renameSync(t, f); }
    return { ...(await probe(f, id)), name: `${m.name} (smooth)`, derivedFrom: m.id };
  }
  /** Times (s) where the picture changes abruptly. */
  async scenes(m: Media, thresh = 0.3): Promise<number[]> { const { err } = await run('ffmpeg', ['-i', m.path, '-an', '-vf', `scale=320:-2,select='gt(scene,${thresh})',showinfo`, '-f', 'null', '-']); return [...err.matchAll(/pts_time:([\d.]+)/g)].map((x) => +x[1]); }
  size() { let n = 0; for (const f of fs.readdirSync(this.dir)) n += fs.statSync(path.join(this.dir, f)).size; return n; }
  close() { for (const p of this.proxies.values()) if (p.fd !== null) { try { fs.closeSync(p.fd); } catch { /* already closed */ } } this.proxies.clear(); this.audio.clear(); }
  wipe() { this.close(); for (const f of fs.readdirSync(this.dir)) fs.rmSync(path.join(this.dir, f), { force: true, recursive: true }); }
}

/** Export: runs in its own window so the editor stays responsive. Same Engine and Mixer as preview; only the frame source differs. */
import fs from 'node:fs'; import path from 'node:path'; import type { ChildProcess } from 'node:child_process';
import { projectEnd } from '../core/project';
import { fpsOf } from '../core/speed';
import type { Media, Project } from '../core/types';
import { SR, type Stereo } from '../audio/dsp'; import { hasSound, Mixer, wav } from '../audio/mix';
import { Engine, loadFonts, type FrameProvider, type Need, type Src } from '../gl/engine';
import { MediaError, run, start } from '../main/ff'; import { even, seekTo, videoFilter } from '../main/ffargs';

export type ExportSettings = { out: string; w: number; h: number; fps: { n: number; d: number }; format: 'mp4' | 'mov' | 'webm' | 'png' | 'wav'; codec: 'h264' | 'h265' | 'prores' | 'vp9'; rate: 'quality' | 'bitrate'; crf: number; mbps: number; audioKbps: number; hw: string; range: [number, number] | null };
export type Job = { id: string; project: Project; settings: ExportSettings; stills: Record<string, string>; pcm: Record<string, string>; tmp: string };
export type Progress = { id: string; stage: 'sound' | 'video' | 'finish' | 'done'; frame: number; total: number; fps: number; eta: number };
export type Result = { ok: true; file: string; width: number; height: number; seconds: number; frames: number; bytes: number; hasAudio: boolean; ms: number };
export class Cancelled extends Error {}

/** Sequential decoder with random access: reads on for forward play, restarts in chunks for jumps and reverse. */
class Decoder {
  private c: ChildProcess | null = null; private buf: Buffer[] = []; private have = 0; private next = 0; private eof = false; private wake: (() => void) | null = null; private err = ''; cache = new Map<number, Uint8Array>(); private last: Uint8Array | null = null; private prevReq = -1; private size: number;
  constructor(private m: Media & { cs?: string }, public w: number, public h: number, private maxCache: number) { this.size = w * h + 2 * ((w + 1) >> 1) * ((h + 1) >> 1); }
  private open(at: number) { this.kill(); this.next = at; this.eof = false; this.buf = []; this.have = 0; const c = start('ffmpeg', ['-v', 'error', ...seekTo(this.m, at), '-i', this.m.path, '-map', '0:v:0', '-an', '-sn', '-vf', `${videoFilter(this.m, this.w, this.h, 'bt709')},format=yuv420p`, '-f', 'rawvideo', 'pipe:1']); this.c = c; c.stdout!.on('data', (d: Buffer) => { if (this.c !== c) return; this.buf.push(d); this.have += d.length; if (this.have > this.size * 3) c.stdout!.pause(); this.wake?.(); }); c.stderr!.on('data', (d) => (this.err = (this.err + d).slice(-2000))); c.on('close', () => { if (this.c === c) { this.eof = true; this.wake?.(); } }); c.on('error', () => { if (this.c === c) { this.eof = true; this.wake?.(); } }); }
  kill() { const c = this.c; this.c = null; if (c && c.exitCode === null) c.kill('SIGKILL'); }
  private async read(): Promise<Uint8Array | null> { while (this.have < this.size && !this.eof) { this.c?.stdout!.resume(); await new Promise<void>((r) => (this.wake = r)); this.wake = null; } if (this.have < this.size) return null; const o = new Uint8Array(this.size); let n = 0; while (n < this.size) { const b = this.buf[0], k = Math.min(b.length, this.size - n); o.set(k === b.length ? b : b.subarray(0, k), n); n += k; if (k === b.length) this.buf.shift(); else this.buf[0] = b.subarray(k); } this.have -= this.size; if (this.have < this.size * 2) this.c?.stdout!.resume(); return o; }
  /** How far a request is from where this decoder is reading; Infinity when it would have to restart. */
  reach(i: number) { return this.cache.has(i) ? -1 : this.c && i >= this.next && i <= this.next + 75 ? i - this.next : Infinity; }
  used = 0;
  async need(i: number, keep: Set<number>) {
    if (this.cache.has(i)) { this.prevReq = i; return; }
    const back = i < this.prevReq; this.prevReq = i;
    if (!this.c || i < this.next || i > this.next + 75) this.open(back ? Math.max(0, i - Math.min(30, this.maxCache - 6)) : Math.max(0, i));
    while (this.next <= i) { const f = await this.read(); const k = this.next++; if (!f) { if (!this.last) throw new MediaError(`${this.m.name} could not be decoded. ${this.err.trim().split('\n').pop() ?? ''}`); this.cache.set(k, this.last); if (k >= i) break; continue; } this.last = f; this.cache.set(k, f); }
    if (this.cache.size > this.maxCache) for (const k of [...this.cache.keys()].filter((x) => !keep.has(x)).sort((a, b) => Math.abs(b - i) - Math.abs(a - i)).slice(0, this.cache.size - this.maxCache)) this.cache.delete(k);
  }
}
export class FileProvider implements FrameProvider {
  dec = new Map<string, Decoder[]>(); private tick = 0; stills = new Map<string, ImageBitmap>();
  constructor(private W: number, private H: number, private stillPath: Record<string, string>, private big = 1) {}
  /** Pick the decoder already reading near this frame. Two clips cut from one file each get their own, so a transition between them does not thrash. */
  private decoder(m: Media, i: number) {
    let l = this.dec.get(m.id); if (!l) this.dec.set(m.id, (l = []));
    const best = l.reduce<Decoder | null>((a, d) => (!a || d.reach(i) < a.reach(i) ? d : a), null); if (best && best.reach(i) < Infinity) return best;
    const idle = l.find((d) => this.tick - d.used > 40); if (idle) return idle; if (l.length >= 4) return l.reduce((a, d) => (d.used < a.used ? d : a));
    const lim = Math.max(this.W, this.H) * this.big, s = Math.min(1, Math.max(lim / Math.max(m.w, m.h), Math.max(this.W / m.w, this.H / m.h) * this.big)), w = even(m.w * s), h = even(m.h * s), d = new Decoder(m, w, h, Math.max(12, Math.min(64, Math.floor(420e6 / (w * h * 1.5))))); l.push(d); return d;
  }
  async load(list: Need[]) { this.tick++; const keep = new Set(list.map((n) => n.index)); for (const n of [...list].sort((a, b) => a.index - b.index)) { if (n.media.kind === 'image') { if (!this.stills.has(n.media.id)) this.stills.set(n.media.id, await createImageBitmap(new Blob([fs.readFileSync(this.stillPath[n.media.id] ?? n.media.path)]), { premultiplyAlpha: 'premultiply' })); } else { const d = this.decoder(n.media, n.index); d.used = this.tick; await d.need(n.index, keep); } } }
  get(m: Media, i: number): { src: Src; exact: boolean } | null { if (m.kind === 'image') { const b = this.stills.get(m.id); return b ? { src: { key: `img:${m.id}`, w: b.width, h: b.height, bitmap: b, still: true }, exact: true } : null; } const d = this.dec.get(m.id)?.find((x) => x.cache.has(i)), f = d?.cache.get(i); return d && f ? { src: { key: `v:${m.id}:${i}`, w: d.w, h: d.h, yuv: f }, exact: true } : null; }
  close() { for (const l of this.dec.values()) for (const d of l) d.kill(); for (const b of this.stills.values()) b.close(); }
}
export function readPcm(file: string): Stereo { const b = fs.readFileSync(file), s = new Int16Array(b.buffer, b.byteOffset, b.length >> 1), n = s.length >> 1, l = new Float32Array(n), r = new Float32Array(n); for (let i = 0; i < n; i++) { l[i] = s[i * 2] / 32768; r[i] = s[i * 2 + 1] / 32768; } return [l, r]; }
export function soundStore(pcm: Record<string, string>) { const c = new Map<string, Stereo>(); return { get(id: string) { let b = c.get(id); if (!b && pcm[id]) { b = readPcm(pcm[id]); c.set(id, b); } return b; } }; }

function encodeArgs(s: ExportSettings, sound: string | null, out: string): string[] {
  const a = ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${s.w}x${s.h}`, '-r', `${s.fps.n}/${s.fps.d}`, '-i', 'pipe:0']; if (sound) a.push('-i', sound, '-map', '0:v', '-map', '1:a');
  if (s.format === 'png') return [...a.slice(0, a.indexOf('pipe:0') + 1), '-c:v', 'png', '-pix_fmt', 'rgb24', path.join(out, 'frame_%06d.png')];
  const br = s.rate === 'bitrate' ? ['-b:v', `${s.mbps}M`, '-maxrate', `${s.mbps * 1.5}M`, '-bufsize', `${s.mbps * 2}M`] : null, tag = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv'], vf = (p: string) => ['-vf', `scale=out_color_matrix=bt709:out_range=tv:flags=bicubic,format=${p}`];
  const hw = s.hw && s.hw !== 'none' ? s.hw : '';
  if (s.codec === 'prores') a.push(...vf('yuv422p10le'), '-c:v', 'prores_ks', '-profile:v', '3', '-vendor', 'apl0');
  else if (s.codec === 'vp9') a.push(...vf('yuv420p'), '-c:v', 'libvpx-vp9', '-row-mt', '1', '-cpu-used', '4', ...(br ?? ['-crf', String(Math.min(63, s.crf + 12)), '-b:v', '0']));
  else if (hw) { const c = `${s.codec === 'h265' ? 'hevc' : 'h264'}_${hw}`; a.push(...vf(hw === 'qsv' ? 'nv12' : 'yuv420p'), '-c:v', c, ...(br ?? (hw === 'nvenc' ? ['-rc', 'vbr', '-cq', String(s.crf), '-b:v', '0', '-preset', 'p5'] : hw === 'qsv' ? ['-global_quality', String(s.crf)] : ['-rc', 'cqp', '-qp_i', String(s.crf), '-qp_p', String(s.crf + 2)]))); if (s.codec === 'h265') a.push('-tag:v', 'hvc1'); }
  else if (s.codec === 'h265') a.push(...vf('yuv420p'), '-c:v', 'libx265', '-preset', 'medium', '-x265-params', 'log-level=error', '-tag:v', 'hvc1', ...(br ?? ['-crf', String(s.crf + 2)]));
  else a.push(...vf('yuv420p'), '-c:v', 'libx264', '-preset', 'medium', '-profile:v', 'high', '-bf', '2', '-g', String(Math.round((2 * s.fps.n) / s.fps.d)), ...(br ?? ['-crf', String(s.crf)]));
  a.push(...tag); if (sound) a.push(...(s.format === 'webm' ? ['-c:a', 'libopus'] : s.codec === 'prores' ? ['-c:a', 'pcm_s16le'] : ['-c:a', 'aac']), ...(s.codec === 'prores' ? [] : ['-b:a', `${s.audioKbps}k`]), '-ar', '48000');
  if (s.format !== 'webm') a.push('-movflags', '+faststart'); return [...a, out];
}

/** Render a project to a file. Writes to a temporary name, checks the result, then moves it into place. */
export async function exportProject(job: Job, onProgress: (p: Progress) => void, cancelled: () => boolean): Promise<Result> {
  const t0 = performance.now(), s = { ...job.settings, w: even(job.settings.w), h: even(job.settings.h) };
  const { project: p } = job, pf = fpsOf(p.settings.fps), of = fpsOf(s.fps), [f0, f1] = s.range ?? [0, projectEnd(p)], secs = (f1 - f0) / pf, total = Math.max(1, Math.round(secs * of));
  if (f1 <= f0) throw new MediaError('The timeline is empty. Add a clip before exporting.');
  for (const t of p.tracks) for (const c of t.clips) { const m = c.mediaId ? p.media[c.mediaId] : null; if (m && !c.off && !t.hidden && !m.builtin && !fs.existsSync(m.path)) throw new MediaError(`${m.name} is missing. Relink it, then export again.`); }
  const dir = path.dirname(s.out); if (!fs.existsSync(dir)) throw new MediaError(`The folder ${dir} does not exist.`);
  const est = s.format === 'wav' ? secs * 192000 : s.codec === 'prores' ? secs * s.w * s.h * of * 0.45 : ((s.rate === 'bitrate' ? s.mbps * 1e6 : s.w * s.h * of * 0.22) / 8) * secs; const st = fs.statfsSync(dir), free = st.bavail * st.bsize;
  if (free < est * 1.3 + 50e6) throw new MediaError(`Not enough disk space: this export needs about ${Math.ceil((est * 1.3 + 50e6) / 1e6)} MB and ${Math.floor(free / 1e6)} MB is free.`);
  const tmp = s.format === 'png' ? `${s.out}.part` : path.join(dir, `.${path.basename(s.out, path.extname(s.out))}.${job.id}.part${path.extname(s.out)}`); const wavFile = path.join(job.tmp, `${job.id}.wav`);
  const sounding = p.tracks.some((t) => !t.muted && t.clips.some((c) => hasSound(p, c)));
  let enc: ChildProcess | null = null, prov: FileProvider | null = null, eng: Engine | null = null, failed = true;
  try {
    onProgress({ id: job.id, stage: 'sound', frame: 0, total, fps: 0, eta: 0 });
    let sound: string | null = null;
    if (sounding && s.format !== 'png') {
      const mix = new Mixer(soundStore(job.pcm)), a = Math.round((f0 / pf) * SR), n = Math.round(secs * SR), out: Stereo = [new Float32Array(n), new Float32Array(n)];
      for (let i = 0; i < n; i += SR * 4) { const k = mix.range(p, a + i, Math.min(SR * 4, n - i)); out[0].set(k[0], i); out[1].set(k[1], i); if (cancelled()) throw new Cancelled(); await new Promise((r) => setTimeout(r)); }
      fs.writeFileSync(wavFile, wav(out)); sound = wavFile;
    }
    if (s.format === 'wav') { if (!sound) throw new MediaError('There is no sound on the timeline to export.'); fs.copyFileSync(sound, s.out); failed = false; onProgress({ id: job.id, stage: 'done', frame: total, total, fps: 0, eta: 0 }); return { ok: true, file: s.out, width: 0, height: 0, seconds: secs, frames: 0, bytes: fs.statSync(s.out).size, hasAudio: true, ms: performance.now() - t0 }; }
    if (s.format === 'png') fs.mkdirSync(tmp, { recursive: true });
    await loadFonts(p);
    const big = Math.min(2.5, Math.max(1, ...p.tracks.flatMap((t) => t.clips.map((c) => (typeof c.tf.sx === 'number' ? c.tf.sx : Math.max(...c.tf.sx.k.map((k) => k.v)))))));
    eng = new Engine(document.createElement('canvas'), { maxTex: 14 }); eng.resize(s.w, s.h); prov = new FileProvider(s.w, s.h, job.stills, big);
    enc = start('ffmpeg', encodeArgs(s, sound, tmp)); let eerr = '', dead: number | null = null; enc.stderr!.on('data', (d) => (eerr = (eerr + d).slice(-4000))); const closed = new Promise<number>((r) => enc!.on('close', (c) => { dead = c ?? -1; r(dead); })); enc.stdin!.on('error', () => undefined);
    let tick = performance.now(), base = tick, bf = 0, rate = 0;
    for (let i = 0; i < total; i++) {
      if (cancelled()) throw new Cancelled(); if (dead !== null) throw new MediaError(`The encoder stopped early. ${eerr.trim().split('\n').pop() ?? ''}`);
      const f = Math.min(f1 - 1, f0 + Math.floor((i / of) * pf + 1e-6)); await prov.load(Engine.needs(p, f));
      const tex = eng.render(p, f, prov); if (eng.missed.length) { await prov.load(eng.missed); eng.render(p, f, prov); if (eng.missed.length) throw new MediaError(`Frame ${f} could not be read from ${eng.missed[0].media.name}.`); }
      if (eng.lost) throw new MediaError('The graphics driver restarted during export. Try again, or choose a smaller size.');
      const px = eng.read(tex); if (!enc.stdin!.write(Buffer.from(px.buffer, px.byteOffset, px.byteLength))) await new Promise<void>((r) => { const d = () => { enc!.stdin!.off('drain', d); enc!.off('close', d); r(); }; enc!.stdin!.once('drain', d); enc!.once('close', d); });
      const now = performance.now(); if (now - tick > 200 || i === total - 1) { if (now - base > 1500) { rate = ((i - bf) * 1000) / (now - base); base = now; bf = i; } else if (!rate) rate = ((i + 1) * 1000) / Math.max(1, now - base); onProgress({ id: job.id, stage: 'video', frame: i + 1, total, fps: rate, eta: (total - i) / Math.max(0.01, rate) }); tick = now; await new Promise((r) => setTimeout(r)); }
    }
    enc.stdin!.end(); onProgress({ id: job.id, stage: 'finish', frame: total, total, fps: rate, eta: 0 }); const code = await closed; if (code !== 0) throw new MediaError(`The encoder reported a problem: ${eerr.trim().split('\n').pop() || `code ${code}`}`);
    const r = s.format === 'png' ? checkFolder(tmp, total, s) : await verify(tmp, s, secs, total, !!sound);
    if (fs.existsSync(s.out)) fs.rmSync(s.out, { recursive: true, force: true }); fs.renameSync(tmp, s.out); failed = false; onProgress({ id: job.id, stage: 'done', frame: total, total, fps: rate, eta: 0 }); return { ...r, file: s.out, ms: performance.now() - t0 };
  } finally {
    prov?.close(); if (enc && enc.exitCode === null) { enc.stdin!.destroy(); enc.kill('SIGKILL'); } eng?.dispose();
    if (failed) await new Promise((r) => setTimeout(r, 150)); fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(wavFile, { force: true });
  }
}
function checkFolder(d: string, total: number, s: ExportSettings): Result { const l = fs.readdirSync(d); if (l.length !== total) throw new MediaError(`Expected ${total} pictures but ${l.length} were written.`); return { ok: true, file: d, width: s.w, height: s.h, seconds: total / fpsOf(s.fps), frames: total, bytes: l.reduce((n, f) => n + fs.statSync(path.join(d, f)).size, 0), hasAudio: false, ms: 0 }; }
/** Read the finished file back and decode it before calling it a success. */
export async function verify(file: string, s: ExportSettings, secs: number, total: number, sound: boolean): Promise<Result> {
  const j = JSON.parse((await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-count_packets', '-show_streams', '-show_format', file])).out), v = j.streams.find((x: any) => x.codec_type === 'video'), a = j.streams.find((x: any) => x.codec_type === 'audio');
  const bad = (m: string) => new MediaError(`The exported file failed its check: ${m}.`); if (!v) throw bad('it has no video'); if (v.width !== s.w || v.height !== s.h) throw bad(`it is ${v.width}×${v.height}`); const n = Number(v.nb_read_packets); if (Math.abs(n - total) > 1) throw bad(`it has ${n} frames instead of ${total}`); const d = Number(j.format.duration); if (Math.abs(d - secs) > Math.max(0.12, 2 / fpsOf(s.fps))) throw bad(`it lasts ${d.toFixed(2)} s instead of ${secs.toFixed(2)} s`); if (sound && !a) throw bad('the sound is missing');
  const { err } = await run('ffmpeg', ['-v', 'error', '-i', file, '-f', 'null', '-']); if (err.trim()) throw bad(`it does not decode cleanly (${err.trim().split('\n')[0].slice(0, 120)})`);
  return { ok: true, file, width: v.width, height: v.height, seconds: d, frames: n, bytes: fs.statSync(file).size, hasAudio: !!a, ms: 0 };
}

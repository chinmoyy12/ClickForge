import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Media, Rational } from '../core/types';
import { TICKS } from '../core/types';

const exe = process.platform === 'win32' ? '.exe' : '';
/** Bundled binaries first, then the development packages, then whatever is on PATH. */
export function bin(name: 'ffmpeg' | 'ffprobe'): string {
  const env = process.env[`CLICKFORGE_${name.toUpperCase()}`]; if (env) return env;
  const res = (process as any).resourcesPath as string | undefined;
  for (const p of [res && path.join(res, 'bin', name + exe), path.join(__dirname, '..', 'vendor', `${process.platform}`, name + exe)]) if (p && fs.existsSync(p)) return p;
  return name;
}
export class MediaError extends Error {}
export const live = new Set<ChildProcess>();
export function start(name: 'ffmpeg' | 'ffprobe', args: string[]): ChildProcess { const c = spawn(bin(name), args, { windowsHide: true }); live.add(c); c.on('close', () => live.delete(c)); return c; }
export function run(name: 'ffmpeg' | 'ffprobe', args: string[], onErr?: (s: string) => void): Promise<{ out: string; err: string }> {
  return new Promise((ok, no) => { const c = start(name, args); let out = '', err = ''; c.stdout!.on('data', (d) => (out += d)); c.stderr!.on('data', (d) => { err = (err + d).slice(-20000); onErr?.(String(d)); }); c.on('error', (e) => no(new MediaError(`${name} could not start: ${e.message}`))); c.on('close', (code) => (code === 0 ? ok({ out, err }) : no(new MediaError(err.trim().split('\n').slice(-3).join(' ') || `${name} stopped with code ${code}`)))); });
}
const rat = (s?: string): Rational | null => { const [n, d] = (s ?? '').split('/').map(Number); return n > 0 && d > 0 ? { n, d } : null; };
const STD: Rational[] = [{ n: 24000, d: 1001 }, { n: 24, d: 1 }, { n: 25, d: 1 }, { n: 30000, d: 1001 }, { n: 30, d: 1 }, { n: 48, d: 1 }, { n: 50, d: 1 }, { n: 60000, d: 1001 }, { n: 60, d: 1 }, { n: 100, d: 1 }, { n: 120000, d: 1001 }, { n: 120, d: 1 }, { n: 240, d: 1 }];
export type Probed = Media & { cs?: string };
const IMG = /\.(jpe?g|png|webp|bmp|tiff?|gif)$/i;
export async function probe(file: string, id: string): Promise<Probed> {
  if (!fs.existsSync(file)) throw new MediaError(`${path.basename(file)} was not found.`);
  const size = fs.statSync(file).size; if (!size) throw new MediaError(`${path.basename(file)} is empty.`);
  let j: any;
  try { j = JSON.parse((await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file])).out); } catch { throw new MediaError(`${path.basename(file)} could not be read. The file may be damaged or in a format ClickForge does not support.`); }
  const v = j.streams.find((s: any) => s.codec_type === 'video' && !s.disposition?.attached_pic), a = j.streams.find((s: any) => s.codec_type === 'audio');
  if (!v && !a) throw new MediaError(`${path.basename(file)} has no video, picture or sound in it.`);
  const m: Probed = { id, kind: 'audio', name: path.basename(file), path: file, size, dur: 0, w: 0, h: 0, fps: { n: 30, d: 1 }, frames: 0, hasAudio: !!a, channels: a?.channels ?? 0, sampleRate: Number(a?.sample_rate ?? 0), vcodec: v?.codec_name ?? '', acodec: a?.codec_name ?? '', vfr: false, hdr: false, alpha: false };
  let sec = Number(v?.duration ?? a?.duration ?? j.format?.duration ?? 0); if (!Number.isFinite(sec) || sec <= 0) sec = Number(j.format?.duration ?? 0);
  if (v) {
    m.w = v.width; m.h = v.height;
    const rot = Math.abs(Number(v.side_data_list?.find((s: any) => s.rotation !== undefined)?.rotation ?? v.tags?.rotate ?? 0)); if (rot % 180 === 90) [m.w, m.h] = [m.h, m.w];
    const [sn, sd] = String(v.sample_aspect_ratio ?? '1:1').split(':').map(Number); if (sn > 0 && sd > 0 && sn !== sd) m.w = Math.round((m.w * sn) / sd);
    if (IMG.test(file) || (!a && /^(png|mjpeg|webp|bmp|tiff)$/.test(v.codec_name) && !(sec > 0.2))) { m.kind = 'image'; m.frames = 1; m.dur = TICKS * 4; m.alpha = /a|pal8/.test(v.pix_fmt ?? '') && !/gray|yuvj/.test(v.pix_fmt); return m; }
    m.kind = 'video';
    const r = rat(v.r_frame_rate), avg = rat(v.avg_frame_rate) ?? r ?? { n: 30, d: 1 }, f = avg.n / avg.d; m.vfr = !!r && Math.abs(r.n / r.d - f) / f > 0.01;
    m.fps = STD.reduce((b, s) => (Math.abs(s.n / s.d - f) < Math.abs(b.n / b.d - f) ? s : b)); if (Math.abs(m.fps.n / m.fps.d - f) / f > 0.02) m.fps = { n: Math.max(1, Math.round(f * 1000)), d: 1000 };
    m.hdr = v.color_transfer === 'arib-std-b67' || v.color_transfer === 'smpte2084'; m.cs = v.color_space; m.alpha = /yuva|rgba|bgra|argb|gbrap/.test(v.pix_fmt ?? '');
    if (!(sec > 0)) throw new MediaError(`${m.name} has no readable length. It may be cut short.`);
    m.frames = Math.max(1, Math.round((sec * m.fps.n) / m.fps.d)); m.dur = Math.round(((m.frames * m.fps.d) / m.fps.n) * TICKS);
    // a header can survive when the pictures did not, so decode one before accepting the file
    try { const { out } = await run('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:v:0', '-frames:v', '1', '-vf', 'scale=16:16,format=gray', '-f', 'rawvideo', 'pipe:1']); if (!out.length) throw new Error('empty'); } catch { throw new MediaError(`${m.name} opens, but its pictures cannot be decoded. The file is damaged or was not fully copied.`); }
  } else { if (!(sec > 0)) throw new MediaError(`${m.name} has no readable length.`); m.dur = Math.round(sec * TICKS); }
  return m;
}

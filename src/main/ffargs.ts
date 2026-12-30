/** ffmpeg argument building shared by the proxy maker and the export decoder, so both see identical frames. */
import type { Media } from '../core/types';
export const TONEMAP = 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p';
/** Constant-rate frames at the media's own rate, scaled, full-range. `matrix` is what the receiver decodes with. */
export function videoFilter(m: Pick<Media, 'fps' | 'hdr' | 'h' | 'w'> & { cs?: string }, w: number, h: number, matrix: 'bt709' | 'bt601'): string {
  const inM = m.hdr ? 'bt709' : m.cs === 'smpte170m' || m.cs === 'bt470bg' ? 'bt601' : m.cs === 'bt709' || Math.max(m.w, m.h) >= 1280 ? 'bt709' : m.cs && m.cs !== 'unknown' ? 'auto' : 'bt601';
  return [`fps=${m.fps.n}/${m.fps.d}:start_time=0:round=near`, m.hdr ? TONEMAP : '', `scale=${w}:${h}:flags=bicubic:in_color_matrix=${inM}:out_color_matrix=${matrix}:out_range=full`].filter(Boolean).join(',');
}
/** Seek a quarter-frame before frame n, so the first frame out is exactly n. */
export const seekTo = (m: Pick<Media, 'fps'>, n: number) => (n > 0 ? ['-ss', (((n - 0.25) * m.fps.d) / m.fps.n).toFixed(6)] : []);
export const even = (x: number) => Math.max(2, Math.round(x / 2) * 2);
/** Fit inside a short-edge limit, even dimensions, never upscaled. */
export function fitShort(w: number, h: number, short: number): [number, number] { const s = Math.min(1, short / Math.min(w, h)); return [even(w * s), even(h * s)]; }

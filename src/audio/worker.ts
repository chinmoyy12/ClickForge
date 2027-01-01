import { silent, SR, toDb, type Stereo } from './dsp'; import { loudness, spectrogram, spectrum, toLoudness, truePeak } from './studio'; import { Mixer, peaks } from './mix'; import { bandLevels, detectBeats, silences } from './analyze';
import type { Project } from '../core/types';
const pcm = new Map<string, Stereo>(); const mix = new Mixer({ get: (id) => pcm.get(id) }, 900); let p: Project | null = null;
/** Lowest and highest sample in each of `w` columns. */
function wave(b: Stereo, w: number): Float32Array { const o = new Float32Array(w * 2), n = b[0].length; for (let x = 0; x < w; x++) { let a = 0, z = 0; const s = Math.floor((x * n) / w), e = Math.max(s + 1, Math.floor(((x + 1) * n) / w)), st = Math.max(1, Math.floor((e - s) / 160)); for (let i = s; i < e; i += st) { const v = (b[0][i] + b[1][i]) / 2; if (v < a) a = v; if (v > z) z = v; } o[x * 2] = a; o[x * 2 + 1] = z; } return o; }
self.onmessage = (e: MessageEvent) => {
  const m = e.data;
  try {
    if (m.type === 'pcm') { const s = new Int16Array(m.buf), n = s.length >> 1, b = silent(n); for (let i = 0; i < n; i++) { b[0][i] = s[i * 2] / 32768; b[1][i] = s[i * 2 + 1] / 32768; } pcm.set(m.id, b); mix.clear(); const k = peaks(b); (self as any).postMessage({ type: 'peaks', id: m.id, peaks: k }, [k.buffer]); }
    else if (m.type === 'drop') pcm.delete(m.id);
    else if (m.type === 'project') p = m.project;
    else if (m.type === 'block') { const b = p ? mix.block(p, m.index) : silent(48000); (self as any).postMessage({ type: 'block', index: m.index, rev: m.rev, l: b[0], r: b[1], levels: mix.levels }, [b[0].buffer, b[1].buffer]); }
    else if (m.type === 'beats') { const b = pcm.get(m.id); self.postMessage({ type: 'reply', key: m.key, value: b ? detectBeats(b) : null }); }
    else if (m.type === 'bands') { const b = pcm.get(m.id); self.postMessage({ type: 'reply', key: m.key, value: b ? bandLevels(b, m.rate ?? 60) : null }); }
    else if (m.type === 'loud') { const b = p ? mix.range(p, 0, Math.max(SR, m.len)) : null; self.postMessage({ type: 'reply', key: m.key, value: b ? loudness(b) : null }); }
    else if (m.type === 'clip' || m.type === 'spectrum' || m.type === 'gram') { const c = p?.tracks.flatMap((t) => t.clips).find((x) => x.id === m.id), b = p && c ? mix.solo(p, m.raw ? { ...c, audio: { ...c.audio, fx: [] } } : c) : null; self.postMessage({ type: 'reply', key: m.key, value: !b ? null : m.type === 'spectrum' ? spectrum(b) : m.type === 'gram' ? spectrogram(b, m.w, m.h) : wave(b, m.w) }); }
    else if (m.type === 'match') { const c = p?.tracks.flatMap((t) => t.clips).find((x) => x.id === m.id), b = p && c ? mix.solo(p, m.fx ? { ...c, audio: { ...c.audio, fx: m.fx } } : c) : null; self.postMessage({ type: 'reply', key: m.key, value: b ? (m.peak !== undefined ? { gain: +(m.peak - toDb(truePeak(b))).toFixed(1), held: false } : toLoudness(b, m.target)) : null }); }
    else if (m.type === 'silences') { const b = pcm.get(m.id); self.postMessage({ type: 'reply', key: m.key, value: b ? silences(b, m.db ?? -40, m.min ?? 0.45) : [] }); }
  } catch (err: any) { self.postMessage({ type: 'error', message: err?.stack ?? String(err), key: m.key, index: m.index, rev: m.rev }); }
};

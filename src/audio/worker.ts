import { silent, type Stereo } from './dsp'; import { Mixer, peaks } from './mix'; import { bandLevels, detectBeats, silences } from './analyze';
import type { Project } from '../core/types';
const pcm = new Map<string, Stereo>(); const mix = new Mixer({ get: (id) => pcm.get(id) }, 900); let p: Project | null = null;
self.onmessage = (e: MessageEvent) => {
  const m = e.data;
  try {
    if (m.type === 'pcm') { const s = new Int16Array(m.buf), n = s.length >> 1, b = silent(n); for (let i = 0; i < n; i++) { b[0][i] = s[i * 2] / 32768; b[1][i] = s[i * 2 + 1] / 32768; } pcm.set(m.id, b); mix.clear(); const k = peaks(b); (self as any).postMessage({ type: 'peaks', id: m.id, peaks: k }, [k.buffer]); }
    else if (m.type === 'drop') pcm.delete(m.id);
    else if (m.type === 'project') p = m.project;
    else if (m.type === 'block') { const b = p ? mix.block(p, m.index) : silent(48000); (self as any).postMessage({ type: 'block', index: m.index, rev: m.rev, l: b[0], r: b[1] }, [b[0].buffer, b[1].buffer]); }
    else if (m.type === 'beats') { const b = pcm.get(m.id); self.postMessage({ type: 'reply', key: m.key, value: b ? detectBeats(b) : null }); }
    else if (m.type === 'bands') { const b = pcm.get(m.id); self.postMessage({ type: 'reply', key: m.key, value: b ? bandLevels(b, m.rate ?? 60) : null }); }
    else if (m.type === 'silences') { const b = pcm.get(m.id); self.postMessage({ type: 'reply', key: m.key, value: b ? silences(b, m.db ?? -40, m.min ?? 0.45) : [] }); }
  } catch (err: any) { self.postMessage({ type: 'error', message: err?.stack ?? String(err), key: m.key, index: m.index, rev: m.rev }); }
};

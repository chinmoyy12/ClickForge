/** A short original music loop and a sung vowel, all synthesised. Used for audio previews, tests and the sample song. */
import { biquad, filt, limit, NODES, rng, silent, SR, type Stereo } from './dsp';
export function demoLoop(seconds: number, bpm = 120, seed = 3, full = true): Stereo {
  const n = Math.round(seconds * SR), o = silent(n), r = rng(seed), beat = (60 / bpm) * SR, bars = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]], hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
  const add = (at: number, len: number, f: (t: number, i: number) => number, pan = 0, g = 1) => { for (let i = 0; i < len && at + i < n; i++) if (at + i >= 0) { const v = f(i / SR, i) * g; o[0][at + i] += v * (1 - Math.max(0, pan)); o[1][at + i] += v * (1 + Math.min(0, pan)); } };
  const hiss = Float32Array.from({ length: SR }, () => r() * 2 - 1), hat = filt(hiss, biquad('hp', 7500)), sn = filt(hiss, biquad('bp', 1900, 0.6));
  for (let b = 0; b * beat < n; b++) {
    const at = Math.round(b * beat), bar = Math.floor(b / 4), ch = bars[bar % 4], arr = !full || bar >= 1;
    if (arr) { let ph = 0; add(at, SR * 0.32, (t) => { ph += (2 * Math.PI * (48 + 130 * Math.exp(-t * 34))) / SR; return Math.sin(ph) * Math.exp(-t * 9); }, 0, 0.85); if (b % 2 === 1) add(at, SR * 0.22, (t, i) => sn[i] * Math.exp(-t * 19) * 1.5 + Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 26) * 0.4, 0, 0.55); }
    for (let h = 0; h < 2; h++) add(at + Math.round((h * beat) / 2), SR * 0.07, (t, i) => hat[i] * Math.exp(-t * (h ? 60 : 85)), 0.25, arr ? 0.32 : 0.16);
    if (b % 4 === 0) for (const [k, m] of ch.entries()) { const f = hz(m); add(at, Math.round(beat * 4), (t) => { const e = Math.min(1, t * 14) * Math.exp(-t * 0.7); return (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(4 * Math.PI * f * t + k) + 0.22 * Math.sin(2 * Math.PI * f * 1.004 * t)) * e; }, k % 2 ? 0.45 : -0.45, 0.085); }
    const bass = hz(ch[0] - 24); if (arr) add(at + Math.round(b % 4 === 2 ? beat / 2 : 0), Math.round(beat * 0.8), (t) => Math.tanh(Math.sin(2 * Math.PI * bass * t) * 1.8) * Math.min(1, t * 200) * Math.exp(-t * 3.2), 0, 0.34);
    if (full) for (let q = 0; q < 2; q++) if ((b * 2 + q) % 3 !== 1) { const m = ch[(b * 2 + q) % 4] + 12, f = hz(m); add(at + Math.round((q * beat) / 2), SR * 0.4, (t) => Math.sin(2 * Math.PI * f * t + 1.6 * Math.exp(-t * 9) * Math.sin(2 * Math.PI * f * 2 * t)) * Math.exp(-t * 7), q ? 0.5 : -0.5, 0.11); }
  }
  return limit(NODES.reverb.run(o, { size: 0.5, decay: 1.3, damp: 0.45, pre: 0.012, mix: 0.14, width: 1 }), -3);
}
/** Speech-like phrase: glottal pulses through moving vowel formants, plus breath noise. */
export function demoVoice(seconds: number, seed = 5): Stereo {
  const n = Math.round(seconds * SR), x = new Float32Array(n), r = rng(seed), V = [[730, 1090, 2440], [270, 2290, 3010], [570, 840, 2410], [530, 1840, 2480], [300, 870, 2240]]; let ph = 0; const z = new Float32Array(9); const y = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR, syl = t * 4.2, k = Math.floor(syl), fr = syl - k, on = k % 7 === 6 ? 0 : Math.sin(Math.PI * Math.min(1, fr * 1.15)) ** 0.7 || 0, f0 = 118 + 26 * Math.sin(t * 2.3) + 12 * Math.sin(k * 2.1); ph += f0 / SR; if (ph >= 1) ph -= 1; x[i] = ((ph < 0.12 ? 1 - ph / 0.12 : 0) - 0.06 + (r() - 0.5) * 0.05) * on; const a = V[k % 5], b = V[(k + 1) % 5]; let s = 0; for (let q = 0; q < 3; q++) { const f = a[q] + (b[q] - a[q]) * Math.max(0, fr * 2 - 1), bw = 70 + q * 40, rr = Math.exp((-Math.PI * bw) / SR), c1 = 2 * rr * Math.cos((2 * Math.PI * f) / SR), v = x[i] * (1 - rr) * [9, 5, 3][q] + c1 * z[q * 3] - rr * rr * z[q * 3 + 1]; z[q * 3 + 1] = z[q * 3]; z[q * 3] = v; s += v; } y[i] = s * 0.8 + (r() - 0.5) * 0.004; }
  const m = y.reduce((a, b) => Math.max(a, Math.abs(b)), 1e-6); for (let i = 0; i < n; i++) y[i] *= 0.7 / m; return [y, y.slice()];
}
/** What an audio preset is heard on. */
export function demoFor(fam: string, secs = 2.4): Stereo { if (/Voice/.test(fam)) return demoVoice(secs); const a = demoLoop(secs, 120, 3, false); if (/Space|Fades/.test(fam)) { const v = demoVoice(secs); for (let c = 0; c < 2; c++) for (let i = 0; i < a[c].length; i++) a[c][i] = a[c][i] * 0.5 + v[c][i] * 0.6; } return a; }

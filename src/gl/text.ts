/** Text layout and animation. Text is drawn from live data on every frame, so it stays editable and stays sharp at any scale. */
import { ease, val } from '../core/anim';
import type { Clip, TextData, TextStyle } from '../core/types';

export const FONTS: { family: string; css: string; weights: number[]; group: string }[] = [
  { family: 'Archivo Black', css: 'Archivo Black', weights: [400], group: 'Bold' }, { family: 'Anton', css: 'Anton', weights: [400], group: 'Bold' }, { family: 'Bebas Neue', css: 'Bebas Neue', weights: [400], group: 'Bold' },
  { family: 'Poppins', css: 'Poppins', weights: [500, 700, 900], group: 'Clean' }, { family: 'Unbounded', css: 'Unbounded', weights: [400, 800], group: 'Bold' }, { family: 'Syne', css: 'Syne', weights: [500, 800], group: 'Clean' },
  { family: 'Playfair Display', css: 'Playfair Display', weights: [400, 700], group: 'Serif' }, { family: 'Instrument Serif', css: 'Instrument Serif', weights: [400], group: 'Serif' }, { family: 'DM Serif Display', css: 'DM Serif Display', weights: [400], group: 'Serif' },
  { family: 'Caveat', css: 'Caveat', weights: [500, 700], group: 'Hand' }, { family: 'Permanent Marker', css: 'Permanent Marker', weights: [400], group: 'Hand' },
  { family: 'Monoton', css: 'Monoton', weights: [400], group: 'Display' }, { family: 'Righteous', css: 'Righteous', weights: [400], group: 'Display' }, { family: 'Press Start 2P', css: 'Press Start 2P', weights: [400], group: 'Display' }, { family: 'VT323', css: 'VT323', weights: [400], group: 'Display' },
  { family: 'JetBrains Mono', css: 'JetBrains Mono', weights: [400, 700], group: 'Display' }, { family: 'Baloo Da 2', css: 'Baloo Da 2', weights: [500, 800], group: 'Assamese and Bengali' }, { family: 'Hind', css: 'Hind', weights: [500, 700], group: 'Hindi' },
];
export const MOTIONS = ['none', 'fade', 'rise', 'drop', 'left', 'right', 'pop', 'slam', 'zoom', 'spin', 'flipX', 'flipY', 'blur', 'type', 'scatter', 'skew', 'maskUp', 'maskDown', 'stretch', 'squash', 'swing', 'glitch', 'scramble', 'tracking', 'roll', 'wipe', 'drip', 'orbit'];
export const LOOPS = ['none', 'wave', 'pulse', 'shake', 'float', 'jitter', 'flicker', 'hue', 'beat', 'swing', 'glitch', 'bounce', 'shine', 'ticker'];
export const CAPTIONS = ['none', 'reveal', 'highlight', 'single', 'box', 'group'];
export const BOXES = ['none', 'block', 'line', 'pill', 'underline', 'bar', 'frame', 'bubble', 'marker'];

type M = { x: number; y: number; sx: number; sy: number; r: number; a: number; b: number; k: number; clip: number; ch?: string; tr: number; rgb: number };
const id = (): M => ({ x: 0, y: 0, sx: 1, sy: 1, r: 0, a: 1, b: 0, k: 0, clip: 0, tr: 0, rgb: 0 });
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const GLYPHS = 'ABCDEFGHKLMNPRSTUVXYZ0123456789#%&/+=?';

/** q = 1 when settled, 0 when fully away. raw is the un-eased version. */
function motion(name: string, q: number, raw: number, amt: number, i: number, t: number, ch: string): M {
  const m = id(), z = 1 - q, fade = Math.min(1, raw * 2.5);
  switch (name) {
    case 'fade': m.a = raw; break;
    case 'rise': m.y = z * 0.9 * amt; m.a = fade; break;
    case 'drop': m.y = -z * 1.2 * amt; m.a = fade; break;
    case 'left': m.x = -z * 2.2 * amt; m.a = fade; break;
    case 'right': m.x = z * 2.2 * amt; m.a = fade; break;
    case 'pop': m.sx = m.sy = Math.max(0.001, 1 - z * amt); m.a = fade; break;
    case 'slam': m.sx = m.sy = 1 + z * 2.6 * amt; m.a = fade; m.b = z * 0.12; break;
    case 'zoom': m.sx = m.sy = 1 - z * 0.45 * amt; m.a = raw; m.b = z * 0.1; break;
    case 'spin': m.r = -z * 180 * amt; m.sx = m.sy = Math.max(0.001, q); m.a = fade; break;
    case 'flipX': m.sy = Math.max(0.001, Math.cos((z * Math.PI) / 2)); m.y = z * 0.35; m.a = fade; break;
    case 'flipY': m.sx = Math.max(0.001, Math.abs(Math.cos(z * Math.PI * 0.5 * amt))); m.a = fade; break;
    case 'blur': m.b = z * 0.42 * amt; m.a = raw; m.sx = m.sy = 1 + z * 0.12; break;
    case 'type': m.a = raw > 0 ? 1 : 0; break;
    case 'scatter': m.x = (rnd(i) - 0.5) * 7 * z * amt; m.y = (rnd(i + 50) - 0.5) * 7 * z * amt; m.r = (rnd(i + 99) - 0.5) * 260 * z; m.a = fade; break;
    case 'skew': m.k = -z * 0.9 * amt; m.x = -z * 1.4; m.a = fade; break;
    case 'maskUp': m.y = z * 1.15; m.clip = 1; m.a = raw > 0 ? 1 : 0; break;
    case 'maskDown': m.y = -z * 1.15; m.clip = 1; m.a = raw > 0 ? 1 : 0; break;
    case 'stretch': m.sy = 1 + z * 2.4 * amt; m.sx = 1 - z * 0.5; m.a = fade; break;
    case 'squash': m.sx = 1 + z * 1.6 * amt; m.sy = Math.max(0.02, 1 - z * 0.9); m.a = fade; break;
    case 'swing': m.r = -z * 75 * amt; m.y = z * 0.5; m.a = fade; break;
    case 'glitch': { const s = Math.floor(t * 24); m.x = raw < 1 ? (rnd(s + i * 3) - 0.5) * 0.9 * amt * (1.2 - raw) : 0; m.rgb = raw < 1 ? 0.12 * amt * (1.1 - raw) : 0; m.a = raw >= 1 || rnd(s * 1.7 + i) < 0.35 + raw ? (raw > 0 ? 1 : 0) : 0; break; }
    case 'scramble': m.a = raw > 0 ? 1 : 0; if (raw < 1 && ch.trim()) m.ch = GLYPHS[Math.floor(rnd(Math.floor(t * 20) + i * 7.7) * GLYPHS.length)]; break;
    case 'tracking': m.tr = z * 0.9 * amt; m.a = raw; break;
    case 'roll': m.x = -z * 1.6; m.r = -z * 200 * amt; m.a = fade; break;
    case 'wipe': m.clip = 2 + Math.max(0, Math.min(0.999, q)); m.a = raw > 0 ? 1 : 0; break;
    case 'drip': m.y = -z * 0.7 * amt; m.sy = 1 + z * 1.2; m.a = fade; break;
    case 'orbit': { const a = z * Math.PI * 1.2; m.x = Math.sin(a) * 1.6 * z * amt; m.y = -Math.cos(a) * 1.6 * z * amt; m.r = z * 90; m.a = fade; break; }
  }
  return m;
}
function loop(name: string, t: number, i: number, n: number, amt: number, beat: number, m: M) {
  switch (name) {
    case 'wave': m.y += Math.sin(t * 5 - i * 0.55) * 0.13 * amt; break;
    case 'pulse': { const s = 1 + Math.sin(t * 6) * 0.045 * amt; m.sx *= s; m.sy *= s; break; }
    case 'shake': m.x += (rnd(Math.floor(t * 24)) - 0.5) * 0.12 * amt; m.y += (rnd(Math.floor(t * 24) + 9) - 0.5) * 0.12 * amt; m.r += (rnd(Math.floor(t * 24) + 3) - 0.5) * 4 * amt; break;
    case 'float': m.y += Math.sin(t * 1.8) * 0.09 * amt; m.r += Math.sin(t * 1.2) * 1.2 * amt; break;
    case 'jitter': m.x += (rnd(Math.floor(t * 9) + i * 3.1) - 0.5) * 0.09 * amt; m.y += (rnd(Math.floor(t * 9) + i * 5.3) - 0.5) * 0.09 * amt; m.r += (rnd(Math.floor(t * 9) + i * 7.7) - 0.5) * 9 * amt; break;
    case 'flicker': m.a *= rnd(Math.floor(t * 18) + i * 2.3) > 0.93 - 0.05 * amt || (i % 5 === 2 && Math.sin(t * 2.2) > 0.55 && rnd(Math.floor(t * 26)) > 0.5) ? 0.22 : 1; break;
    case 'beat': { const s = 1 + beat * 0.22 * amt; m.sx *= s; m.sy *= s; break; }
    case 'swing': m.r += Math.sin(t * 3 + i * 0.4) * 7 * amt; break;
    case 'glitch': { const s = Math.floor(t * 14); if (rnd(s) > 0.72) { m.x += (rnd(s + i) - 0.5) * 0.3 * amt; m.rgb = 0.09 * amt; } break; }
    case 'bounce': m.y -= Math.abs(Math.sin(t * 4.2 - i * 0.35)) * 0.2 * amt; break;
  }
  void n;
}

type Glyph = { s: string; x: number; y: number; w: number; line: number; word: number; idx: number };
type Layout = { glyphs: Glyph[]; words: { x: number; y: number; w: number; text: string; line: number }[]; lines: { x: number; y: number; w: number }[]; w: number; h: number; asc: number; lh: number; em: number };
const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
type C2D = CanvasRenderingContext2D;

export const fontCss = (s: TextStyle, em: number) => `${s.italic ? 'italic ' : ''}${s.weight} ${em.toFixed(2)}px "${s.font}", "Baloo Da 2", "Hind", sans-serif`;

export function layout(g: C2D, text: string, s: TextStyle, em: number, maxW: number, roomy = 0.24): Layout {
  g.font = fontCss(s, em); g.letterSpacing = '0px'; g.textBaseline = 'alphabetic';
  const src = s.caps ? text.toUpperCase() : text, track = s.tracking * em, lh = em * s.leading, asc = em * 0.74;
  const width = (t: string) => { const n = track ? [...seg.segment(t)].length : 0; return g.measureText(t).width + Math.max(0, n - 1) * track; };
  const space = Math.max(g.measureText(' ').width, em * roomy) + track;
  const lines: string[][] = [];
  for (const para of src.split('\n')) {
    let cur: string[] = [], w = 0;
    for (const word of para.split(/\s+/).filter(Boolean)) { const ww = width(word); if (cur.length && w + space + ww > maxW) { lines.push(cur); cur = []; w = 0; } w += (cur.length ? space : 0) + ww; cur.push(word); }
    lines.push(cur);
  }
  const out: Layout = { glyphs: [], words: [], lines: [], w: 0, h: lines.length * lh, asc, lh, em };
  const ws = lines.map((l) => l.reduce((a, b, i) => a + (i ? space : 0) + width(b), 0));
  out.w = Math.max(1, ...ws);
  let idx = 0;
  lines.forEach((l, li) => {
    let x = s.align === 'left' ? -out.w / 2 : s.align === 'right' ? out.w / 2 - ws[li] : -ws[li] / 2;
    const y = -out.h / 2 + li * lh + (lh - em) / 2 + em * 0.86;
    out.lines.push({ x, y, w: ws[li] });
    for (const word of l) {
      const ww = width(word), wi = out.words.length;
      out.words.push({ x, y, w: ww, text: word, line: li });
      let pre = '', gi = 0;
      for (const { segment } of seg.segment(word)) { const a = g.measureText(pre).width + gi * track; pre += segment; const b = g.measureText(pre).width + gi * track; out.glyphs.push({ s: segment, x: x + a, y, w: b - a, line: li, word: wi, idx: idx++ }); gi++; }
      x += ww + space;
    }
  });
  return out;
}
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };

/** Timing of each word across the clip, weighted by word length. */
export function wordTimes(words: { text: string }[], dur: number): [number, number][] {
  const w = words.map((x) => 2 + Math.min(12, x.text.length)), sum = w.reduce((a, b) => a + b, 0) || 1;
  let t = 0;
  const usable = dur * 0.94;
  return w.map((k) => { const a = t; t += (k / sum) * usable; return [a, t]; });
}

export function drawText(cv: HTMLCanvasElement, clip: Clip, frame: number, fps: number, W: number, H: number, beat: number): void {
  const g = cv.getContext('2d')!;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } else { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); }
  const d = clip.text as TextData, s = d.style, an = d.anim, pt = Math.min(W, H) / 1080, em = s.size * pt, t = frame / fps, dur = clip.dur / fps;
  if (!d.text.trim()) return;
  let text = d.text, words: [number, number][] | null = null, cur = -1, groupBase = 0;
  if (an.caption !== 'none') {
    const all = text.split(/\s+/).filter(Boolean).map((x) => ({ text: x }));
    words = wordTimes(all, dur);
    cur = words.findIndex(([a, b]) => t >= a && t < b);
    if (cur < 0) cur = t <= 0 ? 0 : all.length - 1;
    if (an.caption === 'single') { text = all[cur].text; }
    if (an.caption === 'group') { groupBase = Math.floor(cur / 3) * 3; text = all.slice(groupBase, groupBase + 3).map((x) => x.text).join(' '); }
  }
  const L = layout(g, text, s, em, s.width * W, an.caption === 'none' ? 0.24 : 0.36);
  const sx = val(clip.tf.sx, frame) * (clip.tf.flipH ? -1 : 1), sy = val(clip.tf.sy, frame) * (clip.tf.flipV ? -1 : 1);
  g.setTransform(1, 0, 0, 1, W / 2 + val(clip.tf.x, frame) * W, H / 2 + val(clip.tf.y, frame) * H);
  g.rotate((val(clip.tf.rot, frame) * Math.PI) / 180);
  g.scale(sx, sy);
  g.translate(-val(clip.tf.ax, frame) * W, -val(clip.tf.ay, frame) * H);
  if (an.loop === 'ticker') { const span = L.w + W * 1.1; g.translate(W * 0.55 + L.w / 2 - ((t * W * 0.35 * an.amount + W * 0.35) % span), 0); }

  const inDur = Math.min(an.inDur, dur * 0.6), outDur = Math.min(an.outDur, dur * 0.4);
  const prog = (i: number, n: number, dir: 'in' | 'out') => {
    const D = dir === 'in' ? inDur : outDur, name = dir === 'in' ? an.in : an.out;
    if (name === 'none' || D <= 0) return [1, 1];
    const u = name === 'type' ? D / Math.max(1, n) : D * (1 - Math.min(0.95, an.stagger) * (n > 1 ? 0.9 : 0)), delay = n > 1 ? ((D - u) * i) / (n - 1) : 0;
    const x = dir === 'in' ? (t - delay) / u : 1 - (t - (dur - D) - ((D - u) - delay)) / u;
    const raw = Math.max(0, Math.min(1, x));
    return [raw, ease(an.ease, raw)];
  };
  const box = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, Math.max(0, Math.min(r, h / 2, w / 2))); };
  // backing shapes
  const pad = s.boxPad * em, whole = prog(0, 1, 'in')[1] * prog(0, 1, 'out')[1], fillBox = rgba(s.boxColor, s.boxAlpha);
  g.save();
  const top = -L.h / 2, gap = (L.lh - em) / 2;
  if (s.box !== 'none' && an.caption !== 'box') {
    const k = an.in === 'none' && an.out === 'none' ? 1 : Math.max(0, Math.min(1.08, whole));
    g.fillStyle = fillBox; g.strokeStyle = fillBox;
    if (s.box === 'block' || s.box === 'pill' || s.box === 'bubble') {
      const w = (L.w + pad * 2) * (s.box === 'block' ? k : 1), h = L.h - gap * 2 + pad * 1.5; g.globalAlpha = Math.min(1, k); if (s.box !== 'block') g.scale(Math.max(0.01, k), Math.max(0.01, k));
      box(s.box === 'block' && s.align === 'left' ? -L.w / 2 - pad : -w / 2, top + gap - pad * 0.75, w, h, s.box === 'pill' ? h : s.boxRadius * em); g.fill();
      if (s.box === 'bubble') { g.beginPath(); const by = top + gap - pad * 0.75 + h - 1; g.moveTo(-L.w * 0.25, by); g.lineTo(-L.w * 0.25 - em * 0.15, by + em * 0.5); g.lineTo(-L.w * 0.25 + em * 0.5, by); g.fill(); }
    } else if (s.box === 'line' || s.box === 'marker') L.lines.forEach((l, i) => {
      if (!l.w) return; const [, q] = prog(i, L.lines.length, 'in'), [, z] = prog(i, L.lines.length, 'out'), kk = Math.max(0, Math.min(1, an.in === 'none' ? 1 : q)) * Math.max(0, Math.min(1, an.out === 'none' ? 1 : z));
      const hh = s.box === 'marker' ? em * 0.78 : em * 1.02 + pad * 0.5, yy = s.box === 'marker' ? l.y - em * 0.64 : l.y - em * 0.86 - pad * 0.25;
      g.save(); if (s.box === 'marker') g.transform(1, -0.012, -0.12, 1, 0, 0); box(l.x - pad, yy, (l.w + pad * 2) * kk, hh, s.box === 'marker' ? em * 0.05 : s.boxRadius * em); g.fill(); g.restore();
    }); else if (s.box === 'underline') { const l = L.lines[L.lines.length - 1]; g.fillRect(l.x, l.y + em * 0.16, l.w * Math.min(1, k), em * 0.09); }
    else if (s.box === 'bar') { const h = (L.h + pad * 0.6) * Math.min(1, k); g.fillRect(-L.w / 2 - pad - em * 0.12, -h / 2, em * 0.12, h); }
    else if (s.box === 'frame') { g.lineWidth = em * 0.055; const w = L.w + pad * 2, h = L.h - gap * 2 + pad * 1.5, per = 2 * (w + h); g.setLineDash([per * Math.min(1, k), per]); g.strokeRect(-w / 2, top + gap - pad * 0.75, w, h); g.setLineDash([]); }
  }
  g.restore();

  const unit = an.unit, units = unit === 'char' ? L.glyphs.length : unit === 'word' ? L.words.length : unit === 'line' ? L.lines.length : 1;
  const perChar = unit === 'char' || an.loop === 'wave' || an.loop === 'jitter' || an.loop === 'bounce' || an.loop === 'flicker' || an.loop === 'swing' || s.tracking !== 0 || an.in === 'tracking' || an.in === 'scramble' || an.out === 'tracking';
  const items: { s: string; x: number; y: number; w: number; ui: number; word: number; line: number; i: number }[] = perChar
    ? L.glyphs.map((q) => ({ s: q.s, x: q.x, y: q.y, w: q.w, ui: unit === 'char' ? q.idx : unit === 'word' ? q.word : unit === 'line' ? q.line : 0, word: q.word, line: q.line, i: q.idx }))
    : L.words.map((q, i) => ({ s: q.text, x: q.x, y: q.y, w: q.w, ui: unit === 'word' ? i : unit === 'line' ? q.line : 0, word: i, line: q.line, i }));
  // pivot: centre of the unit
  const piv = new Map<number, [number, number, number, number]>();
  for (const it of items) { const p = piv.get(it.ui); if (!p) piv.set(it.ui, [it.x, it.x + it.w, it.y, it.y]); else { p[0] = Math.min(p[0], it.x); p[1] = Math.max(p[1], it.x + it.w); p[2] = Math.min(p[2], it.y); p[3] = Math.max(p[3], it.y); } }
  let grad: CanvasGradient | null = null;
  if (s.gradient) { grad = g.createLinearGradient(0, -L.h / 2, 0, L.h / 2); grad.addColorStop(0.1, s.color); grad.addColorStop(0.9, s.color2); }
  if (an.loop === 'shine') { const p = ((t * 0.55) % 1.6) - 0.3; grad = g.createLinearGradient(-L.w / 2, 0, L.w / 2, L.w * 0.12); const st = (o: number, c: string) => grad!.addColorStop(Math.max(0, Math.min(1, o)), c); st(0, s.color); st(p - 0.12, s.color); st(p, s.color2); st(p + 0.12, s.color); st(1, s.color); }

  for (const it of items) {
    const [ri, qi] = prog(it.ui, units, 'in'), [ro, qo] = prog(it.ui, units, 'out');
    const a = motion(an.in, qi, ri, an.amount, it.ui, t, it.s), b = motion(an.out, qo, ro, an.amount, it.ui + 11, t, it.s);
    if (an.in === 'none') Object.assign(a, id()); if (an.out === 'none') Object.assign(b, id());
    const m = id();
    m.x = a.x + b.x; m.y = a.y + (an.out === 'maskUp' || an.out === 'rise' ? -b.y : b.y); m.sx = a.sx * b.sx; m.sy = a.sy * b.sy; m.r = a.r + b.r; m.a = a.a * b.a; m.b = a.b + b.b; m.k = a.k + b.k; m.tr = a.tr + b.tr; m.rgb = Math.max(a.rgb, b.rgb); m.ch = a.ch ?? b.ch;
    const clip1 = a.clip === 1 || b.clip === 1, wipe = a.clip >= 2 ? a.clip - 2 : b.clip >= 2 ? b.clip - 2 : 1;
    let color = s.color, active = false;
    if (an.caption === 'reveal' && words) { const [w0] = words[it.word] ?? [0]; const k = Math.max(0, Math.min(1, (t - w0) / 0.16)); m.a *= k; m.y += (1 - ease('backOut', k)) * 0.35; active = it.word === cur; }
    if ((an.caption === 'highlight' || an.caption === 'box' || an.caption === 'group') && words) { active = it.word + (an.caption === 'group' ? groupBase : 0) === cur; if (active) { const k = Math.min(1, (t - words[cur][0]) / 0.14); const z = 1 + (an.caption === 'box' ? 0.06 : 0.12) * ease('backOut', k); m.sx *= z; m.sy *= z; color = s.accent; } else if (an.caption === 'group' && it.word + groupBase > cur) m.a *= 0.35; }
    if (an.caption === 'single' && words) { const k = Math.min(1, (t - words[cur][0]) / 0.13); const z = 0.62 + 0.38 * ease('backOut', k); m.sx *= z; m.sy *= z; m.a *= Math.min(1, 0.3 + k); if (cur % 3 === 2) color = s.accent; }
    if (s.accentWord > 0 && an.caption === 'none' && it.word === s.accentWord - 1) color = s.accent;
    loop(an.loop, t, it.i, items.length, an.amount, beat, m);
    if (an.loop === 'hue') color = `hsl(${(t * 90 + it.i * 14) % 360} 90% 62%)`;
    if (m.a <= 0.004 || wipe <= 0.001) continue;
    const p = piv.get(it.ui)!, whole_ = unit !== 'char' && (an.caption === 'highlight' || an.caption === 'box' || an.caption === 'group' || an.caption === 'single'), cx = whole_ || perChar && unit === 'all' && an.loop !== 'none' && an.loop !== 'pulse' && an.loop !== 'beat' ? it.x + it.w / 2 : (p[0] + p[1]) / 2, cy = whole_ ? it.y - em * 0.34 : (p[2] + p[3]) / 2 - em * 0.34;
    g.save();
    if (clip1) { g.beginPath(); const l = L.lines[it.line]; g.rect(l.x - em, l.y - em * 0.98, l.w + em * 2, em * 1.28); g.clip(); }
    if (wipe < 1) { g.beginPath(); g.rect(p[0] - em * 0.2, p[2] - em * 1.1, (p[1] - p[0] + em * 0.4) * wipe, p[3] - p[2] + em * 1.6); g.clip(); }
    g.translate(cx + m.x * em, cy + m.y * em);
    if (m.r) g.rotate((m.r * Math.PI) / 180);
    if (m.k) g.transform(1, 0, m.k, 1, 0, 0);
    g.scale(m.sx, m.sy);
    g.translate(-cx, -cy); // from here on, coordinates are in block space, so gradients line up across letters
    if (an.caption === 'box' && active) { g.fillStyle = fillBox; g.globalAlpha = m.a; box(it.x - pad * 0.8, it.y - em * 0.86 - pad * 0.3, it.w + pad * 1.6, em * 1.1 + pad * 0.6, s.boxRadius * em); g.fill(); }
    const px = it.x + (m.tr ? (it.x + it.w / 2) * m.tr : 0), py = it.y, str = m.ch ?? it.s;
    const ox = m.ch ? (it.w - g.measureText(m.ch).width) / 2 : 0;
    if (m.b * em > 0.3) g.filter = `blur(${(m.b * em).toFixed(2)}px)`;
    g.globalAlpha = Math.min(1, m.a); g.lineJoin = 'round'; g.miterLimit = 2;
    if (s.depth > 0) { g.fillStyle = s.depthColor; const n = Math.ceil(s.depth * em * 0.35 / Math.max(1, pt * 1.5)); for (let k = n; k > 0; k--) g.fillText(str, px + ox + (k * s.depth * em * 0.3) / n, py + (k * s.depth * em * 0.35) / n); }
    if (s.glow > 0) { g.shadowColor = s.glowColor; g.shadowBlur = s.glow * em * 0.9; g.fillStyle = s.glowColor; g.fillText(str, px + ox, py); g.shadowBlur = s.glow * em * 0.35; g.fillText(str, px + ox, py); g.shadowBlur = 0; g.shadowColor = 'transparent'; }
    else if (s.shadow > 0) { g.shadowColor = rgba(s.shadowColor, 0.75); g.shadowBlur = s.shadow * em * 0.5; g.shadowOffsetX = s.shadowX * pt; g.shadowOffsetY = s.shadowY * pt; }
    if (s.stroke > 0) { g.lineWidth = s.stroke * 2 * pt; g.strokeStyle = s.strokeColor; g.strokeText(str, px + ox, py); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = g.shadowOffsetY = 0; }
    if (s.hollow) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fillText(str, px + ox, py); g.restore(); continue; }
    if (m.rgb > 0) { g.globalCompositeOperation = 'lighter'; const e = m.rgb * em; g.fillStyle = '#ff0040'; g.fillText(str, px + ox - e, py); g.fillStyle = '#00ff70'; g.fillText(str, px + ox, py); g.fillStyle = '#2050ff'; g.fillText(str, px + ox + e, py); g.globalCompositeOperation = 'source-over'; }
    else {
      g.fillStyle = grad && color === s.color ? grad : color;
      g.fillText(str, px + ox, py);
    }
    g.restore();
  }
}
/** True when the picture does not change between frames, so the engine can reuse it. */
export function isStill(clip: Clip): boolean {
  const a = clip.text!.anim;
  return a.in === 'none' && a.out === 'none' && a.loop === 'none' && a.caption === 'none' && Object.values(clip.tf).every((v) => typeof v !== 'object');
}
/** Bounding box of the text in frame fractions, for on-canvas handles. */
export function textBounds(g: C2D, clip: Clip, W: number, H: number): { w: number; h: number } {
  const s = clip.text!.style, em = (s.size * Math.min(W, H)) / 1080, L = layout(g, clip.text!.text || ' ', s, em, s.width * W);
  return { w: (L.w + em * 0.4) / W, h: L.h / H };
}

/** Where each word or line of a title sits, as offsets from its centre in frame fractions, before the clip's own scale. */
export function pieces(clip: Clip, W: number, H: number, by: 'word' | 'line'): { s: string; x: number; y: number }[] {
  const g = document.createElement('canvas').getContext('2d')!, d = clip.text as TextData, em = (d.style.size * Math.min(W, H)) / 1080, L = layout(g, d.text, d.style, em, d.style.width * W, 0.24), line = new Map<number, typeof L.words>(); if (by === 'word') return L.words.map((w) => ({ s: w.text, x: (w.x + w.w / 2) / W, y: (w.y - em * 0.36) / H })); for (const w of L.words) line.set(w.line, [...(line.get(w.line) ?? []), w]);
  return [...line.values()].map((l) => ({ s: l.map((w) => w.text).join(' '), x: (l[0].x + l[l.length - 1].x + l[l.length - 1].w) / 2 / W, y: (l[0].y - em * 0.36) / H }));
}

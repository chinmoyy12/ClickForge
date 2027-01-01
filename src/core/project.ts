import { constSpeed, durFrames } from './speed';
import { SCHEMA, TICKS, type Clip, type ClipKind, type Mask, type Media, type Project, type Rational, type ShapeData, type TextAnim, type TextStyle, type Track, type TrackKind, type Transform } from './types';

let counter = 0;
export const uid = (p = 'x') => `${p}_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const defTransform = (): Transform => ({ x: 0, y: 0, sx: 1, sy: 1, rot: 0, opacity: 1, ax: 0, ay: 0, z: 0, rx: 0, ry: 0, skew: 0, cl: 0, ct: 0, cr: 0, cb: 0, fit: 'fill', flipH: false, flipV: false });
export const defMask = (shape: Mask['shape'] = 'rect', extra: Partial<Mask> = {}): Mask => ({ id: uid('k'), name: 'Mask', on: true, mode: 'add', shape, x: 0.5, y: 0.5, w: 0.6, h: 0.6, rot: 0, feather: 0.02, expand: 0, opacity: 1, round: 0, sides: 6, inner: 0.45, invert: false, pts: [], stick: true, ...extra });
export const defShape = (shape: ShapeData['shape'] = 'rect', extra: Partial<ShapeData> = {}): ShapeData => ({ shape, w: 0.4, h: 0.4, round: 0, sides: 6, inner: 0.45, pts: [], open: false, fill: '#ff8a4c', fillOn: true, fill2: '#7c3aed', grad: 'none', gradAngle: 90, fillAlpha: 1, stroke: 0, strokeColor: '#ffffff', dash: 0, gap: 0, cap: 'round', trimA: 0, trimB: 1, trimO: 0, copies: 1, cx: 0.12, cy: 0, crot: 0, cscale: 1, cfade: 0, radial: 0, rough: 0, roughRate: 4, twist: 0, pucker: 0, shadow: 0, glow: 0, glowColor: '#ff8a4c', ...extra });
/** Two numbers a corner become six, with no curve. */
export const corners = (p: number[]) => { const o: number[] = []; for (let i = 0; i + 1 < p.length; i += 2) o.push(p[i], p[i + 1], 0, 0, 0, 0); return o; };
export const defStyle = (): TextStyle => ({
  font: 'Archivo Black', weight: 400, italic: false, size: 96, color: '#ffffff', color2: '#ffb35c', gradient: false, align: 'center', caps: false, tracking: 0, leading: 1.08, width: 0.86,
  stroke: 0, strokeColor: '#000000', shadow: 0.25, shadowColor: '#000000', shadowX: 0, shadowY: 4, glow: 0, glowColor: '#ff7a3c',
  box: 'none', boxColor: '#000000', boxPad: 0.28, boxRadius: 0.12, boxAlpha: 0.75, accent: '#ffd84d', accentWord: 0, depth: 0, depthColor: '#1a1a1a',
});
export const defTextAnim = (): TextAnim => ({ in: 'none', out: 'none', loop: 'none', unit: 'all', inDur: 0.5, outDur: 0.4, stagger: 0.5, ease: 'expoOut', amount: 1, caption: 'none' });

export function newClip(kind: ClipKind, name: string, start: number, dur: number, extra: Partial<Clip> = {}): Clip {
  return {
    id: uid('c'), kind, name, start, dur, srcIn: 0, srcLen: 0, speed: { points: constSpeed(1), retime: 'sample', keepPitch: true },
    tf: defTransform(), masks: [], blend: 'normal', matte: 'none', fx: [],
    audio: { gain: 0, pan: 0, fadeIn: 0, fadeOut: 0, mute: false, fx: [] }, off: false, ...extra,
  };
}
export function clipFromMedia(m: Media, start: number, fps: Rational): Clip {
  const len = m.kind === 'image' ? TICKS * 4 : m.dur;
  const c = newClip(m.kind, m.name.replace(/\.[^.]+$/, ''), start, 1, { mediaId: m.id, srcLen: len });
  c.dur = durFrames(c.speed, len, fps);
  return c;
}
export const newTrack = (kind: TrackKind, name: string): Track => ({ id: uid('t'), kind, name, clips: [], trans: [], hidden: false, locked: false, muted: false, solo: false, height: kind === 'video' ? 60 : kind === 'audio' ? 40 : 30, duck: 0 });

export function newProject(name = 'Untitled reel', w = 1080, h = 1920, fps: Rational = { n: 30, d: 1 }): Project {
  return {
    app: 'clickforge', schema: SCHEMA, id: uid('p'), name, created: new Date().toISOString(),
    settings: { w, h, fps, bg: '#000000', masterGain: 0 }, media: {}, luts: {},
    tracks: [newTrack('video', 'Video 1'), { ...newTrack('video', 'Overlay'), height: 42 }, newTrack('text', 'Text'), newTrack('audio', 'Audio 1'), newTrack('audio', 'Music')],
    markers: [], inOut: null,
  };
}
export const projectEnd = (p: Project) => p.tracks.reduce((m, t) => t.clips.reduce((n, c) => Math.max(n, c.start + c.dur), m), 0);

/** Step-by-step schema upgrades. Each entry takes a project of version N to N+1. */
const MIGRATIONS: Record<number, (p: any) => void> = {
  // v1 had no track mattes, ducking or in/out range, stored a single `speed` number and kept markers as plain frame numbers.
  1: (p) => {
    p.inOut ??= null; p.luts ??= {};
    p.markers = (p.markers ?? []).map((m: any) => (typeof m === 'number' ? { id: uid('m'), t: m, kind: 'user', label: '' } : m));
    for (const t of p.tracks ?? []) {
      t.duck ??= 0; t.solo ??= false; t.trans ??= [];
      for (const c of t.clips ?? []) {
        c.matte ??= 'none'; c.fx ??= [];
        if (typeof c.speed === 'number') c.speed = { points: constSpeed(c.speed), retime: 'sample', keepPitch: true };
      }
    }
  },
  // v2 had one mask a clip, drawn from two numbers a corner, and flat layers only.
  2: (p) => {
    for (const t of p.tracks ?? []) for (const c of t.clips ?? []) {
      const m = c.mask; delete c.mask; c.tf = { ...defTransform(), ...c.tf };
      c.masks = m && m.shape && m.shape !== 'none' ? [{ ...defMask(), ...m, id: uid('k'), name: 'Mask 1', stick: false, ...(m.shape === 'polygon' ? { shape: 'path', pts: corners(m.pts ?? []) } : {}) }] : [];
    }
  },
};
export class ProjectError extends Error {}
export function loadProject(json: string): Project {
  let p: any;
  try { p = JSON.parse(json); } catch { throw new ProjectError('This file is not a readable ClickForge project. It may be cut short or damaged.'); }
  if (p?.app !== 'clickforge') throw new ProjectError('This file is not a ClickForge project.');
  if (p.schema > SCHEMA) throw new ProjectError(`This project was saved by a newer ClickForge (format ${p.schema}). Update the app to open it.`);
  while (p.schema < SCHEMA) { const m = MIGRATIONS[p.schema]; if (!m) throw new ProjectError(`No upgrade path from project format ${p.schema}.`); m(p); p.schema++; }
  const errs = validate(p);
  if (errs.length) throw new ProjectError(`Project data is inconsistent: ${errs[0]}`);
  return p;
}
export const saveProject = (p: Project) => JSON.stringify(p);

const okAnim = (v: unknown): boolean => (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'object' && v !== null && 'k' in v ? (v as { k: { t: number; v: number }[] }).k.length > 0 && (v as { k: { t: number; v: number }[] }).k.every((k) => Number.isFinite(k.t) && Number.isFinite(k.v)) : v !== undefined);
/** Structural checks run after every edit; an edit that breaks one is rolled back. */
export function validate(p: Project): string[] {
  const e: string[] = [];
  const num = (v: unknown, w: string) => { if (typeof v !== 'number' || !Number.isFinite(v)) e.push(`${w} is not a number`); };
  if (!p.settings || !(p.settings.w >= 16) || !(p.settings.h >= 16)) e.push('frame size is invalid');
  if (!(p.settings?.fps?.n > 0 && p.settings?.fps?.d > 0)) e.push('frame rate is invalid');
  if (!Array.isArray(p.tracks)) return [...e, 'track list is missing'];
  const chain = (l: { chain: { p: Record<string, number> }[] }[] | undefined, w: string) => { for (const f of l ?? []) for (const n of f.chain) for (const [k, v] of Object.entries(n.p)) if (!Number.isFinite(v)) e.push(`${w}: ${k} is not a number`); };
  chain(p.settings.busFx, 'Mix');
  const ids = new Set<string>();
  for (const t of p.tracks) {
    let end = -Infinity; chain(t.fx, t.name); if (t.gain !== undefined) num(t.gain, `${t.name} level`); if (t.pan !== undefined) num(t.pan, `${t.name} balance`);
    for (const c of t.clips) {
      if (ids.has(c.id)) e.push(`clip ${c.name} appears twice`);
      ids.add(c.id);
      if (!Number.isInteger(c.start) || c.start < 0) e.push(`${c.name} starts at ${c.start}`);
      if (!Number.isInteger(c.dur) || c.dur < 1) e.push(`${c.name} lasts ${c.dur} frames`);
      if (c.start < end) e.push(`${c.name} overlaps the clip before it`);
      end = c.start + c.dur;
      num(c.srcIn, `${c.name} source in`); num(c.srcLen, `${c.name} source length`);
      if (!c.speed?.points?.length) e.push(`${c.name} has no speed data`);
      if (c.mediaId && !p.media[c.mediaId]) e.push(`${c.name} points to media that is not in the project`);
      if (!Array.isArray(c.masks)) e.push(`${c.name} has no mask list`);
      if (c.kind === 'shape' && !c.shape) e.push(`${c.name} has no shape`);
      if (c.kind === 'model' && !c.model) e.push(`${c.name} has no object`);
      if (c.model?.mesh && !p.meshes?.[c.model.mesh]) e.push(`${c.name} points to a 3D file that is not in the project`);
      if (c.model?.tex && !p.media[c.model.tex]) e.push(`${c.name} shows media that is not in the project`);
      if (c.kind === 'camera' && !c.cam) e.push(`${c.name} has no camera settings`);
      if (c.cut && !p.media[c.cut.mediaId]) e.push(`${c.name} points to a cut-out that is not in the project`);
      for (const [k, v] of Object.entries(c.tf)) if (!okAnim(v)) e.push(`${c.name}: ${k} is not a number`);
      for (const f of c.fx) { if (!Array.isArray(f.ops) || !f.ops.length) e.push(`${c.name}: effect ${f.name} is empty`); for (const o of f.ops) for (const [k, v] of Object.entries(o.p)) if (typeof v === 'number' && !Number.isFinite(v)) e.push(`${c.name}: ${f.name}.${k} is not a number`); }
    }
    for (const r of t.trans) {
      const a = t.clips.find((c) => c.id === r.a), b = t.clips.find((c) => c.id === r.b);
      if (!a || !b || a.start + a.dur !== b.start) e.push(`transition ${r.name} is not on a cut`);
      if (!(r.dur >= 2)) e.push(`transition ${r.name} is too short`);
    }
  }
  const by = new Map(p.tracks.flatMap((t) => t.clips.map((c) => [c.id, c] as const)));
  for (const c of by.values()) { let q = c, n = 0; while (q.parent && by.has(q.parent)) { q = by.get(q.parent)!; if (q === c || ++n > 64) { e.push(`${c.name} would follow itself`); break; } } }
  return e;
}

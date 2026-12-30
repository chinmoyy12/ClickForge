import { constSpeed, durFrames } from './speed';
import { SCHEMA, TICKS, type Clip, type ClipKind, type Mask, type Media, type Project, type Rational, type TextAnim, type TextStyle, type Track, type TrackKind, type Transform } from './types';

let counter = 0;
export const uid = (p = 'x') => `${p}_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const defTransform = (): Transform => ({ x: 0, y: 0, sx: 1, sy: 1, rot: 0, opacity: 1, ax: 0, ay: 0, cl: 0, ct: 0, cr: 0, cb: 0, fit: 'fill', flipH: false, flipV: false });
export const defMask = (): Mask => ({ shape: 'none', x: 0.5, y: 0.5, w: 0.6, h: 0.6, rot: 0, feather: 0.04, expand: 0, round: 0, invert: false, pts: [0.3, 0.3, 0.7, 0.3, 0.7, 0.7, 0.3, 0.7] });
export const defStyle = (): TextStyle => ({
  font: 'Archivo Black', weight: 400, italic: false, size: 96, color: '#ffffff', color2: '#ffb35c', gradient: false, align: 'center', caps: false, tracking: 0, leading: 1.08, width: 0.86,
  stroke: 0, strokeColor: '#000000', shadow: 0.25, shadowColor: '#000000', shadowX: 0, shadowY: 4, glow: 0, glowColor: '#ff7a3c',
  box: 'none', boxColor: '#000000', boxPad: 0.28, boxRadius: 0.12, boxAlpha: 0.75, accent: '#ffd84d', accentWord: 0, depth: 0, depthColor: '#1a1a1a',
});
export const defTextAnim = (): TextAnim => ({ in: 'none', out: 'none', loop: 'none', unit: 'all', inDur: 0.5, outDur: 0.4, stagger: 0.5, ease: 'expoOut', amount: 1, caption: 'none' });

export function newClip(kind: ClipKind, name: string, start: number, dur: number, extra: Partial<Clip> = {}): Clip {
  return {
    id: uid('c'), kind, name, start, dur, srcIn: 0, srcLen: 0, speed: { points: constSpeed(1), retime: 'sample', keepPitch: true },
    tf: defTransform(), mask: defMask(), blend: 'normal', matte: 'none', fx: [],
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
        c.matte ??= 'none'; c.mask ??= defMask(); c.fx ??= [];
        if (typeof c.speed === 'number') c.speed = { points: constSpeed(c.speed), retime: 'sample', keepPitch: true };
      }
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

/** Structural checks run after every edit; an edit that breaks one is rolled back. */
export function validate(p: Project): string[] {
  const e: string[] = [];
  const num = (v: unknown, w: string) => { if (typeof v !== 'number' || !Number.isFinite(v)) e.push(`${w} is not a number`); };
  if (!p.settings || !(p.settings.w >= 16) || !(p.settings.h >= 16)) e.push('frame size is invalid');
  if (!(p.settings?.fps?.n > 0 && p.settings?.fps?.d > 0)) e.push('frame rate is invalid');
  if (!Array.isArray(p.tracks)) return [...e, 'track list is missing'];
  const ids = new Set<string>();
  for (const t of p.tracks) {
    let end = -Infinity;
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
      for (const f of c.fx) { if (!Array.isArray(f.ops) || !f.ops.length) e.push(`${c.name}: effect ${f.name} is empty`); for (const o of f.ops) for (const [k, v] of Object.entries(o.p)) if (typeof v === 'number' && !Number.isFinite(v)) e.push(`${c.name}: ${f.name}.${k} is not a number`); }
    }
    for (const r of t.trans) {
      const a = t.clips.find((c) => c.id === r.a), b = t.clips.find((c) => c.id === r.b);
      if (!a || !b || a.start + a.dur !== b.start) e.push(`transition ${r.name} is not on a cut`);
      if (!(r.dur >= 2)) e.push(`transition ${r.name} is too short`);
    }
  }
  return e;
}

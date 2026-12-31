/** Pure timeline edits: each takes a project and returns a new one. */
import { isKeyed, shiftAnim } from './anim';
import { clipFromMedia, newTrack, uid } from './project';
import { constSpeed, curve, durFrames, fpsOf, sliceCurve, srcExtent } from './speed';
import { TICKS, type Anim, type Clip, type Mask, type Media, type Project, type Rational, type Speed, type Track, type TrackKind } from './types';

export const isVisual = (c: Clip) => c.kind !== 'audio' && c.kind !== 'sfx';
export const hasSource = (c: Clip) => c.kind === 'video' || c.kind === 'audio';
export const kindFits = (c: Clip, k: TrackKind) => (k === 'audio' ? !isVisual(c) : k === 'text' ? c.kind === 'text' : isVisual(c));

export function find(p: Project, id: string): { track: Track; clip: Clip; ti: number; ci: number } | null {
  for (let ti = 0; ti < p.tracks.length; ti++) { const ci = p.tracks[ti].clips.findIndex((c) => c.id === id); if (ci >= 0) return { track: p.tracks[ti], clip: p.tracks[ti].clips[ci], ti, ci }; }
  return null;
}
export const mapTrack = (p: Project, id: string, f: (t: Track) => Track): Project => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? f(t) : t)) });
export function mapClip(p: Project, id: string, f: (c: Clip) => Clip): Project {
  return { ...p, tracks: p.tracks.map((t) => (t.clips.some((c) => c.id === id) ? { ...t, clips: t.clips.map((c) => (c.id === id ? f(c) : c)) } : t)) };
}

/** Sort clips, drop transitions that lost their cut and shorten those that no longer fit. */
export function tidy(p0: Project): Project {
  let p = p0;
  if (p.tracks.some((t) => t.clips.some((c) => c.parent))) { const ids = new Set(p.tracks.flatMap((t) => t.clips.map((c) => c.id))); if (p.tracks.some((t) => t.clips.some((c) => c.parent && !ids.has(c.parent)))) p = { ...p, tracks: p.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => (c.parent && !ids.has(c.parent) ? { ...c, parent: undefined } : c)) })) }; }
  return {
    ...p, tracks: p.tracks.map((t) => {
      const clips = t.clips.every((c, i) => !i || t.clips[i - 1].start <= c.start) ? t.clips : [...t.clips].sort((a, b) => a.start - b.start);
      if (!t.trans.length) return clips === t.clips ? t : { ...t, clips };
      const by = new Map(clips.map((c) => [c.id, c]));
      const trans = t.trans.flatMap((r) => {
        const a = by.get(r.a), b = by.get(r.b);
        if (!a || !b || a.start + a.dur !== b.start) return [];
        const max = maxTransition(a, b, t.trans.filter((x) => x !== r));
        return max < 2 ? [] : [r.dur > max ? { ...r, dur: max } : r];
      });
      return { ...t, clips, trans };
    }),
  };
}
/** Longest transition centred on the a|b cut: half may not run past either clip, or into a neighbouring transition. */
export function maxTransition(a: Clip, b: Clip, others: { a: string; b: string; dur: number }[] = []): number {
  const before = others.find((o) => o.b === a.id), after = others.find((o) => o.a === b.id);
  const room = Math.min(a.dur - (before ? Math.ceil(before.dur / 2) : 0), b.dur - (after ? Math.ceil(after.dur / 2) : 0));
  return Math.max(0, Math.floor(room) * 2);
}

export const freeAt = (t: Track, start: number, dur: number, skip: Set<string> = new Set()) => !t.clips.some((c) => !skip.has(c.id) && c.start < start + dur && c.start + c.dur > start);

export function addTrack(p: Project, kind: TrackKind, name?: string): [Project, Track] {
  const n = p.tracks.filter((t) => t.kind === kind).length + 1;
  const t = newTrack(kind, name ?? `${kind === 'video' ? 'Video' : kind === 'text' ? 'Text' : 'Audio'} ${n}`);
  const tracks = [...p.tracks];
  if (kind === 'audio') tracks.push(t);
  else {
    let at = -1;
    tracks.forEach((x, i) => { if (x.kind === kind || (kind === 'text' && x.kind === 'video')) at = i; });
    tracks.splice(at + 1, 0, t);
  }
  return [{ ...p, tracks }, t];
}
export function removeTrack(p: Project, id: string): Project {
  const t = p.tracks.find((x) => x.id === id);
  if (!t || p.tracks.filter((x) => x.kind === t.kind).length < 2) return p;
  return { ...p, tracks: p.tracks.filter((x) => x.id !== id) };
}

/** Put a clip on a track. If the spot is taken it goes to the next free track of that kind, adding one if needed. */
export function place(p: Project, clip: Clip, trackId?: string): Project {
  const fits = (t: Track) => kindFits(clip, t.kind) && !t.locked;
  const want = p.tracks.findIndex((t) => t.id === trackId && fits(t));
  const order = p.tracks.map((_, i) => i).filter((i) => fits(p.tracks[i]));
  const list = want >= 0 ? [want, ...order.filter((i) => i > want), ...order.filter((i) => i < want).reverse()] : order;
  const same = list.filter((i) => p.tracks[i].kind === (clip.kind === 'text' ? 'text' : isVisual(clip) ? 'video' : 'audio'));
  for (const i of same) if (freeAt(p.tracks[i], clip.start, clip.dur)) return tidy(mapTrack(p, p.tracks[i].id, (t) => ({ ...t, clips: [...t.clips, clip] })));
  const [q, t] = addTrack(p, clip.kind === 'text' ? 'text' : isVisual(clip) ? 'video' : 'audio');
  return tidy(mapTrack(q, t.id, (x) => ({ ...x, clips: [clip] })));
}
/** Add media at the end of the first suitable track, or at `at`. */
export function addMedia(p: Project, m: Media, at?: number, trackId?: string): [Project, Clip] {
  const kind: TrackKind = m.kind === 'audio' ? 'audio' : 'video';
  const track = p.tracks.find((t) => t.id === trackId) ?? p.tracks.find((t) => t.kind === kind && !t.locked);
  const end = track ? track.clips.reduce((x, c) => Math.max(x, c.start + c.dur), 0) : 0;
  const clip = clipFromMedia(m, at ?? end, p.settings.fps);
  return [place({ ...p, media: p.media[m.id] ? p.media : { ...p.media, [m.id]: m } }, clip, track?.id), clip];
}

const cutFx = (c: Clip, a: number, b: number): Clip['fx'] => c.fx.flatMap((f) => {
  const s = f.at, e = f.dur ? f.at + f.dur : c.dur;
  if (f.dur && (e <= a || s >= b)) return [];
  const at = Math.max(0, s - a);
  return [{ ...f, id: uid('f'), at, dur: f.dur ? Math.min(e, b) - a - at : 0, mix: shiftAnim(f.mix, -a), ops: f.ops.map((o) => ({ fx: o.fx, p: Object.fromEntries(Object.entries(o.p).map(([k, v]) => [k, typeof v === 'object' && !Array.isArray(v) ? shiftAnim(v, -a) : v])) })) }];
});
const shiftAll = <T extends object>(o: T, by: number): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v && typeof v === 'object' && !Array.isArray(v) && 'k' in v ? shiftAnim(v as Anim, by) : v])) as T;
const shiftMask = (m: Mask, by: number): Mask => ({ ...shiftAll(m, by), ...(m.path ? { path: m.path.map((k) => ({ ...k, t: k.t + by })) } : {}) });
const shiftMore = (c: Clip, by: number): Partial<Clip> => ({ ...(c.shape ? { shape: shiftAll(c.shape, by) } : {}), ...(c.cam ? { cam: shiftAll(c.cam, by) } : {}) });

/** The part of a clip between local frames a and b, keeping speed curve, keyframes and effect ranges in place. */
export function slice(c: Clip, a: number, b: number, fps: Rational, id = uid('c')): Clip {
  const out: Clip = { ...c, id, start: c.start + a, dur: b - a, fx: cutFx(c, a, b), tf: shiftAll(c.tf, -a), masks: c.masks.map((m) => shiftMask(m, -a)), ...shiftMore(c, -a),
    audio: { ...shiftAll(c.audio, -a), fadeIn: a > 0 ? 0 : Math.min(c.audio.fadeIn, b - a), fadeOut: b < c.dur ? 0 : Math.min(c.audio.fadeOut, b - a) } };
  if (hasSource(c)) {
    const [lo, hi] = srcExtent(c, a, b, fps);
    out.srcIn = lo;
    out.srcLen = curve(c.speed.points).range < 1e-6 ? c.srcLen : Math.max(1, hi - lo);
    out.speed = { ...c.speed, points: sliceCurve(c.speed.points, a / c.dur, b / c.dur) };
  }
  return out;
}
export function split(p: Project, id: string, frame: number): [Project, string | null] {
  const f = find(p, id);
  if (!f || f.track.locked || frame <= f.clip.start || frame >= f.clip.start + f.clip.dur) return [p, null];
  const at = frame - f.clip.start;
  const l = slice(f.clip, 0, at, p.settings.fps, f.clip.id), r = slice(f.clip, at, f.clip.dur, p.settings.fps);
  return [tidy(mapTrack(p, f.track.id, (t) => ({ ...t, clips: t.clips.flatMap((c) => (c.id === id ? [l, r] : [c])), trans: t.trans.map((x) => (x.a === id ? { ...x, a: r.id } : x)) }))), r.id];
}
export function splitAll(p: Project, frame: number): Project {
  let q = p;
  for (const t of p.tracks) for (const c of t.clips) if (!t.locked && frame > c.start && frame < c.start + c.dur) [q] = split(q, c.id, frame);
  return q;
}
export function remove(p: Project, ids: string[], ripple = false): Project {
  const s = new Set(ids);
  return tidy({
    ...p, tracks: p.tracks.map((t) => {
      if (t.locked || !t.clips.some((c) => s.has(c.id))) return t;
      let gap = 0;
      const clips: Clip[] = [];
      for (const c of t.clips) { if (s.has(c.id)) { if (ripple) gap += c.dur; } else clips.push(gap ? { ...c, start: c.start - gap } : c); }
      return { ...t, clips };
    }),
  });
}
export function closeGap(p: Project, trackId: string, frame: number): Project {
  return tidy(mapTrack(p, trackId, (t) => {
    const next = t.clips.find((c) => c.start > frame);
    const prev = t.clips.filter((c) => c.start + c.dur <= frame).pop();
    if (!next || t.locked || t.clips.some((c) => c.start <= frame && c.start + c.dur > frame)) return t;
    const gap = next.start - (prev ? prev.start + prev.dur : 0);
    return { ...t, clips: t.clips.map((c) => (c.start >= next.start ? { ...c, start: c.start - gap } : c)) };
  }));
}

/** How far each edge may move, in frames, given source length and neighbours. */
export function trimLimits(p: Project, id: string, rippleEdit = false): { inMin: number; inMax: number; outMin: number; outMax: number } | null {
  const f = find(p, id);
  if (!f) return null;
  const { clip: c, track: t, ci } = f, prev = t.clips[ci - 1], next = t.clips[ci + 1];
  let head = Infinity, tail = Infinity;
  const m = c.mediaId ? p.media[c.mediaId] : null;
  if (hasSource(c) && m && !isFrozen(c)) {
    const r = curve(c.speed.points), k = fpsOf(p.settings.fps) / TICKS;
    if (r.flat !== null) {
      const v = Math.abs(r.flat), a = Math.floor((c.srcIn * k) / v + 1e-6), b = Math.floor(((m.dur - c.srcIn - c.srcLen) * k) / v + 1e-6);
      [head, tail] = r.flat > 0 ? [a, b] : [b, a];
    } else head = tail = Math.floor(((m.dur - c.srcIn - c.srcLen) / c.srcLen) * c.dur);
    if (r.flat === null) head = 0;
  }
  return {
    inMin: Math.max(-head, rippleEdit ? -Infinity : (prev ? prev.start + prev.dur : 0) - c.start, rippleEdit ? -Infinity : -c.start), inMax: c.dur - 1,
    outMin: 1 - c.dur, outMax: Math.min(tail, next && !rippleEdit ? next.start - (c.start + c.dur) : Infinity),
  };
}
const isFrozen = (c: Clip) => curve(c.speed.points).range < 1e-6;

export function trim(p: Project, id: string, edge: 'in' | 'out', by: number, ripple = false): Project {
  const f = find(p, id), lim = trimLimits(p, id, ripple);
  if (!f || !lim || f.track.locked || !by) return p;
  const c = f.clip, fps = p.settings.fps;
  by = edge === 'in' ? Math.min(lim.inMax, Math.max(lim.inMin, by)) : Math.min(lim.outMax, Math.max(lim.outMin, by));
  if (!by) return p;
  const a = edge === 'in' ? by : 0, b = edge === 'out' ? c.dur + by : c.dur;
  let n: Clip;
  if (a >= 0 && b <= c.dur) n = slice(c, a, b, fps, c.id);
  else {
    const flat = curve(c.speed.points).flat;
    n = { ...c, start: c.start + a, dur: b - a, tf: shiftAll(c.tf, -a), masks: c.masks.map((m) => shiftMask(m, -a)), ...shiftMore(c, -a), audio: shiftAll(c.audio, -a), fx: a ? c.fx.map((x) => ({ ...x, at: x.dur ? x.at - a : x.at })) : c.fx };
    if (hasSource(c) && flat !== null && flat !== 0) { const [lo, hi] = srcExtent(c, a, b, fps); n.srcIn = Math.max(0, lo); n.srcLen = hi - n.srcIn; }
    else if (hasSource(c) && flat === null) n.srcLen = Math.round((c.srcLen * n.dur) / c.dur);
  }
  if (ripple && edge === 'in') n = { ...n, start: c.start };
  const delta = ripple ? n.dur - c.dur : 0;
  return tidy(mapTrack(p, f.track.id, (t) => ({ ...t, clips: t.clips.map((x) => (x.id === id ? n : delta && x.start > c.start ? { ...x, start: x.start + delta } : x)) })));
}
/** Move the cut between two touching clips without changing anything else's position. */
export function roll(p: Project, aId: string, bId: string, by: number): Project {
  const a = find(p, aId), b = find(p, bId), la = trimLimits(p, aId, true), lb = trimLimits(p, bId, true);
  if (!a || !b || !la || !lb || a.track.id !== b.track.id || a.clip.start + a.clip.dur !== b.clip.start) return p;
  by = Math.max(la.outMin, lb.inMin, Math.min(la.outMax, lb.inMax, by));
  if (!by) return p;
  const tr = a.track.trans;
  let q = mapTrack(p, a.track.id, (t) => ({ ...t, trans: [] }));
  q = by > 0 ? trim(trim(q, bId, 'in', by), aId, 'out', by) : trim(trim(q, aId, 'out', by), bId, 'in', by);
  return tidy(mapTrack(q, a.track.id, (t) => ({ ...t, trans: tr })));
}
/** Change which part of the source is shown, keeping position and length. */
export function slip(p: Project, id: string, by: number): Project {
  const f = find(p, id), m = f?.clip.mediaId ? p.media[f.clip.mediaId] : null;
  if (!f || !m || !hasSource(f.clip) || f.track.locked) return p;
  const d = Math.round((by * p.settings.fps.d * TICKS) / p.settings.fps.n);
  return mapClip(p, id, (c) => ({ ...c, srcIn: Math.max(0, Math.min(m.dur - c.srcLen, c.srcIn + d)) }));
}
/** Slide a clip between its neighbours: they absorb the change. */
export function slide(p: Project, id: string, by: number): Project {
  const f = find(p, id);
  if (!f || f.track.locked) return p;
  const prev = f.track.clips[f.ci - 1], next = f.track.clips[f.ci + 1];
  if (!prev || !next || prev.start + prev.dur !== f.clip.start || f.clip.start + f.clip.dur !== next.start) return p;
  const lp = trimLimits(p, prev.id, true)!, ln = trimLimits(p, next.id, true)!;
  by = Math.max(lp.outMin, ln.inMin, Math.min(lp.outMax, ln.inMax, by));
  if (!by) return p;
  const fps = p.settings.fps, tr = f.track.trans;
  let q = mapTrack(p, f.track.id, (t) => ({ ...t, trans: [], clips: t.clips.filter((c) => c.id !== id) }));
  q = trim(trim(q, prev.id, 'out', by), next.id, 'in', by);
  void fps;
  return tidy(mapTrack(q, f.track.id, (t) => ({ ...t, trans: tr, clips: [...t.clips, { ...f.clip, start: f.clip.start + by }] })));
}

export type MoveTo = { id: string; start: number; trackId: string };
/** Move clips together. Clips that would collide are sent to a free track of the same kind. */
export function move(p: Project, moves: MoveTo[]): Project {
  const ids = new Set(moves.map((m) => m.id));
  const src = new Map(moves.map((m) => [m.id, find(p, m.id)!]).filter(([, f]) => f && !(f as any).track.locked) as [string, NonNullable<ReturnType<typeof find>>][]);
  let q: Project = { ...p, tracks: p.tracks.map((t) => (t.locked ? t : { ...t, clips: t.clips.filter((c) => !ids.has(c.id)) })) };
  for (const m of moves) {
    const f = src.get(m.id);
    if (f) q = place(q, { ...f.clip, start: Math.max(0, Math.round(m.start)) }, m.trackId);
  }
  return tidy(q);
}
/** Move a clip to a new position in its track's order, closing the gap it leaves. */
export function reorder(p: Project, id: string, before: string | null): Project {
  const f = find(p, id);
  if (!f || f.track.locked || before === id) return p;
  return tidy(mapTrack(p, f.track.id, (t) => {
    const rest = t.clips.filter((c) => c.id !== id), at = before ? rest.findIndex((c) => c.id === before) : rest.length;
    rest.splice(at < 0 ? rest.length : at, 0, f.clip);
    let pos = Math.min(...t.clips.map((c) => c.start));
    return { ...t, clips: rest.map((c) => { const n = { ...c, start: pos }; pos += c.dur; return n; }) };
  }));
}
/** Set a clip's length and push everything after it on the track by the difference. */
export function rippleTo(p: Project, id: string, next: Clip): Project {
  const f = find(p, id);
  if (!f) return p;
  const delta = next.dur - f.clip.dur;
  return tidy(mapTrack(p, f.track.id, (t) => ({ ...t, clips: t.clips.map((c) => (c.id === id ? next : delta && c.start > f.clip.start ? { ...c, start: c.start + delta } : c)) })));
}
export function setSpeed(p: Project, id: string, speed: Speed): Project {
  const f = find(p, id);
  if (!f || f.track.locked || !hasSource(f.clip)) return p;
  const wasFrozen = isFrozen(f.clip), frozen = curve(speed.points).range < 1e-6;
  const c = { ...f.clip, speed };
  if (!frozen) c.dur = durFrames(speed, c.srcLen, p.settings.fps);
  else if (!wasFrozen) c.dur = f.clip.dur;
  const s = c.dur / f.clip.dur;
  c.fx = c.fx.map((x) => ({ ...x, at: Math.min(c.dur - 1, Math.round(x.at * s)), dur: x.dur ? Math.max(1, Math.round(x.dur * s)) : 0 }));
  return rippleTo(p, id, c);
}
/** Hold the frame under the playhead for `len` frames, splitting the clip around it. */
export function freezeFrame(p: Project, id: string, frame: number, len: number): Project {
  const f = find(p, id);
  if (!f || f.clip.kind !== 'video' || f.track.locked) return p;
  const local = Math.max(0, Math.min(f.clip.dur - 1, frame - f.clip.start));
  const [lo] = srcExtent(f.clip, local, local + 1, p.settings.fps);
  let q = p, after = id;
  if (local > 0) { const [r, rid] = split(p, id, frame); q = r; after = rid ?? id; }
  const g = find(q, after)!;
  const hold: Clip = { ...g.clip, id: uid('c'), name: `${f.clip.name} (hold)`, dur: len, srcIn: lo, srcLen: Math.round((TICKS * p.settings.fps.d) / p.settings.fps.n), speed: { points: constSpeed(0), retime: 'sample', keepPitch: true }, audio: { ...g.clip.audio, mute: true }, fx: g.clip.fx.map((x) => ({ ...x, id: uid('f'), dur: 0, at: 0 })) };
  return tidy(mapTrack(q, g.track.id, (t) => ({ ...t, clips: t.clips.flatMap((c) => (c.id === after ? [hold, { ...c, start: c.start + len }] : [c.start > g.clip.start ? { ...c, start: c.start + len } : c])), trans: t.trans })));
}
export function detachAudio(p: Project, id: string): Project {
  const f = find(p, id);
  if (!f || f.clip.kind !== 'video' || !p.media[f.clip.mediaId!]?.hasAudio) return p;
  const a: Clip = { ...f.clip, id: uid('c'), kind: 'audio', name: `${f.clip.name} audio`, fx: [] };
  return place(mapClip(p, id, (c) => ({ ...c, audio: { ...c.audio, mute: true } })), a);
}
export function duplicate(p: Project, ids: string[], at?: number): [Project, string[]] {
  const src = ids.map((i) => find(p, i)).filter(Boolean) as NonNullable<ReturnType<typeof find>>[];
  if (!src.length) return [p, []];
  const s = Math.min(...src.map((f) => f.clip.start)), e = Math.max(...src.map((f) => f.clip.start + f.clip.dur));
  let q = p;
  const out: string[] = [];
  for (const f of src) { const c = { ...f.clip, id: uid('c'), start: f.clip.start - s + (at ?? e), fx: f.clip.fx.map((x) => ({ ...x, id: uid('f') })) }; q = place(q, c, f.track.id); out.push(c.id); }
  return [q, out];
}
/** Paste clips copied from this or another project; media travels with them. */
export function paste(p: Project, data: { clips: Clip[]; media: Record<string, Media> }, at: number): [Project, string[]] {
  const s = Math.min(...data.clips.map((c) => c.start));
  let q: Project = { ...p, media: { ...data.media, ...p.media } };
  const out: string[] = [];
  for (const c of data.clips) { const n = { ...c, id: uid('c'), start: at + c.start - s, fx: c.fx.map((x) => ({ ...x, id: uid('f') })) }; q = place(q, n); out.push(n.id); }
  return [q, out];
}
/** Change project frame rate, keeping every clip at the same time in seconds. */
export function setFps(p: Project, fps: Rational): Project {
  const k = fpsOf(fps) / fpsOf(p.settings.fps);
  if (k === 1) return p;
  const an = (a: Anim): Anim => (typeof a === 'number' ? a : { k: isKeyed(a) ? a.k.map((x) => ({ ...x, t: Math.round(x.t * k) })).filter((x, i, l) => !i || x.t !== l[i - 1].t) : a.k, ...(a.x ? { x: a.x.map((m) => ({ ...m, f: m.f * k, o: m.o * k })) } : {}) });
  const all = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).map(([key, v]) => [key, v && typeof v === 'object' && !Array.isArray(v) && 'k' in v ? an(v as Anim) : v])) as T;
  return tidy({
    ...p, settings: { ...p.settings, fps }, markers: p.markers.map((m) => ({ ...m, t: Math.round(m.t * k) })), inOut: p.inOut ? [Math.round(p.inOut[0] * k), Math.round(p.inOut[1] * k)] : null,
    tracks: p.tracks.map((t) => ({
      ...t, trans: t.trans.map((r) => ({ ...r, dur: Math.max(2, Math.round(r.dur * k)) })),
      clips: t.clips.map((c) => {
        const start = Math.round(c.start * k), end = Math.max(start + 1, Math.round((c.start + c.dur) * k));
        return { ...c, start, dur: end - start, tf: all(c.tf), masks: c.masks.map((m) => ({ ...all(m), ...(m.path ? { path: m.path.map((q) => ({ ...q, t: Math.round(q.t * k) })) } : {}) })), ...(c.shape ? { shape: all(c.shape) } : {}), ...(c.cam ? { cam: all(c.cam) } : {}), audio: { ...all(c.audio), fadeIn: Math.round(c.audio.fadeIn * k), fadeOut: Math.round(c.audio.fadeOut * k) },
          fx: c.fx.map((f) => ({ ...f, at: Math.round(f.at * k), dur: Math.round(f.dur * k), mix: an(f.mix), ops: f.ops.map((o) => ({ ...o, p: all(o.p) })) })) };
      }),
    })),
  });
}

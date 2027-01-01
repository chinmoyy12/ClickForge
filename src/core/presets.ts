/** Preset library and the one-click application system. Applying is transactional: it either returns a valid new project or throws with a reason. */
import { FX } from '../gl/fx';
import { TR } from '../gl/transitions';
import { find, hasSource, isVisual, mapClip, mapTrack, maxTransition, place, setSpeed, tidy } from './ops';
import { defStyle, defTextAnim, newClip, uid, validate } from './project';
import { constSpeed, curve, fpsOf } from './speed';
import { TICKS, type Anim, type AudioFx, type Clip, type Ease, type FxInst, type Media, type ParamValue, type Preset, type PresetCat, type PresetValue, type Project, type SpeedPoint, type Transition } from './types';

export class ApplyError extends Error {}
export type Ctx = { selection: string[]; cut?: string; playhead: number };
export type Applied = { project: Project; message: string; select?: string[]; selectCut?: string };
export const CATS: { id: PresetCat; name: string; one: string }[] = [
  { id: 'video', name: 'Effects', one: 'effect' }, { id: 'transition', name: 'Transitions', one: 'transition' }, { id: 'color', name: 'Colour', one: 'look' },
  { id: 'text', name: 'Text', one: 'text style' }, { id: 'speed', name: 'Speed', one: 'speed curve' }, { id: 'audio', name: 'Audio', one: 'audio effect' },
];

export class Library {
  all: Preset[] = []; private map = new Map<string, Preset>(); private hay = new Map<string, string>();
  load(list: Preset[]) { for (const p of list) { if (checkPreset(p).length) continue; const i = this.all.findIndex((x) => x.id === p.id); if (i >= 0) this.all[i] = p; else this.all.push(p); this.map.set(p.id, p); this.hay.set(p.id, `${p.name} ${p.fam} ${p.cat} ${p.tags.join(' ')} ${p.desc}`.toLowerCase()); } }
  remove(id: string) { this.all = this.all.filter((p) => p.id !== id); this.map.delete(id); }
  get(id: string) { return this.map.get(id); }
  /** Every word must match somewhere; name matches rank first, then tags, then descriptions. */
  search(q: string, from: Preset[] = this.all): Preset[] {
    const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!words.length) return from;
    const out: [number, Preset][] = [];
    for (const p of from) {
      const h = this.hay.get(p.id) ?? ''; let s = 0;
      for (const w of words) { if (!h.includes(w)) { s = -1; break; } const n = p.name.toLowerCase(); s += n === q.toLowerCase() ? 100 : n.startsWith(w) ? 12 : n.includes(w) ? 8 : p.tags.some((t) => t.startsWith(w)) ? 5 : p.fam.toLowerCase().includes(w) ? 3 : 1; }
      if (s >= 0) out.push([s + (p.trend ? 0.5 : 0), p]);
    }
    return out.sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  }
}
/** Schema check for presets coming from files. */
export function checkPreset(p: Preset): string[] {
  const e: string[] = [];
  if (!p || typeof p.id !== 'string' || !p.id) return ['preset has no id'];
  if (!p.name) e.push('no name'); if (!CATS.some((c) => c.id === p.cat)) e.push(`unknown category ${p.cat}`);
  const ops = [...(p.fx ?? []), ...(p.text?.fx ?? []), ...(p.speed?.fx ?? [])];
  for (const o of ops) { const d = FX[o.fx]; if (!d) { e.push(`unknown effect ${o.fx}`); continue; } for (const k of Object.keys(o.p)) if (!d.ps.some((x) => x.k === k)) e.push(`${o.fx} has no parameter ${k}`); }
  if (p.cat === 'transition') { const d = p.tr && TR[p.tr.fx]; if (!d) e.push('unknown transition'); else for (const k of Object.keys(p.tr!.p)) if (k !== 'seed' && !d.ps.some((x) => x.k === k)) e.push(`${p.tr!.fx} has no parameter ${k}`); }
  if ((p.cat === 'video' || p.cat === 'color') && !p.fx?.length) e.push('no effect steps');
  if (p.cat === 'text' && !p.text) e.push('no text data'); if (p.cat === 'speed' && !p.speed?.points?.length) e.push('no speed curve'); if (p.cat === 'audio' && !p.audio) e.push('no audio data');
  return e;
}

/** Turn preset time (seconds or clip fraction) into clip keyframes. */
export function bake(v: PresetValue, dur: number, fps: number): ParamValue {
  if (typeof v !== 'object' || Array.isArray(v)) return Array.isArray(v) ? [...v] : v;
  const at = (t: number) => (v.u === 'c' ? t * dur : v.u === 'e' ? dur - t * fps : t * fps);
  const keys = v.k.map(([t, x, e]) => ({ t: Math.round(at(t)), v: x, e: (e ?? 'linear') as Ease })).sort((a, b) => a.t - b.t);
  return { k: keys.filter((x, i) => !i || x.t !== keys[i - 1].t) };
}
export function makeFx(p: Preset, clipDur: number, fps: number, ops = p.fx!): FxInst {
  const dur = p.dur ? Math.min(clipDur, Math.max(2, Math.round(p.dur * fps))) : 0;
  return { id: uid('f'), presetId: p.id, name: p.name, on: true, mix: p.intensity ?? 1, at: 0, dur, ops: ops.map((o) => ({ fx: o.fx, p: Object.fromEntries(Object.entries(o.p).map(([k, v]) => [k, bake(v, dur || clipDur, fps)])) })) };
}
/** Speed points for a preset, rebuilt around the project's beat markers when the preset asks for them. */
export function speedPoints(pr: Preset, p: Project, clip: Clip): SpeedPoint[] {
  const s = pr.speed!, base: SpeedPoint[] = s.points.map(([t, v, e]) => ({ t, v, e: e ?? 'linear' }));
  if (!s.beat) return base;
  const fps = fpsOf(p.settings.fps), beats = p.markers.filter((m) => m.kind === 'beat' && m.t >= clip.start).map((m) => (m.t - clip.start) / fps);
  if (beats.length < 2) return base;
  const hi = Math.max(...s.points.map((x) => x[1])), lo = Math.min(...s.points.map((x) => x[1])), src = clip.srcLen / TICKS;
  let D = clip.dur / fps, pts = base;
  // the curve sets the clip length and the length sets which beats fall inside, so settle it in a few passes
  for (let i = 0; i < 8; i++) {
    const cuts = [0, ...beats.filter((b) => b > 0.05 && b < D - 0.05), D], out: SpeedPoint[] = [];
    for (let j = 0; j < cuts.length - 1; j++) {
      const a = cuts[j] / D, z = cuts[j + 1] / D;
      if (s.beat === 'step') out.push({ t: a, v: j % 2 ? lo : hi, e: 'hold' }); else { out.push({ t: a, v: hi, e: 'out' }); if (z - a > 0.004) out.push({ t: z - 0.0005, v: lo, e: 'hold' }); }
    }
    out.push({ t: 1, v: out[out.length - 1].v, e: 'linear' }); pts = out;
    const d = src / curve(pts).range; if (Math.abs(d - D) < 0.002) break; D = D * 0.3 + d * 0.7;
  }
  return pts;
}

/** The cut nearest to a frame: [track, left clip, right clip]. */
export function nearestCut(p: Project, frame: number, sel: string[] = []): { trackId: string; a: Clip; b: Clip } | null {
  let best: { trackId: string; a: Clip; b: Clip } | null = null, bd = Infinity;
  for (const t of p.tracks) if (t.kind === 'video' && !t.locked) for (let i = 1; i < t.clips.length; i++) {
    const a = t.clips[i - 1], b = t.clips[i]; if (a.start + a.dur !== b.start) continue;
    const d = Math.abs(b.start - frame) - (sel.includes(b.id) ? 1e6 : 0) - (sel.includes(a.id) ? 5e5 : 0);
    if (d < bd) { bd = d; best = { trackId: t.id, a, b }; }
  }
  return best;
}
/** Clips a preset can act on: the selection when it fits, otherwise the clip under the playhead. */
export function targets(p: Project, pr: Preset, ctx: Ctx): Clip[] {
  const ok = (c: Clip) => fits(p, pr, c) === null, sel = ctx.selection.map((i) => find(p, i)).filter((f) => f && !f.track.locked).map((f) => f!.clip);
  if (sel.length) return sel.filter(ok);
  const here: Clip[] = [];
  for (const t of p.tracks) if (!t.locked && !t.hidden) for (const c of t.clips) if (ctx.playhead >= c.start && ctx.playhead < c.start + c.dur && ok(c)) here.push(c);
  if (pr.cat === 'video' || pr.cat === 'color') return here.filter((c) => c.kind !== 'text').slice(-1);
  return here.slice(0, 1);
}
/** Null when compatible, otherwise the reason in plain words. */
export function fits(p: Project, pr: Preset, c: Clip): string | null {
  switch (pr.cat) {
    case 'video': case 'color': return isVisual(c) ? null : 'Effects and looks need a video, image or text clip.';
    case 'speed': return hasSource(c) ? null : 'Speed curves need a video or audio clip.';
    case 'text': return c.kind === 'text' ? null : 'Text styles need a text clip.';
    case 'audio': return pr.audio?.sfx ? null : c.kind === 'audio' || c.kind === 'sfx' || (c.kind === 'video' && !!p.media[c.mediaId!]?.hasAudio) ? null : 'This clip has no sound.';
    default: return null;
  }
}
const locked = (p: Project, ids: string[]) => ids.some((i) => find(p, i)?.track.locked);

export function applyPreset(p: Project, pr: Preset, ctx: Ctx): Applied {
  const bad = checkPreset(pr); if (bad.length) throw new ApplyError(`${pr.name} is damaged: ${bad[0]}.`);
  const r = apply(p, pr, ctx), q = tidy(r.project), errs = validate(q);
  if (errs.length) throw new ApplyError(`${pr.name} was not applied because it would break the timeline: ${errs[0]}.`);
  return { ...r, project: q };
}
function apply(p: Project, pr: Preset, ctx: Ctx): Applied {
  const fps = fpsOf(p.settings.fps);
  if (ctx.selection.length && locked(p, ctx.selection) && pr.cat !== 'transition' && !pr.audio?.sfx) throw new ApplyError('That track is locked. Unlock it to make changes.');
  if (pr.cat === 'transition') {
    const cut = ctx.cut ? cutById(p, ctx.cut) : nearestCut(p, ctx.playhead, ctx.selection);
    if (!cut) throw new ApplyError('Transitions go between two clips that touch. Place clips side by side, or close the gap between them.');
    const old = p.tracks.find((t) => t.id === cut.trackId)!.trans, others = old.filter((x) => !(x.a === cut.a.id && x.b === cut.b.id));
    const want = Math.max(2, Math.round(pr.dur * fps)), max = maxTransition(cut.a, cut.b, others);
    if (max < 2) throw new ApplyError('These clips are too short for a transition. Make either one longer first.');
    const dur = Math.min(want, max);
    const tr: Transition = { id: uid('r'), presetId: pr.id, name: pr.name, a: cut.a.id, b: cut.b.id, dur, ease: pr.tr!.ease, mix: 1, fx: pr.tr!.fx, p: Object.fromEntries(Object.entries(pr.tr!.p).map(([k, v]) => [k, bake(v, dur, fps)])), audioFade: true };
    return { project: mapTrack(p, cut.trackId, (t) => ({ ...t, trans: [...others, tr] })), selectCut: tr.id, message: dur < want ? `${pr.name} added, shortened to ${(dur / fps).toFixed(2)} s to fit these clips` : `${pr.name} added` };
  }
  if (pr.audio?.sfx) {
    const d = pr.audio.sfx.p.dur ?? 0.8, tail = (pr.audio.sfx.p.tail ?? 0.2) > 0.05 ? 0.6 : 0.05;
    const c = newClip('sfx', pr.name, Math.round(ctx.playhead), Math.max(1, Math.round((d + tail) * fps)), { sfx: { type: pr.audio.sfx.type, p: { ...pr.audio.sfx.p }, seed: Math.floor(Math.random() * 1e6) } });
    return { project: place(p, c), select: [c.id], message: `${pr.name} placed at the playhead` };
  }
  const tg = targets(p, pr, ctx);
  if (!tg.length) {
    if (pr.cat === 'text') { const c = textClip(p, pr, ctx.playhead); return { project: place(p, c), select: [c.id], message: `${pr.name} added at the playhead` }; }
    const c = ctx.selection.map((i) => find(p, i)?.clip).find(Boolean);
    throw new ApplyError((c && fits(p, pr, c)) || (pr.cat === 'audio' ? 'Select a clip that has sound, then choose an audio effect.' : 'Select a clip, or move the playhead over one, then choose a preset.'));
  }
  let q = p;
  for (const c of tg) {
    if (pr.cat === 'video') q = mapClip(q, c.id, (x) => ({ ...x, fx: [...x.fx, makeFx(pr, x.dur, fps)] }));
    // a clip has one look at a time, applied before its effects; choosing another replaces it
    else if (pr.cat === 'color') q = mapClip(q, c.id, (x) => ({ ...x, fx: [{ ...makeFx(pr, x.dur, fps), id: uid('look') }, ...x.fx.filter((f) => !f.id.startsWith('look'))] }));
    else if (pr.cat === 'text') q = mapClip(q, c.id, (x) => ({ ...x, name: x.name, text: { text: x.text!.text, style: { ...defStyle(), ...pr.text!.style }, anim: { ...defTextAnim(), ...pr.text!.anim }, presetId: pr.id }, fx: [...x.fx.filter((f) => !f.id.startsWith('txt')), ...(pr.text!.fx ? [{ ...makeFx(pr, x.dur, fps, pr.text!.fx), id: uid('txt') }] : [])] }));
    else if (pr.cat === 'speed') {
      const now = find(q, c.id)!.clip, pts = speedPoints(pr, q, now);
      q = setSpeed(q, c.id, { points: pts, retime: pr.speed!.retime, blur: pr.speed!.blur, keepPitch: pr.speed!.keepPitch, presetId: pr.id, name: pr.name });
      q = mapClip(q, c.id, (x) => ({ ...x, fx: [...x.fx.filter((f) => !f.id.startsWith('spd')), ...(pr.speed!.fx ? [{ ...makeFx(pr, x.dur, fps, pr.speed!.fx), id: uid('spd') }] : [])] }));
    } else if (pr.cat === 'audio') {
      const a = pr.audio!;
      if (a.duck !== undefined) { const t = find(q, c.id)!.track; q = mapTrack(q, t.id, (x) => ({ ...x, duck: a.duck! })); }
      else q = mapClip(q, c.id, (x) => {
        const au = { ...x.audio };
        if (a.fade?.in !== undefined) au.fadeIn = Math.min(Math.floor(x.dur / 2), Math.round(a.fade.in * fps)); if (a.fade?.out !== undefined) au.fadeOut = Math.min(Math.floor(x.dur / 2), Math.round(a.fade.out * fps));
        if (a.gain) au.gain = bake({ k: a.gain, u: 'c' }, x.dur, fps) as Anim;
        if (a.chain) au.fx = [...au.fx, { id: uid('a'), presetId: pr.id, name: pr.name, on: true, mix: 1, chain: a.chain.map((n) => ({ node: n.node, p: { ...n.p } })) } as AudioFx];
        return { ...x, audio: au };
      });
    }
  }
  const slow = pr.cat === 'speed' ? slowWarning(q, tg.map((c) => find(q, c.id)!.clip)) : '';
  return { project: q, select: tg.map((c) => c.id), message: `${pr.name} applied${tg.length > 1 ? ` to ${tg.length} clips` : ''}${slow}` };
}
/** Warn when a slow section has fewer source frames than the timeline needs. */
export function slowWarning(p: Project, clips: Clip[]): string {
  for (const c of clips) {
    const m: Media | undefined = c.mediaId ? p.media[c.mediaId] : undefined; if (!m || m.kind !== 'video' || c.speed.retime === 'flow') continue;
    const slowest = Math.min(...c.speed.points.map((x) => Math.abs(x.v)).filter((v) => v > 0.001)), have = fpsOf(m.fps) * slowest, need = fpsOf(p.settings.fps);
    if (have < need * 0.6) return `. This clip is ${Math.round(fpsOf(m.fps))} fps, so its slowest part shows about ${Math.max(1, Math.round(have))} real frames a second`;
  }
  return '';
}
export function cutById(p: Project, id: string) { for (const t of p.tracks) { const r = t.trans.find((x) => x.id === id); if (r) return { trackId: t.id, a: t.clips.find((c) => c.id === r.a)!, b: t.clips.find((c) => c.id === r.b)! }; const i = t.clips.findIndex((c) => c.id === id); if (i > 0 && t.clips[i - 1].start + t.clips[i - 1].dur === t.clips[i].start) return { trackId: t.id, a: t.clips[i - 1], b: t.clips[i] }; } return null; }
export function textClip(p: Project, pr: Preset | null, at: number, text?: string, secs = 3): Clip {
  const fps = fpsOf(p.settings.fps), t = pr?.text;
  const c = newClip('text', text ?? t?.sample ?? 'Your text', Math.round(at), Math.round(secs * fps), { text: { text: text ?? t?.sample ?? 'Your text', style: { ...defStyle(), ...t?.style }, anim: { ...defTextAnim(), ...t?.anim }, presetId: pr?.id } });
  if (t?.pos) { c.tf.x = t.pos[0]; c.tf.y = t.pos[1]; }
  if (t?.fx) c.fx = [{ ...makeFx(pr!, c.dur, fps, t.fx), id: uid('txt') }];
  return c;
}
/** Apply one transition to every cut on the selected (or main) track. */
export function applyToAllCuts(p: Project, prs: Preset[], trackId?: string): Applied {
  const t = p.tracks.find((x) => x.id === trackId) ?? p.tracks.find((x) => x.kind === 'video' && x.clips.length > 1);
  if (!t) throw new ApplyError('Add at least two clips side by side first.');
  let q = mapTrack(p, t.id, (x) => ({ ...x, trans: [] })), n = 0;
  for (let i = 1; i < t.clips.length; i++) { const a = t.clips[i - 1], b = t.clips[i]; if (a.start + a.dur !== b.start) continue; try { q = applyPreset(q, prs[n % prs.length], { selection: [], cut: b.id, playhead: b.start }).project; n++; } catch (e) { if (!(e instanceof ApplyError)) throw e; } }
  if (!n) throw new ApplyError('No touching clips were found on this track.');
  return { project: q, message: `${prs.length > 1 ? 'Transitions' : prs[0].name} added to ${n} cut${n > 1 ? 's' : ''}` };
}
/** Save an edited effect as a reusable preset. */
export function toPreset(name: string, f: FxInst, dur: number, fps: number): Preset {
  const conv = (v: ParamValue): PresetValue => (typeof v === 'object' && !Array.isArray(v) ? { k: v.k.map((k) => [k.t / Math.max(1, dur), k.v, k.e]), u: 'c' } : v);
  const fx = f.ops.map((o) => ({ fx: o.fx, p: Object.fromEntries(Object.entries(o.p).map(([k, v]) => [k, conv(v)])) }));
  const color = f.id.startsWith('look');
  return { id: uid('user'), v: 1, name, cat: color ? 'color' : 'video', fam: 'My presets', desc: `Saved from ${f.name}`, tags: ['custom', 'mine'], media: ['video', 'image', 'text', 'adjust', 'color'], dur: f.dur ? f.dur / fps : 0, thumb: -1, uses: fx.map((o) => o.fx), params: [], fx, intensity: typeof f.mix === 'number' ? f.mix : 1, custom: true };
}
export { constSpeed };

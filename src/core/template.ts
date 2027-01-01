/** A finished edit saved without its footage: cuts, speed, effects, text and keyframes stay, and each clip becomes a slot to fill. */
import { curve } from './speed'; import { loadProject, uid } from './project'; import { TICKS, type Clip, type Media, type Project } from './types';
export type Slot = { clip: string; kind: 'visual' | 'sound'; name: string; /** seconds of source needed at the same speed */ secs: number; mark: number };
export type Template = { format: 'clickforge-template'; version: 1; name: string; by?: string; slots: Slot[]; project: Project };
export class TemplateError extends Error {}
export function makeTemplate(p: Project, name = p.name, by = ''): Template {
  const slots: Slot[] = [], media: Project['media'] = {}; let v = 0, s = 0; const blank = (m: Media): Media => ({ ...m, path: '', size: 0, name: m.kind === 'audio' ? 'Sound' : 'Clip', missing: true });
  const order = p.tracks.flatMap((t) => t.clips).filter((c) => c.mediaId && p.media[c.mediaId]).sort((a, b) => a.start - b.start), label = new Map<string, string>(), sounds = new Map<string, string>();
  for (const c of order) { const m = p.media[c.mediaId!]; media[m.id] = blank(m); if (m.kind === 'audio') { if (!sounds.has(m.id)) sounds.set(m.id, `Sound ${++s}`); label.set(c.id, sounds.get(m.id)!); } else label.set(c.id, `Clip ${++v}`); slots.push({ clip: c.id, kind: m.kind === 'audio' ? 'sound' : 'visual', name: label.get(c.id)!, secs: +(c.srcLen / TICKS).toFixed(3), mark: c.start }); }
  const project: Project = { ...p, id: uid('p'), name, media, tracks: p.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => (label.has(c.id) ? { ...c, name: label.get(c.id)!, cut: undefined, flowMediaId: undefined } : c)) })) };
  if (!order.length && !p.tracks.some((t) => t.clips.length)) throw new TemplateError('There is nothing on the timeline to save as a template.'); return { format: 'clickforge-template', version: 1, name, by, slots, project: JSON.parse(JSON.stringify(project)) };
}
export function readTemplate(json: string): Template { let t: any; try { t = JSON.parse(json); } catch { throw new TemplateError('This template file is damaged.'); } if (t?.format !== 'clickforge-template') throw new TemplateError('This is not a ClickForge template.'); if (t.version > 1) throw new TemplateError('This template was made by a newer ClickForge. Update the app to use it.'); return { ...t, project: loadProject(JSON.stringify(t.project)) }; }
/** Put footage into the slots, in order. A list shorter than the slots is used again from the start. Returns notes about clips that had to be slowed to fit. */
export function fillTemplate(t: Template, pick: Record<string, Media | null>): { project: Project; notes: string[] } {
  let p: Project = { ...t.project, id: uid('p'), created: new Date().toISOString(), media: {} }; const notes: string[] = [], drop = new Set<string>(), used = new Map<string, number>();
  for (const s of t.slots) { const m = pick[s.clip]; if (!m) { drop.add(s.clip); continue; } p.media[m.id] = m; p = mapRaw(p, s.clip, (c) => place(c, m, s, p, notes, used)); }
  p = { ...p, tracks: p.tracks.map((k) => ({ ...k, clips: k.clips.filter((c) => !drop.has(c.id)), trans: k.trans.filter((r) => !drop.has(r.a) && !drop.has(r.b)) })) }; return { project: p, notes };
}
const mapRaw = (p: Project, id: string, f: (c: Clip) => Clip): Project => ({ ...p, tracks: p.tracks.map((t) => (t.clips.some((c) => c.id === id) ? { ...t, clips: t.clips.map((c) => (c.id === id ? f(c) : c)) } : t)) });
function place(c: Clip, m: Media, s: Slot, p: Project, notes: string[], used: Map<string, number>): Clip {
  const base: Clip = { ...c, kind: m.kind === 'image' ? 'image' : m.kind, mediaId: m.id, name: m.name.replace(/\.[^.]+$/, '') }; if (m.kind === 'image') return { ...base, srcIn: 0, srcLen: TICKS * 4, speed: { ...c.speed, points: [{ t: 0, v: 1, e: 'linear' }, { t: 1, v: 1, e: 'linear' }], retime: 'sample' } };
  const still = curve(c.speed.points).range < 1e-6, need = still ? TICKS / 30 : Math.round(s.secs * TICKS); if (m.kind === 'audio') return { ...base, srcIn: Math.min(c.srcIn, Math.max(0, m.dur - need)), srcLen: Math.min(need, m.dur), ...(need > m.dur ? { dur: Math.max(1, Math.round(c.dur * (m.dur / need))) } : {}) };
  if (need >= m.dur) { notes.push(`${m.name} is shorter than its slot, so it plays slower.`); return { ...base, srcIn: 0, srcLen: m.dur, speed: m.dur < need * 0.95 && c.speed.retime === 'sample' ? { ...c.speed, retime: 'flow' } : c.speed }; }
  /* skip the first moments, which are often shaky, and move on when a clip is used again */ const n = used.get(m.id) ?? 0, free = m.dur - need; used.set(m.id, n + 1); void p; return { ...base, srcIn: Math.round(free * ((0.25 + n * 0.37) % 1)), srcLen: need };
}


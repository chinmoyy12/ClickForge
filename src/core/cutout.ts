/** What to build once a person has been separated from the background. */
import * as ops from './ops';
import { textClip } from './presets';
import { newTrack, uid } from './project';
import { onTop, type UiTool } from './tools';
import type { Clip, Cut, FxInst, Media, Op, Project } from './types';

const fx = (name: string, o: [string, Record<string, any>][]): FxInst => ({ id: uid('f'), name, on: true, mix: 1, at: 0, dur: 0, ops: o.map(([f, p]): Op => ({ fx: f, p })) });
/** A copy of the clip holding only the person, placed directly above everything it overlaps. */
const lift = (c: Clip, cut: Cut, name: string, f: FxInst[] = []): Clip => ({ ...c, id: uid('c'), name, cut, audio: { ...c.audio, mute: true }, fx: [...c.fx.map((x) => ({ ...x, id: `${x.id.split('_')[0]}_${uid('p')}` })), ...f] });
export function applyCut(p0: Project, id: string, matte: Media, from: number, mode: UiTool): { project: Project; select: string[] } {
  let p: Project = { ...p0, media: { ...p0.media, [matte.id]: matte } }; const c = ops.find(p, id)!.clip, cut: Cut = { mediaId: matte.id, from, keep: 'person', grow: 0, soft: 0.35 }, below = (f: FxInst) => { p = ops.mapClip(p, id, (q) => ({ ...q, fx: [...q.fx, f] })); }, top = (n: Clip) => { p = onTop(p, n); return n.id; };
  switch (mode) {
    case 'person': case 'person-off': p = ops.mapClip(p, id, (q) => ({ ...q, cut: { ...cut, keep: mode === 'person' ? 'person' : 'background' } })); return { project: p, select: [id] };
    case 'behind': {
      const titles = p.tracks.filter((t) => t.kind === 'text').flatMap((t) => t.clips).filter((t) => t.start < c.start + c.dur && t.start + t.dur > c.start); const sel: string[] = titles.map((t) => t.id); if (!titles.length) { const t = textClip(p, null, c.start, 'TITLE'); t.dur = c.dur; t.text!.style = { ...t.text!.style, size: 330, font: 'Anton', caps: true }; t.tf.y = -0.16; p = ops.place(p, t); sel.push(t.id); }
      // the person needs a video track above every title track
      const last = p.tracks.reduce((a, t, i) => (t.kind === 'text' ? i : a), -1), up = p.tracks.findIndex((t, i) => i > last && t.kind === 'video' && !t.locked && ops.freeAt(t, c.start, c.dur)), n = lift(c, cut, `${c.name} person`); if (up >= 0) p = ops.place(p, n, p.tracks[up].id); else { const t = newTrack('video', 'In front'); p = { ...p, tracks: [...p.tracks.slice(0, last + 1), { ...t, clips: [n] }, ...p.tracks.slice(last + 1)] }; } return { project: ops.tidy(p), select: sel };
    }
    case 'bg-blur': below(fx('Blur background', [['blur', { radius: 40 }]])); return { select: [top({ ...lift(c, cut, `${c.name} person`) })], project: p };
    case 'bg-mono': below(fx('Grey background', [['grade', { mono: 1, exposure: -0.35 }]])); return { select: [top(lift(c, cut, `${c.name} person`))], project: p };
    case 'bg-colour': below(fx('Background colour', [['ramp', { a: '#ffb35c', b: '#ff5f7e', mode: 0, amount: 1, scatter: 0.2 }]])); return { select: [id, top(lift(c, cut, `${c.name} person`))].reverse(), project: p };
    case 'person-line': return { select: [top(lift(c, cut, `${c.name} sticker`, [fx('Sticker outline', [['dropShadow', { amount: 0.45, radius: 24, outline: 14, color: '#ffffff' }]])]))], project: p };
    case 'person-glow': { const g = { ...lift(c, cut, `${c.name} glow`, [fx('Glow', [['ramp', { a: '#5ad1ff', b: '#b06bff', mode: 0, amount: 1 }], ['choke', { grow: 0.9, soft: 0.6, radius: 40 }], ['blur', { radius: 60 }]])]), blend: 'screen' as const }; top(g); return { select: [top(lift(c, cut, `${c.name} person`))], project: p }; }
    default: throw new Error(`Unknown cut-out ${mode}`);
  }
}

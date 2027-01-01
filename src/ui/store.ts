import { create } from 'zustand';
import { ApplyError, applyPreset, Library, type Ctx } from '../core/presets';
import { newProject, saveProject, validate } from '../core/project';
import { find, tidy } from '../core/ops';
import { ToolError, type UiTool } from '../core/tools';
import type { Clip, Media, Preset, Project } from '../core/types';
import type { Api, ExportEvent, Settings } from '../main/api';
declare global { interface Window { cf: Api } }
export const cf = window.cf;
export type Section = 'media' | 'edits' | 'trending' | 'video' | 'transition' | 'color' | 'text' | 'speed' | 'audio' | 'saved' | 'tools';
export type Tab = 'basic' | 'look' | 'effects' | 'speed' | 'sound' | 'mask' | 'text' | 'shape';
export type Toast = { id: number; kind: 'ok' | 'warn' | 'error'; text: string; action?: { label: string; run: () => void } };
/** A tool that is waiting for clicks in the monitor. `pts` holds six numbers a corner for the pen, two a point for the tracker. */
export type Draw = { mode: UiTool; pts: number[]; clipId?: string };
type Hist = { p: Project; label: string };
export type State = {
  lookDown: boolean; /** Demo clips came with this copy */ demo: boolean; /** Goes up when the rendered preview changes */ renderRev: number; rendering: { done: number; total: number; at: number; auto: boolean; fps: number } | null; replay: number;
  project: Project; past: Hist[]; future: Hist[]; path: string | null; savedRef: Project | null; savedAt: number; autosavedAt: number; coalesce: string | null; coalesceAt: number;
  sel: string[]; cut: string | null; playhead: number; playing: boolean; zoom: number; snap: boolean; ripple: boolean; loop: boolean; compare: boolean; compareX: number; guides: 'none' | 'safe' | 'thirds'; quality: 'auto' | 1080 | 540 | 270; tool: 'select' | 'blade' | 'slip';
  section: Section; tab: Tab; workspace: 'edit' | 'colour' | 'sound'; query: string; graph: boolean; dialog: 'template' | null | 'export' | 'project' | 'palette' | 'settings' | 'shortcuts' | 'montage' | 'captions'; styleId: string | null; toasts: Toast[]; lib: Library; libRev: number; settings: Settings; jobs: Record<string, ExportEvent>;
  proxy: Record<string, { p: number; error?: string }>; peaks: Record<string, Uint8Array>; perf: { fps: number; ms: number; drop: number }; busy: string | null; clipboard: { clips: Clip[]; media: Record<string, Media> } | null; attrs: Clip | null; preview: Preset | null;
  draw: Draw | null; maskSel: string | null; keys: boolean; work: { label: string; p: number } | null; recording: boolean; /** One row a clip, with switches and keyframes */ layers: boolean; template: unknown;
};
export const useStore = create<State>(() => ({
  lookDown: false, demo: false, renderRev: 0, rendering: null, replay: 0,
  project: newProject(), past: [], future: [], path: null, savedRef: null, savedAt: 0, autosavedAt: 0, coalesce: null, coalesceAt: 0, sel: [], cut: null, playhead: 0, playing: false, zoom: 4, snap: true, ripple: true, loop: false, compare: false, compareX: 0.5, guides: 'none', quality: 'auto', tool: 'select',
  recording: false, layers: false, template: null, section: 'edits', tab: 'basic', workspace: 'edit', query: '', graph: false, dialog: null, styleId: null, toasts: [], lib: new Library(), libRev: 0, settings: { proxy: 720, favourites: [], recent: [], used: {}, recentFiles: [], hw: 'none', tips: true, volume: 1, look: 'auto', top: 1080, bgRender: true, exportPresets: [], intro: '' }, jobs: {}, proxy: {}, peaks: {}, perf: { fps: 0, ms: 0, drop: 0 }, busy: null, clipboard: null, attrs: null, preview: null, draw: null, maskSel: null, keys: false, work: null,
}));
export const get = useStore.getState, set = useStore.setState;
let tid = 0;
export function toast(text: string, kind: Toast['kind'] = 'ok', action?: Toast['action']) { const id = ++tid; set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text && (kind !== 'ok' || t.kind !== 'ok')), { id, kind, text, action }].slice(-2) })); setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'ok' ? 3200 : 7000); }
export const fail = (e: unknown) => { const m = e instanceof Error ? e.message : String(e); const soft = e instanceof ApplyError || e instanceof ToolError; if (!soft) cf.log('warn', e instanceof Error ? e.stack ?? m : m); toast(m, soft ? 'warn' : 'error'); };

/** The only way the project changes. The edit runs on a copy; if it throws or fails validation nothing is kept. Same `key` within a second merges into one undo step. */
export function commit(label: string, fn: (p: Project) => Project, key: string | null = null, extra: Partial<State> = {}): boolean {
  const s = get();
  try {
    const next = tidy(fn(s.project)); if (next === s.project) return false; const errs = validate(next); if (errs.length) throw new Error(`That edit was undone because it would break the timeline: ${errs[0]}.`);
    const merge = key !== null && s.coalesce === key && Date.now() - s.coalesceAt < 1200; const alive = (i: string) => !!find(next, i);
    set({ project: next, past: merge ? s.past : [...s.past, { p: s.project, label }], future: [], coalesce: key, coalesceAt: Date.now(), sel: (extra.sel ?? s.sel).filter(alive), cut: s.cut && next.tracks.some((t) => t.trans.some((r) => r.id === s.cut)) ? s.cut : null, ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== 'sel')) }); return true;
  } catch (e) { fail(e); return false; }
}
const jump = (from: 'past' | 'future') => { const s = get(), l = s[from]; if (!l.length) return; const h = l[l.length - 1]; const other = { p: s.project, label: h.label }; set({ project: h.p, past: from === 'past' ? s.past.slice(0, -1) : [...s.past, other], future: from === 'past' ? [...s.future, other] : s.future.slice(0, -1), coalesce: null, sel: s.sel.filter((i) => find(h.p, i)), cut: null }); };
export const undo = () => { const l = get().past; if (l.length) { const n = l[l.length - 1].label; jump('past'); toast(`Undid: ${n}`); } };
export const redo = () => { const l = get().future; if (l.length) { const n = l[l.length - 1].label; jump('future'); toast(`Redid: ${n}`); } };
export const isDirty = (s: State) => s.project !== s.savedRef && (s.past.length > 0 || s.savedRef !== null) && s.project.tracks.some((t) => t.clips.length);
/** The playhead for panels: exact when paused, a few times a second while playing, so playback never redraws whole panels. */
export const calmPh = (s: State) => (s.playing ? s.playhead - (s.playhead % 6) : s.playhead);
export const saveSettings = (p: Partial<Settings>) => { set((s) => ({ settings: { ...s.settings, ...p } })); void cf.saveSettings(p); };
export const clipOf = (s: State) => (s.sel.length ? find(s.project, s.sel[s.sel.length - 1])?.clip ?? null : null);

const SECTION_TAB: Partial<Record<string, Tab>> = { video: 'effects', color: 'look', speed: 'speed', audio: 'sound', text: 'text' };
/** One-click apply, used by cards, drag and drop, the command palette and recents. */
export function apply(pr: Preset, ctx?: Partial<Ctx>): boolean {
  const s = get(); let msg = '', sel: string[] | undefined, cut: string | undefined;
  const ok = commit(pr.name, (p) => { const cutAt = s.cut ? p.tracks.flatMap((t) => t.trans).find((r) => r.id === s.cut)?.b : undefined; const r = applyPreset(p, pr, { selection: ctx?.selection ?? s.sel, cut: ctx?.cut ?? (pr.cat === 'transition' ? cutAt : undefined), playhead: ctx?.playhead ?? s.playhead }); msg = r.message; sel = r.select; cut = r.selectCut; return r.project; });
  if (!ok) return false;
  set({ ...(cut ? { cut, sel: [] } : sel ? { sel, cut: null } : {}), ...(SECTION_TAB[pr.cat] && !pr.audio?.sfx ? { tab: SECTION_TAB[pr.cat]! } : {}) });
  // a new title starts invisible while it animates in, so show it settled
  if (pr.cat === 'text' && sel?.length === 1) { const c = find(get().project, sel[0])?.clip, r = get().project.settings.fps; if (c && !find(s.project, c.id)) set({ playhead: c.start + Math.min(c.dur >> 1, Math.round(((c.text?.anim.inDur ?? 0) * r.n) / r.d) + 6) }); }
  saveSettings({ recent: [pr.id, ...s.settings.recent.filter((x) => x !== pr.id)].slice(0, 40), used: { ...s.settings.used, [pr.id]: (s.settings.used[pr.id] ?? 0) + 1 } });
  toast(msg, msg.includes('real frames') ? 'warn' : 'ok', { label: 'Undo', run: undo }); return true;
}
export function toggleFav(id: string) { const f = get().settings.favourites; saveSettings({ favourites: f.includes(id) ? f.filter((x) => x !== id) : [id, ...f] }); }
export const json = () => saveProject(get().project);

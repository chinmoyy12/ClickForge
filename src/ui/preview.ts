/** Live previews for preset cards: the real preset applied to your selected clip (or a sample scene) in a tiny project, drawn by the real engine. */
import { SR } from '../audio/dsp'; import { renderAudio } from './sound'; import { applyPreset } from '../core/presets'; import { newClip, newProject, projectEnd } from '../core/project'; import { TICKS, type Clip, type Media, type Preset, type Project } from '../core/types'; import { Engine, type FrameProvider } from '../gl/engine'; import { sceneFor, sceneMedia, SceneProvider, useStills } from '../gl/sceneprov';
import { player } from './player'; import { clipOf, get } from './store';
const W = 216, H = 270; void useStills('./stills.webp');
class Mixed implements FrameProvider { scene = new SceneProvider(W, H, 90); get(m: Media, i: number) { return m.builtin ? this.scene.get(m, i) : player.prov.get(m, i); } }
class Previewer {
  private eng: Engine | null = null; private prov: Mixed | null = null; private raf = 0; private cur: string | null = null; private actx: AudioContext | null = null; private node: AudioBufferSourceNode | null = null; private sounds = new Map<string, AudioBuffer>();
  build(pr: Preset, n: number): Project {
    const p = newProject('preview', W, H), s = get(), sel = clipOf(s), src = sel && (sel.kind === 'video' || sel.kind === 'image') ? sel : null, um = src?.mediaId ? s.project.media[src.mediaId] : null; const secs = pr.cat === 'transition' ? 1.1 : pr.cat === 'speed' ? 3 : 2.4, scenes = sceneFor(pr.cat, pr.fam, n); let at = 0;
    const count = pr.cat === 'transition' ? 2 : 1; for (let i = 0; i < count; i++) { const f = Math.round(secs * 30); let c: Clip; if (um && !um.missing && i === 0) { p.media[um.id] = um; c = newClip(um.kind, 'you', at, f, { mediaId: um.id, srcIn: src!.srcIn, srcLen: Math.min(src!.srcLen, Math.round(secs * TICKS)) }); if (um.kind === 'video' && c.srcLen < secs * TICKS * 0.99) c.speed = { ...c.speed, points: c.speed.points.map((x) => ({ ...x, v: c.srcLen / (secs * TICKS) })) }; } else { const id = scenes[i % scenes.length]; p.media[`m_${id}`] = sceneMedia(id, W, H); c = newClip('video', id, at, f, { mediaId: `m_${id}`, srcIn: TICKS / 2, srcLen: Math.round(secs * TICKS) }); } p.tracks[0].clips.push(c); at += f; }
    const first = p.tracks[0].clips[0]; return applyPreset(p, pr, { selection: pr.cat === 'text' || pr.cat === 'transition' ? [] : [first.id], playhead: pr.cat === 'transition' ? first.dur : 0 }).project;
  }
  start(pr: Preset, n: number, cv: HTMLCanvasElement, onPos?: (t: number) => void) {
    this.stop(); this.cur = pr.id; if (pr.cat === 'audio') return; if (!this.eng) { this.eng = new Engine(document.createElement('canvas'), { preserve: true, maxTex: 24 }); this.eng.resize(W, H); this.prov = new Mixed(); }
    let p: Project; try { p = this.build(pr, n); } catch { return; } const c = cv.getContext('2d')!, end = projectEnd(p), t0 = performance.now(); let last = -1;
    const from = pr.cat === 'transition' ? Math.round(end / 2 - Math.max(12, p.tracks[0].trans[0]?.dur ?? 20) * 0.5 - 9) : 0, len = pr.cat === 'transition' ? end - 2 * from : end;
    const go = () => { if (this.cur !== pr.id) return; const f = from + (Math.floor(((performance.now() - t0) / 1000) * 30) % len); if (f !== last) { last = f; try { const list = [0, 1, 2, 3, 4].flatMap((d) => Engine.needs(p, Math.min(end - 1, f + d))).filter((x) => !x.media.builtin); if (list.length) player.prov.want(list); const t = this.eng!.render(p, f, this.prov!); if (!this.eng!.missed.length) { this.eng!.present(t); c.drawImage(this.eng!.canvas as HTMLCanvasElement, 0, 0, cv.width, cv.height); } onPos?.(f / end); } catch { this.cur = null; return; } } this.raf = requestAnimationFrame(go); }; go();
  }
  stop() { this.cur = null; cancelAnimationFrame(this.raf); if (this.node) { try { this.node.stop(); } catch { /* already ended */ } this.node = null; } }
  /** Hear an audio preset on a synthesised phrase. */
  async hear(pr: Preset) { this.stop(); this.cur = pr.id; const c = (this.actx ??= new AudioContext({ sampleRate: SR })); await c.resume(); let b = this.sounds.get(pr.id); if (!b) { await new Promise((r) => setTimeout(r)); const s = renderAudio(pr); b = c.createBuffer(2, s[0].length, SR); b.copyToChannel(s[0] as Float32Array<ArrayBuffer>, 0); b.copyToChannel(s[1] as Float32Array<ArrayBuffer>, 1); this.sounds.set(pr.id, b); } if (this.cur !== pr.id) return; const n = c.createBufferSource(); n.buffer = b; n.connect(c.destination); n.start(); this.node = n; }
}
export const previewer = new Previewer();

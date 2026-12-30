/** Frame provider and tiny projects built on the procedural scenes: card previews and tests. */
import { newClip, newProject } from '../core/project';
import { TICKS, type Media, type Project } from '../core/types';
import type { FrameProvider } from './engine';
import { SceneRenderer } from './scenes';
export class SceneProvider implements FrameProvider {
  r = new SceneRenderer(); cache = new Map<string, HTMLCanvasElement>();
  constructor(public w: number, public h: number, private max = 160) {}
  get(m: Media, i: number) { const k = `${m.builtin}:${i}`; let c = this.cache.get(k); if (!c) { const s = this.r.draw(m.builtin!, i / (m.fps.n / m.fps.d), this.w, this.h); if (this.cache.size > this.max) { const o = this.cache.keys().next().value!; c = this.cache.get(o)!; this.cache.delete(o); } else c = document.createElement('canvas'); c.width = this.w; c.height = this.h; c.getContext('2d')!.drawImage(s, 0, 0); this.cache.set(k, c); } return { src: { key: k, w: this.w, h: this.h, bitmap: c }, exact: true }; }
}
export const sceneMedia = (id: string, w: number, h: number, secs = 8, fps = 30): Media => ({ id: `m_${id}`, kind: 'video', name: id, path: '', size: 0, dur: secs * TICKS, w, h, fps: { n: fps, d: 1 }, frames: secs * fps, hasAudio: false, channels: 0, sampleRate: 0, vcodec: 'scene', acodec: '', vfr: false, hdr: false, alpha: false, builtin: id });
export function sceneProject(w: number, h: number, ids: string[], secs = 3): Project { const p = newProject('preview', w, h); let at = 0; const n = Math.round(secs * 30); for (const id of ids) { p.media[`m_${id}`] = sceneMedia(id, w, h); p.tracks[0].clips.push(newClip('video', id, at, n, { mediaId: `m_${id}`, srcIn: TICKS, srcLen: Math.round(secs * TICKS) })); at += n; } return p; }
/** Which scene shows a preset off best. */
export function sceneFor(cat: string, fam: string, n: number): string[] {
  const s = ['figure', 'cafe', 'city', 'ridge']; if (cat === 'transition') return [s[n % 4], s[(n + 1) % 4]]; if (cat === 'text') return [n % 2 ? 'city' : 'ridge'];
  if (/Food/.test(fam)) return ['cafe']; if (/Night/.test(fam)) return ['city']; if (/Travel/.test(fam)) return ['ridge']; if (/Portrait|Black|Pastel/.test(fam)) return ['figure']; return [s[n % 4]];
}

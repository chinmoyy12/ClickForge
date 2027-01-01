/** One-click edits and helpers built from the same operations people use by hand. */
import { place, setSpeed, tidy } from './ops';
import { applyPreset, applyToAllCuts, textClip, type Library } from './presets';
import { clipFromMedia, uid, validate } from './project';
import { fpsOf } from './speed';
import { TICKS, type Clip, type Media, type Project } from './types';

export type Style = { id: string; name: string; for: string; desc: string; look: string; fx: string[]; transitions: string[]; speed: string | null; every: number; secs: number; title: string; titleText: string; sfx: string | null; music: string | null };
export const STYLES: Style[] = [
  { id: 'cafe', name: 'Cafe reel', for: 'Food, drinks and interiors', desc: 'Warm grade, gold light sweeps and soft zooms', look: 'color.food-boost', fx: ['video.slow-push', 'video.gold-sweep', 'video.punch-in'], transitions: ['transition.zoom-through', 'transition.light-leak', 'transition.whip-pan-right'], speed: null, every: 4, secs: 1.8, title: 'text.price-tag', titleText: 'Fresh today', sfx: 'audio.whoosh', music: 'audio.auto-duck-music' },
  { id: 'velocity', name: 'Velocity edit', for: 'Cars, dance, sport and gaming', desc: 'Speed curves on the beat with shakes and flashes', look: 'color.teal-and-orange-strong', fx: ['video.zoom-pulse', 'video.shake-on-beat', 'video.rgb-beat-hit'], transitions: ['transition.white-flash', 'transition.zoom-punch', 'transition.lens-pop'], speed: 'speed.smooth-velocity', every: 4, secs: 1.6, title: 'text.slam', titleText: 'WATCH THIS', sfx: 'audio.impact', music: null },
  { id: 'wedding', name: 'Wedding film', for: 'Weddings, couples and family', desc: 'Slow, glowing and gentle', look: 'color.wedding-classic', fx: ['video.soft-cinema-glow', 'video.slow-push', 'video.bokeh-lights'], transitions: ['transition.smooth-drift-dissolve', 'transition.light-leak', 'transition.focus-pull'], speed: 'speed.cinema-80', every: 8, secs: 3.2, title: 'text.gold-foil', titleText: 'Our day', sfx: null, music: null },
  { id: 'travel', name: 'Travel montage', for: 'Trips, drone and landscapes', desc: 'Whip pans and golden light', look: 'color.golden-hour', fx: ['video.slow-push', 'video.dust-motes', 'video.slow-pull'], transitions: ['transition.whip-pan-right', 'transition.zoom-through', 'transition.whip-up', 'transition.pillar-pass'], speed: 'speed.montage-ramp', every: 4, secs: 1.7, title: 'text.masked-rise', titleText: 'Take me back', sfx: 'audio.whoosh', music: null },
  { id: 'phonk', name: 'Phonk car edit', for: 'Cars, bikes and drift clips', desc: 'Cold grade, kick zooms and hard cuts', look: 'color.phonk-cold', fx: ['video.kick-zoom', 'video.bass-jolt', 'video.snare-split'], transitions: ['transition.two-frame-flash', 'transition.bass-jolt-cut', 'transition.impact-warp', 'transition.pull-in'], speed: 'speed.rush-float-rush', every: 4, secs: 1.4, title: 'text.slam', titleText: 'NO LIMIT', sfx: 'audio.808-bass', music: null },
  { id: 'musicvideo', name: 'Music video', for: 'Artists, dance and street style', desc: 'Flicker, low resolution and warped cuts', look: 'color.crushed-mono', fx: ['video.emo-flicker', 'video.raw-jump-cuts', 'video.radial-focus'], transitions: ['transition.warped-zoom', 'transition.flicker-cut', 'transition.shockwave'], speed: null, every: 2, secs: 1.4, title: 'text.arcade', titleText: 'OUT NOW', sfx: 'audio.impact', music: null },
  { id: 'retro', name: 'Retro tape', for: 'Friends, nights out and nostalgia', desc: 'Camcorder texture and hard cuts', look: 'color.retro-90s', fx: ['video.vhs-home-video', 'video.early-digicam'], transitions: ['transition.vhs-cut', 'transition.film-burn-fast', 'transition.white-flash'], speed: null, every: 2, secs: 1.4, title: 'text.arcade', titleText: 'SUMMER', sfx: 'audio.camera-shutter', music: null },
  { id: 'product', name: 'Product spot', for: 'Ads, gadgets and fashion', desc: 'Clean light, exact moves', look: 'color.product-clean', fx: ['video.light-sweep', 'video.slow-push', 'video.3d-sway'], transitions: ['transition.push-left', 'transition.slide-over-up', 'transition.circle-open'], speed: 'speed.hero-ramp', every: 4, secs: 1.8, title: 'text.underline-title', titleText: 'Just landed', sfx: 'audio.swoosh', music: null },
  { id: 'minimal', name: 'Clean minimal', for: 'Portraits and quiet lifestyle', desc: 'Few cuts, soft colour, no noise', look: 'color.portrait-film-400', fx: ['video.slow-push', 'video.fine-grain-35'], transitions: ['transition.cross-dissolve', 'transition.gentle-zoom-blend'], speed: null, every: 8, secs: 2.8, title: 'text.quiet-minimal', titleText: 'slow mornings', sfx: null, music: null },
];
/** Best moment of a source: the middle, away from shaky starts and ends. */
const window_ = (m: Media, secs: number, k: number) => { const total = m.dur / TICKS, spare = Math.max(0, total - secs); return Math.min(spare, spare * (0.2 + 0.6 * ((k * 0.618) % 1))); };

/** Build a finished edit: cuts on beats, look, effects, transitions, title and sounds. */
export function autoEdit(p: Project, lib: Library, style: Style, media: Media[], music: Media | null, beats: number[], opts: { title: string; max: number }): Project {
  const fps = fpsOf(p.settings.fps), vis = media.filter((m) => m.kind !== 'audio'); if (!vis.length) throw new Error('Add at least one video or picture first.');
  let q: Project = { ...p, media: { ...p.media, ...Object.fromEntries([...vis, ...(music ? [music] : [])].map((m) => [m.id, m])) }, tracks: p.tracks.map((t) => ({ ...t, clips: [], trans: [], duck: 0 })), markers: [] };
  const end = Math.min(opts.max, music ? music.dur / TICKS : opts.max), want = Math.min(40, vis.length < 3 ? 6 : vis.length * 3, Math.ceil(end / style.secs)), cuts: number[] = [0];
  const usable = beats.filter((b) => b > 0.25 && b < end);
  if (usable.length >= style.every) { const off = usable.findIndex((b) => b >= style.secs * 0.6); for (let i = Math.max(0, off); i < usable.length && cuts.length <= want; i += style.every) cuts.push(usable[i]); if (cuts.length <= want && end - cuts[cuts.length - 1] > 0.6) cuts.push(Math.min(end, cuts[cuts.length - 1] + style.secs)); }
  else for (let i = 1; i <= want && i * style.secs <= end + 0.01; i++) cuts.push(i * style.secs);
  const v = q.tracks.find((t) => t.kind === 'video')!, a = q.tracks.filter((t) => t.kind === 'audio');
  for (let i = 0; i + 1 < cuts.length; i++) {
    const s = Math.round(cuts[i] * fps), e = Math.round(cuts[i + 1] * fps), m = vis[i % vis.length], c = clipFromMedia(m, s, p.settings.fps), len = (e - s) / fps;
    const sp = style.speed && m.kind === 'video' && i % 2 === 0 ? lib.get(style.speed) : undefined; c.dur = e - s; c.audio.mute = !!music;
    if (m.kind === 'video') {
      const total = m.dur / TICKS, src = Math.min(total, len); c.srcLen = Math.round(src * TICKS); c.srcIn = Math.round(window_(m, src, i) * TICKS);
      if (src < len - 0.01) { q = place(q, c, v.id); q = setSpeed(q, c.id, { ...c.speed, points: c.speed.points.map((x) => ({ ...x, v: src / len })), retime: 'blend' }); const n = q.tracks.find((t) => t.id === v.id)!.clips.find((x) => x.id === c.id)!; q = { ...q, tracks: q.tracks.map((t) => (t.id === v.id ? { ...t, clips: t.clips.map((x) => (x.id === c.id ? { ...n, dur: e - s } : x)) } : t)) }; }
      else if (sp) { // keep the slot length: take as much source as the curve will use
        const pts = sp.speed!.points.map(([t, y, z]) => ({ t, v: y, e: z ?? ('linear' as const) })); let r = 0; for (let k = 0; k < 200; k++) { const t = (k + 0.5) / 200, j = pts.findIndex((x) => x.t > t), A = pts[j - 1], B = pts[j]; r += (A.v + (B.v - A.v) * ((t - A.t) / (B.t - A.t))) / 200; }
        const need = Math.min(total, len * r); c.srcLen = Math.round(need * TICKS); c.srcIn = Math.round(window_(m, need, i) * TICKS); c.speed = { points: pts, retime: sp.speed!.retime, blur: sp.speed!.blur, keepPitch: true, presetId: sp.id, name: sp.name }; q = place(q, c, v.id);
      } else q = place(q, c, v.id);
    } else q = place(q, c, v.id);
    for (const id of [style.look, style.fx[i % style.fx.length]]) { const pr = lib.get(id); if (pr) q = applyPreset(q, pr, { selection: [c.id], playhead: s }).project; }
  }
  const tr = style.transitions.map((t) => lib.get(t)).filter((x) => !!x);
  if (tr.length && cuts.length > 2) q = applyToAllCuts(q, tr, v.id).project;
  if (music) { const c = clipFromMedia(music, 0, p.settings.fps); c.dur = Math.min(c.dur, Math.round(cuts[cuts.length - 1] * fps)); c.srcLen = Math.round((c.dur / fps) * TICKS); c.audio.fadeOut = Math.min(c.dur >> 1, Math.round(fps)); q = place(q, c, a[a.length - 1]?.id); q = { ...q, markers: beats.filter((b) => b * fps < c.dur).map((b) => ({ id: uid('b'), t: Math.round(b * fps), kind: 'beat' as const, label: '' })) }; }
  const text = lib.get(style.title); if (text) { const c = textClip(q, text, Math.round(0.2 * fps), opts.title || style.titleText, Math.min(2.6, cuts[cuts.length - 1] - 0.3)); c.tf.x = 0; q = place(q, c); }
  const sfx = style.sfx && lib.get(style.sfx); if (sfx) for (const t of cuts.slice(1, -1)) { const d = (sfx.audio!.sfx!.p.dur ?? 0.6) * 0.5; q = applyPreset(q, sfx, { selection: [], playhead: Math.max(0, Math.round((t - d) * fps)) }).project; }
  const stop = Math.round(cuts[cuts.length - 1] * fps); q = { ...q, tracks: q.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => c.start < stop).map((c) => (c.start + c.dur > stop ? { ...c, dur: stop - c.start } : c)) })) };
  q = tidy(q); const e = validate(q); if (e.length) throw new Error(e[0]); return q;
}
/** Move cuts on a track to the nearest beat by trimming clip ends. */
export function snapToBeats(p: Project, trackId: string): Project {
  const beats = p.markers.filter((m) => m.kind === 'beat').map((m) => m.t).sort((a, b) => a - b); if (beats.length < 2) throw new Error('Detect beats first: select a music clip and choose Find beats.');
  return tidy({ ...p, tracks: p.tracks.map((t) => { if (t.id !== trackId) return t; let at = t.clips[0]?.start ?? 0; const clips: Clip[] = []; for (const c of t.clips) { const end = at + c.dur; let b = beats.filter((x) => x > at + 3 && x <= end).pop(); if (b === undefined) b = c.kind === 'image' ? beats.find((x) => x > at + 3) ?? end : end; const dur = b - at; clips.push({ ...c, start: at, dur, srcLen: c.kind === 'video' || c.kind === 'audio' ? Math.round((c.srcLen * dur) / c.dur) : c.srcLen, speed: c.speed }); at = b; } return { ...t, clips }; }) });
}
export function parseSrt(text: string): { from: number; to: number; text: string }[] {
  const ts = (s: string) => { const m = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/.exec(s); return m ? +(m[1] ?? 0) * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, '0').slice(0, 3) / 1000 : NaN; };
  return text.replace(/\r/g, '').split(/\n\s*\n/).flatMap((b) => { const l = b.split('\n'), i = l.findIndex((x) => x.includes('-->')); if (i < 0) return []; const [a, z] = l[i].split('-->').map(ts), t = l.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').trim(); return Number.isFinite(a) && z > a && t ? [{ from: a, to: z, text: t }] : []; });
}
/** Caption provider hook: a transcription service only needs to return timed lines. None is bundled. */
export type CaptionProvider = { id: string; name: string; transcribe(m: Media): Promise<{ from: number; to: number; text: string }[]> };
export const captionProviders: CaptionProvider[] = [];
export function addCaptions(p: Project, lines: { from: number; to: number; text: string }[], lib: Library, presetId = 'text.keyword-highlight'): [Project, string[]] {
  const fps = fpsOf(p.settings.fps), pr = lib.get(presetId) ?? null, ids: string[] = []; let q = p;
  for (const l of lines) { const c = textClip(q, pr, Math.round(l.from * fps), l.text, l.to - l.from); c.dur = Math.max(2, Math.round(l.to * fps) - c.start); q = place(q, c); ids.push(c.id); }
  return [q, ids];
}

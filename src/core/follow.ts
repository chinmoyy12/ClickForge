/** Turns tracking results into edits: null layers, moving masks and stabilised clips. */
import { isAnim, val } from './anim';
import { baseSize, toFrame } from './matrix';
import * as ops from './ops';
import { newClip, uid } from './project';
import { fpsOf, srcTime } from './speed';
import { onTop, ToolError } from './tools';
import { smooth, thin, type Motion } from './track';
import type { Anim, Clip, Media, PathKey, Project } from './types';

/** Source frame shown at each frame of a clip. */
export function shown(p: Project, c: Clip): number[] { const m = p.media[c.mediaId!], r = fpsOf(p.settings.fps), f = fpsOf(m.fps); return Array.from({ length: c.dur }, (_, t) => Math.max(0, Math.min(m.frames - 1, Math.floor(srcTime(c, t / r, p.settings.fps) * f + 1e-4)))); }
/** First source frame and count that cover a clip, with a little room at both ends for later trims. */
export function span(p: Project, c: Clip, spare = 0): [number, number] { const l = shown(p, c), m = p.media[c.mediaId!], a = Math.max(0, Math.min(...l) - spare), b = Math.min(m.frames - 1, Math.max(...l) + spare); return [a, b - a + 1]; }
const keys = (v: number[], tol: number): Anim => { const k = thin(v.map((x, t) => ({ t, v: x })), tol); return k.length < 2 || Math.max(...v) - Math.min(...v) < tol ? +v[0].toFixed(5) : { k: k.map((q) => ({ t: q.t, v: +q.v.toFixed(5), e: 'linear' as const })) }; };
/** Path of one or two tracked points becomes a null layer that sits on them. `pts[n][i]` is point n at source frame from+i. */
export function trackNull(p: Project, c: Clip, from: number, pts: { x: number; y: number; ok: number }[][], name = 'Track'): { project: Project; id: string; weak: number } {
  const m = p.media[c.mediaId!], l = shown(p, c), P = pts.map((q) => l.map((i, t) => toFrame(p, c, c.start + t, q[Math.max(0, Math.min(q.length - 1, i - from))].x, q[Math.max(0, Math.min(q.length - 1, i - from))].y, m.w, m.h))), weak = l.filter((i) => pts.some((q) => q[Math.max(0, Math.min(q.length - 1, i - from))].ok <= 0.55)).length / l.length, n = newClip('null', name, c.start, c.dur), W = p.settings.w, H = p.settings.h;
  if (pts.length > 1) { const d = P[0].map((_, t) => [(P[1][t][0] - P[0][t][0]) * W, (P[1][t][1] - P[0][t][1]) * H]), L0 = Math.hypot(d[0][0], d[0][1]) || 1, a0 = Math.atan2(d[0][1], d[0][0]); let prev = 0; const s = d.map((q) => Math.hypot(q[0], q[1]) / L0), r = d.map((q) => { let a = ((Math.atan2(q[1], q[0]) - a0) * 180) / Math.PI; while (a - prev > 180) a -= 360; while (a - prev < -180) a += 360; prev = a; return a; }); n.tf = { ...n.tf, x: keys(P[0].map((q, t) => (q[0] + P[1][t][0]) / 2 - 0.5), 0.0007), y: keys(P[0].map((q, t) => (q[1] + P[1][t][1]) / 2 - 0.5), 0.0005), sx: keys(s, 0.003), sy: keys(s, 0.003), rot: keys(r, 0.15) }; }
  else n.tf = { ...n.tf, x: keys(P[0].map((q) => q[0] - 0.5), 0.0007), y: keys(P[0].map((q) => q[1] - 0.5), 0.0005) };
  let q = onTop(p, n); q = ops.mapClip(q, n.id, (k) => ({ ...k, name: `${name} ${q.tracks.flatMap((t) => t.clips).filter((z) => z.kind === 'null' && z.name.startsWith(name)).length}` })); return { project: q, id: n.id, weak };
}
/** Move a mask with the picture under it. `mot` runs from the source frame at `t0`, about the middle of the picture. */
export function followMask(p: Project, id: string, maskId: string, from: number, mot: Motion[], t0: number): Project {
  const c = ops.find(p, id)!.clip, m = p.media[c.mediaId!], l = shown(p, c), mk = c.masks.find((q) => q.id === maskId); if (!mk) throw new ToolError('That mask is no longer there.'); const W = p.settings.w, H = p.settings.h, [bw, bh] = baseSize(c, m.w, m.h, W, H), at = (t: number) => mot[Math.max(0, Math.min(mot.length - 1, l[t] - from))], ref = at(t0);
  // everything in frame pixels about the clip's own middle
  const map = (t: number, x: number, y: number): [number, number] => { const q = at(t), s = q.scale / ref.scale, a = ((q.rot - ref.rot) * Math.PI) / 180, k = Math.cos(a) * s, z = Math.sin(a) * s, sx = mk.stick ? 1 : val(c.tf.sx, t), sy = mk.stick ? 1 : val(c.tf.sy, t), ox = (0.5 + (mk.stick ? 0 : val(c.tf.x, t))) * W, oy = (0.5 + (mk.stick ? 0 : val(c.tf.y, t))) * H, px = x * W - ox - ref.dx * bw * sx, py = y * H - oy - ref.dy * bh * sy; return [(ox + q.dx * bw * sx + k * px - z * py) / W, (oy + q.dy * bh * sy + z * px + k * py) / H]; };
  if (mk.shape === 'path') { const base = mk.path?.length ? mk.path[0].pts : mk.pts, ks: PathKey[] = [], turn = (t: number) => { const o: number[] = []; for (let i = 0; i < base.length; i += 6) { const a = map(t, base[i], base[i + 1]), b = map(t, base[i] + base[i + 2], base[i + 1] + base[i + 3]), d = map(t, base[i] + base[i + 4], base[i + 1] + base[i + 5]); o.push(a[0], a[1], b[0] - a[0], b[1] - a[1], d[0] - a[0], d[1] - a[1]); } return o.map((v) => +v.toFixed(5)); }; const step = Math.max(1, Math.round(fpsOf(p.settings.fps) / 10)); for (let t = 0; t < c.dur; t += step) ks.push({ t, pts: turn(t), e: 'linear' }); if (ks[ks.length - 1].t !== c.dur - 1) ks.push({ t: c.dur - 1, pts: turn(c.dur - 1), e: 'linear' }); return ops.mapClip(p, id, (q) => ({ ...q, masks: q.masks.map((k) => (k.id === maskId ? { ...k, path: ks } : k)) })); }
  const x0 = val(mk.x, t0), y0 = val(mk.y, t0), w0 = val(mk.w, t0), h0 = val(mk.h, t0), r0 = val(mk.rot, t0), T = Array.from({ length: c.dur }, (_, t) => map(t, x0, y0)), S = T.map((_, t) => at(t).scale / ref.scale);
  return ops.mapClip(p, id, (q) => ({ ...q, masks: q.masks.map((k) => (k.id === maskId ? { ...k, x: keys(T.map((v) => v[0]), 0.0008), y: keys(T.map((v) => v[1]), 0.0006), w: keys(S.map((s) => w0 * s), 0.002), h: keys(S.map((s) => h0 * s), 0.002), rot: keys(T.map((_, t) => r0 + at(t).rot - ref.rot), 0.2) } : k)) }));
}
/** Counter the camera's movement. `seconds` of smoothing keeps the intended move; 0 locks the shot. */
export function steady(p: Project, id: string, from: number, mot: Motion[], seconds: number): { project: Project; zoom: number } {
  const c = ops.find(p, id)!.clip, m = p.media[c.mediaId!]; if ((['x', 'y', 'sx', 'sy', 'rot'] as const).some((k) => isAnim(c.tf[k]))) throw new ToolError('This clip already has movement keyframes. Remove them first, then steady it.');
  const sig = seconds * fpsOf(m.fps), lock = seconds <= 0, sm = (v: number[]) => (lock ? v.map(() => v[0]) : smooth(v, sig)), dx = sm(mot.map((q) => q.dx)), dy = sm(mot.map((q) => q.dy)), sc = sm(mot.map((q) => Math.log(q.scale))).map(Math.exp), ro = sm(mot.map((q) => q.rot)), A = m.w / m.h;
  const fix = mot.map((q, i) => { const k = sc[i] / q.scale, a = ((ro[i] - q.rot) * Math.PI) / 180, X = q.dx * A, Y = q.dy; return { k, r: ro[i] - q.rot, x: dx[i] - ((Math.cos(a) * X - Math.sin(a) * Y) * k) / A, y: dy[i] - (Math.sin(a) * X + Math.cos(a) * Y) * k }; });
  const W = p.settings.w, H = p.settings.h, [bw, bh] = baseSize(c, m.w, m.h, W, H), s0 = c.tf.sx as number, l = shown(p, c), at = (t: number) => fix[Math.max(0, Math.min(fix.length - 1, l[t] - from))];
  // smallest zoom that keeps the picture over the whole frame at every moment
  let need = 1; for (let t = 0; t < c.dur; t++) { const f = at(t), a = (f.r * Math.PI) / 180, w = bw * s0 * f.k, h = bh * s0 * f.k, cx = Math.abs(Math.cos(a)), cy = Math.abs(Math.sin(a)); for (const z of [1]) { void z; const ex = Math.abs(f.x * bw * s0 + (c.tf.x as number) * W), ey = Math.abs(f.y * bh * s0 + (c.tf.y as number) * H); need = Math.max(need, (W / 2 + ex) * cx / (w / 2) + ((H / 2 + ey) * cy) / (w / 2), ((W / 2 + ex) * cy) / (h / 2) + ((H / 2 + ey) * cx) / (h / 2)); } }
  const fits = bw * s0 >= W * 0.999 && bh * s0 >= H * 0.999, zoom = fits ? Math.min(1.5, need * 1.004) : 1, T = Array.from({ length: c.dur }, (_, t) => at(t));
  return { zoom, project: ops.mapClip(p, id, (q) => ({ ...q, tf: { ...q.tf, x: keys(T.map((f) => (q.tf.x as number) * 1 + (f.x * bw * s0 * zoom) / W), 0.0004), y: keys(T.map((f) => (q.tf.y as number) * 1 + (f.y * bh * s0 * zoom) / H), 0.0003), sx: keys(T.map((f) => s0 * f.k * zoom), 0.0008), sy: keys(T.map((f) => (q.tf.sy as number) * f.k * zoom), 0.0008), rot: keys(T.map((f) => (q.tf.rot as number) + f.r), 0.04) } })) };
}
void uid; export type { Media };

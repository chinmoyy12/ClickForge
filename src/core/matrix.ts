/** Layer placement in space: parents, depth, tilt and the camera, worked out as one matrix from a flat layer to the frame. */
import { val } from './anim';
import type { Clip, Project, Track } from './types';

/** 4x4, row by row. Frame pixels from the centre, x right, y down, z away from the viewer. */
export type M4 = number[]; export type M3 = number[];
export const I4: M4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export const mul4v = (m: M4, x: number, y: number, z: number): [number, number, number] => [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
export const mul4 = (a: M4, b: M4): M4 => { const o = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[r * 4 + c] += a[r * 4 + k] * b[k * 4 + c]; return o; };
export const mul3 = (a: M3, b: M3): M3 => { const o = new Array(9).fill(0); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c]; return o; };
export const inv3 = (m: M3): M3 | null => { const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, t = a * A + b * B + c * C; if (!Number.isFinite(t) || Math.abs(t) < 1e-12) return null; return [A / t, (c * h - b * i) / t, (b * f - c * e) / t, B / t, (a * i - c * g) / t, (c * d - a * f) / t, C / t, (b * g - a * h) / t, (a * e - b * d) / t]; };
export const at3 = (m: M3, x: number, y: number): [number, number] => { const w = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]; };
const tr = (x: number, y: number, z: number): M4 => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1];
const sc = (x: number, y: number): M4 => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const rad = (d: number) => (d * Math.PI) / 180;
const rz = (d: number): M4 => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
const rx = (d: number): M4 => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1]; };
const ry = (d: number): M4 => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1]; };
const sk = (d: number): M4 => [1, Math.tan(rad(Math.max(-80, Math.min(80, d)))), 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

const index = new WeakMap<Project, Map<string, Clip>>();
export function clipById(p: Project, id: string): Clip | undefined { let m = index.get(p); if (!m) { m = new Map(); for (const t of p.tracks) for (const c of t.clips) m.set(c.id, c); index.set(p, m); } return m.get(id); }
/** Rotation, tilt, skew and position of a clip, without its scale or anchor. */
const pose = (c: Clip, t: number, W: number, H: number): M4 => { const f = c.tf, a = val(f.rx, t), b = val(f.ry, t), k = val(f.skew, t); let m = mul4(tr(val(f.x, t) * W, val(f.y, t) * H, val(f.z, t) * W), rz(val(f.rot, t))); if (b) m = mul4(m, ry(b)); if (a) m = mul4(m, rx(a)); if (k) m = mul4(m, sk(k)); return m; };
/** What children of a clip inherit. */
function chain(p: Project, id: string | undefined, frame: number, W: number, H: number, depth = 0): M4 { const c = id && depth < 24 ? clipById(p, id) : undefined; if (!c) return I4; const t = frame - c.start; return mul4(chain(p, c.parent, frame, W, H, depth + 1), mul4(pose(c, t, W, H), mul4(sc(val(c.tf.sx, t), val(c.tf.sy, t)), tr(-val(c.tf.ax, t) * W, -val(c.tf.ay, t) * H, 0)))); }
/** The camera clip in charge at a frame: the topmost visible one. */
export function cameraAt(p: Project, frame: number): Clip | null { for (let i = p.tracks.length - 1; i >= 0; i--) { const t: Track = p.tracks[i]; if (t.hidden || t.kind === 'audio') continue; const c = t.clips.find((x) => x.kind === 'camera' && !x.off && frame >= x.start && frame < x.start + x.dur); if (c) return c; } return null; }
/** Distance at which one unit of depth-0 picture fills the frame exactly. */
const lens = (W: number, H: number) => Math.max(W, H) * 1.2;
function view(cam: Clip, p: Project, frame: number, W: number, H: number): M4 {
  // move the world the opposite way to the camera, pivoting on the camera itself
  const t = frame - cam.start, f = cam.tf, D = lens(W, H), par = cam.parent ? chain(p, cam.parent, frame, W, H) : I4, px = par[3], py = par[7], pz = par[11];
  let m = tr(-val(f.x, t) * W - px, -val(f.y, t) * H - py, -val(f.z, t) * W - pz + D); m = mul4(rx(-val(f.rx, t)), mul4(ry(-val(f.ry, t)), mul4(rz(-val(f.rot, t)), m))); return mul4(tr(0, 0, -D), m);
}
/** A 3D object in view: its local axes to camera space, the space it stands in (parent and camera only), lens zoom and lens distance. */
export function place3dFull(p: Project, c: Clip, frame: number, W: number, H: number, cam: Clip | null = cameraAt(p, frame)): { world: M4; own: M4; zoom: number; D: number } {
  const t = frame - c.start, use = cam && !c.pinned && cam.id !== c.id ? cam : null; let w = c.parent ? chain(p, c.parent, frame, W, H) : I4; if (use) w = mul4(view(use, p, frame, W, H), w); const sx = val(c.tf.sx, t) * (c.tf.flipH ? -1 : 1), sy = val(c.tf.sy, t) * (c.tf.flipV ? -1 : 1), sz = Math.sqrt(Math.abs(sx * sy));
  return { world: w, own: mul4(pose(c, t, W, H), [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1]), zoom: use ? val(use.cam!.zoom, frame - use.start) : 1, D: lens(W, H) };
}
export type Placed = { /** scaled layer pixels (anchor removed) to frame pixels */ h: M3; /** distance behind the focus plane, in frame widths */ depth: number };
/** Null when the clip sits flat with no parent or camera, so the plain route can be used. */
export function place3d(p: Project, c: Clip, frame: number, W: number, H: number, cam: Clip | null = cameraAt(p, frame)): Placed | null {
  const t = frame - c.start, f = c.tf, own = !!(f.z || f.rx || f.ry || f.skew), use = cam && !c.pinned && cam.id !== c.id ? cam : null; if (!own && !c.parent && !use) return null;
  let m = pose(c, t, W, H); if (c.parent) m = mul4(chain(p, c.parent, frame, W, H), m); if (use) m = mul4(view(use, p, frame, W, H), m);
  const D = lens(W, H), z = use ? val(use.cam!.zoom, frame - use.start) : 1;
  // perspective: x' = x * D / (D + z)
  const row = (r: number, k: number) => [m[r * 4] * k, m[r * 4 + 1] * k, m[r * 4 + 3] * k];
  return { h: [...row(0, z), ...row(1, z), m[8] / D, m[9] / D, m[11] / D + 1], depth: m[11] / W };
}
/** The clip's own flat placement (position and rotation only), matching what text and shapes already draw themselves with. */
export function flat(c: Clip, t: number, W: number, H: number): M3 { const a = rad(val(c.tf.rot, t)), k = Math.cos(a), s = Math.sin(a); return [k, -s, val(c.tf.x, t) * W, s, k, val(c.tf.y, t) * H, 0, 0, 1]; }
/** Size of a media picture before its scale, in frame pixels. */
export function baseSize(c: Clip, mw: number, mh: number, W: number, H: number): [number, number] { const k = c.tf.fit === 'fill' ? Math.max(W / mw, H / mh) : Math.min(W / mw, H / mh); return [mw * k, mh * k]; }
/** Where the frame of an unmoved clip ends up once the clip is placed: centred frame pixels in, centred frame pixels out. Masks that move with their clip use this. */
export function layerMatrix(p: Project, c: Clip, frame: number, W = p.settings.w, H = p.settings.h): M3 | null {
  const m = c.mediaId ? p.media[c.mediaId] : null; if (!m?.w && c.kind !== 'text' && c.kind !== 'shape') return null; const t = frame - c.start, P = place3d(p, c, frame, W, H), sx = val(c.tf.sx, t), sy = val(c.tf.sy, t), ax = val(c.tf.ax, t), ay = val(c.tf.ay, t); if (!P && sx === 1 && sy === 1 && !ax && !ay && !val(c.tf.x, t) && !val(c.tf.y, t) && !val(c.tf.rot, t)) return null;
  const [bw, bh] = m?.w ? baseSize(c, m.w, m.h, W, H) : [W * sx, H * sy]; return mul3(P ? P.h : flat(c, t, W, H), [sx, 0, -ax * bw, 0, sy, -ay * bh, 0, 0, 1]);
}
/** A point inside a clip's picture (0..1) to a point in the frame (0..1). */
export function toFrame(p: Project, c: Clip, frame: number, u: number, v: number, mw: number, mh: number): [number, number] {
  const { w: W, h: H } = p.settings, t = frame - c.start, [bw, bh] = baseSize(c, mw, mh, W, H), sx = val(c.tf.sx, t) * (c.tf.flipH ? -1 : 1), sy = val(c.tf.sy, t) * (c.tf.flipV ? -1 : 1), P = place3d(p, c, frame, W, H), [x, y] = at3(P ? P.h : flat(c, t, W, H), (u - 0.5) * bw * sx - val(c.tf.ax, t) * bw, (v - 0.5) * bh * sy - val(c.tf.ay, t) * bh); return [x / W + 0.5, y / H + 0.5];
}
/** The reverse of `toFrame`. */
export function toClip(p: Project, c: Clip, frame: number, x: number, y: number, mw: number, mh: number): [number, number] {
  const { w: W, h: H } = p.settings, t = frame - c.start, [bw, bh] = baseSize(c, mw, mh, W, H), sx = val(c.tf.sx, t) * (c.tf.flipH ? -1 : 1), sy = val(c.tf.sy, t) * (c.tf.flipV ? -1 : 1), P = place3d(p, c, frame, W, H), m = inv3(P ? P.h : flat(c, t, W, H)); if (!m || !sx || !sy) return [0.5, 0.5]; const [a, b] = at3(m, (x - 0.5) * W, (y - 0.5) * H); return [(a + val(c.tf.ax, t) * bw) / (bw * sx) + 0.5, (b + val(c.tf.ay, t) * bh) / (bh * sy) + 0.5];
}

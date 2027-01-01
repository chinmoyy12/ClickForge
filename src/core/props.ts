/** One list of everything that can be animated on a clip, used by the keyframe panel and the keyframe tools. */
import { isAnim } from './anim';
import type { Anim, Clip } from './types';
import { FX } from '../gl/fx';

export type Prop = { id: string; group: string; label: string; a: Anim; min: number; max: number; scale: number; unit: string };
const TF: [string, string, number, number, number, string][] = [['x', 'Horizontal', -1, 1, 1, ''], ['y', 'Vertical', -1, 1, 1, ''], ['sx', 'Width', 0, 4, 100, '%'], ['sy', 'Height', 0, 4, 100, '%'], ['rot', 'Rotation', -180, 180, 1, '°'], ['opacity', 'Opacity', 0, 1, 100, '%'], ['z', 'Depth', -3, 3, 1, ''], ['rx', 'Tilt up and down', -90, 90, 1, '°'], ['ry', 'Turn sideways', -90, 90, 1, '°'], ['skew', 'Skew', -70, 70, 1, '°'], ['ax', 'Anchor X', -0.5, 0.5, 1, ''], ['ay', 'Anchor Y', -0.5, 0.5, 1, ''], ['cl', 'Crop left', 0, 0.95, 100, '%'], ['cr', 'Crop right', 0, 0.95, 100, '%'], ['ct', 'Crop top', 0, 0.95, 100, '%'], ['cb', 'Crop bottom', 0, 0.95, 100, '%']];
const MK: [string, string, number, number, number, string][] = [['x', 'Centre X', 0, 1, 1, ''], ['y', 'Centre Y', 0, 1, 1, ''], ['w', 'Width', 0, 2, 1, ''], ['h', 'Height', 0, 2, 1, ''], ['rot', 'Rotation', -180, 180, 1, '°'], ['feather', 'Feather', 0, 0.5, 1, ''], ['expand', 'Expand', -0.3, 0.3, 1, ''], ['opacity', 'Opacity', 0, 1, 100, '%']];
export const SHAPE_PROPS: [string, string, number, number, number, string][] = [['w', 'Width', 0, 2, 1, ''], ['h', 'Height', 0, 2, 1, ''], ['stroke', 'Outline', 0, 80, 1, ''], ['trimA', 'Draw from', 0, 1, 100, '%'], ['trimB', 'Draw to', 0, 1, 100, '%'], ['trimO', 'Draw offset', -2, 2, 1, ''], ['rough', 'Rough edges', 0, 2, 1, ''], ['twist', 'Twist', -360, 360, 1, '°'], ['pucker', 'Pinch or puff', -1, 1, 1, ''], ['radial', 'Ring size', 0, 0.8, 1, ''], ['cx', 'Copy step X', -1, 1, 1, ''], ['cy', 'Copy step Y', -1, 1, 1, ''], ['crot', 'Copy turn', -180, 180, 1, '°'], ['cscale', 'Copy size', 0.5, 1.5, 100, '%']];
export const CAM_PROPS: [string, string, number, number, number, string][] = [['zoom', 'Lens zoom', 0.3, 5, 1, 'x'], ['focus', 'Focus distance', -2, 3, 1, ''], ['aperture', 'Background blur', 0, 2, 1, '']];
export const MODEL_PROPS: [string, string, number, number, number, string][] = [['size', 'Size', 0, 2, 100, '%'], ['metal', 'Metal', 0, 1, 100, '%'], ['rough', 'Roughness', 0, 1, 100, '%'], ['glow', 'Glow', 0, 2, 100, '%'], ['reflect', 'Mirror the scene', 0, 1, 100, '%'], ['az', 'Light from the side', -180, 180, 1, '°'], ['el', 'Light height', 8, 88, 1, '°'], ['power', 'Light strength', 0, 4, 100, '%'], ['ambient', 'Light all round', 0, 2, 100, '%'], ['shadow', 'Ground shadow', 0, 1, 100, '%']];
export function props(c: Clip): Prop[] {
  const o: Prop[] = [], add = (group: string, pre: string, src: Record<string, any>, l: typeof TF) => { for (const [k, label, min, max, scale, unit] of l) if (src[k] !== undefined) o.push({ id: `${pre}.${k}`, group, label, a: src[k], min, max, scale, unit }); };
  if (c.kind !== 'audio' && c.kind !== 'sfx') add('Place', 'tf', c.tf, TF); if (c.shape) add('Shape', 'shape', c.shape, SHAPE_PROPS); if (c.cam) add('Camera', 'cam', c.cam, CAM_PROPS); if (c.model) add('Object', 'model', c.model, MODEL_PROPS);
  for (const m of c.masks) add(m.name, `mask.${m.id}`, m, MK);
  for (const f of c.fx) { o.push({ id: `fx.${f.id}.mix`, group: f.name, label: 'Intensity', a: f.mix, min: 0, max: 1.5, scale: 100, unit: '%' }); f.ops.forEach((q, i) => FX[q.fx]?.ps.forEach((d) => { if (d.t !== 'f') return; const v = q.p[d.k] ?? d.d; if (typeof v === 'number' || isAnim(v as Anim)) o.push({ id: `fx.${f.id}.${i}.${d.k}`, group: f.name, label: d.l, a: v as Anim, min: d.min, max: d.max, scale: 1, unit: '' }); })); }
  if (c.kind === 'audio' || c.kind === 'video' || c.kind === 'sfx') o.push({ id: 'audio.gain', group: 'Sound', label: 'Volume', a: c.audio.gain, min: -60, max: 12, scale: 1, unit: ' dB' }, { id: 'audio.pan', group: 'Sound', label: 'Balance', a: c.audio.pan, min: -1, max: 1, scale: 1, unit: '' });
  return o;
}
export function setProp(c: Clip, id: string, a: Anim): Clip {
  const [g, k, i, key] = id.split('.');
  switch (g) {
    case 'tf': return { ...c, tf: { ...c.tf, [k]: a } }; case 'shape': return c.shape ? { ...c, shape: { ...c.shape, [k]: a } } : c; case 'cam': return c.cam ? { ...c, cam: { ...c.cam, [k]: a } } : c; case 'model': return c.model ? { ...c, model: { ...c.model, [k]: a } } : c; case 'audio': return { ...c, audio: { ...c.audio, [k]: a } };
    case 'mask': return { ...c, masks: c.masks.map((m) => (m.id === k ? { ...m, [i]: a } : m)) };
    case 'fx': return { ...c, fx: c.fx.map((f) => (f.id !== k ? f : i === 'mix' ? { ...f, mix: a } : { ...f, ops: f.ops.map((o, j) => (j === +i ? { ...o, p: { ...o.p, [key]: a } } : o)) })) };
  } return c;
}
/** Change every animated value on a clip at once. Mask paths are handled through `path`. */
export function mapAnims(c: Clip, f: (a: Exclude<Anim, number>, p: Prop) => Anim, path?: (t: number) => number): Clip { let q = c; for (const p of props(c)) if (isAnim(p.a)) q = setProp(q, p.id, f(p.a as Exclude<Anim, number>, p)); if (path) q = { ...q, masks: q.masks.map((m) => (m.path ? { ...m, path: m.path.map((k) => ({ ...k, t: Math.round(path(k.t)) })).sort((a, b) => a.t - b.t) } : m)) }; return q; }

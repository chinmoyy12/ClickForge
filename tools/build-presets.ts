/** Turns the recipes into the JSON preset library in presets/. Run: npm run presets */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Preset, PresetParam, PresetValue } from '../src/core/types';
import { checkPreset } from '../src/core/presets';
import { NODES } from '../src/audio/dsp';
import { SFX_PARAMS } from '../src/audio/sfx';
import { FX } from '../src/gl/fx';
import { TR } from '../src/gl/transitions';
import { AUDIO } from './recipes/audio'; import { COLOR } from './recipes/color'; import { SPEED } from './recipes/speed'; import { TEXT } from './recipes/text'; import { TRANSITIONS } from './recipes/transitions'; import { TREND } from './recipes/trend'; import { VIDEO } from './recipes/video'; import { MORE_TRANSITIONS } from './recipes/more-transitions'; import { MORE_VIDEO } from './recipes/more-video'; import { MORE_AUDIO } from './recipes/more-audio'; import { VELOCITY } from './recipes/velocity'; import { MORE_COLOR, MORE_SPEED } from './recipes/more-looks';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const all: Preset[] = [];
const VIS = ['video', 'image', 'text', 'adjust', 'color'] as Preset['media'];
const base = (cat: Preset['cat'], fam: string, name: string, desc: string, tags: string, dur = 0): Preset => ({ id: `${cat}.${slug(name)}`, v: 1, name, cat, fam, desc, tags: tags.split(/\s+/), media: VIS, dur, thumb: all.length, uses: [], params: [], ...(TREND[`${cat}/${name}`] ? { trend: TREND[`${cat}/${name}`] } : {}) });
const first = (v: PresetValue) => (typeof v === 'object' && !Array.isArray(v) ? v.k[0][1] : v);
/** Full parameter list with ranges; the effective default is the preset's own value. */
const params = (ops: { fx: string; p: Record<string, PresetValue> }[], defs = FX): PresetParam[] => ops.flatMap((o, op) => (defs[o.fx]?.ps ?? []).map((d) => ({ op, key: d.k, label: d.l, type: d.t === 'f' ? 'number' : d.t === 'c' ? 'color' : d.t === 'e' ? 'choice' : d.t, min: d.min, max: d.max, default: first(o.p[d.k] ?? d.d) as PresetParam['default'] })));
const mk = (ops: [string, Record<string, PresetValue>][]) => ops.map(([fx, p]) => ({ fx, p }));

type Rows<T> = Record<string, T[]>;
const video = (set: Rows<(typeof VIDEO)[string][number]>) => { for (const [fam, rows] of Object.entries(set)) for (const [name, desc, tags, ops, o] of rows) { const fx = mk(ops); all.push({ ...base('video', fam, name, desc, tags, o?.dur ?? 0), uses: ops.map((x) => x[0]), params: params(fx), fx }); } };
const transitions = (set: Rows<(typeof TRANSITIONS)[string][number]>) => { for (const [fam, rows] of Object.entries(set)) for (const [name, desc, tags, f, p, dur, ease] of rows) all.push({ ...base('transition', fam, name, desc, tags, dur), media: ['cut'], uses: [f], params: params([{ fx: f, p }], TR), tr: { fx: f, p, ease } }); };
const audio = (set: Rows<(typeof AUDIO)[string][number]>) => { for (const [fam, rows] of Object.entries(set)) for (const [name, desc, tags, audio] of rows) {
  const ps: PresetParam[] = audio.chain ? audio.chain.flatMap((n, op) => Object.entries(NODES[n.node].ps).map(([key, d]) => ({ op, key, label: d[0], type: 'number', min: d[1], max: d[2], default: n.p[key] ?? d[3] }))) : audio.sfx ? Object.entries(SFX_PARAMS).map(([key, d]) => ({ op: 0, key, label: d[0], type: 'number', min: d[1], max: d[2], default: audio.sfx!.p[key] ?? d[3] })) : [...(audio.fade ? Object.entries(audio.fade).map(([k, v]) => ({ op: 0, key: `fade${k}`, label: `Fade ${k} s`, type: 'number', min: 0, max: 30, default: v! })) : []), ...(audio.duck !== undefined ? [{ op: 0, key: 'duck', label: 'Duck by dB', type: 'number', min: 0, max: 40, default: audio.duck }] : []), ...(audio.gain ?? []).map(([, v], i) => ({ op: 0, key: `gain.${i}`, label: `Level ${i + 1} dB`, type: 'number', min: -60, max: 12, default: v }))];
  all.push({ ...base('audio', fam, name, desc, tags, audio.sfx?.p.dur ?? 0), media: ['audio', 'video', 'sfx'], uses: audio.chain?.map((n) => n.node) ?? (audio.sfx ? [`synth:${audio.sfx.type}`] : ['level']), params: ps, audio });
}
};
video(VIDEO); transitions(TRANSITIONS);
const colors = (set: typeof COLOR) => { for (const [fam, rows] of Object.entries(set)) for (const [name, desc, tags, g, extra] of rows) { const fx = mk([['grade', g], ...(extra ?? [])]); all.push({ ...base('color', fam, name, desc, tags), uses: fx.map((x) => x.fx), params: params(fx), fx }); } };
colors(COLOR);
for (const [fam, rows] of Object.entries(TEXT)) for (const [name, desc, tags, sample, style, anim, pos, fx] of rows) all.push({ ...base('text', fam, name, desc, tags, 3), media: ['text'], uses: ['text', ...(fx ?? []).map((x) => x[0])], params: [{ op: 0, key: 'size', label: 'Size', type: 'number', min: 12, max: 400, default: style.size ?? 96 }, { op: 0, key: 'inDur', label: 'Entrance s', type: 'number', min: 0, max: 5, default: anim.inDur ?? 0.5 }, { op: 0, key: 'outDur', label: 'Exit s', type: 'number', min: 0, max: 5, default: anim.outDur ?? 0.4 }, { op: 0, key: 'stagger', label: 'Stagger', type: 'number', min: 0, max: 1, default: anim.stagger ?? 0.5 }, { op: 0, key: 'amount', label: 'Motion amount', type: 'number', min: 0, max: 3, default: anim.amount ?? 1 }], text: { sample, style, anim, ...(pos ? { pos } : {}), ...(fx ? { fx: mk(fx) } : {}) } });
/** Shots that slow down are rebuilt with optical flow; ones that also rush get shutter blur. */
const FLOW: Record<string, number> = { Velocity: 0.5, Ramps: 0.5, Trending: 0.5, 'Slow motion': 0, 'Reverse and freeze': 0.25 };
const speeds = (set: typeof SPEED) => { for (const [fam, rows] of Object.entries(set)) for (const [name, desc, tags, points, o] of rows) all.push({ ...base('speed', fam, name, desc, tags), media: ['video', 'audio'], uses: ['speed', ...(o?.fx ?? []).map((x) => x[0])], params: points.map(([, v], i) => ({ op: 0, key: `points.${i}`, label: `Point ${i + 1} speed`, type: 'number', min: -10, max: 10, default: v })), speed: { points, ...(o?.retime === 'blend' && FLOW[fam] !== undefined ? { retime: 'flow' as const, ...(FLOW[fam] ? { blur: FLOW[fam] } : {}) } : { retime: o?.retime ?? 'sample', ...(o?.blur ? { blur: o.blur } : {}) }), keepPitch: o?.pitch ?? true, ...(o?.beat ? { beat: o.beat } : {}), ...(o?.fx ? { fx: mk(o.fx) } : {}) } }); };
speeds(SPEED);
audio(AUDIO);
// Added in 1.1. Kept last so the thumbnails of older presets, which saved projects and packs refer to, keep their place.
const before = all.length; video(MORE_VIDEO); transitions(MORE_TRANSITIONS); audio(MORE_AUDIO); colors(MORE_COLOR); speeds(MORE_SPEED); const newer = all.length; speeds(VELOCITY); for (const p of all.slice(newer)) p.tags.push('new');
const errs: string[] = [], ids = new Set<string>(), sigs = new Map<string, string>();
for (const p of all) {
  if (ids.has(p.id)) errs.push(`duplicate id ${p.id}`); ids.add(p.id);
  errs.push(...checkPreset(p).map((x) => `${p.id}: ${x}`));
  for (const n of p.audio?.chain ?? []) for (const k of Object.keys(n.p)) if (!NODES[n.node].ps[k]) errs.push(`${p.id}: ${n.node} has no parameter ${k}`);
  for (const x of p.params) if (x.type === 'number' && typeof x.default === 'number' && (x.default < x.min - 1e-6 || x.default > x.max + 1e-6)) errs.push(`${p.id}: ${x.key} ${x.default} is outside ${x.min}..${x.max}`);
  const s = JSON.stringify([p.fx, p.tr, p.text, p.speed, p.audio]); if (sigs.has(s)) errs.push(`${p.id} is identical to ${sigs.get(s)}`); sigs.set(s, p.id);
}
for (const k of Object.keys(TREND)) { const [c, n] = [k.slice(0, k.indexOf('/')), k.slice(k.indexOf('/') + 1)]; if (!all.some((p) => p.cat === c && p.name === n)) errs.push(`trend entry ${k} matches no preset`); }
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
mkdirSync('presets', { recursive: true });
const count: Record<string, number> = {};
for (const cat of ['video', 'transition', 'color', 'text', 'audio', 'speed']) { const l = all.filter((p) => p.cat === cat); count[cat] = l.length; writeFileSync(`presets/${cat}.json`, `{"format":"clickforge-presets","version":1,"presets":[\n${l.map((p) => JSON.stringify(p)).join(',\n')}\n]}\n`); }
console.log(count, 'total', all.length);

/** ClickForge project data model. Timeline positions are integer project frames; source positions are integer ticks. */

/** 705,600,000 ticks per second divides exactly by 24/25/30/50/60/90/120 fps, their 1000/1001 versions, 44.1k and 48k. */
export const TICKS = 705_600_000;
export const SCHEMA = 2;

export type Rational = { n: number; d: number };
export type EaseName = 'linear' | 'in' | 'out' | 'inOut' | 'hold' | 'expoIn' | 'expoOut' | 'expoInOut' | 'backOut' | 'backIn' | 'bounceOut' | 'elasticOut';
export type Ease = EaseName | [number, number, number, number];
/** `t` is in frames from the clip start. `e` shapes the segment that starts at this key. */
export type Key = { t: number; v: number; e: Ease };
export type Anim = number | { k: Key[] };
export type ParamValue = Anim | string | number[];

export type Op = { fx: string; p: Record<string, ParamValue> };
export type FxInst = {
  id: string; presetId?: string; name: string; on: boolean;
  /** Master intensity, 0..1.5, scales the effect towards "no change". */
  mix: Anim;
  /** Range inside the clip in frames. dur 0 = until the clip ends. */
  at: number; dur: number;
  ops: Op[];
};
export type AudioFx = { id: string; presetId?: string; name: string; on: boolean; mix: number; chain: { node: string; p: Record<string, number> }[] };

export type SpeedPoint = { t: number; v: number; e: Ease };
export type Speed = { points: SpeedPoint[]; retime: 'sample' | 'blend' | 'flow'; keepPitch: boolean; presetId?: string; name?: string };

export type MaskShape = 'none' | 'rect' | 'ellipse' | 'linear' | 'polygon' | 'heart' | 'star';
export type Mask = { shape: MaskShape; x: Anim; y: Anim; w: Anim; h: Anim; rot: Anim; feather: Anim; expand: Anim; round: number; invert: boolean; pts: number[] };

export type BlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'softlight' | 'hardlight' | 'add' | 'subtract' | 'difference' | 'exclusion' | 'darken' | 'lighten' | 'dodge' | 'burn' | 'hue' | 'saturation' | 'color' | 'luminosity';

export type Transform = { x: Anim; y: Anim; sx: Anim; sy: Anim; rot: Anim; opacity: Anim; ax: Anim; ay: Anim; cl: Anim; ct: Anim; cr: Anim; cb: Anim; fit: 'fit' | 'fill' | 'blur'; flipH: boolean; flipV: boolean };

export type TextUnit = 'char' | 'word' | 'line' | 'all';
export type TextStyle = {
  font: string; weight: number; italic: boolean; size: number; color: string; color2: string; gradient: boolean;
  align: 'left' | 'center' | 'right'; caps: boolean; tracking: number; leading: number; width: number;
  stroke: number; strokeColor: string; shadow: number; shadowColor: string; shadowX: number; shadowY: number;
  glow: number; glowColor: string; box: 'none' | 'block' | 'line' | 'pill' | 'underline' | 'bar' | 'frame' | 'bubble' | 'marker'; boxColor: string; boxPad: number; boxRadius: number; boxAlpha: number;
  accent: string; accentWord: number; depth: number; depthColor: string;
};
export type TextAnim = {
  /** Named motions, see gl/text.ts */
  in: string; out: string; loop: string; unit: TextUnit; inDur: number; outDur: number; stagger: number; ease: Ease; amount: number;
  /** Caption behaviour: show words progressively over the clip */
  caption: 'none' | 'reveal' | 'highlight' | 'single' | 'box' | 'group';
};
export type TextData = { text: string; style: TextStyle; anim: TextAnim; presetId?: string };

export type ClipKind = 'video' | 'image' | 'audio' | 'text' | 'adjust' | 'sfx' | 'color';
export type Clip = {
  id: string; kind: ClipKind; name: string; mediaId?: string;
  start: number; dur: number;
  srcIn: number; srcLen: number;
  speed: Speed; flowMediaId?: string;
  tf: Transform; mask: Mask; blend: BlendMode; matte: 'none' | 'alpha' | 'luma' | 'alphaInv' | 'lumaInv';
  fx: FxInst[];
  audio: { gain: Anim; pan: Anim; fadeIn: number; fadeOut: number; mute: boolean; fx: AudioFx[] };
  text?: TextData; sfx?: { type: string; p: Record<string, number>; seed: number };
  color?: string; off: boolean; group?: string;
};
export type Transition = { id: string; presetId?: string; name: string; a: string; b: string; dur: number; ease: Ease; mix: number; fx: string; p: Record<string, ParamValue>; audioFade: boolean };
export type TrackKind = 'video' | 'text' | 'audio';
export type Track = { id: string; kind: TrackKind; name: string; clips: Clip[]; trans: Transition[]; hidden: boolean; locked: boolean; muted: boolean; solo: boolean; height: number; duck: number };

export type MediaKind = 'video' | 'image' | 'audio';
export type Media = {
  id: string; kind: MediaKind; name: string; path: string; size: number;
  /** ticks */ dur: number; w: number; h: number; fps: Rational; frames: number;
  hasAudio: boolean; channels: number; sampleRate: number; vcodec: string; acodec: string; vfr: boolean; hdr: boolean; alpha: boolean;
  /** set when the file could not be found on open */ missing?: boolean;
  derivedFrom?: string; builtin?: string;
};
export type Marker = { id: string; t: number; kind: 'beat' | 'user' | 'scene'; label: string };
export type Project = {
  app: 'clickforge'; schema: number; id: string; name: string; created: string;
  settings: { w: number; h: number; fps: Rational; bg: string; masterGain: number };
  media: Record<string, Media>; luts: Record<string, { name: string; size: number; data: string }>;
  tracks: Track[]; markers: Marker[]; inOut: [number, number] | null;
};

export type PresetCat = 'video' | 'transition' | 'color' | 'text' | 'audio' | 'speed';
/** Preset keyframes: [time, value, ease?]. u: 's' seconds from start, 'c' fraction of the clip, 'e' seconds before the end. */
export type PresetAnim = { k: [number, number, Ease?][]; u: 's' | 'c' | 'e' };
export type PresetValue = number | string | number[] | PresetAnim;
export type PresetParam = { op: number; key: string; label: string; type: string; min: number; max: number; default: number | string | number[] };
export type Preset = {
  id: string; v: number; name: string; cat: PresetCat; fam: string; desc: string; tags: string[]; media: ClipKind[] | ['cut'];
  /** seconds; 0 = whole clip */ dur: number; trend?: { rank: number; note: string };
  thumb: number; uses: string[]; params: PresetParam[];
  fx?: { fx: string; p: Record<string, PresetValue> }[]; intensity?: number;
  tr?: { fx: string; p: Record<string, PresetValue>; ease: Ease };
  text?: { sample: string; style: Partial<TextStyle>; anim: Partial<TextAnim>; pos?: [number, number]; fx?: { fx: string; p: Record<string, PresetValue> }[] };
  speed?: { points: [number, number, Ease?][]; retime: Speed['retime']; keepPitch: boolean; beat?: 'pulse' | 'step'; fx?: { fx: string; p: Record<string, PresetValue> }[] };
  audio?: { chain?: { node: string; p: Record<string, number> }[]; sfx?: { type: string; p: Record<string, number> }; fade?: { in?: number; out?: number }; duck?: number; gain?: [number, number, Ease?][] };
  custom?: boolean; pack?: string;
};

/** Rows in the preset thumbnail sheet, 32 to a row. */
export const THUMB_ROWS = 29;

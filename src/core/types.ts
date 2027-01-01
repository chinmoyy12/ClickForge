/** ClickForge project data model. Timeline positions are integer project frames; source positions are integer ticks. */

/** 705,600,000 ticks per second divides exactly by 24/25/30/50/60/90/120 fps, their 1000/1001 versions, 44.1k and 48k. */
export const TICKS = 705_600_000;
export const SCHEMA = 3;

export type Rational = { n: number; d: number };
export type EaseName = 'linear' | 'in' | 'out' | 'inOut' | 'hold' | 'expoIn' | 'expoOut' | 'expoInOut' | 'backOut' | 'backIn' | 'bounceOut' | 'elasticOut';
export type Ease = EaseName | [number, number, number, number];
/** `t` is in frames from the clip start. `e` shapes the segment that starts at this key. */
export type Key = { t: number; v: number; e: Ease };
/** Movement added on top of keyframes: `f` frames a second, `o` frames already elapsed at the clip start. */
export type Mod = { m: string; p: Record<string, number>; f: number; o: number; off?: boolean };
export type Anim = number | { k: Key[]; x?: Mod[] };
export type ParamValue = Anim | string | number[];

export type Op = { fx: string; p: Record<string, ParamValue> };
export type FxInst = {
  id: string; presetId?: string; name: string; on: boolean;
  /** Master intensity, 0..1.5, scales the effect towards "no change". */
  mix: Anim;
  /** Range inside the clip in frames. dur 0 = until the clip ends. */
  at: number; dur: number;
  ops: Op[];
  /** Limit the effect to one of the clip's masks, or to everything outside it. */
  mask?: string; outside?: boolean;
};
export type AudioFx = { id: string; presetId?: string; name: string; on: boolean; mix: number; chain: { node: string; p: Record<string, number> }[] };

export type SpeedPoint = { t: number; v: number; e: Ease };
export type Speed = { points: SpeedPoint[]; retime: 'sample' | 'blend' | 'flow'; /** Motion blur along the movement, with optical flow. 0.5 is a normal film shutter. */ blur?: number; keepPitch: boolean; presetId?: string; name?: string };

/** Outlines shared by masks and shape layers. */
export type Outline = 'rect' | 'ellipse' | 'linear' | 'band' | 'polygon' | 'star' | 'heart' | 'drop' | 'cross' | 'arrow' | 'chevron' | 'bubble' | 'cloud' | 'burst' | 'gear' | 'crescent' | 'leaf' | 'blob' | 'bolt' | 'ring' | 'pie' | 'tri' | 'para' | 'trapezoid' | 'line' | 'wave' | 'spiral' | 'path';
export type MaskMode = 'add' | 'subtract' | 'intersect' | 'difference' | 'none';
/** Corner points of a drawn path, six numbers each: x, y, incoming handle, outgoing handle, as fractions of the frame. */
export type PathKey = { t: number; pts: number[]; e: Ease };
export type Mask = {
  id: string; name: string; on: boolean; mode: MaskMode; shape: Outline;
  x: Anim; y: Anim; w: Anim; h: Anim; rot: Anim; feather: Anim; expand: Anim; opacity: Anim;
  round: number; sides: number; inner: number; invert: boolean; pts: number[]; open?: boolean; path?: PathKey[];
  /** Drawn on the clip itself, so it moves, turns and scales with it. Otherwise it stays put on the screen. */ stick?: boolean;
};

export type BlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'softlight' | 'hardlight' | 'add' | 'subtract' | 'difference' | 'exclusion' | 'darken' | 'lighten' | 'dodge' | 'burn' | 'hue' | 'saturation' | 'color' | 'luminosity';

export type Transform = { x: Anim; y: Anim; sx: Anim; sy: Anim; rot: Anim; opacity: Anim; ax: Anim; ay: Anim; /** depth (frame widths, away from the viewer), tilt and skew in degrees */ z: Anim; rx: Anim; ry: Anim; skew: Anim; cl: Anim; ct: Anim; cr: Anim; cb: Anim; fit: 'fit' | 'fill' | 'blur'; flipH: boolean; flipV: boolean };

export type TextUnit = 'char' | 'word' | 'line' | 'all';
export type TextStyle = {
  font: string; weight: number; italic: boolean; size: number; color: string; color2: string; gradient: boolean;
  align: 'left' | 'center' | 'right'; caps: boolean; tracking: number; leading: number; width: number;
  stroke: number; strokeColor: string; shadow: number; shadowColor: string; shadowX: number; shadowY: number;
  glow: number; glowColor: string; box: 'none' | 'block' | 'line' | 'pill' | 'underline' | 'bar' | 'frame' | 'bubble' | 'marker'; boxColor: string; boxPad: number; boxRadius: number; boxAlpha: number;
  accent: string; accentWord: number; depth: number; depthColor: string; /** outline only, see-through inside */ hollow?: boolean;
};
export type TextAnim = {
  /** Named motions, see gl/text.ts */
  in: string; out: string; loop: string; unit: TextUnit; inDur: number; outDur: number; stagger: number; ease: Ease; amount: number;
  /** Caption behaviour: show words progressively over the clip */
  caption: 'none' | 'reveal' | 'highlight' | 'single' | 'box' | 'group';
};
export type TextData = { text: string; style: TextStyle; anim: TextAnim; presetId?: string };

/** A drawn shape. Sizes are fractions of the frame's short side, line widths are points (1/1080 of it). */
export type ShapeData = {
  shape: Outline; w: Anim; h: Anim; round: number; sides: number; inner: number; pts: number[]; open: boolean;
  fill: string; fillOn: boolean; fill2: string; grad: 'none' | 'linear' | 'radial'; gradAngle: number; fillAlpha: number;
  stroke: Anim; strokeColor: string; dash: number; gap: number; cap: 'butt' | 'round';
  trimA: Anim; trimB: Anim; trimO: Anim; copies: number; cx: Anim; cy: Anim; crot: Anim; cscale: Anim; cfade: number; radial: Anim; rough: Anim; roughRate: number; twist: Anim; pucker: Anim;
  shadow: number; glow: number; glowColor: string;
};
export type ModelSrc = 'cube' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'capsule' | 'pyramid' | 'gem' | 'knot' | 'coin' | 'screen' | 'card' | 'star' | 'heart' | 'bolt' | 'arrow' | 'cross' | 'text' | 'mesh';
/** A run of triangles with one material. `tex` is an index into the mesh's pictures. */
export type MeshPart = { name: string; start: number; count: number; color: string; metal: number; rough: number; tex?: number; glow?: string };
/** An imported 3D file, kept inside the project as base64 numbers. */
export type MeshData = { name: string; pos: string; nrm: string; uv: string; idx: string; parts: MeshPart[]; images: string[] };
/** A 3D object. Size is a share of the frame's short side. Angles are degrees. */
export type ModelData = {
  src: ModelSrc; mesh?: string; text?: string; font?: string; size: Anim; /** thickness of letters and flat shapes */ depth: number; bevel: number;
  color: string; metal: Anim; rough: Anim; /** use the colours inside an imported file */ own: boolean; /** picture or video shown on the surface */ tex?: string; glow: Anim;
  az: Anim; el: Anim; power: Anim; ambient: Anim; lightColor: string; /** how much of the picture behind is mirrored */ reflect: Anim; /** shadow on the ground under it */ shadow: Anim; soft: number;
};
export type Cam = { zoom: Anim; focus: Anim; aperture: Anim; /** Points found by the 3D camera tracker: x, y, z in the same units as a layer's position */ cloud?: number[]; /** how far off they are, in pixels */ err?: number; /** the camera only turned, so there is no depth */ pan?: boolean };
/** Person cut-out: a grey video of the same frames, white where the person is. `from` is the source frame of its first picture. */
export type Cut = { mediaId: string; from: number; keep: 'person' | 'background'; grow: number; soft: number; /** Brush lines, when this was cut out with the roto brush */ strokes?: { f: number; keep: boolean; r: number; pts: number[] }[] };

export type ClipKind = 'video' | 'image' | 'audio' | 'text' | 'adjust' | 'sfx' | 'color' | 'shape' | 'null' | 'camera' | 'model';
export type Clip = {
  id: string; kind: ClipKind; name: string; mediaId?: string;
  start: number; dur: number;
  srcIn: number; srcLen: number;
  speed: Speed; flowMediaId?: string;
  tf: Transform; masks: Mask[]; blend: BlendMode; matte: 'none' | 'alpha' | 'luma' | 'alphaInv' | 'lumaInv';
  fx: FxInst[];
  audio: { gain: Anim; pan: Anim; fadeIn: number; fadeOut: number; mute: boolean; fx: AudioFx[] };
  text?: TextData; sfx?: { type: string; p: Record<string, number>; seed: number };
  color?: string; off: boolean; group?: string;
  shape?: ShapeData; cam?: Cam; model?: ModelData; cut?: Cut;
  /** Clip whose movement this one follows. */ parent?: string;
  /** Smear movement between frames, like a real shutter. */ mblur?: boolean;
  /** Stay fixed to the screen when a camera moves. */ pinned?: boolean;
};
export type Transition = { id: string; presetId?: string; name: string; a: string; b: string; dur: number; ease: Ease; mix: number; fx: string; p: Record<string, ParamValue>; audioFade: boolean };
export type TrackKind = 'video' | 'text' | 'audio';
export type Track = { id: string; kind: TrackKind; name: string; clips: Clip[]; trans: Transition[]; hidden: boolean; locked: boolean; muted: boolean; solo: boolean; height: number; duck: number; /** Mixer strip: fader in dB, balance, and effects on the whole track */ gain?: number; pan?: number; fx?: AudioFx[] };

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
  settings: { w: number; h: number; fps: Rational; bg: string; masterGain: number; /** Effects on the finished mix */ busFx?: AudioFx[] };
  media: Record<string, Media>; luts: Record<string, { name: string; size: number; data: string }>;
  /** Imported 3D files */ meshes?: Record<string, MeshData>;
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
  speed?: { points: [number, number, Ease?][]; retime: Speed['retime']; blur?: number; keepPitch: boolean; beat?: 'pulse' | 'step'; fx?: { fx: string; p: Record<string, PresetValue> }[] };
  audio?: { chain?: { node: string; p: Record<string, number> }[]; sfx?: { type: string; p: Record<string, number> }; fade?: { in?: number; out?: number }; duck?: number; gain?: [number, number, Ease?][] };
  custom?: boolean; pack?: string;
};

/** Rows in the preset thumbnail sheet, 32 to a row. */
export const THUMB_ROWS = 29;

/** The one render path. Live preview, thumbnails and export all call Engine.render() with the same project and frame number. */
import { ease, isAnim, val } from '../core/anim';
import { cameraAt, flat, inv3, layerMatrix, mul3, place3d, type M3 } from '../core/matrix';
import { curve as speedCurve, fpsOf, speedNow, srcTime } from '../core/speed';
import type { Clip, FxInst, Mask, Media, Op, Project, Track, Transition } from '../core/types';
import { FX } from './fx'; import { Flow, FLOW_SHADERS, type Pic } from './flow';
import { COMMON, VERT, type FxDef } from './glsl';
import { drawMasks, drawShape, maskKey, shapeStill } from './shape';
import { loadModels, Models } from './model';
import { drawText, FONTS, isStill } from './text';
import { TR, TR_COMMON } from './transitions';

export type Src = { key: string; w: number; h: number; bitmap?: ImageBitmap | HTMLCanvasElement; yuv?: Uint8Array; still?: boolean };
export interface FrameProvider {
  /** Returns the picture if it is ready, or the nearest available one with `exact:false`. */
  get(media: Media, index: number): { src: Src; exact: boolean } | null;
}
export type Need = { media: Media; index: number };
export type RenderOpts = { bypassFx?: boolean; only?: string; compare?: number };
type Tex = { t: WebGLTexture; w: number; h: number };
type Fbo = Tex & { f: WebGLFramebuffer };
type Prog = { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> };

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const hex = (h: string): [number, number, number] => { const n = parseInt((h || '#000000').slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

const BLEND = `${COMMON} uniform sampler2D uTex; uniform sampler2D uDst; uniform sampler2D uMat; uniform float uOp; uniform int uMode; uniform sampler2D uMask; uniform int uMk; uniform int uMt;
float sat3(vec3 c){ return max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); } float lm(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
vec3 clipc(vec3 c){ float l=lm(c),n=min(c.r,min(c.g,c.b)),x=max(c.r,max(c.g,c.b)); if(n<0.) c=l+(c-l)*l/(l-n); if(x>1.) c=l+(c-l)*(1.-l)/(x-l); return c; }
vec3 sl(vec3 c,float l){ return clipc(c+l-lm(c)); } vec3 ss(vec3 c,float s){ float mn=min(c.r,min(c.g,c.b)),mx=max(c.r,max(c.g,c.b)); return mx>mn?(c-mn)*s/(mx-mn):vec3(0.); }
vec3 hl(vec3 a,vec3 b){ return mix(2.*a*b,1.-2.*(1.-a)*(1.-b),step(.5,b)); }
vec3 bm(vec3 d,vec3 s){ if(uMode==1) return d*s; if(uMode==2) return d+s-d*s; if(uMode==3) return hl(s,d); if(uMode==4) return mix(d-(1.-2.*s)*d*(1.-d),d+(2.*s-1.)*(mix(((16.*d-12.)*d+4.)*d,sqrt(max(d,0.)),step(.25,d))-d),step(.5,s)); if(uMode==5) return hl(d,s); if(uMode==6) return min(d+s,1.); if(uMode==7) return max(d-s,0.); if(uMode==8) return abs(d-s); if(uMode==9) return d+s-2.*d*s; if(uMode==10) return min(d,s); if(uMode==11) return max(d,s); if(uMode==12) return min(vec3(1.),d/max(1.-s,.004)); if(uMode==13) return 1.-min(vec3(1.),(1.-d)/max(s,.004)); if(uMode==14) return sl(ss(s,sat3(d)),lm(d)); if(uMode==15) return sl(ss(d,sat3(s)),lm(d)); if(uMode==16) return sl(s,lm(d)); if(uMode==17) return sl(d,lm(s)); return s; }
float mask(vec2 uv){ return uMk==0?1.:texture(uMask,vec2(uv.x,1.-uv.y)).a; }
void main(){ vec4 s=texture(uTex,v),d=texture(uDst,v); float k=uOp*mask(v); if(uMt>0){ vec4 m=texture(uMat,v); float a=(uMt==1||uMt==3)?m.a:lum(m.rgb); k*=uMt>2?1.-a:a; } s*=k; if(uMode==0){ o=s+d*(1.-s.a); return; } vec3 sc=s.a>0.?s.rgb/s.a:vec3(0.),dc=d.a>0.?d.rgb/d.a:vec3(0.); vec3 b=bm(clamp(dc,0.,1.),clamp(sc,0.,1.)); vec3 r=(1.-d.a)*s.rgb+(1.-s.a)*d.rgb+s.a*d.a*b; o=vec4(r,s.a+d.a*(1.-s.a)); }`;
const PLACE = `${COMMON} uniform sampler2D uTex; uniform sampler2D uUv; uniform sampler2D uVv; uniform int uYuv; uniform vec2 uPos; uniform vec2 uSz; uniform float uRot; uniform vec2 uAnc; uniform vec4 uCrop; uniform vec2 uFlip; uniform float uDark; uniform float uW; uniform int uWarp; uniform mat3 uInv; uniform int uCut; uniform sampler2D uCutT; uniform vec3 uCutP;
void main(){ vec2 q=(v-.5)*uRes; q.y=-q.y; float near=1.; if(uWarp==1){ vec3 h=uInv*vec3(q,1.); if(h.z<=1e-5){ o=vec4(0.); return; } q=h.xy/h.z; } else { q-=uPos; q=rot(-uRot)*q; } q+=uAnc; vec2 u=q/uSz*uFlip+.5; vec2 aw=uWarp==1?max(fwidth(u),1e-5):1./abs(uSz); vec2 lo=uCrop.xy,hi=1.-uCrop.zw; vec2 e=smoothstep(lo-aw*.5,lo+aw*.5,u)*smoothstep(hi+aw*.5,hi-aw*.5,u); float k=e.x*e.y; if(k<=0.){ o=vec4(0.); return; } u=clamp(u,0.,1.); vec4 c; if(uYuv==1){ float y=texture(uTex,u).r,b=texture(uUv,u).r-.50196,r=texture(uVv,u).r-.50196; c=vec4(clamp(vec3(y+1.5748*r,y-.1873*b-.4681*r,y+1.8556*b),0.,1.),1.); } else c=texture(uTex,u); c.rgb*=uDark; if(uCut>0){ float m=texture(uCutT,u).r; float a=smoothstep(.5-uCutP.x-uCutP.y,.5+uCutP.x-uCutP.y,m); c*=uCut==2?1.-a:a; } o=c*k*uW; }`;
/** A frame-sized layer seen through a 3D placement. */
const WARP = `${COMMON} uniform sampler2D uTex; uniform mat3 uInv; uniform float uW; uniform float uFlipY; void main(){ vec2 q=(v-.5)*uRes; q.y=-q.y; vec3 h=uInv*vec3(q,1.); if(h.z<=1e-5){ o=vec4(0.); return; } vec2 u=h.xy/h.z/uRes+.5,w=max(fwidth(u),1e-5); float k=smoothstep(-.5*w.x,.5*w.x,u.x)*smoothstep(1.+.5*w.x,1.-.5*w.x,u.x)*smoothstep(-.5*w.y,.5*w.y,u.y)*smoothstep(1.+.5*w.y,1.-.5*w.y,u.y); u=clamp(u,0.,1.); o=texture(uTex,vec2(u.x,uFlipY>.5?u.y:1.-u.y))*k*uW; }`;
const PART = `${COMMON} uniform sampler2D uTex; uniform sampler2D uDst; uniform sampler2D uMask; uniform int uMi; void main(){ float m=texture(uMask,vec2(v.x,1.-v.y)).a; o=mix(texture(uDst,v),texture(uTex,v),uMi==1?1.-m:m); }`;
const COPY = `${COMMON} uniform sampler2D uTex; uniform float uFlipY; void main(){ o=texture(uTex,vec2(v.x,uFlipY>.5?1.-v.y:v.y)); }`;
const DOWN = `${COMMON} uniform sampler2D uTex; void main(){ vec2 d=.5/uRes; o=(texture(uTex,v+vec2(-d.x,-d.y)*.5)+texture(uTex,v+vec2(d.x,-d.y)*.5)+texture(uTex,v+vec2(-d.x,d.y)*.5)+texture(uTex,v+vec2(d.x,d.y)*.5))*.25; }`;
const GAUSS = `${COMMON} uniform sampler2D uTex; uniform vec2 uDir; uniform float uSig; void main(){ vec4 s=texture(uTex,v); float w=1.; for(int i=1;i<13;i++){ float x=float(i); float g=exp(-.5*x*x/(uSig*uSig)); if(g<.002) break; s+=(texture(uTex,v+uDir*x)+texture(uTex,v-uDir*x))*g; w+=2.*g; } o=s/w; }`;
const TINT = `${COMMON} uniform sampler2D uTex; uniform float uK; void main(){ o=vec4(0.,0.,0.,texture(uTex,v).a*uK); }`;
const SCALE = `${COMMON} uniform sampler2D uTex; uniform float uK; void main(){ o=texture(uTex,v)*uK; }`;
/** A clip with nothing done to it, for footage shown on a 3D surface. */
const FLATSPEED: Clip['speed'] = { points: [{ t: 0, v: 1, e: 'linear' }, { t: 1, v: 1, e: 'linear' }], retime: 'sample', keepPitch: true }, PLAIN: Clip['tf'] = { x: 0, y: 0, sx: 1, sy: 1, rot: 0, opacity: 1, ax: 0, ay: 0, z: 0, rx: 0, ry: 0, skew: 0, cl: 0, ct: 0, cr: 0, cb: 0, fit: 'fill', flipH: false, flipV: false };
const loopSec = (m: Media, s: number) => { const d = m.frames / Math.max(1, fpsOf(m.fps)); return d > 0 ? s % d : 0; };
const MODES = ['normal', 'multiply', 'screen', 'overlay', 'softlight', 'hardlight', 'add', 'subtract', 'difference', 'exclusion', 'darken', 'lighten', 'dodge', 'burn', 'hue', 'saturation', 'color', 'luminosity'];
/** Movement is averaged over this many moments for a clip with motion blur, across half a frame like a film shutter. */
const SHUTTER = 9;

/** Uniform declarations for a definition's parameters. */
const decl = (d: FxDef) => d.ps.map((p) => (p.t === 'f' || p.t === 'e' ? (p.k === 'lut' ? '' : `uniform float p_${p.k};`) : p.t === 'c' ? `uniform vec3 p_${p.k};` : p.t === 'bands' ? `uniform float p_${p.k}[8];` : 'uniform sampler2D uCurve;')).join('\n');
export function fxSource(d: FxDef): string {
  return `${COMMON}uniform sampler2D uTex; uniform sampler2D uBlur; uniform sampler2D uH0; uniform sampler2D uH1; uniform sampler2D uH2; uniform sampler2D uH3; ${d.lut ? 'uniform sampler3D uLut;' : ''}
${decl(d)}
vec4 T(vec2 u){ return texture(uTex,u); } vec4 B(vec2 u){ return texture(uBlur,u); }
vec4 H(int i,vec2 u){ return i==0?texture(uH0,u):i==1?texture(uH1,u):i==2?texture(uH2,u):texture(uH3,u); }
${d.glsl}
void main(){ vec4 s=T(v); ${d.color ? 'vec4 r=s; if(s.a>.001){ r=vec4(max(grade(s.rgb/s.a,v),0.)*s.a,s.a); }' : 'vec4 r=fx(v);'} r=uFade>=.9999?r:mix(s,r,uFade); o=vec4(clamp(r.rgb,0.,4.),clamp(r.a,0.,1.)); }`;
}
export const trSource = (d: FxDef) => `${COMMON}${TR_COMMON}${decl(d)}
${d.glsl}
void main(){ if(uPr<=0.){ o=texture(uA,v); return; } if(uPr>=1.){ o=texture(uB,v); return; } vec4 r=tr(v); o=vec4(clamp(r.rgb,0.,4.),clamp(r.a,0.,1.)); }`;

/** Shutter length for optical flow, as a share of the movement between two source frames. Grows with speed, like a real camera moving faster. */
export const flowBlur = (c: Clip, localSec: number, p: Project, fps: number) => Math.min(6, (c.speed.blur ?? 0) * Math.abs(speedNow(c, localSec, p.settings.fps)) * (fps / fpsOf(p.settings.fps)));
/** Which source frames a clip shows at a local time, with blend weights. */
export function sourceFrames(clip: Clip, media: Media, localSec: number, p: Project): { index: number; w: number }[] {
  const fps = fpsOf(media.fps), last = Math.max(0, media.frames - 1), cl = (i: number) => Math.max(0, Math.min(last, i));
  const pos = srcTime(clip, localSec, p.settings.fps) * fps;
  if (clip.speed.retime === 'flow' && !clip.flowMediaId && speedCurve(clip.speed.points).range > 1e-6) {
    const i = Math.floor(pos + 1e-4), f = Math.max(0, pos - i), sh = flowBlur(clip, localSec, p, fps), blurred = sh > 0.02;
    // moving faster than the source frames: average the real ones across the shutter, as a camera would, instead of stretching an estimate
    if (sh > 1) { const n = Math.min(8, Math.round(sh) + 1), seen = new Map<number, number>(); for (let k = 0; k < n; k++) { const j = cl(Math.round(pos + (k / (n - 1) - 0.5) * sh)); seen.set(j, (seen.get(j) ?? 0) + 1 / n); } return [...seen].map(([index, w]) => ({ index, w })); } return (!blurred && (f < 0.015 || f > 0.985)) || cl(i + 1) === cl(i) ? [{ index: cl(f > 0.985 ? i + 1 : i), w: 1 }] : [{ index: cl(i), w: 1 - f }, { index: cl(i + 1), w: f }];
  }
  if (clip.speed.retime === 'blend' && speedCurve(clip.speed.points).range > 1e-6) {
    const span = Math.abs(speedNow(clip, localSec, p.settings.fps)) * (fps / fpsOf(p.settings.fps));
    if (span <= 1.001) { const i = Math.floor(pos + 1e-4), f = pos - i; return f < 0.02 || cl(i + 1) === cl(i) ? [{ index: cl(i), w: 1 }] : [{ index: cl(i), w: 1 - f }, { index: cl(i + 1), w: f }]; }
    const n = Math.min(4, Math.ceil(span)), out: { index: number; w: number }[] = [];
    for (let k = 0; k < n; k++) out.push({ index: cl(Math.floor(pos + (span * k) / n + 1e-4)), w: 1 / n });
    return out;
  }
  return [{ index: cl(Math.floor(pos + 1e-4)), w: 1 }];
}
const cutIndex = (c: Clip, cut: Media, i: number) => Math.max(0, Math.min(cut.frames - 1, i - c.cut!.from));
const active = (f: FxInst, local: number) => f.on && (local >= f.at || f.at === 0) && (!f.dur || local < f.at + f.dur);
/** Frames drop to a lower rate when a step-printing effect is on the clip. */
function stepped(clip: Clip, sec: number, local: number): number {
  for (const f of clip.fx) if (active(f, local)) for (const o of f.ops) if (FX[o.fx]?.time) { const r = val(o.p.fps as number, local); return Math.floor(sec * r + 1e-4) / r; }
  return sec;
}
export function activePair(t: Track, frame: number): { clip?: Clip; tr?: Transition; a?: Clip; b?: Clip; q?: number } | null {
  for (const r of t.trans) {
    const b = t.clips.find((c) => c.id === r.b), a = t.clips.find((c) => c.id === r.a);
    if (!a || !b) continue;
    const s = b.start - Math.floor(r.dur / 2);
    if (frame >= s && frame < s + r.dur) return { tr: r, a, b, q: (frame - s + 0.5) / r.dur };
  }
  const clip = t.clips.find((c) => frame >= c.start && frame < c.start + c.dur);
  return clip ? { clip } : null;
}

export class Engine {
  gl: WebGL2RenderingContext; W = 0; H = 0;
  private progs = new Map<string, Prog>(); private pool: Fbo[] = []; private used = 0; private low = new Map<string, Fbo[]>();
  private tex = new Map<string, { t: WebGLTexture[]; w: number; h: number; at: number }>(); private tick = 0;
  private curves = new Map<string, WebGLTexture>(); private luts = new Map<string, WebGLTexture>(); private textCv = new Map<string, HTMLCanvasElement>();
  private black: WebGLTexture; private half: boolean; errors: string[] = []; missed: Need[] = []; inexact = 0; lost = false;
  constructor(public canvas: HTMLCanvasElement | OffscreenCanvas, opts: { preserve?: boolean; maxTex?: number } = {}) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: !!opts.preserve, powerPreference: 'high-performance' }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('This computer could not start WebGL 2, which ClickForge needs to draw video. Update the graphics driver and try again.');
    this.gl = gl; this.maxTex = opts.maxTex ?? 48;
    this.half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('OES_texture_float_linear');
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.progs.clear(); this.pending.clear(); this.pool = []; this.low.clear(); this.tex.clear(); this.curves.clear(); this.luts.clear(); this.flow = null; this.models = null; this.still = null; this.init(); });
    this.black = gl.createTexture()!; this.init();
  }
  private maxTex: number; private flow: Flow | null = null; private models: Models | null = null; /** the picture so far, for objects that mirror it */ private under: Tex | null = null;
  private init() {
    const gl = this.gl, b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.black = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.black); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); this.filter();
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  }
  private filter(mode = 0, mip = false) { const gl = this.gl; const m = mode || gl.LINEAR; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : m); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, m); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
  gpuName() { const e = this.gl.getExtension('WEBGL_debug_renderer_info'); return e ? String(this.gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : 'unknown'; }

  /** Started but not yet checked programs. The driver builds these on its own threads. */
  private pending = new Map<string, { pr: WebGLProgram; sh: WebGLShader[] }>();
  private begin(key: string, src: string) { const gl = this.gl, mk = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); return o; }, pr = gl.createProgram()!, sh = [mk(gl.VERTEX_SHADER, VERT), mk(gl.FRAGMENT_SHADER, src)]; for (const x of sh) gl.attachShader(pr, x); gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); const j = { pr, sh }; this.pending.set(key, j); return j; }
  prog(key: string, src: () => string): Prog {
    let p = this.progs.get(key);
    if (p) return p;
    const gl = this.gl, j = this.pending.get(key) ?? this.begin(key, src()); this.pending.delete(key);
    if (!gl.getProgramParameter(j.pr, gl.LINK_STATUS) && !gl.isContextLost()) { const m = `Shader ${key}: ${j.sh.map((x) => gl.getShaderInfoLog(x) ?? '').join(' ').trim() || gl.getProgramInfoLog(j.pr)}`; this.errors.push(m); throw new Error(m); }
    j.sh.forEach((x) => gl.deleteShader(x)); p = { p: j.pr, u: new Map() }; this.progs.set(key, p); return p;
  }
  /** Start building every effect a project uses, so the first play does not stutter while the driver compiles them. */
  warm(p: Project) {
    if (this.lost || !this.gl.getExtension('KHR_parallel_shader_compile')) return; const add = (k: string, s: () => string) => { if (!this.progs.has(k) && !this.pending.has(k)) this.begin(k, s()); };
    for (const [k, s] of [['place', PLACE], ['warp', WARP], ['blend', BLEND], ['copy', COPY], ['down', DOWN], ['gauss', GAUSS]]) add(k, () => s);
    for (const t of p.tracks) { for (const c of t.clips) { if (c.speed.retime === 'flow') for (const [k, s] of Object.entries(FLOW_SHADERS)) add(`flow:${k}`, () => s); for (const f of c.fx) for (const o of f.ops) { const d = FX[o.fx]; if (d && !d.time) add(`fx:${d.id}`, () => fxSource(d)); } } for (const r of t.trans) { const d = TR[r.fx]; if (d) add(`tr:${d.id}`, () => trSource(d)); } }
  }
  private loc(p: Prog, n: string) { let l = p.u.get(n); if (l === undefined) { l = this.gl.getUniformLocation(p.p, n); p.u.set(n, l); } return l; }
  private f1(p: Prog, n: string, x: number) { const l = this.loc(p, n); if (l) this.gl.uniform1f(l, x); }
  private i1(p: Prog, n: string, x: number) { const l = this.loc(p, n); if (l) this.gl.uniform1i(l, x); }
  private f2(p: Prog, n: string, x: number, y: number) { const l = this.loc(p, n); if (l) this.gl.uniform2f(l, x, y); }
  private f4(p: Prog, n: string, a: number, b: number, c: number, d: number) { const l = this.loc(p, n); if (l) this.gl.uniform4f(l, a, b, c, d); }
  private m3(p: Prog, n: string, m: M3) { const l = this.loc(p, n); if (l) this.gl.uniformMatrix3fv(l, true, m); }
  private bind(p: Prog, n: string, unit: number, t: WebGLTexture, target = 0) { const l = this.loc(p, n); if (!l) return; const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target || gl.TEXTURE_2D, t); gl.uniform1i(l, unit); }

  private mkFbo(w: number, h: number): Fbo {
    const gl = this.gl, t = gl.createTexture()!, f = gl.createFramebuffer()!;
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t);
    if (this.half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.filter(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && this.half && !gl.isContextLost()) { this.half = false; gl.deleteTexture(t); gl.deleteFramebuffer(f); return this.mkFbo(w, h); }
    return { t, f, w, h };
  }
  private take(): Fbo { if (this.used >= this.pool.length) this.pool.push(this.mkFbo(this.W, this.H)); return this.pool[this.used++]; }
  private draw(p: Prog, dst: Fbo | null, w = this.W, h = this.H) {
    const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, w, h);
    this.f2(p, 'uRes', w, h); const m = Math.min(w, h); this.f2(p, 'uAsp', w / m, h / m); this.f1(p, 'uPt', m / 1080);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  private use(p: Prog) { this.gl.useProgram(p.p); return p; }
  private clear(dst: Fbo, c = [0, 0, 0, 0]) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.clearColor(c[0], c[1], c[2], c[3]); gl.clear(gl.COLOR_BUFFER_BIT); }

  resize(w: number, h: number) {
    if (w === this.W && h === this.H) return;
    const gl = this.gl;
    for (const f of [...this.pool, ...[...this.low.values()].flat()]) { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.f); }
    this.pool = []; this.low.clear(); this.W = w; this.H = h; this.canvas.width = w; this.canvas.height = h;
  }
  /** Gaussian blur at reduced resolution. radius in pt (px on a 1080-wide frame). */
  private blurOf(src: Tex, radius: number): Tex {
    let sig = Math.max(0.01, (radius * 0.5 * Math.min(this.W, this.H)) / 1080), w = this.W, h = this.H, cur: Tex = src, lv = 0;
    if (sig < 0.35) return src;
    const get = (w2: number, h2: number, i: number) => { const k = `${w2}x${h2}`; let a = this.low.get(k); if (!a) this.low.set(k, (a = [])); while (a.length <= i) a.push(this.mkFbo(w2, h2)); return a[i]; };
    while (sig > 3.4 && Math.min(w, h) > 8) { const nw = Math.max(4, w >> 1), nh = Math.max(4, h >> 1), d = get(nw, nh, 0); const p = this.use(this.prog('down', () => DOWN)); this.bind(p, 'uTex', 0, cur.t); this.draw(p, d, nw, nh); sig /= w / nw; w = nw; h = nh; cur = d; lv++; }
    const a = get(w, h, 1), b = get(w, h, 2), p = this.use(this.prog('gauss', () => GAUSS));
    this.f1(p, 'uSig', sig); this.bind(p, 'uTex', 0, cur.t); this.f2(p, 'uDir', 1 / w, 0); this.draw(p, a, w, h);
    this.bind(p, 'uTex', 0, a.t); this.f2(p, 'uDir', 0, 1 / h); this.draw(p, b, w, h);
    void lv; return b;
  }

  private upload(s: Src): { t: WebGLTexture[]; w: number; h: number } {
    const e = this.tex.get(s.key);
    if (e) { e.at = ++this.tick; return e; }
    const gl = this.gl;
    let reuse: WebGLTexture[] | null = null;
    if (this.tex.size >= this.maxTex) {
      let old = '', at = Infinity;
      for (const [k, v] of this.tex) if (v.at < at) { at = v.at; old = k; }
      const o = this.tex.get(old)!; this.tex.delete(old);
      if (s.yuv && o.t.length === 3 && o.w === s.w && o.h === s.h) reuse = o.t; else o.t.forEach((x) => gl.deleteTexture(x));
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    let t: WebGLTexture[];
    if (s.yuv) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      const cw = (s.w + 1) >> 1, ch = (s.h + 1) >> 1, n = s.w * s.h, m = cw * ch, parts: [number, number, number][] = [[s.w, s.h, 0], [cw, ch, n], [cw, ch, n + m]];
      t = parts.map(([w, h, off], i) => { const x = reuse?.[i] ?? gl.createTexture()!; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, x); if (reuse) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.UNSIGNED_BYTE, s.yuv!, off); else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, s.yuv!, off); this.filter(); } return x; });
    } else {
      const x = gl.createTexture()!; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, x);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, s.bitmap!);
      if (s.still) gl.generateMipmap(gl.TEXTURE_2D); this.filter(0, !!s.still); t = [x];
    }
    const r = { t, w: s.w, h: s.h, at: ++this.tick }; this.tex.set(s.key, r); return r;
  }
  forget(prefix: string) { for (const [k, v] of this.tex) if (k.startsWith(prefix)) { v.t.forEach((x) => this.gl.deleteTexture(x)); this.tex.delete(k); } }

  private curveTex(pts: number[]): WebGLTexture {
    const k = pts.join(); let t = this.curves.get(k);
    if (t) return t;
    const gl = this.gl, d = new Float32Array(256), n = pts.length / 2, P = Array.from({ length: n }, (_, i) => [pts[i * 2], pts[i * 2 + 1]]).sort((a, b) => a[0] - b[0]);
    // monotone cubic, so the curve never overshoots between points
    const dx = P.slice(1).map((p, i) => Math.max(1e-5, p[0] - P[i][0])), sl = P.slice(1).map((p, i) => (p[1] - P[i][1]) / dx[i]), m = P.map((_, i) => (i === 0 ? sl[0] : i === n - 1 ? sl[n - 2] : sl[i - 1] * sl[i] <= 0 ? 0 : (2 * sl[i - 1] * sl[i]) / (sl[i - 1] + sl[i])));
    for (let i = 0; i < 256; i++) { const x = i / 255; let j = 0; while (j < n - 2 && x > P[j + 1][0]) j++; if (x <= P[0][0]) { d[i] = P[0][1]; continue; } if (x >= P[n - 1][0]) { d[i] = P[n - 1][1]; continue; } const h = dx[j], u = (x - P[j][0]) / h, u2 = u * u, u3 = u2 * u; d[i] = (2 * u3 - 3 * u2 + 1) * P[j][1] + (u3 - 2 * u2 + u) * h * m[j] + (-2 * u3 + 3 * u2) * P[j + 1][1] + (u3 - u2) * h * m[j + 1]; }
    t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 256, 1, 0, gl.RED, gl.FLOAT, d); this.filter();
    if (this.curves.size > 64) { const [o, x] = this.curves.entries().next().value!; gl.deleteTexture(x); this.curves.delete(o); }
    this.curves.set(k, t); return t;
  }
  private lutTex(p: Project, id: string): WebGLTexture | null {
    const l = p.luts[id]; if (!l) return null;
    let t = this.luts.get(id); if (t) return t;
    const gl = this.gl, bin = atob(l.data), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const f = new Float32Array(u8.buffer); t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB16F, l.size, l.size, l.size, 0, gl.RGB, gl.FLOAT, f);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, a, b);
    this.luts.set(id, t); return t;
  }

  /** Beat pulse: markers when the project has them, otherwise a 120 bpm grid. */
  static beat(p: Project, frame: number): [number, number] {
    const fps = fpsOf(p.settings.fps); let last = -1, n = 0;
    let any = false;
    for (const m of p.markers) if (m.kind === 'beat') { any = true; if (m.t <= frame && m.t > last) { last = m.t; n++; } else if (m.t <= frame) n++; }
    if (!any) { const t = frame / fps + 1e-6; n = Math.floor(t * 2); return [Math.exp(-(t * 2 - n) * 0.5 * 7), n]; }
    return [last < 0 ? 0 : Math.exp((-(frame - last) / fps) * 7), n];
  }

  /** Every source frame this output frame needs, so a player can fetch ahead and an export can wait. */
  static needs(p: Project, frame: number, opts: RenderOpts = {}): Need[] {
    const out: Need[] = [], fps = fpsOf(p.settings.fps);
    const add = (c: Clip) => {
      const tx = c.model?.tex && !c.off ? p.media[c.model.tex] : null; if (tx) out.push({ media: tx, index: tx.kind === 'image' ? 0 : Math.min(tx.frames - 1, Math.floor(loopSec(tx, (frame - c.start) / fps) * fpsOf(tx.fps) + 1e-4)) });
      const m = c.speed.retime === 'flow' && c.flowMediaId ? p.media[c.flowMediaId] : c.mediaId ? p.media[c.mediaId] : null;
      if (!m || m.kind === 'audio' || c.off) return;
      if (m.kind === 'image') { out.push({ media: m, index: 0 }); return; }
      const local = frame - c.start, sec = stepped(c, local / fps, local);
      const cut = c.cut ? p.media[c.cut.mediaId] : null; for (const s of sourceFrames(c, m, sec, p)) { out.push({ media: m, index: s.index }); if (cut) out.push({ media: cut, index: cutIndex(c, cut, s.index) }); }
      if (!opts.bypassFx) for (const f of c.fx) if (active(f, local)) for (const o of f.ops) { const h = FX[o.fx]?.hist; if (h) { const d = val((o.p.delay ?? FX[o.fx].ps.find((x) => x.k === 'delay')!.d) as number, local); for (let k = 1; k <= h; k++) { const i = sourceFrames(c, m, Math.max(0, sec - d * k), p)[0].index; out.push({ media: m, index: i }); if (cut) out.push({ media: cut, index: cutIndex(c, cut, i) }); } } }
    };
    for (const t of p.tracks) { if (t.kind === 'audio' || t.hidden) continue; const s = activePair(t, frame); if (s?.clip) add(s.clip); if (s?.a) { add(s.a); add(s.b!); } }
    const seen = new Set<string>();
    return out.filter((n) => { const k = `${n.media.id}:${n.index}`; if (seen.has(k)) return false; seen.add(k); return true; });
  }

  /** Clip picture placed on a frame-sized layer, before effects. */
  private place(p: Project, c: Clip, frame: number, sec: number, prov: FrameProvider, one = false): Fbo {
    const gl = this.gl, dst = this.take(), local = frame - c.start, fps = fpsOf(p.settings.fps), W = this.W, H = this.H;
    const cam = cameraAt(p, frame), moments = c.mblur ? Array.from({ length: SHUTTER }, (_, i) => frame + (i / (SHUTTER - 1) - 0.5) * 0.5) : [frame];
    const inv = (f: number, plain: boolean): M3 | null => { const P = place3d(p, c, f, W, H, cam); if (!P) return plain ? inv3(flat(c, f - c.start, W, H)) : null; return inv3(P.h); };
    if (c.kind === 'color') {
      const [r, g, b] = hex(c.color ?? '#000000'), P = place3d(p, c, frame, W, H, cam); if (!P) { this.clear(dst, [r, g, b, 1]); return dst; }
      const solid = this.take(); this.clear(solid, [r, g, b, 1]); this.clear(dst); const m = inv3(P.h); if (m) this.warp(solid, m, dst, 1, false); return dst;
    }
    if (c.kind === 'text' || c.kind === 'shape') {
      const text = c.kind === 'text', still = (text ? isStill(c) : shapeStill(c)) && !c.mblur, id = still ? 'still' : c.id;
      let cv = this.textCv.get(id);
      if (!cv) { cv = document.createElement('canvas'); this.textCv.set(id, cv); if (this.textCv.size > 12) this.textCv.delete([...this.textCv.keys()].find((k) => k !== 'still' && k !== c.id)!); }
      this.clear(dst); gl.blendFunc(gl.ONE, gl.ONE);
      for (const f of moments) {
        const t = f - c.start, key = still ? `cv:${W}x${H}:${JSON.stringify([c.text ?? c.shape, c.tf])}` : `cv~${c.id}`;
        if (!still || !this.tex.has(key)) { if (text) drawText(cv, c, Math.max(0, Math.min(c.dur, t)), fps, W, H, Engine.beat(p, frame)[0]); else drawShape(cv, c, t, fps, W, H); if (!still) this.forget(key); }
        const x = this.upload({ key, w: W, h: H, bitmap: cv }), P = place3d(p, c, f, W, H, cam); gl.enable(gl.BLEND);
        // the canvas already holds the flat placement, so undo that before applying the full one
        if (P) { const m = inv3(P.h); if (m) this.warp({ t: x.t[0], w: W, h: H }, mul3(flat(c, t, W, H), m), dst, 1 / moments.length, true); } else { const q = this.use(this.prog('warp', () => WARP)); this.m3(q, 'uInv', [1, 0, 0, 0, 1, 0, 0, 0, 1]); this.f1(q, 'uW', 1 / moments.length); this.f1(q, 'uFlipY', 1); this.bind(q, 'uTex', 0, x.t[0]); this.draw(q, dst); }
        gl.disable(gl.BLEND);
      }
      return dst;
    }
    if (c.kind === 'model' && c.model) {
      const M = (this.models ??= new Models(gl, () => this.half)), t = val(c.model.reflect, local), sh = val(c.model.shadow, local), tm = c.model.tex ? p.media[c.model.tex] : null; this.clear(dst); let env: WebGLTexture | undefined, tex: WebGLTexture | undefined;
      if (tm) { const q = this.place(p, { ...c, id: `${c.id}:tex`, kind: tm.kind, model: undefined, mediaId: tm.id, mblur: false, parent: undefined, pinned: true, speed: FLATSPEED, srcIn: 0, srcLen: tm.kind === 'image' ? 0 : tm.dur, tf: { ...PLAIN }, cut: undefined } as Clip, frame, tm.kind === 'image' ? 0 : loopSec(tm, local / fps), prov, true); tex = q.t; }
      if (t > 0 && this.under) { const b = this.blurOf(this.under, 26), e = this.take(), q = this.use(this.prog('copy', () => COPY)); this.f1(q, 'uFlipY', 0); this.bind(q, 'uTex', 0, b.t); this.draw(q, e); env = e.t; }
      const part = moments.length > 1 || sh > 0 ? this.take() : dst;
      if (sh > 0) { this.clear(part); if (M.draw(p, c, frame, W, H, part.f, {}, true)) { const b = this.blurOf(part, 4 + c.model.soft * 60), q = this.use(this.prog('tint', () => TINT)); this.f1(q, 'uK', Math.min(1, sh)); this.bind(q, 'uTex', 0, b.t); this.draw(q, dst); } }
      if (part === dst) M.draw(p, c, frame, W, H, dst.f, { tex, env }); else { const sum = this.take(); this.clear(sum); for (const f of moments) { this.clear(part); M.draw(p, c, f, W, H, part.f, { tex, env }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const q = this.use(this.prog('scale', () => SCALE)); this.f1(q, 'uK', 1 / moments.length); this.bind(q, 'uTex', 0, part.t); this.draw(q, sum); gl.disable(gl.BLEND); } gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const q = this.use(this.prog('copy', () => COPY)); this.f1(q, 'uFlipY', 0); this.bind(q, 'uTex', 0, sum.t); this.draw(q, dst); gl.disable(gl.BLEND); }
      return dst;
    }
    this.clear(dst);
    const m = c.speed.retime === 'flow' && c.flowMediaId && p.media[c.flowMediaId] ? p.media[c.flowMediaId] : c.mediaId ? p.media[c.mediaId] : null;
    if (!m) return dst;
    let list = m.kind === 'image' ? [{ index: 0, w: 1 }] : sourceFrames(c, m, sec, p);
    if (one) list = [{ index: list[0].index, w: 1 }]; // echoes use one source frame each, as needs() reports
    const got: { s: Src; w: number; cut: Src | null; t?: WebGLTexture; k?: WebGLTexture }[] = [], cm = c.cut ? p.media[c.cut.mediaId] : null;
    for (const { index, w } of list) {
      const r = prov.get(m, index); if (!r) { this.missed.push({ media: m, index }); continue; } if (!r.exact) this.inexact++;
      let cut: Src | null = null; if (cm) { const i = cutIndex(c, cm, index), k = prov.get(cm, i); if (!k) { this.missed.push({ media: cm, index: i }); continue; } if (!k.exact) this.inexact++; cut = k.src; }
      got.push({ s: r.src, w, cut });
    }
    if (!got.length) return dst;
    if (got.length === 2 && c.speed.retime === 'flow' && !c.flowMediaId && this.half && got[0].s.key !== got[1].s.key && flowBlur(c, sec, p, fpsOf(m.fps)) <= 1) {
      const fl = (this.flow ??= new Flow(gl, (k, s) => this.prog(k, s))), pic = (s: Src): Pic => { const u = this.upload(s); return { t: u.t, w: s.w, h: s.h, yuv: !!s.yuv, key: s.key }; }, [x, y] = got, A = pic(x.s), B = pic(y.s), k = y.w / (x.w + y.w), bl = flowBlur(c, sec, p, fpsOf(m.fps));
      const t = fl.mix(A, B, k, bl).t, mask = x.cut && y.cut ? fl.mix(A, B, k, bl, [pic(x.cut), pic(y.cut)]).t : undefined; got.splice(0, 2, { s: { ...x.s, yuv: undefined }, w: 1, cut: mask ? x.cut : null, t, k: mask });
    }
    const total = got.reduce((a, b) => a + b.w, 0), tf = c.tf;
    const q = this.use(this.prog('place', () => PLACE)), sw = m.w || got[0].s.w, sh = m.h || got[0].s.h;
    const pass = (scale: number, x: number, y: number, rot: number, dark: number, target: Fbo, crop: boolean, sx: number, sy: number, at = local, warp: M3 | null = null, share = 1) => {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      this.use(q); this.f2(q, 'uPos', x, y); this.f2(q, 'uSz', sw * scale * Math.max(1e-4, Math.abs(sx)), sh * scale * Math.max(1e-4, Math.abs(sy))); this.f1(q, 'uRot', rot); this.i1(q, 'uWarp', warp ? 1 : 0); if (warp) this.m3(q, 'uInv', warp);
      this.f2(q, 'uAnc', crop ? val(tf.ax, at) * sw * scale : 0, crop ? val(tf.ay, at) * sh * scale : 0); this.f2(q, 'uFlip', (tf.flipH ? -1 : 1) * (sx < 0 ? -1 : 1), (tf.flipV ? -1 : 1) * (sy < 0 ? -1 : 1)); this.f1(q, 'uDark', dark);
      if (crop) this.f4(q, 'uCrop', val(tf.cl, at), val(tf.ct, at), val(tf.cr, at), val(tf.cb, at)); else this.f4(q, 'uCrop', 0, 0, 0, 0);
      for (const g of got) {
        const t = g.t ? { t: [g.t] } : this.upload(g.s), k = g.cut && crop ? (g.k ? { t: [g.k] } : this.upload(g.cut)) : null; this.use(q); this.i1(q, 'uYuv', g.s.yuv ? 1 : 0); this.f1(q, 'uW', (g.w / total) * share); this.bind(q, 'uTex', 0, t.t[0]); this.bind(q, 'uUv', 1, t.t[1] ?? this.black); this.bind(q, 'uVv', 2, t.t[2] ?? this.black);
        this.i1(q, 'uCut', k ? (c.cut!.keep === 'person' ? 1 : 2) : 0); this.bind(q, 'uCutT', 3, k?.t[0] ?? this.black); if (k) { const l = this.loc(q, 'uCutP'); if (l) gl.uniform3f(l, Math.max(0.02, c.cut!.soft * 0.45), c.cut!.grow * 0.45, 0); } this.draw(q, target);
      }
      gl.disable(gl.BLEND);
    };
    const fit = Math.min(W / sw, H / sh), fill = Math.max(W / sw, H / sh);
    const main = (scale: number, target: Fbo) => { for (const f of moments) { const t = f - c.start, P = place3d(p, c, f, W, H, cam); const warp = P ? inv(f, false) : null; if (P && !warp) continue; pass(scale, val(tf.x, t) * W, val(tf.y, t) * H, (val(tf.rot, t) * Math.PI) / 180, 1, target, true, val(tf.sx, t), val(tf.sy, t), t, warp, 1 / moments.length); } };
    if (tf.fit === 'blur' && fill / fit > 1.01) {
      const bg = this.take(); this.clear(bg); pass(fill * 1.12, 0, 0, 0, 0.62, bg, false, 1, 1);
      const b = this.blurOf(bg, 80), k = this.use(this.prog('copy', () => COPY)); this.f1(k, 'uFlipY', 0); this.bind(k, 'uTex', 0, b.t); this.draw(k, dst);
      const fg = this.take(); this.clear(fg); main(fit, fg);
      const out = this.take(); this.blend(out, dst, fg, 1, 'normal', null, local, null, 'none'); return out;
    }
    main(tf.fit === 'fill' ? fill : fit, dst);
    return dst;
  }
  private warp(src: Tex, inverse: M3, dst: Fbo, share: number, flip: boolean) { const q = this.use(this.prog('warp', () => WARP)); this.m3(q, 'uInv', inverse); this.f1(q, 'uW', share); this.f1(q, 'uFlipY', flip ? 1 : 0); this.bind(q, 'uTex', 0, src.t); this.draw(q, dst); }
  private maskCv: HTMLCanvasElement | null = null;
  /** Mask coverage as a texture, redrawn only when a mask changes or moves. */
  private maskTex(id: string, l: Mask[], t: number, at: M3 | null): WebGLTexture {
    const stamp = `${this.W}x${this.H}:${maskKey(l, t, at)}`, key = `mask~${id}:${stamp}`, e = this.tex.get(key); if (e) { e.at = ++this.tick; return e.t[0]; }
    this.forget(`mask~${id}:`); drawMasks((this.maskCv ??= document.createElement('canvas')), l, t, this.W, this.H, at); return this.upload({ key, w: this.W, h: this.H, bitmap: this.maskCv }).t[0];
  }
  private blend(out: Fbo, dst: Tex, src: Tex, op: number, mode: string, c: Clip | null, local: number, matte: Tex | null, mk: Clip['matte'], at: M3 | null = null) {
    const q = this.use(this.prog('blend', () => BLEND));
    this.bind(q, 'uTex', 0, src.t); this.bind(q, 'uDst', 1, dst.t); this.bind(q, 'uMat', 2, matte?.t ?? this.black); this.f1(q, 'uOp', op); this.i1(q, 'uMode', Math.max(0, MODES.indexOf(mode)));
    this.i1(q, 'uMt', matte ? ['none', 'alpha', 'luma', 'alphaInv', 'lumaInv'].indexOf(mk) : 0);
    const l = c ? c.masks.filter((m) => m.on && m.mode !== 'none') : [];
    if (l.length) { const t = this.maskTex(c!.id, l, local, at); this.use(q); this.bind(q, 'uMask', 3, t); } else this.bind(q, 'uMask', 3, this.black); this.i1(q, 'uMk', l.length ? 1 : 0);
    this.draw(q, out);
  }

  private op(p: Project, o: Op, src: Tex, k: number, local: number, frame: number, c: Clip, f: FxInst, hist: (d: number, n: number) => Tex[]): Tex {
    const d = FX[o.fx]; if (!d) throw new Error(`Unknown effect "${o.fx}"`);
    if (d.time || k <= 0.0001) return src;
    const fps = fpsOf(p.settings.fps), num = (key: string) => { const ps = d.ps.find((x) => x.k === key)!; const x = o.p[key]; return x === undefined ? (ps.d as number) : typeof x === 'string' || Array.isArray(x) ? (ps.d as number) : val(x, local); };
    const scaled = d.ps.some((x) => x.n !== undefined);
    let bl: Tex | null = null;
    if (d.blur) { const r = typeof d.blur === 'number' ? d.blur : num(d.blur) * (d.ps.find((x) => x.k === d.blur)!.n !== undefined ? k : 1); bl = this.blurOf(src, r); }
    const hs = d.hist ? hist(num('delay'), d.hist) : [];
    const q = this.use(this.prog(`fx:${d.id}`, () => fxSource(d)));
    let nc = 4;
    for (const s of d.ps) {
      const n = `p_${s.k}`, x = o.p[s.k] ?? s.d;
      if (s.t === 'c') { const [r, g, b] = hex(x as string); const l = this.loc(q, n); if (l) this.gl.uniform3f(l, r, g, b); }
      else if (s.t === 'curve') this.bind(q, 'uCurve', nc++, this.curveTex(k >= 0.999 && k <= 1.001 ? (x as number[]) : (x as number[]).map((y, i) => (i % 2 ? (x as number[])[i - 1] + (y - (x as number[])[i - 1]) * k : y))));
      else if (s.t === 'bands') { const l = this.loc(q, `${n}[0]`) ?? this.loc(q, n); if (l) this.gl.uniform1fv(l, new Float32Array((x as number[]).map((y) => y * k))); }
      else if (s.k === 'lut') { const t = this.lutTex(p, String(x)); if (!t) return src; this.bind(q, 'uLut', nc++, t, this.gl.TEXTURE_3D); }
      else { const y = num(s.k); this.f1(q, n, s.n === undefined ? y : s.n + (y - s.n) * k); }
    }
    const [b, bi] = Engine.beat(p, frame), start = f.at, len = f.dur || c.dur;
    this.f1(q, 'uFade', scaled ? 1 : Math.min(1, k)); this.f1(q, 'uT', Math.max(0, (local - start) / fps)); this.f1(q, 'uGT', frame / fps); this.f1(q, 'uDur', len / fps); this.f1(q, 'uPr', Math.max(0, Math.min(1, (local - start) / len))); this.f1(q, 'uBeat', b); this.f1(q, 'uBeatI', bi); this.f1(q, 'uSeed', hash(f.id) * 10);
    this.bind(q, 'uTex', 0, src.t); if (bl) this.bind(q, 'uBlur', 1, bl.t); hs.forEach((h, i) => this.bind(q, `uH${i}`, 10 + i, h.t));
    const out = this.take(); this.draw(q, out); return out;
  }
  private chain(p: Project, c: Clip, src: Tex, frame: number, sec: number, prov: FrameProvider, opts: RenderOpts): Tex {
    if (opts.bypassFx) return src;
    const local = frame - c.start; let cur = src;
    const hist = (d: number, n: number) => Array.from({ length: n }, (_, i) => (c.kind === 'adjust' || c.kind === 'image' ? src : this.place(p, c, frame, Math.max(0, sec - d * (i + 1)), prov, true)));
    for (const f of c.fx) if (active(f, local)) {
      const k = val(f.mix, local), before = cur, part = f.mask ? c.masks.find((m) => m.id === f.mask) : null; for (const o of f.ops) cur = this.op(p, o, cur, k, local, frame, c, f, hist);
      if (part && cur !== before) { const t = this.maskTex(`${c.id}/${f.id}`, [{ ...part, mode: 'add' }], local, layerMatrix(p, c, frame, this.W, this.H)), q = this.use(this.prog('part', () => PART)), out = this.take(); this.bind(q, 'uTex', 0, cur.t); this.bind(q, 'uDst', 1, before.t); this.bind(q, 'uMask', 2, t); this.i1(q, 'uMi', f.outside ? 1 : 0); this.draw(q, out); cur = out; }
    }
    return cur;
  }
  private layer(p: Project, c: Clip, frame: number, prov: FrameProvider, opts: RenderOpts): Tex {
    const local = frame - c.start, sec = opts.bypassFx ? local / fpsOf(p.settings.fps) : stepped(c, local / fpsOf(p.settings.fps), local);
    const out = this.chain(p, c, this.place(p, c, frame, sec, prov), frame, sec, prov, opts), cam = c.pinned ? null : cameraAt(p, frame);
    if (cam?.cam && cam.id !== c.id) { const t = frame - cam.start, ap = val(cam.cam.aperture, t); if (ap > 0) { const P = place3d(p, c, frame, this.W, this.H, cam), r = Math.min(160, Math.abs((P?.depth ?? 0) - val(cam.cam.focus, t)) * ap * 120); if (r > 0.8) { const b = this.blurOf(out, r), q = this.use(this.prog('copy', () => COPY)), o = this.take(); this.f1(q, 'uFlipY', 0); this.bind(q, 'uTex', 0, b.t); this.draw(q, o); return o; } } }
    return out;
  }
  private transition(p: Project, r: Transition, a: Tex, b: Tex, raw: number, frame: number): Tex {
    const d = TR[r.fx]; if (!d) throw new Error(`Unknown transition "${r.fx}"`);
    const q = this.use(this.prog(`tr:${d.id}`, () => trSource(d))), e = (x: number) => ease(r.ease, Math.max(0, Math.min(1, x)));
    for (const s of d.ps) { const x = r.p[s.k] ?? s.d; if (s.t === 'c') { const [u, g, w] = hex(x as string); const l = this.loc(q, `p_${s.k}`); if (l) this.gl.uniform3f(l, u, g, w); } else this.f1(q, `p_${s.k}`, isAnim(x as number) ? val(x as number, raw * r.dur) : (x as number)); }
    this.f1(q, 'uPr', raw); this.f1(q, 'p', e(raw)); this.f1(q, 'p0', e(raw - 0.5 / r.dur)); this.f1(q, 'p1', e(raw + 0.5 / r.dur)); this.f1(q, 'uInt', r.mix); this.f1(q, 'uSeed', (r.p.seed as number) ?? 1); this.f1(q, 'uT', frame / fpsOf(p.settings.fps)); this.f1(q, 'uDur', r.dur / fpsOf(p.settings.fps)); this.f1(q, 'uBeat', 0);
    this.bind(q, 'uA', 0, a.t); this.bind(q, 'uB', 1, b.t);
    const out = this.take(); this.draw(q, out); return out;
  }

  /** Draw one frame of the project to the canvas. Check `missed` afterwards for source frames that were not ready. */
  render(p: Project, frame: number, prov: FrameProvider, opts: RenderOpts = {}): Tex {
    this.missed = []; this.inexact = 0; this.used = 0; this.flow?.begin();
    let acc: Fbo = this.take(); const bg = hex(p.settings.bg); this.clear(acc, [...bg, 1]);
    const vis = p.tracks.filter((t) => t.kind !== 'audio' && !t.hidden); let skip = -1;
    for (let i = 0; i < vis.length; i++) {
      if (i === skip) continue;
      const s = activePair(vis[i], frame); if (!s) continue;
      const keep = acc; const mark = this.used;
      if (s.tr) {
        this.under = acc; const la = this.composited(p, s.a!, frame, prov, opts), lb = this.composited(p, s.b!, frame, prov, opts);
        const r = this.transition(p, s.tr, la, lb, s.q!, frame), out = this.take(); this.blend(out, acc, r, 1, s.b!.blend, null, 0, null, 'none'); acc = out;
      } else {
        this.under = acc; const c = s.clip!; if (c.off || c.kind === 'null' || c.kind === 'camera' || (opts.only && opts.only !== c.id)) continue;
        const local = frame - c.start; let matte: Tex | null = null;
        if (c.matte !== 'none' && vis[i + 1]) { const u = activePair(vis[i + 1], frame)?.clip; if (u && !u.off) matte = this.layer(p, u, frame, prov, opts); skip = i + 1; }
        const src = c.kind === 'adjust' ? this.chain(p, c, acc, frame, local / fpsOf(p.settings.fps), prov, opts) : this.layer(p, c, frame, prov, opts);
        if (c.kind === 'adjust' && src === acc) continue;
        const out = this.take(); this.blend(out, acc, src, val(c.tf.opacity, local), c.blend, c, local, matte, c.matte, c.masks.length ? layerMatrix(p, c, frame, this.W, this.H) : null); acc = out;
      }
      // keep the running composite in slot 0 so the pool stays small
      if (acc !== keep) { const at = this.pool.indexOf(acc), k = this.pool.indexOf(keep); this.pool[k] = acc; this.pool[at] = keep; this.used = Math.max(k + 1, Math.min(this.used, mark)); }
    }
    return acc;
  }
  /** A clip with its own mask and opacity applied, for use inside a transition. */
  private composited(p: Project, c: Clip, frame: number, prov: FrameProvider, opts: RenderOpts): Tex {
    const l = this.layer(p, c, frame, prov, opts), local = frame - c.start, op = val(c.tf.opacity, local);
    if (op >= 1 && !c.masks.some((m) => m.on && m.mode !== 'none')) return l;
    const e = this.take(), out = this.take(); this.clear(e); this.blend(out, e, l, op, 'normal', c, local, null, 'none', layerMatrix(p, c, frame, this.W, this.H)); return out;
  }
  present(t: Tex, x0 = 0, x1 = 1) {
    const gl = this.gl, q = this.use(this.prog('copy', () => COPY)); this.f1(q, 'uFlipY', 0); this.bind(q, 'uTex', 0, t.t);
    if (x0 > 0 || x1 < 1) { gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.round(x0 * this.W), 0, Math.round((x1 - x0) * this.W), this.H); }
    this.draw(q, null); gl.disable(gl.SCISSOR_TEST);
  }
  private still: WebGLTexture | null = null;
  /** Put a finished picture straight on screen. */
  show(b: ImageBitmap) { const gl = this.gl; if (!this.still) { this.still = gl.createTexture()!; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.still); this.filter(); } gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.still); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, b); const q = this.use(this.prog('copy', () => COPY)); this.f1(q, 'uFlipY', 1); this.bind(q, 'uTex', 0, this.still); this.draw(q, null); }
  private rb: Fbo | null = null;
  /** RGBA bytes, top row first, optionally scaled down. */
  read(t: Tex, w = this.W, h = this.H, into?: Uint8Array): Uint8Array {
    const gl = this.gl;
    if (!this.rb || this.rb.w !== w || this.rb.h !== h) { if (this.rb) { gl.deleteTexture(this.rb.t); gl.deleteFramebuffer(this.rb.f); } const x = gl.createTexture()!, f = gl.createFramebuffer()!; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.filter(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); this.rb = { t: x, f, w, h }; }
    const q = this.use(this.prog('copy', () => COPY)); this.f1(q, 'uFlipY', 1); this.bind(q, 'uTex', 0, t.t); this.draw(q, this.rb, w, h);
    const out = into ?? new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out); return out;
  }
  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
/** Make sure the fonts a project uses are loaded before drawing with them. */
export async function loadFonts(p: Project | null): Promise<void> {
  const want = new Set<string>();
  if (!p) for (const f of FONTS) for (const w of f.weights) { want.add(`${w} 48px "${f.css}"`); if (f.css === 'Instrument Serif') want.add(`italic ${w} 48px "${f.css}"`); }
  else for (const t of p.tracks) for (const c of t.clips) { if (c.model?.src === 'text') want.add(`700 48px ${c.model.font || 'sans-serif'}`); if (c.text) want.add(`${c.text.style.italic ? 'italic ' : ''}${c.text.style.weight} 48px "${c.text.style.font}"`); }
  if (p && want.size) { want.add('500 48px "Baloo Da 2"'); want.add('500 48px "Hind"'); }
  if (p?.meshes) await loadModels(p);
  await Promise.all([...want].map((f) => document.fonts.load(f, 'Aa অআ अआ ₹').catch(() => [])));
}

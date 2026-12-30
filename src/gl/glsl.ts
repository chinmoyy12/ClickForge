/** GLSL shared by every effect and transition. All sizes are resolution independent: 1 unit of `pt` = 1px on a 1080-wide frame. */
export const VERT = `#version 300 es
in vec2 a; out vec2 v; void main(){ v=a*.5+.5; gl_Position=vec4(a,0.,1.); }`;

export const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
in vec2 v; out vec4 o;
uniform vec2 uRes; uniform vec2 uAsp; uniform float uPt; uniform float uT; uniform float uGT; uniform float uDur; uniform float uPr;
uniform float uBeat; uniform float uBeatI; uniform float uSeed; uniform float uFade;
#define PI 3.14159265
#define TAU 6.2831853
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec3 h2r(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }
vec3 r2h(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-10)),d/(q.x+1e-10),q.x); }
vec3 scr(vec3 a,vec3 b){ return 1.-(1.-clamp(a,0.,1.))*(1.-clamp(b,0.,1.)); }
vec2 mir(vec2 u){ return 1.-abs(1.-mod(u,2.)); }
vec2 asp(vec2 u){ return (u-.5)*uAsp; }
vec2 una(vec2 p){ return p/uAsp+.5; }
float tick(float rate){ return floor(uT*rate+1e-3); }
`;

export type PDef = { k: string; l: string; t: 'f' | 'c' | 'e' | 'curve' | 'bands'; min: number; max: number; d: number | string | number[]; /** neutral value that intensity 0 fades to */ n?: number; opts?: string[] };
export type FxDef = { id: string; name: string; ps: PDef[]; glsl: string; color?: boolean; /** param that sets the pre-blur radius (pt) for B() */ blur?: string | number; /** number of history frames, spaced by param `delay` (s) */ hist?: number; time?: boolean; lut?: boolean };
export const f = (k: string, l: string, min: number, max: number, d: number, n?: number): PDef => ({ k, l, t: 'f', min, max, d, n });
export const col = (k: string, l: string, d: string): PDef => ({ k, l, t: 'c', min: 0, max: 1, d });
export const en = (k: string, l: string, opts: string[], d = 0): PDef => ({ k, l, t: 'e', min: 0, max: opts.length - 1, d, opts });

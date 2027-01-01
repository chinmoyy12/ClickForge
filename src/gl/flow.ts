/**
 * Optical flow on the graphics card: true in-between frames for slow motion and velocity edits, the same in preview and export.
 *
 * 1. Both frames become small feature pictures (light, its slopes, colour) at several sizes.
 * 2. From the smallest size up, every pixel tries its neighbours' movement, keeps what matches best, then refines it to a fraction of a
 *    pixel (Lucas-Kanade) and lets confident neighbours with the same colour fill in flat areas. Done forwards and backwards.
 * 3. Where the two directions disagree, something is being covered or uncovered, so the picture there comes only from the frame that shows it.
 * 4. The in-between frame is both frames pulled along the movement to the same moment. A cut between the frames is detected and never mixed.
 */
import { COMMON } from './glsl';
export type Pic = { t: WebGLTexture[]; w: number; h: number; yuv: boolean; key: string };
type F = { t: WebGLTexture; f: WebGLFramebuffer; w: number; h: number }; type P = { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> };
const S = `${COMMON} uniform sampler2D uTex,uA,uB,uF,uG; uniform vec2 uPx;`;
const RGB = `${COMMON} uniform sampler2D uTex,uUv,uVv; uniform int uYuv; void main(){ if(uYuv==1){ float y=texture(uTex,v).r,b=texture(uUv,v).r-.50196,r=texture(uVv,v).r-.50196; o=vec4(clamp(vec3(y+1.5748*r,y-.1873*b-.4681*r,y+1.8556*b),0.,1.),1.); } else o=texture(uTex,v); }`;
/** Area average down to the working size, so fine texture does not alias into false movement. */
const SHRINK = `${S} void main(){ vec4 s=vec4(0.); for(int y=0;y<4;y++) for(int x=0;x<4;x++) s+=texture(uTex,v+(vec2(float(x),float(y))-1.5)*.25/uRes); o=s/16.; }`;
const FEAT = `${S} float L(vec2 d){ vec3 c=texture(uTex,v+d*uPx).rgb; return sqrt(dot(c,vec3(.3,.59,.11))+.002); } void main(){ float a=L(vec2(-1.,-1.)),b=L(vec2(0.,-1.)),c=L(vec2(1.,-1.)),d=L(vec2(-1.,0.)),e=L(vec2(0.)),f=L(vec2(1.,0.)),g=L(vec2(-1.,1.)),h=L(vec2(0.,1.)),i=L(vec2(1.,1.)); vec3 k=texture(uTex,v).rgb; o=vec4((a+c+g+i+2.*(b+d+f+h)+4.*e)/16.,((c-a)*3.+(f-d)*10.+(i-g)*3.)/32.,((g-a)*3.+(h-b)*10.+(i-c)*3.)/32.,(k.r-k.b)*.5); }`;
const COST = `float df(vec4 a,vec4 b){ vec4 d=abs(a-b); return d.x+2.2*(d.y+d.z)+.5*d.w; } float cost(vec2 f){ vec2 q=v+f*uPx; float s=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 d=vec2(float(x),float(y))*1.5*uPx; s+=min(df(texture(uA,v+d),texture(uB,q+d)),.5); } vec2 e=max(-q,q-1.); return s/9.+(max(e.x,e.y)>0.?.03:0.)+length(f)*.00008; }`;
const SEEK = `${S} ${COST} uniform int uTop; void main(){ vec2 best=vec2(0.); float c=cost(best)-.002; if(uTop==1){ for(int y=-5;y<=5;y++) for(int x=-5;x<=5;x++){ vec2 f=vec2(float(x),float(y)); float k=cost(f); if(k<c){ c=k; best=f; } } } else { vec2 cp=1./vec2(textureSize(uF,0)); for(int i=0;i<9;i++){ vec2 d=i==0?vec2(0.):i<5?vec2(i==1?1.:i==2?-1.:0.,i==3?1.:i==4?-1.:0.)*1.25:vec2(i<7?1.:-1.,i==5||i==7?1.:-1.)*2.5; vec2 f=texture(uF,v+d*cp).xy*2.; float k=cost(f)+(i==0?0.:.0015); if(k<c){ c=k; best=f; } } } o=vec4(best,c,0.); }`;
const REFINE = `${S} void main(){ vec2 f=texture(uF,v).xy; float a=.0004,b=0.,c=.0004; vec2 r=vec2(0.); for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 q=vec2(float(x),float(y)); float w=exp(-dot(q,q)*.22); vec4 A=texture(uA,v+q*uPx),B=texture(uB,v+(q+f)*uPx); vec2 g=(A.yz+B.yz)*.5; float e=B.x-A.x; w/=1.+abs(e)*12.; a+=w*g.x*g.x; b+=w*g.x*g.y; c+=w*g.y*g.y; r+=w*g*e; } float d=a*c-b*b; vec2 s=-vec2(c*r.x-b*r.y,a*r.y-b*r.x)/max(d,1e-9); float l=length(s); if(l>1.) s/=l; o=vec4(f+s,0.,0.); }`;
/** Neighbours vote, weighted by how alike they look and how well they matched; each pixel then keeps the better of its own and the voted movement. */
const SETTLE = `${S} ${COST} uniform float uSpread; void main(){ vec4 me=texture(uA,v); vec2 own=texture(uF,v).xy; vec2 s=vec2(0.); float n=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 d=vec2(float(x),float(y))*uSpread; vec2 u=v+d*uPx; vec4 f=texture(uF,u),a=texture(uA,u); vec4 b=texture(uB,u+f.xy*uPx); float grad=abs(a.y)+abs(a.z),w=exp(-(abs(a.x-me.x)*14.+abs(a.w-me.w)*14.)-df(a,b)*16.-dot(d,d)*.05)*(.02+grad); w*=1./(1.+.35*length(f.xy-own)); s+=f.xy*w; n+=w; } vec2 m=n>1e-6?s/n:own; float cm=cost(m),co=cost(own); o=vec4(cm<=co+.006?m:own,min(cm,co),0.); }`;
/** Adds how far a there-and-back trip misses, in pixels. */
const CHECK = `${S} void main(){ vec4 f=texture(uF,v); vec2 q=v+f.xy*uPx; vec2 g=texture(uG,q).xy; vec2 e=max(-q,q-1.); o=vec4(f.xyz,max(e.x,e.y)>0.?9.:length(f.xy+g)); }`;
/** uA,uB: full pictures. uFa,uFb: feature pictures. uF: A to B. uG: B to A. */
const MIX = `${COMMON} uniform sampler2D uA,uB,uFa,uFb,uF,uG; uniform vec2 uPx; uniform float uK,uBlur; uniform int uLod;
float df(vec4 a,vec4 b){ vec4 d=abs(a-b); return d.x+2.2*(d.y+d.z)+.5*d.w; }
float cost(vec2 f){ vec2 p=v-uK*f*uPx,q=v+(1.-uK)*f*uPx; float s=0.; for(int i=0;i<5;i++){ vec2 d=vec2(i==1?1.:i==2?-1.:0.,i==3?1.:i==4?-1.:0.)*uPx; s+=min(df(texture(uFa,p+d),texture(uFb,q+d)),.5); } return s/5.; }
vec3 rnd(vec2 q){ return fract(sin(vec3(dot(q,vec2(12.9,78.2)),dot(q,vec2(39.3,11.1)),0.))*43758.5); }
vec4 at(vec2 f){ vec2 p=v-uK*f*uPx,q=v+(1.-uK)*f*uPx; float oa=smoothstep(1.2,3.,texture(uF,p).w),ob=smoothstep(1.2,3.,texture(uG,q).w);
  float wa=(1.-uK)*(1.-ob*(1.-oa))+.0005,wb=uK*(1.-oa*(1.-ob))+.0005; if(p.x<0.||p.y<0.||p.x>1.||p.y>1.) wa*=.02; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) wb*=.02;
  if(uBlur<.02) return (texture(uA,p)*wa+texture(uB,q)*wb)/(wa+wb);
  vec4 s=vec4(0.); float j=rnd(gl_FragCoord.xy).x-.5; for(int i=0;i<14;i++){ vec2 d=((float(i)+.5+j)/14.-.5)*uBlur*f*uPx; s+=(texture(uA,p+d)*wa+texture(uB,q+d)*wb)/(wa+wb); } return s/14.; }
void main(){ vec4 mean=textureLod(uF,vec2(.5),float(uLod)),back=textureLod(uG,vec2(.5),float(uLod)); if(min(mean.z,back.z)>.13){ o=uK<.5?texture(uA,v):texture(uB,v); return; }
  vec2 a=texture(uF,v).xy; for(int i=0;i<4;i++) a=texture(uF,v-uK*a*uPx).xy; vec2 b=-texture(uG,v).xy; for(int i=0;i<4;i++) b=-texture(uG,v+(1.-uK)*b*uPx).xy;
  vec4 s=vec4(0.); float n=0.; vec2 f[6]; f[0]=a; f[1]=b; f[2]=texture(uF,v-uK*a*uPx+vec2(1.6,0.)*uPx).xy; f[3]=texture(uF,v-uK*a*uPx-vec2(1.6,0.)*uPx).xy; f[4]=texture(uF,v-uK*a*uPx+vec2(0.,1.6)*uPx).xy; f[5]=texture(uF,v-uK*a*uPx-vec2(0.,1.6)*uPx).xy;
  float c[6]; float lo=9.; for(int i=0;i<6;i++){ c[i]=cost(f[i])+(i<2?0.:.004); lo=min(lo,c[i]); }
  for(int i=0;i<6;i++){ float w=exp(-(c[i]-lo)*220.); if(w<.02) continue; s+=at(f[i])*w; n+=w; } o=s/n; }`;
export const FLOW_SHADERS: Record<string, string> = { rgb: RGB, shrink: SHRINK, feat: FEAT, seek: SEEK, refine: REFINE, settle: SETTLE, check: CHECK, mix: MIX };
type Field = { key: string; f: F; g: F; fa: F; fb: F; a: F; b: F; at: number; lod: number };
export class Flow {
  private progs = new Map<string, P>(); private free: F[] = []; private fields: Field[] = []; private tick = 0; private out: F[] = []; private nextOut = 0; made = 0;
  constructor(private gl: WebGL2RenderingContext, private mk: (k: string, s: () => string) => P) { gl.getExtension('OES_texture_half_float_linear'); }
  private fbo(w: number, h: number, half = true): F & { half: boolean } {
    const i = this.free.findIndex((x) => x.w === w && x.h === h && (x as F & { half: boolean }).half === half); if (i >= 0) return this.free.splice(i, 1)[0] as F & { half: boolean };
    const gl = this.gl, t = gl.createTexture()!, f = gl.createFramebuffer()!; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t); if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h, half };
  }
  private give(...l: F[]) { this.free.push(...l); while (this.free.length > 40) { const x = this.free.shift()!; this.gl.deleteTexture(x.t); this.gl.deleteFramebuffer(x.f); } }
  private run(name: string, src: string, dst: F, tex: Record<string, WebGLTexture>, num: Record<string, number | [number, number]> = {}, ints: Record<string, number> = {}): F {
    const gl = this.gl; let p = this.progs.get(name); if (!p) this.progs.set(name, (p = this.mk(`flow:${name}`, () => src))); gl.useProgram(p.p); const loc = (n: string) => { let l = p!.u.get(n); if (l === undefined) { l = gl.getUniformLocation(p!.p, n); p!.u.set(n, l); } return l; };
    let u = 0; for (const [k, t] of Object.entries(tex)) { const l = loc(k); if (!l) continue; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(l, u++); } for (const [k, x] of Object.entries(num)) { const l = loc(k); if (!l) continue; if (typeof x === 'number') gl.uniform1f(l, x); else gl.uniform2f(l, x[0], x[1]); } for (const [k, x] of Object.entries(ints)) { const l = loc(k); if (l) gl.uniform1i(l, x); }
    const r = loc('uRes'); if (r) gl.uniform2f(r, dst.w, dst.h); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h); gl.drawArrays(gl.TRIANGLES, 0, 3); return dst;
  }
  private plain(p: Pic): F { return this.run('rgb', RGB, this.fbo(p.w, p.h, false), p.yuv ? { uTex: p.t[0], uUv: p.t[1], uVv: p.t[2] } : { uTex: p.t[0] }, {}, { uYuv: p.yuv ? 1 : 0 }); }
  /** Movement between two frames, both ways. Kept for the whole time a slow shot stays between the same two frames. */
  private field(A: Pic, B: Pic): Field {
    const key = `${A.key}|${B.key}`, old = this.fields.find((x) => x.key === key); if (old) { old.at = ++this.tick; return old; }
    while (this.fields.length >= 3) { const i = this.fields.reduce((m, x, j, l) => (x.at < l[m].at ? j : m), 0), x = this.fields.splice(i, 1)[0]; this.give(x.f, x.g, x.fa, x.fb, x.a, x.b); }
    const a = this.plain(A), b = this.plain(B), k = Math.min(1, 288 / Math.min(A.w, A.h)), sizes: [number, number][] = []; let w = Math.max(16, Math.round(A.w * k)), h = Math.max(16, Math.round(A.h * k)); for (;;) { sizes.push([w, h]); if (Math.min(w, h) <= 24 || sizes.length > 6) break; w = Math.max(12, Math.round(w / 2)); h = Math.max(12, Math.round(h / 2)); }
    const feats = (src: F) => { const out: F[] = []; let cur = src; const tmp: F[] = []; while (cur.w > sizes[0][0] * 3) { const d = this.fbo(Math.ceil(cur.w / 2), Math.ceil(cur.h / 2), false); this.run('shrink', SHRINK, d, { uTex: cur.t }); tmp.push(d); cur = d; } for (const [x, y] of sizes) { const s = this.run('shrink', SHRINK, this.fbo(x, y, false), { uTex: cur.t }); tmp.push(s); out.push(this.run('feat', FEAT, this.fbo(x, y), { uTex: s.t }, { uPx: [1 / x, 1 / y] })); cur = s; } this.give(...tmp); return out; };
    const pa = feats(a), pb = feats(b), solve = (x: F[], y: F[]) => { let cur: F | null = null; for (let i = sizes.length - 1; i >= 0; i--) { const [w, h] = sizes[i], px: [number, number] = [1 / w, 1 / h], t = { uA: x[i].t, uB: y[i].t }; let p = this.fbo(w, h), q = this.fbo(w, h); this.run('seek', SEEK, p, { ...t, uF: (cur ?? x[i]).t }, { uPx: px }, { uTop: cur ? 0 : 1 }); if (cur) this.give(cur); const step = (n: string, s: string, num = {}) => { this.run(n, s, q, { ...t, uF: p.t }, { uPx: px, ...num }); [p, q] = [q, p]; }; for (const spread of i ? [2, 1] : [2.5, 1.2]) { step('refine', REFINE); step('refine', REFINE); step('settle', SETTLE, { uSpread: spread }); } this.give(q); cur = p; } return cur!; };
    const f0 = solve(pa, pb), g0 = solve(pb, pa), [fw, fh] = sizes[0], px: [number, number] = [1 / fw, 1 / fh], f = this.run('check', CHECK, this.fbo(fw, fh), { uF: f0.t, uG: g0.t }, { uPx: px }), g = this.run('check', CHECK, this.fbo(fw, fh), { uF: g0.t, uG: f0.t }, { uPx: px }); this.give(f0, g0, ...pa.slice(1), ...pb.slice(1));
    // the smallest mip of the match error tells a cut from a movement
    const gl = this.gl; for (const x of [f, g]) { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST); }
    this.made++; const r: Field = { key, f, g, fa: pa[0], fb: pb[0], a, b, at: ++this.tick, lod: Math.floor(Math.log2(Math.max(fw, fh))) }; this.fields.push(r); return r;
  }
  begin() { this.nextOut = 0; }
  /** The picture at `k` (0 to 1) of the way from A to B. `blur` is the shutter as a share of the movement between them. `over` mixes another pair (a cut-out mask) along the same movement. */
  mix(A: Pic, B: Pic, k: number, blur: number, over?: [Pic, Pic]): { t: WebGLTexture; w: number; h: number } {
    const d = this.field(A, B), [x, y] = over ?? [A, B], a = over ? this.plain(x) : d.a, b = over ? this.plain(y) : d.b; let o = this.out[this.nextOut]; if (!o || o.w !== x.w || o.h !== x.h) { if (o) this.give(o); o = this.out[this.nextOut] = this.fbo(x.w, x.h, false); } this.nextOut++;
    this.run('mix', MIX, o, { uA: a.t, uB: b.t, uFa: d.fa.t, uFb: d.fb.t, uF: d.f.t, uG: d.g.t }, { uPx: [1 / d.f.w, 1 / d.f.h], uK: k, uBlur: blur }, { uLod: d.lod }); if (over) this.give(a, b); return o;
  }
}

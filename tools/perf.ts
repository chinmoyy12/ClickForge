/** Preview speed on this machine: 1080x1920 frames with stacked effects.  sh tests/run.sh tools/perf.ts */
import fs from 'node:fs'; import { Engine } from '../src/gl/engine'; import { sceneMedia, SceneProvider } from '../src/gl/sceneprov'; import { clipFromMedia, newProject } from '../src/core/project'; import { applyPreset } from '../src/core/presets'; import type { Preset } from '../src/core/types';
const { ipcRenderer } = require('electron');
(async () => {
  const all: Preset[] = ['video', 'color'].flatMap((c) => JSON.parse(fs.readFileSync(`presets/${c}.json`, 'utf8')).presets), get = (id: string) => all.find((p) => p.id === id)!; const rows: unknown[] = []; let gpu = '';
  for (const [h, w] of [[540, 304], [960, 540], [1920, 1080]] as const) {
    const cv = document.createElement('canvas'), e = new Engine(cv), prov = new SceneProvider(w, h), m = sceneMedia('city', w, h), p0 = newProject('perf', w, h), t0 = p0.tracks.find((t) => t.kind === 'video')!; const c = clipFromMedia(m, 0, { n: 30, d: 1 }); let p = { ...p0, media: { [m.id]: m }, tracks: p0.tracks.map((t) => (t === t0 ? { ...t, clips: [c] } : t)) };
    for (const id of ['color.teal-and-orange', 'video.soft-cinema-glow', 'video.rgb-split']) p = applyPreset(p, get(id), { selection: [c.id], playhead: 0 }).project;
    e.resize(w, h); const px = new Uint8Array(4), gl = (e as any).gl as WebGL2RenderingContext; const x = gl.getExtension('WEBGL_debug_renderer_info'); gpu = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    for (let i = 0; i < 24; i++) e.render(p, 10 + i, prov); const ms: number[] = []; for (let i = 0; i < 24; i++) { const t = performance.now(); e.present(e.render(p, 10 + i, prov)); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 3) ms.push(performance.now() - t); } ms.sort((a, b) => a - b); rows.push({ w, h, ms: +ms[ms.length >> 1].toFixed(1), fps: +(1000 / ms[ms.length >> 1]).toFixed(1) });
  }
  console.log(JSON.stringify({ gpu, rows })); fs.writeFileSync('test-output/perf.json', JSON.stringify({ gpu, rows })); ipcRenderer.invoke('exit', 0);
})().catch((e) => { console.error(e); ipcRenderer.invoke('exit', 1); });

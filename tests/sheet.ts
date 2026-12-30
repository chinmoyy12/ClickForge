/** Contact sheet: tests/run.sh tests/sheet.ts <cat> <family-substr|*> <cols> */
import { Engine, loadFonts } from '../src/gl/engine'; import { SceneProvider, sceneProject } from './prov'; import { applyPreset } from '../src/core/presets'; import type { Preset } from '../src/core/types';
const { ipcRenderer } = require('electron'); const fs = require('fs'); const [cat, fam, times, size] = (window as any).ARGS as string[];
(async () => { try {
  const L: Preset[] = JSON.parse(fs.readFileSync(`presets/${cat}.json`, 'utf8')).presets.filter((p: Preset) => fam === '*' || p.fam.toLowerCase().includes(fam.toLowerCase()) || p.name.toLowerCase().includes(fam.toLowerCase()));
  for (const f of fs.readdirSync('presets')) void f;
  const link = document.createElement('style'); link.textContent = fs.readFileSync('dist/fonts.css', 'utf8'); document.head.append(link); await loadFonts(null);
  const W = +(size ?? 180), H = Math.round(W * 16 / 9), ts = (times ?? '0.5').split(',').map(Number), prov = new SceneProvider(W, H), e = new Engine(document.createElement('canvas'), { preserve: true }); e.resize(W, H);
  const cols = Math.min(L.length * ts.length, Math.floor(1800 / W / ts.length) * ts.length), rows = Math.ceil((L.length * ts.length) / cols), cv = document.createElement('canvas'); cv.width = cols * W; cv.height = rows * (H + 18); const g = cv.getContext('2d')!; g.fillStyle = '#222'; g.fillRect(0, 0, cv.width, cv.height); g.font = '12px sans-serif';
  const scenes = ['figure', 'cafe', 'city', 'ridge']; let n = 0;
  for (const [i, pr] of L.entries()) {
    const ids = cat === 'transition' ? [scenes[(i * 1) % 4], scenes[(i + 1) % 4]] : [cat === 'text' ? scenes[(i % 2) * 1 + 1] : scenes[pr.fam.includes('Food') ? 1 : pr.fam.includes('Night') ? 2 : pr.fam.includes('Travel') ? 3 : i % 4]];
    let p = sceneProject(W, H, ids, 3); p = applyPreset(p, pr, { selection: cat === 'text' ? [] : [p.tracks[0].clips[0].id], playhead: cat === 'text' ? 0 : 90 }).project;
    for (const t of ts) { let f = Math.round(t * 89); if (cat === 'transition') { const r = p.tracks[0].trans[0]; f = 90 - Math.floor(r.dur / 2) + Math.min(r.dur - 1, Math.round(t * r.dur)); }
      e.present(e.render(p, f, prov)); const x = (n % cols) * W, y = Math.floor(n / cols) * (H + 18); g.drawImage(e.canvas as HTMLCanvasElement, x, y); g.fillStyle = '#fff'; g.fillText(`${pr.name}`.slice(0, 28), x + 3, y + H + 13); n++; } }
  fs.writeFileSync('test-output/sheet.png', Buffer.from(cv.toDataURL().split(',')[1], 'base64')); console.log('ok', L.length, e.errors.join('\n')); ipcRenderer.invoke('exit', 0); } catch (e: any) { console.log(String(e.stack).slice(0, 2500)); ipcRenderer.invoke('exit', 1); } })();

import { SceneRenderer, SCENES } from '../src/gl/scenes';
const { ipcRenderer } = require('electron'); const fs = require('fs');
(async () => { try { const r = new SceneRenderer(); const W = 270, H = 480, c = document.createElement('canvas'); c.width = W * SCENES.length; c.height = H; const g = c.getContext('2d')!;
  for (let i = 0; i < SCENES.length; i++) { const t = performance.now(); g.drawImage(r.draw(SCENES[i], 1.5, W, H), i * W, 0); console.log(SCENES[i], Math.round(performance.now() - t) + 'ms'); }
  fs.mkdirSync('test-output', { recursive: true }); fs.writeFileSync('test-output/scenes.png', Buffer.from(c.toDataURL().split(',')[1], 'base64')); ipcRenderer.invoke('exit', 0); } catch (e) { console.log(String(e).slice(0, 1500)); ipcRenderer.invoke('exit', 1); } })();

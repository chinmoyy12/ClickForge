/** Draws the app icon and writes build/icon.png and build/icon.ico.  electron tools/icon.mjs */
import { app, BrowserWindow } from 'electron'; import fs from 'node:fs';
const art = `<defs><linearGradient id="t" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8cb74"/><stop offset=".34" stop-color="#cf7c43"/><stop offset=".66" stop-color="#a65b9b"/><stop offset="1" stop-color="#5a86dc"/></linearGradient></defs><rect x="1" y="1" width="30" height="30" rx="6.5" fill="#262626"/><g transform="translate(4.600 4.200) scale(.72)"><path d="M2 19h28l-5.500 4.500h-4.200l1.700 5.500H10l1.700-5.500H9.200C5.500 23.500 3 21.800 2 19z" fill="#ededed"/><path d="M10 2.500 23.500 10 10 17.500z" fill="url(#t)"/></g>`;
const svg = (s) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 32 32">${art}</svg>`;
app.disableHardwareAcceleration(); app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 1024, height: 1024, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } }); await w.loadURL('about:blank'); fs.mkdirSync('build', { recursive: true });
  const png = async (s) => Buffer.from((await w.webContents.executeJavaScript(`new Promise((r,j)=>{const i=new Image();i.onerror=j;i.onload=()=>{const c=document.createElement('canvas');c.width=c.height=${s};c.getContext('2d').drawImage(i,0,0,${s},${s});r(c.toDataURL('image/png').split(',')[1])};i.src='data:image/svg+xml;base64,${Buffer.from(svg(s)).toString('base64')}'})`)), 'base64');
  fs.writeFileSync('build/icon.png', await png(512)); const sizes = [16, 24, 32, 48, 64, 128, 256], im = []; for (const s of sizes) im.push(await png(s));
  const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4); let off = head.length;
  sizes.forEach((s, i) => { const o = 6 + 16 * i; head[o] = s % 256; head[o + 1] = s % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(im[i].length, o + 8); head.writeUInt32LE(off, o + 12); off += im[i].length; });
  fs.writeFileSync('build/icon.ico', Buffer.concat([head, ...im])); app.exit(0);
});

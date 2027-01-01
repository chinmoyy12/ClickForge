import { app, BrowserWindow, dialog, ipcMain, Menu, powerSaveBlocker, session, shell } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Media, Preset, Project } from '../core/types';
import type { ExportSettings, Job } from '../render/job';
import type { Work } from '../render/work';
import type { ExportEvent, Settings } from './api';
import { live, MediaError, probe, run, type Probed } from './ff';
import { MediaCache } from './media';

if (process.env.CLICKFORGE_DATA) app.setPath('userData', process.env.CLICKFORGE_DATA);
if (process.env.CLICKFORGE_SOFT_GL) for (const [k, v] of [['use-angle', 'swiftshader'], ['enable-unsafe-swiftshader', ''], ['ignore-gpu-blocklist', '']]) app.commandLine.appendSwitch(k, v);
// laptops with two graphics chips: draw on the faster one
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
const root = path.join(__dirname, '..'), data = () => app.getPath('userData'), res = (...p: string[]) => (app.isPackaged ? path.join(process.resourcesPath, ...p) : path.join(root, ...p));
let win: BrowserWindow | null = null, cache: MediaCache, dirty = false, closing = false, pendingFile: string | null = null;
const sendUi = (ch: string, ...a: unknown[]) => { if (win && !win.isDestroyed()) win.webContents.send(ch, ...a); };

// ---------------------------------------------------------------- log
const logFile = () => path.join(data(), 'clickforge.log');
function log(level: string, msg: string) { try { const f = logFile(); if (fs.existsSync(f) && fs.statSync(f).size > 2e6) fs.renameSync(f, `${f}.old`); fs.appendFileSync(f, `${new Date().toISOString()} ${level.toUpperCase()} ${msg}\n`); } catch (e) { console.error('log failed', e); } if (level === 'error') console.error(msg); }
process.on('uncaughtException', (e) => log('error', `main: ${e.stack}`)); process.on('unhandledRejection', (e: any) => log('error', `main: ${e?.stack ?? e}`));
/** Write beside the target, then swap in, so a crash never leaves half a file. */
function writeSafe(file: string, text: string) { const t = `${file}.tmp`; const fd = fs.openSync(t, 'w'); fs.writeSync(fd, text); fs.fsyncSync(fd); fs.closeSync(fd); fs.renameSync(t, file); }
const readJson = <T,>(f: string, d: T): T => { if (!fs.existsSync(f)) return d; try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { log('warn', `${f} could not be read: ${e}`); return d; } };

const DEF: Settings = { proxy: 720, favourites: [], recent: [], used: {}, recentFiles: [], hw: 'none', tips: true, volume: 1, look: 'auto', top: 1080, bgRender: true, intro: '', exportPresets: [] };
let settings: Settings = DEF; const setFile = () => path.join(data(), 'settings.json');
const patch = (s: Partial<Settings>) => { settings = { ...settings, ...s }; writeSafe(setFile(), JSON.stringify(settings, null, 1)); };
const VIDEO = ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'mts', 'm2ts', '3gp', 'wmv'], AUDIO = ['mp3', 'wav', 'aac', 'm4a', 'flac', 'ogg', 'opus', 'wma'], IMAGE = ['jpg', 'jpeg', 'png', 'webp', 'tif', 'tiff', 'bmp'];

function create() {
  win = new BrowserWindow({ width: 1560, height: 940, minWidth: 1080, minHeight: 640, backgroundColor: '#131313', show: false, title: 'ClickForge', titleBarStyle: 'hidden', ...(process.platform !== 'darwin' ? { titleBarOverlay: { color: '#00000000', symbolColor: '#e6e6e6', height: 43 } } : {}), icon: res('build', 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false, additionalArguments: [`--cf-version=${app.getVersion()}`, `--cf-intro=${process.env.CLICKFORGE_NO_INTRO ? 'none' : settings.intro ? 'quick' : 'full'}`] } });
  win.once('ready-to-show', () => { if (!process.env.CLICKFORGE_HIDDEN) win?.show(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('render-process-gone', (_e, d) => { log('error', `editor window stopped: ${d.reason}`); if (d.reason !== 'clean-exit' && !closing) { win?.reload(); } });
  win.webContents.on('console-message', (e) => { if (e.level === 'error') log('error', `ui: ${e.message}`); });
  win.on('close', (e) => { if (!closing && (dirty || jobs.some((j) => j.state === 'running'))) { e.preventDefault(); sendUi('close-request'); } });
  win.on('closed', () => { win = null; });
  void win.loadFile(path.join(__dirname, 'index.html'));
}
if (!app.requestSingleInstanceLock() && !process.env.CLICKFORGE_DATA) app.quit();
app.on('second-instance', (_e, argv) => { const f = argv.find((a) => a.endsWith('.cforge')); if (win) { if (win.isMinimized()) win.restore(); win.focus(); } if (f) sendUi('open-file', f); });
app.on('open-file', (_e, f) => { pendingFile = f; sendUi('open-file', f); });
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_w, what, ok, d) => ok(what === 'media' && !(d as { mediaTypes?: string[] }).mediaTypes?.includes('video') || what === 'fullscreen')); // the microphone, only when you press Record
  session.defaultSession.setSpellCheckerEnabled(false); session.defaultSession.setSpellCheckerLanguages([]); Menu.setApplicationMenu(null); fs.mkdirSync(data(), { recursive: true }); settings = { ...DEF, ...readJson<Partial<Settings>>(setFile(), {}) };
  cache = new MediaCache(path.join(data(), 'cache'), (e) => sendUi('proxy', e)); pendingFile = process.argv.find((a) => a.endsWith('.cforge')) ?? pendingFile; log('info', `start ${app.getVersion()} on ${process.platform} ${os.release()}`); create();
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { closing = true; for (const j of jobs) j.win?.destroy(); if (work && !work.win.isDestroyed()) work.win.destroy(); for (const c of live) c.kill('SIGKILL'); cache?.close(); });

const h = <A extends unknown[], R>(ch: string, f: (...a: A) => R | Promise<R>) => ipcMain.handle(ch, async (_e, ...a) => { try { return await f(...(a as A)); } catch (e: any) { if (!(e instanceof MediaError)) log('error', `${ch}: ${e?.stack ?? e}`); throw e; } });
const pick = async (o: Electron.OpenDialogOptions) => { const r = await dialog.showOpenDialog(win!, { defaultPath: settings.lastDir, ...o }); if (r.canceled) return []; patch({ lastDir: path.dirname(r.filePaths[0]) }); return r.filePaths; };

h('settings', () => settings); h('saveSettings', patch);
h('pickMedia', () => pick({ title: 'Import media', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Media', extensions: [...VIDEO, ...AUDIO, ...IMAGE] }, { name: 'All files', extensions: ['*'] }] }));
let mid = 0;
h('importFiles', async (paths: string[]) => { const media: Media[] = [], errors: string[] = []; const list = paths.flatMap((p) => (fs.existsSync(p) && fs.statSync(p).isDirectory() ? fs.readdirSync(p).filter((f) => [...VIDEO, ...AUDIO, ...IMAGE].includes(path.extname(f).slice(1).toLowerCase())).map((f) => path.join(p, f)) : [p])); for (const p of list) { try { media.push(await probe(p, `m_${Date.now().toString(36)}_${mid++}`)); } catch (e: any) { errors.push(e.message); log('warn', `import ${p}: ${e.message}`); } } return { media, errors }; });
h('samples', () => { const d = process.env.CLICKFORGE_SAMPLES ?? res('samples'); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => /\.(mp4|wav|m4a)$/.test(f)).sort().map((f) => path.join(d, f)) : []; });
/** Start proxies for a project's media; returns ids of files that are gone. */
h('ensure', (list: Media[], short: number) => { const missing: string[] = []; for (const m of list) { if (!fs.existsSync(m.path)) { missing.push(m.id); continue; } if (m.kind === 'video') cache.proxy(m as Probed, short); } return missing; });
h('frames', (m: Media, short: number, list: number[]) => cache.frames(m as Probed, short, list));
h('still', async (m: Media) => fs.readFileSync(await cache.still(m)));
h('pcm', async (m: Media) => { const b = fs.readFileSync(await cache.pcm(m)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); });
h('relink', async (m: Media) => { const [f] = await pick({ title: `Find ${m.name}`, properties: ['openFile'] }); if (!f) return null; const n = await probe(f, m.id); if (n.kind !== m.kind) throw new MediaError(`${path.basename(f)} is ${n.kind === 'audio' ? 'an audio' : n.kind === 'image' ? 'an image' : 'a video'} file, but ${m.name} was ${m.kind}.`); return n; });
h('scenes', (m: Media) => cache.scenes(m));

/** Tracking and cut-out jobs, one at a time, each in a hidden window that is closed afterwards. */
let work: { win: BrowserWindow; fail: (m: string) => void } | null = null;
const derived = () => { const d = path.join(data(), 'derived'); fs.mkdirSync(d, { recursive: true }); return d; };
h('work', async (j: Work) => {
  if (work) throw new MediaError('Another job is still running. Wait for it, or stop it first.'); if (!fs.existsSync(j.media.path)) throw new MediaError(`${j.media.name} is missing. Relink it first.`);
  if (j.type === 'person') { j = { ...j, out: path.join(derived(), `${cache.key(j.media)}_person_${j.from}_${j.count}.mp4`), assets: (app.isPackaged ? res('person') : res('vendor', 'person')) }; if (fs.existsSync(j.out)) return { matte: { ...(await probe(j.out, `m_${Date.now().toString(36)}_${mid++}`)), name: `${j.media.name} (person)`, derivedFrom: j.media.id }, found: 1 }; }
  if (j.type === 'roto') { const d = derived(), st = fs.statfsSync(d); if (st.bavail * st.bsize < j.count * 1.5e6 + 2e8) throw new MediaError('There is not enough free disk space for this job. Free about 1 GB and try again.'); j = { ...j, out: path.join(d, `${cache.key(j.media)}_roto_${j.from}_${Date.now().toString(36)}.mp4`) }; }
  const w = new BrowserWindow({ show: false, width: 320, height: 240, webPreferences: { nodeIntegration: true, contextIsolation: false, sandbox: false, backgroundThrottling: false, spellcheck: false } });
  try {
    const value = await new Promise<any>((ok, no) => {
      work = { win: w, fail: (m) => no(new MediaError(m)) }; w.webContents.on('render-process-gone', (_e, d) => no(new MediaError(`The job stopped unexpectedly (${d.reason}). Your project is unchanged.`))); w.webContents.on('console-message', (e) => { if (e.level === 'error' && !/gl_context|OpenGL error/.test(e.message)) log('warn', `work: ${e.message.slice(0, 400)}`); });
      const mine = (e: Electron.IpcMainEvent) => e.sender === w.webContents, ready = (e: Electron.IpcMainEvent) => { if (mine(e)) w.webContents.send('work', j); }, prog = (e: Electron.IpcMainEvent, p: number) => { if (mine(e)) sendUi('flow', { id: 'work', p }); }, done = (e: Electron.IpcMainEvent, r: any) => { if (!mine(e)) return; off(); if (r.ok) ok(r.value); else { if (r.stack) log('error', `work: ${r.stack}`); no(new MediaError(r.error)); } }, off = () => { ipcMain.off('work:ready', ready); ipcMain.off('work:progress', prog); ipcMain.off('work:done', done); };
      ipcMain.on('work:ready', ready); ipcMain.on('work:progress', prog); ipcMain.on('work:done', done); w.once('closed', off); void w.loadFile(path.join(__dirname, 'work.html')).catch(no);
    });
    return j.type === 'person' || j.type === 'roto' ? { matte: { ...(await probe(value.file, `m_${Date.now().toString(36)}_${mid++}`)), name: `${j.media.name} (${j.type === 'roto' ? 'cut-out' : 'person'})`, derivedFrom: j.media.id }, found: value.found } : value;
  } finally { work = null; if (!w.isDestroyed()) w.destroy(); }
});
h('stopWork', () => { work?.fail('Stopped.'); });

// ---------------------------------------------------------------- presets and LUTs
const userPresets = () => path.join(data(), 'presets', 'my-presets.json');
h('presets', () => { const problems: string[] = [], read = (f: string): Preset[] => { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (!Array.isArray(j.presets)) throw new Error('no preset list'); return j.presets; } catch (e: any) { problems.push(`${path.basename(f)}: ${e.message}`); log('warn', `presets ${f}: ${e.message}`); return []; } }; const list = (d: string) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => path.join(d, f)) : []); return { builtin: list(res('presets')).flatMap(read), user: list(path.dirname(userPresets())).flatMap(read).map((p) => ({ ...p, custom: true })), problems }; });
h('saveUserPresets', (l: Preset[]) => { fs.mkdirSync(path.dirname(userPresets()), { recursive: true }); writeSafe(userPresets(), JSON.stringify({ format: 'clickforge-presets', version: 1, presets: l })); });
h('exportPack', async (l: Preset[]) => { const r = await dialog.showSaveDialog(win!, { title: 'Export preset pack', defaultPath: 'My presets.cfpack', filters: [{ name: 'ClickForge preset pack', extensions: ['cfpack'] }] }); if (r.canceled || !r.filePath) return null; writeSafe(r.filePath, JSON.stringify({ format: 'clickforge-presets', version: 1, presets: l }, null, 1)); return r.filePath; });
h('importPack', async () => { const [f] = await pick({ title: 'Import preset pack', properties: ['openFile'], filters: [{ name: 'Preset pack', extensions: ['cfpack', 'json'] }] }); if (!f) return null; const j = readJson<any>(f, null); if (j?.format !== 'clickforge-presets' || !Array.isArray(j.presets)) throw new MediaError(`${path.basename(f)} is not a ClickForge preset pack.`); return j.presets.map((p: Preset) => ({ ...p, custom: true, pack: path.basename(f, path.extname(f)) })); });
export function parseCube(text: string, name: string) {
  let size = 0, lo = [0, 0, 0], hi = [1, 1, 1]; const v: number[] = [];
  for (const raw of text.split(/\r?\n/)) { const l = raw.trim(); if (!l || l[0] === '#') continue; const t = l.split(/\s+/); if (t[0] === 'LUT_3D_SIZE') size = +t[1]; else if (t[0] === 'LUT_1D_SIZE') throw new MediaError(`${name} is a 1D LUT. ClickForge reads 3D .cube files.`); else if (t[0] === 'DOMAIN_MIN') lo = t.slice(1, 4).map(Number); else if (t[0] === 'DOMAIN_MAX') hi = t.slice(1, 4).map(Number); else if (/^[-+.\d]/.test(t[0]) && t.length >= 3) v.push(+t[0], +t[1], +t[2]); }
  if (!(size >= 2 && size <= 129) || v.length !== size ** 3 * 3 || v.some((x) => !Number.isFinite(x))) throw new MediaError(`${name} is not a complete .cube file.`); if (lo.some((x) => x !== 0) || hi.some((x) => x !== 1)) throw new MediaError(`${name} uses an input range other than 0 to 1, which is not supported.`);
  return { id: `lut_${Date.now().toString(36)}`, name, size, data: Buffer.from(new Float32Array(v).buffer).toString('base64') };
}
h('importLut', async () => { const [f] = await pick({ title: 'Import LUT', properties: ['openFile'], filters: [{ name: 'Cube LUT', extensions: ['cube'] }] }); return f ? parseCube(fs.readFileSync(f, 'utf8'), path.basename(f, path.extname(f))) : null; });
h('saveText', async (o: { title: string; name: string; ext: string; kind: string }, text: string) => { const clean = o.name.replace(/[<>:"/\\|?*]/g, ' ').trim() || 'reel'; const r = await dialog.showSaveDialog(win!, { title: o.title, defaultPath: path.join(settings.lastDir ?? app.getPath('documents'), `${clean}.${o.ext}`), filters: [{ name: o.kind, extensions: [o.ext] }] }); if (r.canceled || !r.filePath) return null; const f = r.filePath.toLowerCase().endsWith(`.${o.ext}`) ? r.filePath : `${r.filePath}.${o.ext}`; writeSafe(f, text); patch({ lastDir: path.dirname(f) }); return f; });
h('openText', async (o: { title: string; ext: string[]; kind: string }) => { const [f] = await pick({ title: o.title, properties: ['openFile'], filters: [{ name: o.kind, extensions: o.ext }] }); return f ? { name: path.basename(f, path.extname(f)), text: fs.readFileSync(f, 'utf8') } : null; });
h('saveRecording', (b: Uint8Array, project: string) => { const d = path.join(app.getPath('music'), 'ClickForge recordings'); fs.mkdirSync(d, { recursive: true }); const t = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-'), f = path.join(d, `${project.replace(/[<>:"/\\|?*]/g, ' ').trim() || 'Voice'} ${t}.wav`); fs.writeFileSync(f, Buffer.from(b)); return f; });
h('pickModel', async () => { const [f] = await pick({ title: 'Import a 3D file', properties: ['openFile'], filters: [{ name: '3D objects', extensions: ['glb', 'obj'] }] }); if (!f) return null; if (fs.statSync(f).size > 120e6) throw new MediaError(`${path.basename(f)} is larger than 120 MB. Reduce it in a 3D program first.`); const b = fs.readFileSync(f); return { name: path.basename(f), data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }; });
h('pickSrt', async () => { const [f] = await pick({ title: 'Import captions', properties: ['openFile'], filters: [{ name: 'Subtitles', extensions: ['srt', 'vtt'] }] }); return f ? fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '') : null; });

// ---------------------------------------------------------------- projects
const auto = () => path.join(data(), 'recovery');
const remember = (p: string) => patch({ recentFiles: [{ path: p, name: path.basename(p, '.cforge'), at: Date.now() }, ...settings.recentFiles.filter((x) => x.path !== p)].slice(0, 12) });
h('open', async (p?: string) => { const f = p ?? (await pick({ title: 'Open project', properties: ['openFile'], filters: [{ name: 'ClickForge project', extensions: ['cforge'] }] }))[0]; if (!f) return null; if (!fs.existsSync(f)) { patch({ recentFiles: settings.recentFiles.filter((x) => x.path !== f) }); throw new MediaError(`${path.basename(f)} was moved or deleted.`); } const json = fs.readFileSync(f, 'utf8'); remember(f); return { path: f, json }; });
h('save', async (json: string, p: string | null, name: string) => { let f = p; if (!f) { const r = await dialog.showSaveDialog(win!, { title: 'Save project', defaultPath: path.join(settings.lastDir ?? app.getPath('documents'), `${name.replace(/[<>:"/\\|?*]/g, ' ')}.cforge`), filters: [{ name: 'ClickForge project', extensions: ['cforge'] }] }); if (r.canceled || !r.filePath) return null; f = r.filePath; } if (fs.existsSync(f)) fs.copyFileSync(f, `${f}.bak`); writeSafe(f, json); remember(f); return f; });
h('autosave', (json: string) => { const d = auto(); fs.mkdirSync(d, { recursive: true }); writeSafe(path.join(d, 'current.cforge'), json); const l = fs.readdirSync(d).filter((f) => /^\d+\.cforge$/.test(f)).sort(); const newest = l.length ? +l[l.length - 1].split('.')[0] : 0; if (Date.now() - newest > 5 * 60000) { fs.copyFileSync(path.join(d, 'current.cforge'), path.join(d, `${Date.now()}.cforge`)); for (const f of l.slice(0, Math.max(0, l.length - 9))) fs.rmSync(path.join(d, f)); } });
h('recover', () => { const f = path.join(auto(), 'current.cforge'); return fs.existsSync(f) ? { json: fs.readFileSync(f, 'utf8'), at: fs.statSync(f).mtimeMs } : null; });
h('clean', () => fs.rmSync(path.join(auto(), 'current.cforge'), { force: true }));
h('backups', () => { const d = auto(); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => /^\d+\.cforge$/.test(f)).sort().reverse().map((f) => ({ path: path.join(d, f), at: +f.split('.')[0] })) : []; });

// ---------------------------------------------------------------- export queue
type QJob = ExportEvent & { project: Project; settings: ExportSettings; win?: BrowserWindow; block?: number };
const jobs: QJob[] = []; const tell = (j: QJob) => { const { project: _p, settings: _s, win: _w, block: _b, ...e } = j; sendUi('export', e); };
h('pickExport', async (name: string, ext: string) => { const clean = name.replace(/[<>:"/\\|?*]/g, ' ').trim() || 'reel'; const r = await dialog.showSaveDialog(win!, { title: 'Export to', defaultPath: path.join(settings.lastDir ?? app.getPath('videos'), ext === 'png' ? clean : `${clean}.${ext}`), filters: ext === 'png' ? [] : [{ name: ext.toUpperCase(), extensions: [ext] }] }); if (r.canceled || !r.filePath) return null; patch({ lastDir: path.dirname(r.filePath) }); return ext === 'png' || r.filePath.toLowerCase().endsWith(`.${ext}`) ? r.filePath : `${r.filePath}.${ext}`; });
h('export', (p: Project, s: ExportSettings, name: string) => { const j: QJob = { id: `x${Date.now().toString(36)}`, name, state: 'waiting', out: s.out, project: p, settings: s }; jobs.push(j); tell(j); void nextJob(); return j.id; });
h('cancelExport', (id: string) => { const j = jobs.find((x) => x.id === id); if (!j) return; if (j.state === 'waiting') { j.state = 'cancelled'; tell(j); } else if (j.state === 'running') j.win?.webContents.send('cancel'); });
async function nextJob() {
  if (jobs.some((x) => x.state === 'running')) return; const j = jobs.find((x) => x.state === 'waiting'); if (!j) return; j.state = 'running'; tell(j);
  const finish = (e: Partial<QJob>) => { if ((j.state as string) !== 'running') return; Object.assign(j, e); if (j.block !== undefined) powerSaveBlocker.stop(j.block); const w = j.win; j.win = undefined; tell(j); setTimeout(() => { if (w && !w.isDestroyed()) w.destroy(); }, 50); log((j.state as string) === 'failed' ? 'error' : 'info', `export ${j.name}: ${j.state} ${j.error ?? ''}`); void nextJob(); };
  try {
    j.block = powerSaveBlocker.start('prevent-app-suspension'); const pcm: Record<string, string> = {}, stills: Record<string, string> = {}, used = new Set(j.project.tracks.flatMap((t) => t.clips.flatMap((c) => [c.mediaId, c.cut?.mediaId, c.model?.tex])));
    for (const m of Object.values(j.project.media)) { if (!used.has(m.id)) continue; if (!fs.existsSync(m.path)) throw new MediaError(m.derivedFrom ? `The cut-out for ${j.project.media[m.derivedFrom]?.name ?? m.name} is missing. Run the cut-out tool again, then export.` : `${m.name} is missing. Relink it, then export again.`); if (m.hasAudio) pcm[m.id] = await cache.pcm(m); if (m.kind === 'image') stills[m.id] = await cache.still(m); }
    const w = new BrowserWindow({ show: false, width: 320, height: 240, webPreferences: { nodeIntegration: true, contextIsolation: false, sandbox: false, backgroundThrottling: false, spellcheck: false } }); j.win = w;
    w.webContents.on('render-process-gone', (_e, d) => finish({ state: 'failed', error: `The export window stopped unexpectedly (${d.reason}). Your project is unchanged. Try a smaller size or close other programs.` }));
    w.webContents.on('console-message', (e) => { if (e.level === 'error') log('error', `render: ${e.message}`); });
    const job: Job = { id: j.id, project: j.project, settings: j.settings, stills, pcm, tmp: app.getPath('temp') };
    const ready = (e: Electron.IpcMainEvent) => { if (e.sender === w.webContents) { ipcMain.off('render:ready', ready); w.webContents.send('job', job); } }; ipcMain.on('render:ready', ready);
    const prog = (e: Electron.IpcMainEvent, p: any) => { if (e.sender === w.webContents) { j.progress = p; tell(j); win?.setProgressBar(p.total ? p.frame / p.total : 2); } }; ipcMain.on('render:progress', prog);
    const done = (e: Electron.IpcMainEvent, _id: string, r: any) => { if (e.sender !== w.webContents) return; ipcMain.off('render:progress', prog); ipcMain.off('render:done', done); win?.setProgressBar(-1); if (r.ok) finish({ state: 'done', result: r }); else { if (!r.cancelled) log('error', `render: ${r.stack}`); finish({ state: r.cancelled ? 'cancelled' : 'failed', error: r.error }); } }; ipcMain.on('render:done', done);
    await w.loadFile(path.join(__dirname, 'render.html'));
  } catch (e: any) { finish({ state: 'failed', error: e.message }); }
}
let enc: Promise<string[]> | null = null;
/** Hardware encoders that actually work here, found by encoding a few frames with each. */
h('encoders', () => (enc ??= Promise.all((process.platform === 'win32' ? ['nvenc', 'qsv', 'amf'] : ['nvenc', 'vaapi']).map((n) => run('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=black:s=640x360:r=30:d=0.2', '-c:v', `h264_${n}`, '-f', 'null', '-']).then(() => n, () => ''))).then((l) => l.filter(Boolean))));
h('cacheSize', () => cache.size()); h('clearCache', () => cache.wipe());
ipcMain.on('reveal', (_e, p) => shell.showItemInFolder(p)); ipcMain.on('openFile', (_e, p: string) => { if (jobs.some((j) => j.out === p && j.state === 'done')) void shell.openPath(p); });
ipcMain.on('dirty', (_e, d) => { dirty = d; if (!d && pendingFile) { sendUi('open-file', pendingFile); pendingFile = null; } }); ipcMain.on('quit', () => { closing = true; win?.close(); }); ipcMain.on('log', (_e, l, m) => log(l, `ui: ${m}`));

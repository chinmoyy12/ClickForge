import { contextBridge, ipcRenderer, webUtils } from 'electron';
const calls = ['settings', 'saveSettings', 'pickMedia', 'importFiles', 'samples', 'ensure', 'frames', 'still', 'pcm', 'relink', 'scenes', 'presets', 'saveUserPresets', 'exportPack', 'importPack', 'importLut', 'pickSrt', 'pickModel', 'saveText', 'openText', 'saveRecording', 'open', 'save', 'autosave', 'recover', 'clean', 'backups', 'pickExport', 'export', 'cancelExport', 'encoders', 'cacheSize', 'clearCache', 'work', 'stopWork'];
const sends = ['reveal', 'openFile', 'dirty', 'quit', 'log'];
const events = ['proxy', 'export', 'flow', 'open-file', 'close-request'];
const api: Record<string, unknown> = { platform: process.platform, version: process.argv.find((a) => a.startsWith('--cf-version='))?.slice(13) ?? '', intro: process.argv.find((a) => a.startsWith('--cf-intro='))?.slice(11) ?? 'quick', pathOf: (f: File) => webUtils.getPathForFile(f) };
// Electron prefixes handler errors; strip that so people see only the message
for (const c of calls) api[c] = (...a: unknown[]) => ipcRenderer.invoke(c, ...a).catch((e: Error) => { throw new Error(e.message.replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '')); });
for (const c of sends) api[c] = (...a: unknown[]) => ipcRenderer.send(c, ...a);
api.on = (ch: string, f: (e: unknown) => void) => { if (!events.includes(ch)) throw new Error('unknown event'); const h = (_: unknown, e: unknown) => f(e); ipcRenderer.on(ch, h); return () => ipcRenderer.off(ch, h); };
contextBridge.exposeInMainWorld('cf', api);

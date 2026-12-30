/** Runs a bundled browser script inside an offscreen Electron window with Node access. Usage: electron tests/electron-run.cjs <bundle.js> [args] */
const { app, BrowserWindow, ipcMain } = require('electron'); const path = require('path');
app.commandLine.appendSwitch('no-sandbox'); app.commandLine.appendSwitch('enable-unsafe-swiftshader'); app.commandLine.appendSwitch('use-gl', 'angle'); app.commandLine.appendSwitch('use-angle', 'swiftshader'); app.commandLine.appendSwitch('ignore-gpu-blocklist');
const i = process.argv.findIndex((a) => a.endsWith('electron-run.cjs'));
const [script, ...args] = process.argv.slice(i + 1);
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: 800, height: 600, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false, spellcheck: false, webSecurity: false } });
  w.webContents.on('console-message', (e) => { const m = e.message ?? ''; if (!/Security Warning|Electron Security/.test(m)) console.log((e.level === 'error' ? 'CONSOLE-ERROR ' : '') + m); });
  w.webContents.on('render-process-gone', (_e, d) => { console.error('RENDERER GONE', d.reason); app.exit(3); });
  ipcMain.handle('exit', (_e, c) => app.exit(c)); ipcMain.handle('args', () => args);
  await w.loadFile(path.join(__dirname, 'run.html'));
  await w.webContents.executeJavaScript(`window.ARGS=${JSON.stringify(args)};require(${JSON.stringify(path.resolve(script))});0`).catch((e) => { console.error('LOAD FAIL', e); app.exit(2); });
});

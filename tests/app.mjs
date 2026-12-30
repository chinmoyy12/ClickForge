/** Launches the built app under Playwright. */
import { _electron } from 'playwright-core'; import fs from 'node:fs'; import path from 'node:path';
export async function launch(data = `/tmp/cf-${Date.now()}`, { fresh = true, args = [] } = {}) { if (fresh) fs.rmSync(data, { recursive: true, force: true }); fs.mkdirSync(data, { recursive: true }); const env = { ...process.env, CLICKFORGE_DATA: data, CLICKFORGE_SOFT_GL: '1' }; delete env.NODE_OPTIONS; const app = await _electron.launch({ args: ['--no-sandbox', path.resolve('.'), ...args], env, timeout: 60000 }); const page = await app.firstWindow(); const errors = []; page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(String(e.stack))); await page.waitForSelector('.topbar', { timeout: 30000 }); await page.waitForFunction(() => window.__cf.get().lib.all.length > 500, null, { timeout: 20000 }); return { app, page, errors, data }; }
/** Replace native dialogs with fixed answers. */
export const answer = (app, o) => app.evaluate(({ dialog }, x) => { if (x.open) dialog.showOpenDialog = async () => ({ canceled: false, filePaths: x.open }); if (x.save) dialog.showSaveDialog = async () => ({ canceled: false, filePath: x.save }); }, o);
export const st = (page, f, a) => page.evaluate(f, a);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

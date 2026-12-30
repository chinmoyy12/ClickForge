/** Downloads the FFmpeg build that ships with the app into vendor/win32.  node tools/vendor.mjs */
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
const name = 'ffmpeg-n8.1-latest-win64-gpl-shared-8.1', url = `https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/${name}.zip`, tmp = 'vendor/tmp', out = 'vendor/win32';
fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true }); fs.mkdirSync(out, { recursive: true }); console.log(`Downloading ${url}`);
const r = await fetch(url); if (!r.ok) throw new Error(`Download failed: ${r.status} ${r.statusText}`); const zip = path.join(tmp, 'f.zip'); fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
// Windows 10 and later include a tar that opens zip files.
if (process.platform === 'win32') execFileSync('tar', ['-xf', zip, '-C', tmp]); else execFileSync('unzip', ['-q', zip, '-d', tmp]);
const src = path.join(tmp, name); for (const f of fs.readdirSync(path.join(src, 'bin'))) if (f !== 'ffplay.exe') fs.copyFileSync(path.join(src, 'bin', f), path.join(out, f)); fs.copyFileSync(path.join(src, 'LICENSE.txt'), path.join(out, 'LICENSE.txt'));
fs.rmSync(tmp, { recursive: true }); console.log(fs.readdirSync(out).join('\n'));

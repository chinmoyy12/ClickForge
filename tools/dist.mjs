/**
 * Builds the Windows installer into release/.  node tools/dist.mjs [--dir]
 * Needs vendor/win32 (see tools/vendor.mjs). On Linux it also needs Wine, to finish the uninstaller. --dir makes only the unpacked app.
 */
import { build, Platform, Arch } from 'electron-builder'; import { execSync } from 'node:child_process'; import fs from 'node:fs';
for (const f of ['ffmpeg.exe', 'ffprobe.exe', 'LICENSE.txt']) if (!fs.existsSync(`vendor/win32/${f}`)) { console.error(`vendor/win32/${f} is missing. Run: node tools/vendor.mjs`); process.exit(1); }
if (!fs.existsSync('build/icon.png')) { console.error('build/icon.png is missing. Run: npm run icon'); process.exit(1); }
fs.rmSync('dist', { recursive: true, force: true }); execSync('npx tsx tools/build-presets.ts && node tools/build.mjs --prod', { stdio: 'inherit' });
const out = await build({
  targets: Platform.WINDOWS.createTarget(process.argv.includes('--dir') ? 'dir' : 'nsis', Arch.x64), publish: 'never',
  config: {
    publish: null,
    appId: 'app.clickforge.editor', productName: 'ClickForge', copyright: 'ClickForge', directories: { output: 'release', buildResources: 'build' }, asar: true, compression: 'normal', npmRebuild: false, nodeGypRebuild: false,
    electronLanguages: ['en-US'],
    // Everything is bundled into dist/, so no node_modules are shipped.
    files: ['dist/**/*', '!dist/test/**', 'package.json', '!node_modules/**'],
    extraResources: [{ from: 'presets', to: 'presets' }, { from: 'samples', to: 'samples' }, { from: 'vendor/person', to: 'person' }, { from: 'vendor/win32', to: 'bin' }, { from: 'build/icon.png', to: 'build/icon.png' }, { from: 'docs', to: 'docs', filter: ['*.md'] }, { from: 'LICENSE', to: 'LICENSE.txt' }, { from: 'THIRD_PARTY.md', to: 'THIRD_PARTY.md' }, { from: 'public/fonts/LICENSES.txt', to: 'FONT_LICENSES.txt' }],
    fileAssociations: [{ ext: 'cforge', name: 'ClickForge project', role: 'Editor' }],
    win: { icon: 'build/icon.ico', artifactName: 'ClickForge-Setup-${version}.${ext}' },
    nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, createStartMenuShortcut: true, deleteAppDataOnUninstall: false },
  },
}); console.log(out.filter((f) => f.endsWith('.exe')).join('\n'));

/** Builds main, preload, export renderer and the editor UI into dist/. */
import { build } from 'esbuild'; import { build as vite } from 'vite'; import fs from 'node:fs';
fs.mkdirSync('dist', { recursive: true });
// the person finder ships as separate files, copied from its npm package
fs.mkdirSync('vendor/person', { recursive: true }); for (const f of ['selfie_segmentation.js', 'selfie_segmentation.binarypb', 'selfie_segmentation.tflite', 'selfie_segmentation_solution_simd_wasm_bin.js', 'selfie_segmentation_solution_simd_wasm_bin.wasm', 'selfie_segmentation_solution_simd_wasm_bin.data']) if (!fs.existsSync(`vendor/person/${f}`)) { fs.copyFileSync(`node_modules/@mediapipe/selfie_segmentation/${f}`, `vendor/person/${f}`); fs.chmodSync(`vendor/person/${f}`, 0o644); } const node = { bundle: true, platform: 'node', external: ['electron'], logLevel: 'warning', target: 'node22', minify: process.argv.includes('--prod') };
await build({ ...node, entryPoints: ['src/main/main.ts'], outfile: 'dist/main.js', format: 'cjs' }); await build({ ...node, entryPoints: ['src/main/preload.ts'], outfile: 'dist/preload.js', format: 'cjs' }); await build({ ...node, entryPoints: ['src/render/main.ts'], outfile: 'dist/render.js', format: 'cjs' });
await build({ ...node, entryPoints: ['src/render/work.ts'], outfile: 'dist/work.js', format: 'cjs' });
fs.copyFileSync('src/render/render.html', 'dist/render.html'); fs.copyFileSync('src/render/work.html', 'dist/work.html'); await vite({ configFile: 'vite.config.ts', logLevel: 'warn' });
fs.rmSync('dist/person', { recursive: true, force: true }); if (fs.existsSync('dist/src')) fs.rmSync('dist/src', { recursive: true });

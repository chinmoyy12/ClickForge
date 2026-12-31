import { defineConfig } from 'vite'; import fs from 'node:fs';
/** The web demo, published with GitHub Pages. npx vite build -c vite.site.ts */
export default defineConfig({ root: 'site', base: './', publicDir: '../public', build: { outDir: '../site-dist', emptyOutDir: true, chunkSizeWarningLimit: 4000, target: 'es2022' }, plugins: [{ name: 'extras', closeBundle() { fs.copyFileSync('build/icon.png', 'site-dist/icon.png'); if (fs.existsSync('docs/images/cover.webp')) fs.copyFileSync('docs/images/cover.webp', 'site-dist/cover.webp'); } }] });

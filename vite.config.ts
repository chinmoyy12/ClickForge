import react from '@vitejs/plugin-react'; import { defineConfig } from 'vite';
export default defineConfig({ root: 'src/ui', base: './', publicDir: '../../public', plugins: [react()], worker: { format: 'es' }, build: { outDir: '../../dist', emptyOutDir: false, chunkSizeWarningLimit: 3000, target: 'chrome130', rollupOptions: { input: { index: 'src/ui/index.html' } } } });

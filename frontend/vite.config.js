import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run dev`          -> servidor local de desarrollo (http://localhost:5173)
// `npm run build:archivo` -> un solo archivo dist-archivo/index.html que se abre con doble clic
export default defineConfig(({ mode }) => ({
  //base: './', // rutas relativas para HashRouter
  base: '/', //
  plugins: [react(), ...(mode === 'archivo' ? [viteSingleFile()] : [])],
  build: {
    outDir: mode === 'archivo' ? 'dist-archivo' : 'dist',
    assetsInlineLimit: mode === 'archivo' ? 100000000 : 4096,
    chunkSizeWarningLimit: 2000,
  },
}));

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({mode}) => {
  return {
    publicDir: mode === 'vercel' ? false : 'public',
    plugins: [react(), tailwindcss()],
    build: {emptyOutDir:false,rolldownOptions:{output:{codeSplitting:{groups:[
      {name:'charts',test:/lightweight-charts|fancy-canvas/},
      {name:'firebaseAuth',priority:20,test:/@firebase[\\/]auth/},
      {name:'firebase',test:/@firebase|firebase\//},
      {name:'react',test:/node_modules[\\/]react/},
      {name:'icons',test:/lucide-react/}
    ]}}}},
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},

    },
  };
});

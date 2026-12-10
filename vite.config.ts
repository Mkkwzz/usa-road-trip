import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// На GitHub Pages сайт лежит в подпапке с именем репозитория.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/usa-road-trip/' : '/',
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  build: { chunkSizeWarningLimit: 1500 },
  test: { setupFiles: ['./src/test-setup.ts'] },
}));

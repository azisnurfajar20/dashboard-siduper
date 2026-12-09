import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const source = folder => fileURLToPath(new URL('./src/' + folder, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: Object.fromEntries(
      ['assets', 'components', 'layouts', 'pages', 'providers', 'routes', 'siduper', 'theme'].map(folder => [folder, source(folder)])
    ),
  },
  server: {
    host: '127.0.0.1',
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
});

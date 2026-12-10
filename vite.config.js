import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { localApiListener } from './server/access/config.mjs';

const projectFile = file => fileURLToPath(new URL(file, import.meta.url));

function waitForApi(origin) {
  return {
    name: 'siduper-api-ready',
    async configureServer() {
      const deadline = Date.now() + 15_000;
      while (Date.now() < deadline) {
        try {
          const response = await fetch(origin + '/api/health', { signal: AbortSignal.timeout(1000) });
          if (response.ok && (await response.json())?.ok === true) return;
        } catch { /* The API may still be starting. */ }
        await delay(250);
      }
      throw new Error(`API SIDUPER belum siap di ${origin}. Periksa log API saat menjalankan npm run dev.`);
    },
  };
}

export default defineConfig(({ command }) => {
  const plugins = [react()];
  const server = { host: '127.0.0.1' };
  if (command === 'serve') {
    const env = { ...process.env };
    loadDotenv({ path: [projectFile('.env.local'), projectFile('.env')], processEnv: env, quiet: true });
    const { host, port } = localApiListener(env);
    const target = `http://${host}:${port}`;
    plugins.push(waitForApi(target));
    server.proxy = {
      '/api': {
        target,
        changeOrigin: true,
        configure(proxy) {
          proxy.on('error', (_error, _request, response) => {
            if (!('writeHead' in response) || response.headersSent || response.writableEnded || response.destroyed) return;
            response.writeHead(503, {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
              'Retry-After': '1',
            });
            response.end(JSON.stringify({ error: 'API SIDUPER belum dapat dihubungi. Coba lagi setelah API siap.' }));
          });
        },
      },
    };
  }
  return {
    plugins,
    resolve: {
      alias: Object.fromEntries(
        ['assets', 'components', 'layouts', 'pages', 'providers', 'routes', 'siduper', 'theme'].map(folder => [folder, projectFile('./src/' + folder)])
      ),
    },
    server,
  };
});

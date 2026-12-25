import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import http from 'node:http';

/**
 * Precise /api proxy: only paths starting with "/api/" go to the backend.
 * Page routes like /api-manager must NOT be proxied (string-prefix proxy
 * would swallow them).
 */
function nexoraApiProxy(): Plugin {
  return {
    name: 'nexora-api-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url || '').split('?')[0];
        if (!path.startsWith('/api/')) return next();

        const proxyReq = http.request(
          {
            host: '127.0.0.1',
            port: 3001,
            path: req.url,
            method: req.method,
            headers: { ...req.headers, host: '127.0.0.1:3001' },
          },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
            proxyRes.pipe(res);
          },
        );
        proxyReq.on('error', () => {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Сервер Nexora недоступен (порт 3001)' }));
        });
        req.pipe(proxyReq);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), nexoraApiProxy()],
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
    watch: {
      /* Данные/сборки бэкенда лежат в корне проекта — их запись не должна
         вызывать full-reload страницы (ломало потоковые ответы и E2E). */
      ignored: [
        '**/data/**',
        '**/workspace/**',
        '**/dist/**',
        '**/release/**',
        '**/desktop-app/**',
        '**/installer/**',
        '**/*.log',
      ],
    },
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2500,
  },
});

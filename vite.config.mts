import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

// Em desenvolvimento, serve a função /api/preview (a mesma que roda na Vercel).
function previewApi() {
  return {
    name: 'preview-api',
    configureServer(server: { middlewares: { use: (path: string, fn: (req: unknown, res: unknown) => unknown) => void } }) {
      server.middlewares.use('/api/preview', (req, res) => require('./api/preview.js')(req, res));
    },
  };
}

// Versão do build: o commit na Vercel, ou a hora do build fora dela. Vai no código e no /version.json.
const VERSION = (process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now())).slice(0, 12);
function versionFile() {
  return {
    name: 'version-file',
    generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: string }) => void }) {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ v: VERSION }) });
    },
  };
}

export default defineConfig({
  plugins: [react(), previewApi(), versionFile()],
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
  build: { target: 'es2022', sourcemap: false },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});

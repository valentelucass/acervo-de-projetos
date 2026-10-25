import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command }) => ({
  plugins: [react(), {
    name: 'atlas-development-csp',
    transformIndexHtml(html) {
      if (command !== 'serve') return html;
      // Vite's inline refresh preamble and loopback WebSocket exist only in dev.
      // The packaged build retains the strict policy written in index.html.
      return html.replace(/(<meta http-equiv="Content-Security-Policy" content=")[^"]*("\s*\/?>)/,
        "$1default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws://127.0.0.1:*; object-src 'none'; base-uri 'none'; frame-src 'none'$2");
    },
  }],
  base: '/',
  server: { host: '127.0.0.1', strictPort: true },
  build: { target: 'es2023', sourcemap: true },
}));

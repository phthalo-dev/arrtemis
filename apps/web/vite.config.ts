import { tanstackRouter } from '@tanstack/router-plugin/vite';
import typestyles from '@typestyles/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const server = 'http://localhost:3000';

export default defineConfig(({ command, mode }) => ({
  // The MSW worker script lives apart from any public dir so it can never reach a production build.
  ...(mode === 'mock' ? { publicDir: 'mock-public' } : {}),
  // Relative asset URLs in production: the server serves the app under BASE_PATH and injects
  // `<base href>`, so one build works at any mount point.
  base: command === 'build' ? './' : '/',
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
      routeFileIgnorePattern: '\\.test\\.tsx?$',
    }),
    react(),
    typestyles(),
  ],
  server: {
    proxy: {
      // Object form keeps the browser's Host (the string shorthand sets changeOrigin), so the
      // server's same-origin check sees Origin and Host agree.
      '/api': { target: server },
      '/signalr': { target: server, ws: true },
    },
  },
}));

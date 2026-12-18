import { defineProject } from 'vitest/config';

// No @vitejs/plugin-react here: it targets Vite 8, while Vitest 3 runs on Vite 7. Vitest's
// esbuild transform compiles TSX with the automatic runtime from tsconfig (`jsx: react-jsx`).
export default defineProject({
  test: {
    name: '@arrtemis/web',
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
});

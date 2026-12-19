// Build settings: Vite turns JSX into code by itself, so it needs no plugin.
import { defineConfig } from 'vite';

export default defineConfig({
  build: { target: 'esnext' },
});

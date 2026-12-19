// Build settings: Vite turns JSX into code by itself, so it needs no plugin.
import { defineConfig } from 'vite';

export default defineConfig({
  build: { target: 'esnext' },
  worker: {
    // The source files of three let a worker leave out more of the library than the one large file of the package does.
    plugins: () => [{
      name: 'three-source',
      enforce: 'pre',
      resolveId(id) {
        return id === 'three' ? this.resolve('three/src/Three.Core.js') : null;
      },
    }],
  },
});

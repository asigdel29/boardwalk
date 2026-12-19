// Build settings: Vite turns JSX into code by itself, so it needs no plugin.
import { defineConfig } from 'vite';

export default defineConfig({
  build: { target: 'esnext' },
  // The source files of three let the build leave out more of the library than the large files of the package do.
  resolve: {
    alias: [
      { find: /^three$/, replacement: 'three/src/Three.Core.js' },
      { find: /^three\/webgpu$/, replacement: 'three/src/Three.WebGPU.js' },
      { find: /^three\/tsl$/, replacement: 'three/src/Three.TSL.js' },
    ],
  },
});

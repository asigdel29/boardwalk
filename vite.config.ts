// Build settings: Vite turns JSX into code by itself, so the plugins are only two small ones for faster loading and for the relay.
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import relay from './api/world.ts';

/** Lets the browser get the game at the same time as the paper, but after it. Without this, it waits until the paper runs. */
const early: Plugin = {
  name: 'early',
  transformIndexHtml: (_html, { chunk, bundle }) => Object.values(bundle ?? {})
    .filter((file) => file.type === 'chunk' && file.name === 'App' && chunk?.dynamicImports.includes(file.fileName))
    .map((file) => ({ tag: 'link', attrs: { rel: 'modulepreload', href: `/${file.fileName}`, fetchpriority: 'low', crossorigin: true } })),
};

/** Gives the page in development the relay that the host runs for the public page. */
const world: Plugin = {
  name: 'world',
  configureServer: ({ httpServer }) => {
    httpServer?.on('upgrade', (request, ...rest) => {
      if (request.url?.startsWith('/api/world')) relay.emit('upgrade', request, ...rest);
    });
  },
};

export default defineConfig({
  plugins: [early, world],
  // The error log also needs the version of a build on Vercel.
  envPrefix: ['VITE_', 'VERCEL_GIT_COMMIT_SHA'],
  build: { target: 'esnext', assetsInlineLimit: 0, rolldownOptions: { input: ['index.html', 'about.html'] } },
  // The source files of three let the build leave out more of the library than the large files of the package do.
  resolve: {
    alias: [
      { find: /^three$/, replacement: 'three/src/Three.Core.js' },
      { find: /^three\/webgpu$/, replacement: 'three/src/Three.WebGPU.js' },
      { find: /^three\/tsl$/, replacement: 'three/src/Three.TSL.js' },
      { find: './XRManager.js', replacement: `${import.meta.dirname}/src/noHeadset.ts` },
      { find: './nodes/StandardNodeLibrary.js', replacement: `${import.meta.dirname}/src/lights.ts` },
    ],
  },
});

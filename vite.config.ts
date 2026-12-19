// Build settings: Vite turns JSX into code by itself, so the only plugin is the small one for faster loading.
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import { headers } from './vercel.json';

/** Lets the browser get the game at the same time as the paper, but after it. Without this, it waits until the paper runs. */
const early: Plugin = {
  name: 'early',
  transformIndexHtml: (_html, { chunk, bundle }) => Object.values(bundle ?? {})
    .filter((file) => file.type === 'chunk' && file.name === 'App' && chunk?.dynamicImports.includes(file.fileName))
    .map((file) => ({ tag: 'link', attrs: { rel: 'modulepreload', href: `/${file.fileName}`, fetchpriority: 'low', crossorigin: true } })),
};

for (const relay of process.env.VITE_RELAY?.split(' ') ?? []) {
  if (!relay.includes('//127.0.0.1:') && !JSON.stringify(headers).includes(relay)) throw new Error(`Add ${relay} to connect-src in vercel.json, or browsers refuse the relay`);
}

export default defineConfig({
  plugins: [early],
  // The page also needs the kind and the version of a build on Vercel.
  envPrefix: ['VITE_', 'VERCEL_ENV', 'VERCEL_GIT_COMMIT_SHA'],
  build: { target: 'esnext', assetsInlineLimit: 0 },
  // The source files of three let the build leave out more of the library than the large files of the package do.
  resolve: {
    alias: [
      { find: /^three$/, replacement: 'three/src/Three.Core.js' },
      { find: /^three\/webgpu$/, replacement: 'three/src/Three.WebGPU.js' },
      { find: /^three\/tsl$/, replacement: 'three/src/Three.TSL.js' },
    ],
  },
});

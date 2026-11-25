import { defineConfig } from 'vite';
import { createDistKtx2DedupPlugin } from './src/engine/dist-asset-dedup.js';

const WORLD_CHUNK_PATTERNS = [
  '/src/world',
  '/src/environment-',
  '/src/terrain-',
  '/src/horizon-',
  '/src/nc03-',
  '/src/nc17-',
  '/src/nc18-',
  '/src/nc26-',
  '/src/ember-basin.js',
  '/src/sandstone.js',
  '/src/alpine-surface.js',
  '/src/surface-polish.js',
  '/src/building-',
  '/src/rooftop-kitbash.js',
  '/src/foliage-',
  '/src/district-',
  '/src/quay-',
  '/src/living-world-props.js',
  '/src/water-reflection.js',
  '/src/landmark-materials.js',
  '/src/architectural-edges.js',
  '/src/procedural-textures.js',
  '/src/atlas-',
  '/src/ktx2-loader.js',
  '/src/gpu-atlas'
];

export default defineConfig({
  plugins: [createDistKtx2DedupPlugin()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (normalized.includes('/node_modules/three/')) {
            return 'vendor-three';
          }
          if (
            normalized.includes('/src/config.js')
            || normalized.includes('/src/map-layouts.js')
            || normalized.includes('/src/progression-tree.js')
            || normalized.includes('/src/engine/spatial-hash.js')
            || normalized.includes('/src/engine/object-pool.js')
            || normalized.includes('/src/engine/frame-pacing.js')
            || normalized.includes('/src/engine/webgpu-probe.js')
          ) {
            return 'game-shared';
          }
          if (WORLD_CHUNK_PATTERNS.some((pattern) => normalized.includes(pattern))) {
            return 'world-scenery';
          }
          return undefined;
        }
      }
    }
  },
  server: { host: '0.0.0.0', port: 3000, allowedHosts: true }
});

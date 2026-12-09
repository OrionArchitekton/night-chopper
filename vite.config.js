import { defineConfig } from 'vite';
import { createDistKtx2DedupPlugin } from './src/engine/dist-asset-dedup.js';

const STAGE_BIOMES_PATTERNS = [
  '/src/stage-biomes-bundle.js',
  '/src/world-setpieces.js',
  '/src/rescue-visuals.js',
  '/src/nc03-highlands.js',
  '/src/nc14-',
  '/src/nc17-',
  '/src/nc18-',
  '/src/nc26-',
  '/src/wildfire-canyon.js',
  '/src/afterlight-lifeboat-station.js',
  '/src/citadel-crown-pass.js',
  '/src/stormbreak-works.js',
  '/src/ember-basin.js',
  '/src/ember-escarpment.js',
  '/src/ember-cliff-town.js',
  '/src/ember-settlement.js',
  '/src/alpine-surface.js'
];

const WORLD_CHUNK_PATTERNS = [
  '/src/world',
  '/src/environment-',
  '/src/terrain-',
  '/src/horizon-',
  '/src/nc03-waterfront.js',
  '/src/sandstone.js',
  '/src/ember-shoulder.js',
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
  plugins: [createDistKtx2DedupPlugin({ dedupeSubdirs: ['atlas/tex', 'atlas/props/tex', 'gp01/tex'] })],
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
            normalized.includes('vite/preload-helper')
            || normalized.includes('/src/config.js')
            || normalized.includes('/src/hangar-paint-shop.js')
            || normalized.includes('/src/map-layouts.js')
            || normalized.includes('/src/progression-tree.js')
            || normalized.includes('/src/engine/spatial-hash.js')
            || normalized.includes('/src/engine/object-pool.js')
            || normalized.includes('/src/engine/frame-pacing.js')
            || normalized.includes('/src/engine/webgpu-probe.js')
          ) {
            return 'game-shared';
          }
          if (STAGE_BIOMES_PATTERNS.some((pattern) => normalized.includes(pattern))) {
            return 'stage-biomes';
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

import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import { createDistKtx2DedupPlugin } from './src/engine/dist-asset-dedup.js';

function resolveBuildCommit() {
  if (process.env.NC_BUILD_COMMIT) return process.env.NC_BUILD_COMMIT.trim();
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').trim() || 'local';
  } catch {
    return 'local';
  }
}

function createGlslTemplateMinifyPlugin() {
  const GLSL_HINT_RE = /gl_Position|gl_FragColor|diffuseColor|#include\s*<|uniform\s+(?:float|vec[234]|sampler2D)/;
  const GLSL_EXTRA_RE = /varying\s+(?:float|vec[234])|#ifdef\s+USE_|roughnessFactor\s*=|metalnessFactor\s*=/;
  return {
    name: 'nc-minify-glsl-templates',
    apply: 'build',
    transform(code, id) {
      if (!id.endsWith('.js') || id.includes('/node_modules/') || (!GLSL_HINT_RE.test(code) && !GLSL_EXTRA_RE.test(code))) return null;
      const out = code.replace(/`([^`\\]*(?:\\.[^`\\]*)*)`/g, (full, body) => {
        const isGlsl = GLSL_HINT_RE.test(body) || (!body.includes('${') && GLSL_EXTRA_RE.test(body));
        if (!body.includes('\n') || !isGlsl) return full;
        const lead = /^\s*\n/.test(body) ? '\n' : '';
        const trail = /\n\s*$/.test(body) ? '\n' : '';
        const lines = body.split('\n').map((line) => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('//')) return '';
          if (trimmed.startsWith('#')) return trimmed;
          return trimmed.replace(/(^|[^:])\/\/.*$/, '$1').trim();
        }).filter(Boolean);
        return '`' + lead + lines.join('\n') + trail + '`';
      });
      return out === code ? null : { code: out, map: null };
    }
  };
}

const STAGE_BIOMES_PATTERNS = [
  '/src/stage-biomes-bundle.js',
  '/src/studio-graphics-remaster.js',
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

function createHtmlMinifyPlugin() {
  return {
    name: 'nc-minify-dist-html',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(/>\r?\n[ \t]*</g, '><').replace(/^[ \t]+/gm, '');
    },
  };
}

export default defineConfig({
  define: {
    __NC_BUILD_COMMIT__: JSON.stringify(resolveBuildCommit()),
  },
  plugins: [
    createGlslTemplateMinifyPlugin(),
    createHtmlMinifyPlugin(),
    createDistKtx2DedupPlugin({ dedupeSubdirs: ['atlas/tex', 'atlas/props/tex', 'gp01/tex'] }),
  ],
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

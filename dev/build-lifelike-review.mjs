// Creates a self-contained development review, never a production game build.
// Example: node dev/build-lifelike-review.mjs ../baseline ../evidence/baseline-web
import { build } from 'vite';
import { resolve } from 'node:path';
import { writeFile } from 'node:fs/promises';

const root = resolve(process.argv[2] || '.');
const outDir = resolve(process.argv[3] || '../evidence/candidate-web');
await build({
  configFile: false,
  root,
  base: './',
  // The entry and explicit software-effects switches are review-only and are
  // intentionally retained here. The normal npm build keeps DEV=false.
  define: { 'import.meta.env.DEV': 'true' },
  build: {
    target: 'es2022', outDir, emptyOutDir: true,
    chunkSizeWarningLimit: 1600,
    rollupOptions: { input: resolve(root, 'dev/lifelike-review.html') }
  }
});
await writeFile(resolve(outDir, 'REVIEW-ONLY.txt'),
  'Night Chopper development render review. Includes explicit software shader-review switches.\n' +
  'Not a production deployment and not hardware performance evidence.\n' +
  `Source directory: ${root}\nBuilt: ${new Date().toISOString()}\n`);

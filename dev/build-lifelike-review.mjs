// Creates a self-contained development review, never a production game build.
// Example: node dev/build-lifelike-review.mjs ../baseline ../evidence/baseline-web
import { build } from 'vite';
import { resolve } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { createReviewBuildMetadata } from './review-build-metadata.mjs';

const root = resolve(process.argv[2] || '.');
const outDir = resolve(process.argv[3] || '../evidence/candidate-web');
const provenance = await createReviewBuildMetadata(root);
await build({
  configFile: false,
  root,
  base: './',
  // The entry and explicit software-effects switches are review-only and are
  // intentionally retained here. The normal npm build keeps DEV=false.
  define: { 'import.meta.env.DEV': 'true', __NC_REVIEW_BUILD__:JSON.stringify(provenance) },
  build: {
    target: 'es2022', outDir, emptyOutDir: true,
    chunkSizeWarningLimit: 1600,
    rollupOptions: { input: resolve(root, 'dev/lifelike-review.html') }
  }
});
const afterBuild = await createReviewBuildMetadata(root);
if(afterBuild.gitHead!==provenance.gitHead || afterBuild.productionInputHash!==provenance.productionInputHash) {
  throw new Error('Production inputs changed during the review build. Freeze source and rebuild before capturing evidence.');
}
await writeFile(resolve(outDir, 'REVIEW-SOURCE.json'), JSON.stringify(provenance, null, 2)+'\n');
await writeFile(resolve(outDir, 'REVIEW-ONLY.txt'),
  'Night Chopper development render review. Includes explicit software shader-review switches.\n' +
  'Not a production deployment and not hardware performance evidence.\n' +
  `Source directory: ${root}\nGit HEAD: ${provenance.gitHead}\nProduction inputs: ${provenance.productionInputHash}\n` +
  `Working tree dirty: ${provenance.gitDirty}; production inputs dirty: ${provenance.productionDirty}\nBuilt: ${new Date().toISOString()}\n`);

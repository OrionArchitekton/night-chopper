import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createReviewBuildMetadata } from '../dev/review-build-metadata.mjs';

test('compiled review fingerprint follows production inputs and separates dirty dev tooling',async()=>{
  const root=await mkdtemp(join(tmpdir(),'nc-review-source-'));
  const git=args=>execFileSync('git',args,{cwd:root,stdio:'pipe'});
  try {
    await mkdir(join(root,'src'));await mkdir(join(root,'public'));await mkdir(join(root,'dev'));
    await writeFile(join(root,'src/game.js'),'export const fixture=1;\n');
    await writeFile(join(root,'package.json'),'{}\n');
    await writeFile(join(root,'index.html'),'<canvas></canvas>\n');
    await writeFile(join(root,'dev/review.js'),'// first review\n');
    git(['init','-q']);git(['add','.']);git(['-c','user.name=Review Test','-c','user.email=review@example.invalid','commit','-qm','fixture']);
    const clean=await createReviewBuildMetadata(root);
    assert.match(clean.gitHead,/^[a-f0-9]{40}$/);assert.equal(clean.gitDirty,false);assert.equal(clean.productionDirty,false);
    await writeFile(join(root,'dev/review.js'),'// changed review\n');
    const tooling=await createReviewBuildMetadata(root);
    assert.equal(tooling.gitHead,clean.gitHead);assert.equal(tooling.gitDirty,true);assert.equal(tooling.productionDirty,false);
    assert.equal(tooling.productionInputHash,clean.productionInputHash);
    await writeFile(join(root,'public/new-sky.webp'),'new production art');
    const art=await createReviewBuildMetadata(root);
    assert.equal(art.gitHead,clean.gitHead);assert.equal(art.productionDirty,true);
    assert.notEqual(art.productionInputHash,clean.productionInputHash);
    assert.ok(art.productionInputs.includes('public/new-sky.webp'));
    await writeFile(join(root,'src/game.js'),'export const fixture=2;\n');
    const changed=await createReviewBuildMetadata(root);
    assert.notEqual(changed.productionInputHash,art.productionInputHash);
  } finally {await rm(root,{recursive:true,force:true});}
});

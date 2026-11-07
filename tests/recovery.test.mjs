import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const snapshot = path.join(root, 'recovery/published-v6.0.0');
const manifest = JSON.parse(fs.readFileSync(path.join(snapshot, 'RECOVERY.json'), 'utf8'));
const js = fs.readFileSync(path.join(snapshot, 'assets/index-kUT3LAxy.js'), 'utf8');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function walk(dir) { return fs.readdirSync(dir, {withFileTypes:true}).flatMap(e => e.isDirectory() ? walk(path.join(dir,e.name)) : [path.join(dir,e.name)]); }
test('all five recovered public runtime files match retrieval hashes', () => {
  assert.equal(manifest.files.length,5);
  for (const f of manifest.files) { const b=fs.readFileSync(path.join(snapshot,f.path));assert.equal(b.length,f.bytes);assert.equal(sha(b),f.sha256,f.path); }
});
test('published bundle declares version 6.0.0', () => { assert.equal(manifest.declaredVersion,'6.0.0');assert(js.includes('const id="6.0.0"')); });
test('runtime archive records exactly ten ordered named maps', () => {
  const maps = [...js.matchAll(/index:(\d+),name:"([^"]+)"/g)].map(m=>({index:Number(m[1]),name:m[2]}));
  assert.deepEqual(maps,manifest.levelsObserved);assert.deepEqual(maps.map(m=>m.index),Array.from({length:10},(_,i)=>i));
});
test('archive is not mislabeled original source or gameplay validation', () => {
  assert.equal(manifest.originalSourceRecovered,false);assert.equal(manifest.gameplayRevalidated,false);assert.equal(manifest.sourceMapsDeclared,false);
  assert.equal(manifest.classification,'published-runtime-snapshot-not-original-source');
});
test('all 22 GP01 source/build/assets match their original export hashes', () => {
  const gp=path.join(root,'graphics/gp01');const hashes=JSON.parse(fs.readFileSync(path.join(gp,'IMPORTED_SHA256.json'),'utf8'));assert.equal(Object.keys(hashes).length,22);
  for(const [rel,h] of Object.entries(hashes)) assert.equal(sha(fs.readFileSync(path.join(gp,rel))),h,rel);
});
test('exactly seven self-contained GLB assets are included', () => {
  const assets=path.join(root,'graphics/gp01/assets');assert.equal(fs.readdirSync(assets).filter(p=>p.endsWith('.glb')).length,7);
});
test('font binaries are omitted and omission is disclosed', () => {
  assert.equal(manifest.fontFilesIncluded,false);assert(manifest.omissions.some(x=>x.includes('Font')));
  assert(!walk(root).some(f=>/\.(ttf|otf|woff2?)$/i.test(f)));
});
test('no root game or deployment workflow replaces the campaign', () => {
  assert(!fs.existsSync(path.join(root,'index.html')));assert(!fs.existsSync(path.join(root,'.github/workflows')));
});

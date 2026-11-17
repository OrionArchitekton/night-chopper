import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GP01Assets } from '../src/gp01-assets.js';

async function loadBoss(url) {
  const bytes = await readFile(new URL('../public' + url, import.meta.url));
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

function namedMaterials(model) {
  const result = new Map();
  model.traverse(node => { if (node.material) result.set(node.material.name, node.material); });
  return result;
}

test('all three shipped boss GLBs use distinct armor shaders, mission glass, and reversible damage flashes', async () => {
  const cache = new GP01Assets(loadBoss);
  const armorPrograms = new Set();
  for (const family of ['gunship', 'interceptor', 'storm']) {
    const key = 'boss-' + family;
    const actor = cache.create(key, new Group());
    assert.equal(await actor.userData.ready, true);
    const live = namedMaterials(actor.userData.model);
    const source = namedMaterials(cache.templates.get(key));
    const armor = live.get('Enamel upper panels');
    assert.notEqual(armor.customProgramCacheKey(), source.get(armor.name).customProgramCacheKey());
    armorPrograms.add(armor.customProgramCacheKey());
    const glass = live.get('Laminated cockpit glass');
    const shader = {uniforms: {}, fragmentShader: ''};
    glass.onBeforeCompile(shader);
    assert.equal(shader.uniforms.ncKeyDirection, cache.reflection.ncKeyDirection);
    for (const name of ['Recessed running lamps', 'Enamel upper panels']) {
      const m = live.get(name);
      const rest = m.emissive.clone();
      actor.userData.animate(1, true, 1);
      assert.equal(m.emissive.equals(rest), false);
      actor.userData.animate(2, true, 0);
      assert.equal(m.emissive.equals(rest), true);
    }
    actor.userData.dispose();
  }
  assert.equal(armorPrograms.size, 3);
  cache.dispose();
});

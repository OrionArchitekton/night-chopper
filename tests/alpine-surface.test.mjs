import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { attachAlpineSurface } from '../src/alpine-surface.js';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createEnvironmentArt } from '../src/environment-art.js';

test('mineral image readiness, final ownership and context recovery remain distinct', async () => {
  const image = {}, material = new THREE.MeshStandardMaterial({ vertexColors: true });
  const release = attachAlpineSurface(material, { createImage: () => image });
  assert.equal(material.map, null);
  assert.equal(material.userData.alpineSurface.status, 'loading');
  assert.match(image.src, /copper-basin-rock\.webp$/);
  image.onload();
  assert.equal(await material.userData.textureReady, true);
  const texture = material.map;
  assert.equal(texture.image, image);
  assert.equal(texture.colorSpace, THREE.SRGBColorSpace);
  assert.equal(texture.wrapS, THREE.MirroredRepeatWrapping);
  assert.equal(texture.minFilter, THREE.LinearMipmapLinearFilter);
  assert.equal(texture.generateMipmaps, true);
  assert.equal(material.userData.alpineSurface.estimatedRgbaMipBytes, 3145728);
  let releases = 0;
  texture.addEventListener('dispose', () => releases++);
  texture.dispose(); material.dispose(); // old GPU generation, retained CPU source
  assert.equal(material.map, texture);
  assert.equal(material.map.image, image);
  assert.equal(material.userData.alpineSurface.status, 'ready');
  release(); release();
  assert.equal(material.map, null);
  assert.equal(image.onload, null);
  assert.equal(image.onerror, null);
  assert.equal(releases, 2, 'one GPU-generation release and one final owned release');
  assert.equal(material.userData.alpineSurface.status, 'disposed');
});

test('cancelled, failed and throwing image loads settle without attaching a late texture', async () => {
  for (const outcome of ['cancel', 'failure', 'throw']) {
    const material = new THREE.MeshStandardMaterial(), image = {};
    const release = attachAlpineSurface(material, { createImage: () => {
      if (outcome === 'throw') throw Error('image unavailable');
      return image;
    } });
    const lateLoad = image.onload;
    if (outcome === 'cancel') release();
    if (outcome === 'failure') image.onerror();
    assert.equal(await material.userData.textureReady, false);
    lateLoad?.();
    assert.equal(material.map, null, outcome + ': stale image attached');
    release(); release(); material.dispose();
    assert.equal(material.userData.alpineSurface.status, 'disposed');
  }
});

test('shader hooks isolate terrain and fail to vertex colors if a required Three chunk changes', () => {
  const material = new THREE.MeshStandardMaterial();
  const release = attachAlpineSurface(material);
  const standard = THREE.ShaderLib.standard;
  const shader = { vertexShader: standard.vertexShader, fragmentShader: standard.fragmentShader };
  material.onBeforeCompile(shader);
  assert.equal(material.userData.alpineSurface.shaderReady, true);
  assert.match(shader.vertexShader, /attribute float alpineTerrain/);
  assert.match(shader.vertexShader, /vAlpineTerrain = alpineTerrain/);
  assert.ok(!shader.fragmentShader.includes('#include <map_fragment>'), 'ordinary UV color mapping would affect unrelated faces');
  assert.match(shader.fragmentShader, /if \(alpineMask > 0\.0\)/);
  assert.match(shader.fragmentShader, /return dot\(mineral, vec3\(\.2126,\.7152,\.0722\)\)/, 'photo chroma must not tint alpine colors');
  assert.match(shader.fragmentShader, /alpineMask \* alpineDetail/);
  assert.match(shader.fragmentShader, /roughnessFactor = mix\(roughnessFactor, alpineRoughness, alpineMask\)/);
  for (const hook of ['#include <begin_vertex>', '#include <roughnessmap_fragment>', '#include <normal_fragment_maps>']) {
    const missing = {
      vertexShader: standard.vertexShader.replace(hook, ''),
      fragmentShader: standard.fragmentShader.replace(hook, '')
    };
    material.onBeforeCompile(missing);
    assert.equal(material.userData.alpineSurface.shaderReady, false);
    assert.ok(!missing.fragmentShader.includes('#include <map_fragment>'), 'fallback must not paint orange rock onto architecture');
    assert.ok(!missing.fragmentShader.includes('alpineMineralLuma'), 'partial shader injection must not compile');
  }
  release(); material.dispose();
});

test('only authored alpine triangles carry the mask, with one existing material shared across tiers', async () => {
  for (const [kind, expected] of [['snow', 9072], ['glacier', 7526], ['citadel', 4720], ['harbor', 0]]) {
    const mission = MISSIONS.find(m => m.mapKind === kind), world = createWorld(new THREE.Scene(), mission);
    const before = structuredClone({ base: world.base, roads: world.roads, radarLand: world.radarLand, sites: world.rescueSites });
    const art = createEnvironmentArt(world, mission);
    try {
      const materials = new Set();
      let selected = 0, unrelated = 0;
      for (const mesh of art.children) {
        const terrain = mesh.geometry.attributes.alpineTerrain, snow = mesh.geometry.attributes.alpineSnow;
        if (!terrain) continue;
        materials.add(mesh.material);
        assert.ok(mesh.material.userData.alpineSurface);
        assert.equal(terrain.count, mesh.geometry.attributes.position.count);
        assert.equal(snow.count, terrain.count);
        assert.equal(mesh.geometry.attributes.uv.count, terrain.count);
        for (let i=0;i<terrain.count;i+=3) {
          const mask = terrain.getX(i);
          assert.ok(mask===0||mask===1);
          assert.equal(terrain.getX(i+1),mask); assert.equal(terrain.getX(i+2),mask);
          if (mask) selected++;
          else unrelated++;
          for(let j=0;j<3;j++)assert.ok(snow.getX(i+j)>=0&&snow.getX(i+j)<=1);
        }
      }
      assert.equal(selected,expected,kind+': mask spread beyond the intended terrain');
      assert.equal(materials.size,expected?1:0,kind+': terrain must not split material/tier draws');
      if(expected) {
        assert.ok(unrelated>0,'unrelated architecture in the same batch needs an explicit zero mask');
        const [material] = materials;
        assert.equal(await material.userData.textureReady,false,'Node construction remains offline');
        assert.equal(material.map,null);
      }
      assert.deepEqual({ base: world.base, roads: world.roads, radarLand: world.radarLand, sites: world.rescueSites },before);
    } finally { art.userData.dispose(); world.dispose(); }
  }
});


import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { applyMissionLighting, buildBiomeEnvironment } from '../src/mission-lighting.js';
import { createMissionSkyMaterial } from '../src/mission-sky.js';
import { FlightView } from '../src/view.js';

function lightingRig() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.FogExp2();
  return {
    scene, renderer: {}, sun: new THREE.DirectionalLight(), fill: new THREE.DirectionalLight(),
    hemisphere: new THREE.HemisphereLight(), skyMaterial: createMissionSkyMaterial(),
    moon: { position: new THREE.Vector3(), material: new THREE.MeshBasicMaterial() },
    stars: { material: new THREE.PointsMaterial() }
  };
}

test('the visible sky and reflection probe share every mission radiance parameter', () => {
  for (const mission of MISSIONS) {
    const rig = lightingRig();
    applyMissionLighting(rig, mission.mapKind);
    const result = {};
    assert.equal(buildBiomeEnvironment({ fromScene(scene) {
      assert.equal(scene.children.length, 1, 'the probe has no unseen studio light cards');
      const source = scene.children[0].material.uniforms;
      const visible = rig.skyMaterial.uniforms;
      for (const key of Object.keys(source)) {
        const a = source[key].value, b = visible[key].value;
        assert.deepEqual(a?.toArray?.() ?? a, b?.toArray?.() ?? b, `${mission.name}: ${key}`);
        const values = a?.toArray?.() ?? (typeof a === 'number' ? [a] : []);
        assert.ok(values.every(Number.isFinite), `${mission.name}: finite ${key}`);
      }
      assert.ok(source.cloudCover.value >= 0 && source.cloudCover.value <= 1);
      assert.ok(Math.abs(source.sunDirection.value.length() - 1) < 1e-6);
      return result;
    } }, mission.mapKind), result);
    rig.skyMaterial.dispose(); rig.moon.material.dispose(); rig.stars.material.dispose();
  }
});

test('temporary probe geometry and material are released once even when PMREM allocation fails', () => {
  for (const fail of [false, true]) {
    const calls = { geometry: 0, material: 0 };
    const build = () => buildBiomeEnvironment({ fromScene(scene) {
      const dome = scene.children[0];
      dome.geometry.addEventListener('dispose', () => calls.geometry++);
      dome.material.addEventListener('dispose', () => calls.material++);
      if (fail) throw Error('probe allocation failed');
      return { texture: {} };
    } });
    if (fail) assert.throws(build, /probe allocation failed/);
    else assert.ok(build().texture);
    assert.deepEqual(calls, { geometry: 1, material: 1 });
  }
});

test('the sky asset keeps the analytic fallback until ready and loads only once per view', async () => {
  const view = { compatibility: false, skyMaterial: createMissionSkyMaterial(), renderer: { capabilities: { getMaxAnisotropy: () => 8 } } };
  const texture = new THREE.Texture();
  let loaded, requests = 0;
  const loader = { load(url, onLoad) { assert.match(url, /harbor-coastal-sky\.webp$/); requests++; loaded = onLoad; return texture; } };
  const ready = FlightView.prototype.initSkyAsset.call(view, loader);
  assert.equal(FlightView.prototype.initSkyAsset.call(view, loader), ready);
  assert.equal(requests, 1); assert.equal(view.skyAssetStatus, 'loading');
  assert.equal(view.skyMaterial.uniforms.skyPhoto.value, null);
  assert.equal(view.skyMaterial.uniforms.skyPhotoMix.value, 0);
  loaded(texture);
  assert.equal(await ready, true); assert.equal(view.skyAssetStatus, 'ready');
  assert.equal(view.skyTexture, texture); assert.equal(view.skyMaterial.uniforms.skyPhoto.value, texture);
  assert.equal(texture.colorSpace, THREE.SRGBColorSpace); assert.equal(texture.anisotropy, 4);
  view.skyMaterial.dispose(); texture.dispose();
});

test('a late sky load after teardown releases its texture without touching the discarded view', async () => {
  const view = { compatibility: false, skyMaterial: createMissionSkyMaterial() };
  const texture = new THREE.Texture();
  let loaded, released = 0;
  texture.addEventListener('dispose', () => released++);
  const ready = FlightView.prototype.initSkyAsset.call(view, { load(url, onLoad) { loaded = onLoad; return texture; } });
  view.disposed = true;
  loaded(texture);
  assert.equal(await ready, false); assert.equal(released, 1);
  assert.equal(view.skyTexture, undefined); assert.equal(view.skyMaterial.uniforms.skyPhoto.value, null);
  view.skyMaterial.dispose();
});

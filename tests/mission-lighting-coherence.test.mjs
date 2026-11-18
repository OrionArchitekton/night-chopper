import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { applyMissionLighting, snapshotMissionLighting } from '../src/mission-lighting.js';
import { createMissionSkyMaterial } from '../src/mission-sky.js';
import { makeFlightReflection } from '../src/flight-glazing.js';

function makeRig() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2();
  scene.background = new THREE.Color();
  const sun = new THREE.DirectionalLight();
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 5, far: 240 });
  sun.shadow.bias = -.0006;
  sun.shadow.normalBias = .12;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({ uniforms: {
    uSunDir: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() },
    uSkyColor: { value: new THREE.Color() }, uHorizonColor: { value: new THREE.Color() }
  } }));
  water.name = 'Animated open water';
  const group = new THREE.Group(); group.add(water);
  const view = {
    scene, sun, hemisphere: new THREE.HemisphereLight(), fill: new THREE.DirectionalLight(),
    renderer: { shadowMap: { enabled: true } }, skyMaterial: createMissionSkyMaterial(),
    moon: { position: new THREE.Vector3(), material: new THREE.MeshBasicMaterial() },
    stars: { material: new THREE.PointsMaterial() }, assets: { reflection: makeFlightReflection() },
    world: { group }, baseLighting: { sunColor: new THREE.Color() }
  };
  return { view, water, dispose() {
    water.geometry.dispose(); water.material.dispose(); view.skyMaterial.dispose();
    view.moon.material.dispose(); view.stars.material.dispose();
  } };
}

function allNumbersFinite(value) {
  if (typeof value === 'number') return Number.isFinite(value);
  if (value && typeof value === 'object') return Object.values(value).every(allNumbersFinite);
  return true;
}

test('all missions keep key, analytic probe, glazing and water directions coherent', () => {
  const { view, water, dispose } = makeRig();
  for (const mission of MISSIONS) {
    view.mission = mission;
    applyMissionLighting(view, mission.mapKind);
    const expected = view.sun.position.clone().normalize().toArray();
    assert.deepEqual(water.material.uniforms.uSunDir.value.toArray(), expected);
    assert.deepEqual(view.skyMaterial.uniforms.sunDirection.value.toArray(), expected);
    assert.deepEqual(view.assets.reflection.ncKeyDirection.value.toArray(), expected);
    assert.equal(water.material.uniforms.uHorizonColor.value.getHex(), view.scene.fog.color.getHex());
    assert.equal(view.skyMaterial.uniforms.horizon.value.getHex(), view.scene.fog.color.getHex());
    assert.ok(view.waterKeyStrength > 0 && view.waterKeyStrength < 1, 'water has finite, weather-weighted key radiance');
    assert.equal(view.baseLighting.sunIntensity, view.sun.intensity, 'lightning recovery retains the current mission key');
    assert.equal(view.baseLighting.sunColor.getHex(), view.sun.color.getHex());
    const snapshot = snapshotMissionLighting(view);
    assert.ok(allNumbersFinite(snapshot));
    assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot, 'review snapshot is JSON-safe');
    assert.equal(snapshot.mapKind, mission.mapKind);
  }
  dispose();
});

test('mission rebalance preserves the established shadow offsets and complete receiver volume', () => {
  const { view, dispose } = makeRig();
  const volume = camera => [camera.left, camera.right, camera.top, camera.bottom, camera.near, camera.far];
  const original = volume(view.sun.shadow.camera);
  const originalOffsets = [view.sun.shadow.bias, view.sun.shadow.normalBias];
  for (const mission of MISSIONS) {
    view.mission = mission;
    applyMissionLighting(view, mission.mapKind);
    assert.deepEqual(volume(view.sun.shadow.camera), original);
    assert.deepEqual([view.sun.shadow.bias, view.sun.shadow.normalBias], originalOffsets,
      'do not reintroduce the tighter offsets that failed native shadow-acne review');
  }
  dispose();
});

test('overcast and night probes do not retain a clear-sky HDR disk or opposite warm studio key', () => {
  const { view, dispose } = makeRig();
  const values = {};
  for (const mission of MISSIONS) {
    view.mission = mission;
    applyMissionLighting(view, mission.mapKind);
    values[mission.mapKind] = snapshotMissionLighting(view);
  }
  for (const kind of ['canal', 'islands', 'rain', 'snow']) {
    assert.ok(values[kind].radiance.sun < values.canyon.radiance.sun / 4);
    assert.ok(values[kind].fill.intensity < values[kind].key.intensity * .1);
  }
  assert.ok(values.rain.water.keyStrength < values.harbor.water.keyStrength);
  assert.ok(values.glacier.radiance.ground > values.harbor.radiance.ground, 'snow carries stronger diffuse ground return');
  dispose();
});

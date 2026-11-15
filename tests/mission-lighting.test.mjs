import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { applyMissionLighting } from '../src/mission-lighting.js';

function lightingRig() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.FogExp2();
  return {
    scene, renderer: {}, sun: new THREE.DirectionalLight(), fill: new THREE.DirectionalLight(),
    hemisphere: new THREE.HemisphereLight(), moon: { position: new THREE.Vector3(), material: new THREE.MeshBasicMaterial() },
    stars: { material: new THREE.PointsMaterial() },
    skyMaterial: { uniforms: {
      zenith: {value: new THREE.Color()}, horizon: {value: new THREE.Color()},
      glow: {value: new THREE.Color()}, bearing: {value: new THREE.Vector2()}, strength: {value: 0}
    } }
  };
}

function snapshot(v) {
  const u = v.skyMaterial.uniforms;
  return [
    v.scene.fog.color.getHex(), v.scene.fog.density, v.scene.background.getHex(), v.scene.userData.backgroundPalette,
    v.sun.position.toArray(), v.sun.color.getHex(), v.sun.intensity,
    v.hemisphere.color.getHex(), v.hemisphere.groundColor.getHex(), v.hemisphere.intensity,
    v.fill.position.toArray(), v.fill.color.getHex(), v.fill.intensity,
    v.renderer.toneMappingExposure, v.moon.position.toArray(), v.moon.material.color.getHex(), v.stars.material.opacity,
    u.zenith.value.getHex(), u.horizon.value.getHex(), u.glow.value.getHex(), u.bearing.value.toArray(), u.strength.value
  ];
}

test('switching districts restores the entire light rig and the compatibility horizon', () => {
  const retained = lightingRig();
  const fog = retained.scene.fog;
  const colors = new Set();
  for (const mission of [...MISSIONS, ...MISSIONS.slice().reverse()]) {
    const fresh = lightingRig();
    applyMissionLighting(fresh, mission.mapKind);
    applyMissionLighting(retained, mission.mapKind);
    assert.deepEqual(snapshot(retained), snapshot(fresh), mission.name);
    assert.equal(retained.scene.fog, fog);
    assert.equal(retained.skyMaterial.uniforms.horizon.value.getHex(), fog.color.getHex());
    assert.equal(retained.scene.userData.backgroundPalette.skyBottom, '#' + fog.color.getHexString());
    colors.add(fog.color.getHex());
  }
  assert.equal(colors.size, MISSIONS.length, 'a missing mission profile would fall back to Harbor');
  applyMissionLighting(retained, 'unmapped');
  const harbor = lightingRig();
  applyMissionLighting(harbor, 'harbor');
  assert.deepEqual(snapshot(retained), snapshot(harbor));
});

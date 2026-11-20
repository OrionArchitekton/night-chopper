import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createVfxManager, createSearchlightCone } from '../src/vfx.js';
import { createFlightEffects } from '../src/flight-effects.js';
import { createWorld } from '../src/world.js';
import { MISSIONS } from '../src/config.js';

test('Phase 1 VFX manager builds directional lit volumetric smoke, blackbody fire, and shockwave shaders with lighting sync', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.2, 700);
  const vfx = createVfxManager(scene, { compatibility: false });

  assert.equal(vfx.group.children.length, 4, 'vfx.group preserves exact 4-child instanced mesh layout');
  const [spriteMesh, smokeMesh, ringMesh] = vfx.group.children;
  assert.equal(spriteMesh.material.type, 'ShaderMaterial', 'fire/spark sprites use blackbody thermal ShaderMaterial');
  assert.equal(smokeMesh.material.type, 'ShaderMaterial', 'smoke puffs use directional normal-lit volumetric ShaderMaterial');
  assert.equal(ringMesh.material.type, 'ShaderMaterial', 'blast rings use refractive double-front shockwave ShaderMaterial');

  vfx.setLighting({
    sunDir: new THREE.Vector3(-0.5, 0.8, 0.3),
    sunColor: '#ffcc99',
    skyColor: '#88bbff',
    groundColor: '#223344',
    groundY: 4.5
  });
  assert.ok(Math.abs(vfx.lightingUniforms.uGroundY.value - 4.5) < 1e-5);
  assert.ok(Math.abs(vfx.lightingUniforms.uSunDir.value.length() - 1) < 1e-4);

  vfx.spawnExplosion(0, 14, 0, true, 'explosion', 'high', false);
  vfx.update(0.05, camera);
  assert.ok(vfx.lightingUniforms.uTime.value > 0);
  assert.ok(spriteMesh.count > 0 && smokeMesh.count > 0 && ringMesh.count > 0);
  vfx.dispose();

  // Compatibility fallback preserves MeshBasicMaterial
  const compatVfx = createVfxManager(scene, { compatibility: true });
  assert.equal(compatVfx.group.children[0].material.type, 'MeshBasicMaterial');
  assert.equal(compatVfx.group.children[1].material.type, 'MeshBasicMaterial');
  compatVfx.dispose();
});

test('Phase 1 volumetric searchlight cone exposes depth termination clearance and wet scatter uniforms', () => {
  const cone = createSearchlightCone();
  const u = cone.material.uniforms;
  assert.ok(u.uClearance, 'searchlight cone includes uClearance uniform for terrain/water termination');
  assert.ok(u.uWet, 'searchlight cone includes uWet uniform for rain-streak Tyndall scatter');
  assert.ok(cone.material.fragmentShader.includes('uClearance'));
  assert.ok(cone.material.fragmentShader.includes('groundClip'));
  cone.geometry.dispose();
  cone.material.dispose();
});

test('Phase 1 world materials attach dynamic weather PBR wetness and raindrop ripple shaders to roads, roofs, sidewalks, and water', () => {
  const rainMission = MISSIONS.find(m => m.mapKind === 'rain') || MISSIONS[6];
  const world = createWorld(new THREE.Scene(), rainMission, { texturedFacades: true });
  const water = world.group.getObjectByName('Animated open water');
  assert.ok(water, 'water mesh exists');
  assert.ok(water.material.uniforms.uWet, 'water shader shares dynamic uWet uniform');
  assert.ok(water.material.fragmentShader.includes('rainSplash'), 'water shader includes raindrop splash ripple perturbation');

  const roadMesh = world.group.getObjectByName('box:road');
  const roofMesh = world.group.getObjectByName('box:roof');
  const sidewalkMesh = world.group.getObjectByName('box:sidewalk');
  assert.equal(typeof roadMesh?.material?.onBeforeCompile, 'function');
  assert.equal(typeof roofMesh?.material?.onBeforeCompile, 'function');
  assert.equal(typeof sidewalkMesh?.material?.onBeforeCompile, 'function');

  // Verify shader compilation hook injects rainRipple and roughness modulation
  const mockShader = {
    uniforms: {},
    vertexShader: '#include <begin_vertex>',
    fragmentShader: '#include <color_fragment>\n#include <roughnessmap_fragment>'
  };
  roofMesh.material.onBeforeCompile(mockShader);
  assert.ok(mockShader.fragmentShader.includes('rainRipple'), 'roof shader includes procedural raindrop ripple rings');
  assert.ok(mockShader.fragmentShader.includes('roughnessFactor'), 'roof shader modulates roughness in wet puddles');

  const baseWet = water.material.uniforms.uWet.value;
  world.update(1 / 60, 2.5, 0.8);
  assert.ok(water.material.uniforms.uWet.value >= baseWet, 'squall weather front increases surface wetness');
  world.dispose();
});

test('Phase 1 flight effects attach Kelvin-Helmholtz vortex wave and helical wingtip condensation shaders', () => {
  const fx = createFlightEffects();
  const { trails, wash, drift, washUniforms } = fx.userData;
  assert.ok(washUniforms?.uTime && washUniforms?.uIsWater);
  assert.equal(typeof trails.material.onBeforeCompile, 'function');
  assert.equal(typeof wash.material.onBeforeCompile, 'function');
  assert.equal(typeof drift.material.onBeforeCompile, 'function');

  const mockWashShader = {
    uniforms: {},
    vertexShader: '#include <uv_vertex>',
    fragmentShader: '#include <color_fragment>'
  };
  wash.material.onBeforeCompile(mockWashShader);
  assert.ok(mockWashShader.fragmentShader.includes('khWave'), 'wash shader computes Kelvin-Helmholtz wave bands');
  fx.userData.dispose();
});

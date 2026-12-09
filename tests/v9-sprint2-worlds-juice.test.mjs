import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createWorldRemaster } from '../src/world-remaster.js';
import { createEnvironmentArt } from '../src/environment-art.js';
import { createMapHazard } from '../src/dynamic-models.js';
import { sampleHorizonHeight } from '../src/horizon-landscape.js';
import { createStageSetPieceVisuals } from '../src/world-setpieces.js';
import { createVfx } from '../src/vfx.js';

test('v9-s2: Stages 3, 5, 9, and 10 natural ridges/cliffs use smooth shared vertex normals instead of flat paper folds', () => {
  for (const mapKind of ['islands', 'snow', 'glacier', 'volcano']) {
    const mission = MISSIONS.find(m => m.mapKind === mapKind);
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission, { texturedFacades: false });
    const art = createEnvironmentArt(world, mission);
    try {
      assert.ok(art, `${mapKind} environment art should exist`);
      let smoothVerts = 0;
      for (const mesh of art.children) {
        const pos = mesh.geometry.getAttribute('position');
        const nrm = mesh.geometry.getAttribute('normal');
        if (!pos || !nrm) continue;
        for (let i = 0; i < pos.count; i += 3) {
          const ax = nrm.getX(i), ay = nrm.getY(i), az = nrm.getZ(i);
          const bx = nrm.getX(i + 1), by = nrm.getY(i + 1), bz = nrm.getZ(i + 1);
          const cx = nrm.getX(i + 2), cy = nrm.getY(i + 2), cz = nrm.getZ(i + 2);
          if (Math.hypot(ax - bx, ay - by, az - bz) > 1e-3 || Math.hypot(ax - cx, ay - cy, az - cz) > 1e-3) {
            smoothVerts++;
          }
        }
      }
      assert.ok(smoothVerts > 500, `${mapKind}: expected >500 smoothly shaded triangles, got ${smoothVerts}`);
    } finally {
      art?.userData?.dispose?.();
      world.dispose();
    }
  }
});

test('v9-s2: Stage 10 outer volcano vent breaks rotational traffic-cone symmetry while staying >90m tall', () => {
  const peak = sampleHorizonHeight('volcano', 401, -125, -272);
  assert.ok(peak > 90, `expected stratovolcano peak >90m, got ${peak.toFixed(2)}`);
  const ringSamples = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ringSamples.push(sampleHorizonHeight('volcano', 401, -125 + Math.cos(a) * 34, -272 + Math.sin(a) * 34));
  }
  const spread = Math.max(...ringSamples) - Math.min(...ringSamples);
  assert.ok(spread > 8.0, `expected eroded volcanic ribs/breach azimuth variance >8m, got ${spread.toFixed(2)}m`);
});

test('v9-s2: Harbor and Canal distant skylines feature varied stepped architecture and spires without extra draw calls', () => {
  for (const mapKind of ['harbor', 'canal']) {
    const mission = MISSIONS.find(m => m.mapKind === mapKind);
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission, { texturedFacades: false });
    const remaster = createWorldRemaster(world, mission);
    try {
      const structs = remaster.getObjectByName('remaster-perimeter-structures');
      const trusses = remaster.getObjectByName('remaster-perimeter-trusses');
      const glows = remaster.getObjectByName('remaster-perimeter-glows');
      assert.ok(structs?.isInstancedMesh && structs.count > 60, `${mapKind}: stepped skyline blocks expected`);
      assert.ok(trusses?.isInstancedMesh && trusses.count > 16, `${mapKind}: rooftop antenna/spire trusses expected`);
      assert.ok(glows?.isInstancedMesh && glows.count > 80, `${mapKind}: varied office window clusters expected`);
    } finally {
      remaster.userData.dispose();
      world.dispose();
    }
  }
});

test('v9-s2: storm and fire hazards use soft wispy cloud textures instead of low-poly hexagonal sphere clusters', () => {
  for (const desc of [
    { kind: 'storm', effect: 'lightning', center: { x: 0, z: 0 }, r: 14 },
    { kind: 'storm', effect: 'snow', center: { x: 0, z: 0 }, r: 14 },
    { kind: 'fire', center: { x: 0, z: 0 }, r: 12 },
  ]) {
    const model = createMapHazard(desc);
    try {
      let hasTexturedCloud = false;
      let lowPolyHexCloudSpheres = 0;
      model.traverse(o => {
        if (!o.isMesh) return;
        if (o.material?.map?.isDataTexture && o.material.isMeshBasicMaterial) hasTexturedCloud = true;
        if (o.geometry?.type === 'SphereGeometry' && o.geometry.parameters?.widthSegments <= 8) {
          lowPolyHexCloudSpheres++;
        }
      });
      assert.equal(hasTexturedCloud, true, `${desc.kind}/${desc.effect}: expected wispy DataTexture cloud material`);
      assert.equal(lowPolyHexCloudSpheres, 0, `${desc.kind}/${desc.effect}: low-poly hex spheres must be removed`);
    } finally {
      model.userData.dispose();
    }
  }
});

test('v9-s2: Polar Crown and Frostline mount animated Aurora Borealis ribbons and Stage 10 uses volumetric ash plumes', () => {
  for (const mapKind of ['glacier', 'snow']) {
    const mission = MISSIONS.find(m => m.mapKind === mapKind);
    const world = createWorld(new THREE.Scene(), mission, { texturedFacades: false });
    const sp = createStageSetPieceVisuals(world, mission);
    try {
      assert.ok(sp.elements.auroraRibbons, `${mapKind}: auroraRibbons group expected`);
      assert.equal(sp.elements.auroraRibbons.children.length, 3, `${mapKind}: 3 curved aurora curtains expected`);
      const mat = sp.elements.auroraRibbons.children[0].material;
      sp.update({}, 0.016, 4.5, { reduceMotion: false });
      assert.equal(mat.uniforms.uTime.value, 4.5, `${mapKind}: aurora uTime animates`);
      sp.update({}, 0.016, 9.0, { reduceMotion: true });
      assert.equal(mat.uniforms.uTime.value, 0, `${mapKind}: aurora freezes on reduceMotion`);
    } finally {
      sp.dispose();
      world.dispose();
    }
  }

  const volMission = MISSIONS.find(m => m.mapKind === 'volcano');
  const volWorld = createWorld(new THREE.Scene(), volMission, { texturedFacades: false });
  const volSp = createStageSetPieceVisuals(volWorld, volMission);
  try {
    assert.ok(volSp.elements.ashPlumes?.isGroup, 'volcano ashPlumes should be volumetric plume group');
    const first = volSp.elements.ashPlumes.children[0];
    assert.ok(first?.material?.isShaderMaterial, 'volcano ashPlumes should use animated FBM plume ShaderMaterial');
    volSp.update({ lateMissionSlice: { calderaPhase: 'tempest_dreadnought' } }, 0.016, 3.2, { reduceMotion: false });
    assert.equal(first.material.uniforms.uTier.value, 3);
  } finally {
    volSp.dispose();
    volWorld.dispose();
  }
});

test('v9-s2: VFX supports boss chain-reaction detonations, 3D tilted shockwaves, and victory flare fireworks', () => {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(44, 16 / 9, 0.2, 500);
  const vfx = createVfx(scene, { compatibility: false });
  try {
    vfx.spawnBossChainReaction(10, 18, -12, 9.5, false);
    vfx.update(0.02, cam);
    assert.ok(vfx.group.children[2].count >= 2, 'boss chain reaction should spawn dual 3D shockwave rings');
    assert.ok(vfx.group.children[0].count > 10, 'boss chain reaction should spawn explosion fireballs');
    // Advance through staggered secondary detonations
    vfx.update(0.35, cam);
    assert.ok(vfx.group.children[0].count > 10, 'secondary boss hull bursts should fire over time');

    vfx.clear();
    vfx.spawnFirework(0, 32, -24, 'sunbird');
    vfx.spawnFirework(14, 36, -30, 'bluejay');
    vfx.update(0.05, cam);
    assert.ok(vfx.group.children[0].count >= 40, 'victory flare fireworks should burst luminous streamers');
    assert.ok(vfx.group.children[2].count >= 2, 'victory flare fireworks should emit celebratory rings');
  } finally {
    vfx.dispose();
  }
});

test('v9-s2: view.js stays under 1200 LOC budget and Sprint 2 source files contain zero Unicode long dashes', () => {
  const viewSrc = fs.readFileSync(new URL('../src/view.js', import.meta.url), 'utf8');
  const loc = viewSrc.split('\n').length;
  assert.ok(loc < 1200, `src/view.js LOC (${loc}) must stay < 1200`);
  assert.match(viewSrc, /spawnBossChainReaction/, 'view.js must wire boss chain reaction on bossDown');
  assert.match(viewSrc, /spawnFirework/, 'view.js must launch victory fireworks on complete/victory');

  const files = [
    '../vite.config.js',
    '../src/nc14-frostline.js',
    '../src/nc14-polar.js',
    '../src/nc32-glacier-cut.js',
    '../src/afterlight-lifeboat-station.js',
    '../src/nc18-stormbreak.js',
    '../src/horizon-landscape.js',
    '../src/horizon-perimeter.js',
    '../src/dynamic-models.js',
    '../src/world-setpieces.js',
    '../src/vfx.js',
    '../src/view.js',
  ];
  for (const rel of files) {
    const txt = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.equal(/[\u2013\u2014\u2015]/u.test(txt), false, `${rel} must contain zero Unicode long dashes`);
  }
});

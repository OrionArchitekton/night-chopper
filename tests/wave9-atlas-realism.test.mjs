import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

import { createFacadeSurfaceMaterial } from '../src/facade-surfaces.js';
import { FlightView } from '../src/view.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Wave 9: facade shader routes Cycles interiors-grid radiance into window emission and color', () => {
  const mat = createFacadeSurfaceMaterial('harbor');
  const shader = {
    uniforms: {},
    vertexShader: '#include <begin_vertex>\nvoid main(){}',
    fragmentShader: [
      '#include <map_fragment>',
      '#include <color_fragment>',
      '#include <roughnessmap_fragment>',
      '#include <metalnessmap_fragment>',
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_maps>',
      '#include <emissivemap_fragment>'
    ].join('\n')
  };
  mat.onBeforeCompile(shader);
  assert.equal(mat.userData.facadeSurface.shaderReady, true);
  assert.match(shader.fragmentShader, /facadeInteriorGlow\+=cyclesRoom\*/);
  assert.match(shader.fragmentShader, /facadeRoomColor=mix\(facadeRoomColor,max\(cyclesRoom/);
  mat.userData.releaseOwnedAssets?.();
  mat.dispose();
});

test('Wave 9: player craft upgrade rig exposes aviation navigation strobes and dynamic exhaust plume', () => {
  const viewSrc = fs.readFileSync(path.join(ROOT, 'src/view.js'), 'utf8');
  assert.match(viewSrc, /Aviation navigation lights/);
  assert.match(viewSrc, /navPort/);
  assert.match(viewSrc, /navStbd/);
  assert.match(viewSrc, /navStrobe/);
  assert.match(viewSrc, /navBeacon/);
  assert.match(viewSrc, /exhaustMat/);

  // Verify setUpgrades positions nav lights cleanly for helicopter vs airplane
  const navPort = new THREE.Mesh();
  const navStbd = new THREE.Mesh();
  const navStrobe = new THREE.Mesh();
  const navBeacon = new THREE.Mesh();
  const dummy = () => new THREE.Group();
  const mockView = {
    selectedAircraft: 'airplane',
    activeLivery: 'stock',
    upgradeRig: {
      userData: {
        armorGroup: dummy(),
        gunsGroup: dummy(),
        rotorGroup: dummy(),
        rocketsGroup: dummy(),
        aceGroup: dummy(),
        chinTurret: dummy(),
        navPort,
        navStbd,
        navStrobe,
        navBeacon,
        gunL: dummy(),
        gunR: dummy(),
        tipL: dummy(),
        tipR: dummy(),
        flameL: dummy(),
        flameR: dummy(),
        podL: dummy(),
        podR: dummy(),
        stripeL: dummy(),
        stripeR: dummy()
      }
    }
  };
  FlightView.prototype.setUpgrades.call(mockView, { armor: 0, guns: 0, rotor: 0, rockets: 0 }, 'stock');
  assert.ok(navPort.position.x < -3.0, 'airplane port nav light sits on left wingtip');
  assert.ok(navStbd.position.x > 3.0, 'airplane starboard nav light sits on right wingtip');
  assert.equal(mockView.upgradeRig.userData.chinTurret.visible, false);

  mockView.selectedAircraft = 'helicopter';
  FlightView.prototype.setUpgrades.call(mockView, { armor: 0, guns: 0, rotor: 0, rockets: 0 }, 'stock');
  assert.ok(Math.abs(navPort.position.x + 1.28) < 0.05, 'helicopter port nav light sits on sponson');
  assert.ok(navStrobe.position.z > 4.0, 'helicopter anti-collision strobe sits on tail boom');
  assert.equal(mockView.upgradeRig.userData.chinTurret.visible, true);
});

test('Wave 9: Atlas Blender scripts carry aerospace weathering, Worley cloud bills, and interior-only slice', () => {
  const aircraftPy = fs.readFileSync(path.join(ROOT, 'dev/atlas_blender/bake_aircraft_bosses.py'), 'utf8');
  const skiesPy = fs.readFileSync(path.join(ROOT, 'dev/atlas_blender/bake_skies_hdr.py'), 'utf8');
  const interiorsPy = fs.readFileSync(path.join(ROOT, 'dev/atlas_blender/bake_interiors_foliage.py'), 'utf8');
  const runAtlasPy = fs.readFileSync(path.join(ROOT, 'dev/atlas_blender/run_atlas.py'), 'utf8');

  assert.match(aircraftPy, /def _apply_aerospace_weathering/);
  assert.match(aircraftPy, /aerospace_weathering=True/);
  assert.match(skiesPy, /vor_billow = nt\.nodes\.new\("ShaderNodeTexVoronoi"\)/);
  assert.match(skiesPy, /HdrSunPeakScale/);
  assert.match(interiorsPy, /'--only'/);
  assert.match(runAtlasPy, /"b1_aircraft"/);
  assert.match(runAtlasPy, /"b4_interiors"/);
});

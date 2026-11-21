import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { buildStormbreak } from '../src/nc18-stormbreak.js';
import { buildHighlandsArt } from '../src/nc03-highlands.js';
import { createWorld } from '../src/world.js';
import { FlightView } from '../src/view.js';

function makeRecordingArt() {
  const tris = [];
  return {
    tris,
    tri(color, a, b, c, style = 'solid', tier = 'all', surface) {
      tris.push({ color, a, b, c, style, tier, surface });
    },
    quad(color, a, b, c, d, style = 'solid', tier = 'all') {
      this.tri(color, a, b, c, style, tier);
      this.tri(color, a, c, d, style, tier);
    },
    box() {},
    beam() {},
    cylinder() {},
    disc() {}
  };
}

test('Pass 3 Slice 2: Stormbreak crater and Polar Crown glacier wall emit smooth shared vertex colors and normals', () => {
  const mockWorld = { obstacles: [], group: { getObjectByName() { return null; } } };
  const stormArt = makeRecordingArt();
  buildStormbreak(stormArt, mockWorld, MISSIONS[9]);
  const smoothCraterTris = stormArt.tris.filter(t => t.surface?.normals && t.surface?.colors);
  assert.ok(smoothCraterTris.length >= 66 * 9 * 2, `expected >= 1188 smooth crater tris, got ${smoothCraterTris.length}`);
  for (const t of smoothCraterTris.slice(0, 60)) {
    assert.equal(t.surface.normals.length, 3);
    assert.equal(t.surface.colors.length, 3);
    for (const n of t.surface.normals) {
      const len = Math.hypot(n[0], n[1], n[2]);
      assert.ok(Math.abs(len - 1) < 0.02, `expected unit normal, got ${len}`);
    }
    for (const c of t.surface.colors) {
      assert.ok(c.every(v => Number.isFinite(v) && v >= 0 && v <= 1), `invalid vertex color ${c}`);
    }
  }
  // Adjacent triangles sharing diagonal vertices in the same crater quad must share identical vertex color
  const t0 = smoothCraterTris[0];
  const t1 = smoothCraterTris[1];
  assert.deepEqual(t0.surface.colors[0], t1.surface.colors[0], 'shared quad vertex a must have identical smooth color');
  assert.deepEqual(t0.surface.colors[2], t1.surface.colors[1], 'shared quad diagonal vertex must have identical smooth color');

  const glacierArt = makeRecordingArt();
  buildHighlandsArt(glacierArt, { ...mockWorld, mapKind: 'glacier' }, MISSIONS[8]);
  assert.ok(glacierArt.tris.length > 5000, `expected Polar Crown alpine + glacier tris > 5000, got ${glacierArt.tris.length}`);
});

test('Pass 3 Slice 3: water shader adds multi-ring capillary rotor downwash normals and animated shoreline surf lace', () => {
  const scene = new THREE.Scene();
  const world = createWorld(scene, MISSIONS[0], { texturedFacades: true });
  const water = world.group.getObjectByName('Animated open water');
  assert.ok(water?.material?.fragmentShader, 'expected Animated open water shader');
  const fs = water.material.fragmentShader;
  assert.match(fs, /washCapillary/, 'water shader should compute high-frequency capillary rotor ripples');
  assert.match(fs, /shoreSurfLace/, 'water shader should render dual-phase shoreline surf lace');
  world.dispose();
});

test('Pass 3 Slice 4: fire spawns throttled muzzle flash light and crit applies reduceMotion-safe camera micro-punch', () => {
  const fakeView = {
    settings: { reduceMotion: false },
    qualityLevel: 'high',
    game: { player: { angle: 0.4, x: 0, y: 18, z: 0 } },
    _transientLights: [],
    camRecoil: 0,
    vfx: {
      spawnMuzzle() {},
      spawnRicochet() {}
    },
    burst() {}
  };
  FlightView.prototype.event.call(fakeView, { type: 'fire', x: 2, y: 18, z: -4, overdrive: true });
  assert.equal(fakeView._transientLights.length, 1, 'fire event should emit dynamic muzzle flash light');
  assert.equal(fakeView._transientLights[0].color, '#fff08a');
  assert.ok(fakeView._transientLights[0].life > 0 && fakeView._transientLights[0].life <= 0.1);

  for (let i = 0; i < 24; i++) {
    FlightView.prototype.event.call(fakeView, { type: 'fire', x: i, y: 18, z: -4, rail: true });
  }
  assert.ok(fakeView._transientLights.length <= 16, 'transient light queue must stay capped at 16');

  FlightView.prototype.event.call(fakeView, { type: 'crit', x: 5, y: 18, z: -10 });
  assert.ok(fakeView.camRecoil >= 0.12, `expected crit micro-punch camRecoil >= 0.12, got ${fakeView.camRecoil}`);

  fakeView.camRecoil = 0;
  fakeView.settings.reduceMotion = true;
  FlightView.prototype.event.call(fakeView, { type: 'crit', x: 5, y: 18, z: -10 });
  assert.equal(fakeView.camRecoil, 0, 'reduceMotion must suppress crit camera micro-punch');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

import { bindAtlasSidecarPbr } from '../src/atlas-pbr.js';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createStageSetPieceVisuals } from '../src/world-setpieces.js';
import { getSkyBackdropSpec } from '../src/sky-backdrop.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('v9-s1: bindAtlasSidecarPbr mutes unmapped emissiveFactor=[1,1,1] until emissiveMap finishes loading', () => {
  const mat = new THREE.MeshStandardMaterial({
    color: '#222222',
    emissive: '#ffffff',
    emissiveIntensity: 1.6,
  });
  mat.userData.atlasPbr = {
    albedo: '/atlas/tex/harbor-hero-albedo.webp',
    emissive: '/atlas/tex/harbor-hero-emissive.webp',
  };

  const pendingImgs = [];
  const unbind = bindAtlasSidecarPbr(mat, () => false, {
    createImage(url) {
      const img = { src: url, width: 64, height: 64, onload: null, onerror: null };
      pendingImgs.push(img);
      return img;
    },
  });

  // Before emissiveMap loads, emissive must be muted so the mesh never glows solid white.
  assert.equal(mat.emissiveMap, null);
  assert.equal(mat.emissive.getHex(), 0x000000, 'unmapped sidecar emissive must be muted immediately');
  assert.equal(mat.emissiveIntensity, 0, 'unmapped sidecar emissiveIntensity must be 0 until map arrives');

  // Once emissiveMap finishes loading, original emissive color and strength restore cleanly.
  const emImg = pendingImgs.find(i => i.src.includes('emissive'));
  assert.ok(emImg, 'expected emissive sidecar load');
  emImg.onload();
  assert.ok(mat.emissiveMap, 'emissiveMap should attach after load');
  assert.equal(mat.emissive.getHex(), 0xffffff, 'emissive color should restore once emissiveMap binds');
  assert.equal(mat.emissiveIntensity, 1.6, 'emissiveIntensity should restore once emissiveMap binds');

  unbind?.();
});

test('v9-s1: street traffic spans never drive across Home Base helipad apron on any stage', () => {
  for (const mission of MISSIONS) {
    const world = createWorld(new THREE.Scene(), mission, { texturedFacades: false });
    const base = world.base;
    const cars = world.carEntries;
    assert.ok(Array.isArray(cars), `stage ${mission.index + 1} should expose carEntries for traffic invariant verification`);
    for (const c of cars) {
      const zOverlap = Math.abs(c.z - base.z) < 15.5;
      const xRangeOverlaps = c.max > base.x - 18 && c.min < base.x + 18;
      assert.equal(
        zOverlap && xRangeOverlaps,
        false,
        `stage ${mission.index + 1} (${mission.mapKind}) car span [${c.min.toFixed(1)}, ${c.max.toFixed(1)}] at z=${c.z.toFixed(1)} overlaps Home Base (${base.x}, ${base.z})`
      );
    }
    world.dispose?.();
  }
});

test('v9-s1: Stage 8 wildfire fireline uses animated shader curtain instead of flat MeshBasicMaterial cones', () => {
  const wf = MISSIONS.find(m => m.mapKind === 'wildfire');
  const world = createWorld(new THREE.Scene(), wf, { texturedFacades: false });
  const layer = createStageSetPieceVisuals(world, wf);
  const curtain = layer.elements?.firelineCurtain;
  assert.ok(curtain, 'wildfire firelineCurtain should exist');
  assert.equal(curtain.material.isShaderMaterial, true, 'firelineCurtain should use animated ShaderMaterial, not flat MeshBasicMaterial cones');
  layer.dispose?.();
  world.dispose?.();
});

test('v9-s1: Stage 7 rain sky backdrop uses soft horizonFade >= 0.16 to eliminate black mountain seam', () => {
  const spec = getSkyBackdropSpec('rain', 'high');
  assert.ok(spec.horizonFade >= 0.16, `expected rain horizonFade >= 0.16, got ${spec.horizonFade}`);
});

test('v9-s1: desktop #flight-shortcuts splits tactical keys into individual flex tokens to prevent hull-panel overlap', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const match = html.match(/<div id="flight-shortcuts"[^>]*>([\s\S]*?)<\/div>/);
  assert.ok(match, 'expected #flight-shortcuts in index.html');
  assert.equal(
    match[1].includes('FLARE · <kbd>V</kbd>'),
    false,
    'tactical shortcuts must be individual <span> tokens so flexbox wraps cleanly without colliding with .hull-panel'
  );
});

test('v9-s1: water shader eliminates axis-aligned sin*cos checkerboard caustics and foam grids', () => {
  const worldSrc = fs.readFileSync(path.join(ROOT, 'src/world.js'), 'utf8');
  assert.equal(
    worldSrc.includes('sin(p.x*1.35+t*1.2)*cos(p.y*1.45-t*1.1)'),
    false,
    'foamNoise must use domain-warped rotated waves instead of axis-aligned sin*cos grid'
  );
});

test('v9-s1: Hangar Paint Workshop exposes 6 unlocked liveries + Ace Gold gated by aceUnlocked and persists across saves', async () => {
  const { PAINT_SHOP_LIVERIES, normalizeLivery } = await import('../src/hangar-paint-shop.js');
  const { readProgress } = await import('../src/progress.js');
  const ids = PAINT_SHOP_LIVERIES.map(l => l.id);
  for (const id of ['stock', 'crimson', 'cobalt', 'emerald', 'violet', 'northstar', 'ace']) {
    assert.ok(ids.includes(id), `missing Paint Shop livery ${id}`);
  }
  assert.equal(normalizeLivery('northstar', false), 'northstar', 'North Star livery should be unlocked by default');
  assert.equal(normalizeLivery('crimson', false), 'crimson', 'Firehawk livery should be unlocked by default');
  assert.equal(normalizeLivery('ace', false), 'stock', 'Ace Gold stays gated until aceUnlocked');
  assert.equal(normalizeLivery('ace', true), 'ace', 'Ace Gold unlocks when aceUnlocked is true');

  const p1 = readProgress({ aceUnlocked: false, livery: 'northstar' });
  assert.equal(p1.livery, 'northstar', 'readProgress must persist Paint Shop custom livery without requiring Ace');
  const p2 = readProgress({ aceUnlocked: false, livery: 'ace' });
  assert.equal(p2.livery, 'stock', 'readProgress must still gate Ace livery before unlock');
});

test('v9-s1: bindAtlasSidecarPbr preserves Paint Shop liveryTintHex when sidecar albedo finishes loading', () => {
  const mat = new THREE.MeshStandardMaterial({ color: '#ff5555' });
  mat.userData.liveryTintHex = '#4be096';
  mat.userData.atlasPbr = { albedo: '/gp01/tex/helicopter-niko-albedo.webp' };

  const imgs = [];
  const unbind = bindAtlasSidecarPbr(mat, () => false, {
    createImage(url) {
      const img = { src: url, width: 64, height: 64, onload: null, onerror: null };
      imgs.push(img);
      return img;
    },
  });
  imgs[0].onload();
  assert.equal(mat.color.getHexString(), '4be096', 'albedo load must preserve custom liveryTintHex instead of resetting to #ffffff');
  unbind?.();
});



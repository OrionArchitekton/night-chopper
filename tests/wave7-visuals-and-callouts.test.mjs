import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import * as THREE from 'three';
import { configureWorldTheme } from '../src/world-themes.js';

const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

test('snow and glacier themes author specular glacial ice with cool subsurface emissive tint', () => {
  for (const kind of ['snow', 'glacier']) {
    const mats = {
      ground: new THREE.MeshStandardMaterial(),
      road: new THREE.MeshStandardMaterial(),
    };
    configureWorldTheme(kind, mats);
    assert.ok(mats.ice, `expected ${kind} theme to create materials.ice`);
    assert.ok(mats.ice.roughness <= 0.34, `expected specular glacial ice roughness <= 0.34 for ${kind}, got ${mats.ice.roughness}`);
    assert.ok(mats.ice.emissiveIntensity > 0.08, `expected subtle subsurface emissive glow on ${kind} ice`);
    if (kind === 'glacier') {
      assert.ok(mats.deepIce && mats.deepIce.roughness <= 0.36, 'expected specular glacier deepIce');
    }
    for (const m of Object.values(mats)) m?.dispose?.();
  }
});

test('view.js and flight-hud.css wire Wave 7 floating combat callouts, in-flight rocket lights, and wounded enemy smoke', () => {
  const viewSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/view.js'), 'utf8');
  const hudCss = fs.readFileSync(path.join(REPO_ROOT, 'src/flight-hud.css'), 'utf8');

  assert.match(viewSrc, /spawnCallout\(/, 'expected floating combat callout spawner in view.js');
  assert.match(viewSrc, /updateCallouts\(/, 'expected floating combat callout updater in view.js');
  assert.match(viewSrc, /spawnRocketTrail[\s\S]{0,400}_transientLights/, 'expected dynamic in-flight rocket/SAM transient lights');
  assert.match(viewSrc, /spawnDamageSmoke[\s\S]{0,220}hpRatio|hpRatio[\s\S]{0,220}spawnDamageSmoke/, 'expected wounded enemy damage smoke in view.js');
  assert.match(hudCss, /\.combat-callout/, 'expected .combat-callout CSS rules in flight-hud.css');
});

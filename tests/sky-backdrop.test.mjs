import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { MissionSkyBackdrop, getSkyBackdropSpec, SKY_BACKDROP_KINDS } from '../src/sky-backdrop.js';
import { createMissionSkyMaterial } from '../src/mission-sky.js';
import { buildBiomeEnvironment } from '../src/mission-lighting.js';
import { FlightView } from '../src/view.js';

function fakeLoader() {
  const requests = [];
  return {
    requests,
    load(url, success, progress, failure) {
      const texture = new THREE.Texture({ width: 1774, height: 887 });
      const item = { url, texture, success, failure, disposals: 0 };
      texture.addEventListener('dispose', () => item.disposals++);
      requests.push(item);
      return texture;
    }
  };
}

test('every mission has distinct full and small backdrop assets without changing its light profile', () => {
  assert.deepEqual(SKY_BACKDROP_KINDS, MISSIONS.map(mission => mission.mapKind));
  const full = MISSIONS.map(mission => getSkyBackdropSpec(mission.mapKind));
  assert.equal(new Set(full.map(spec => spec.url)).size, 10);
  for (const spec of full) {
    const low = getSkyBackdropSpec(spec.kind, 'low');
    assert.notEqual(low.url, spec.url);
    assert.equal(low.kind, spec.kind);
    for (const tier of ['medium', 'reduced', 'low']) {
      assert.equal(getSkyBackdropSpec(spec.kind, tier).url, low.url);
    }
    assert.match(spec.url, new RegExp(`/skies/${spec.kind}\\.webp$`));
    assert.match(low.url, new RegExp(`/skies/${spec.kind}-low\\.webp$`));
  }
  assert.deepEqual(getSkyBackdropSpec('unknown'), getSkyBackdropSpec('harbor'));
});

test('late mission loads cannot replace the selected sky or keep a cancelled request alive', async () => {
  const loader = fakeLoader();
  const changes = [];
  const skies = new MissionSkyBackdrop({ loader, onChange: (texture, spec, state) => changes.push({ texture, spec, state }) });
  const harbor = skies.load('harbor');
  const rain = skies.load('rain');
  assert.equal(await harbor, false, 'cancelled readiness settles before its image response');
  assert.equal(skies.snapshot().residentCount, 0);
  assert.equal(skies.snapshot().pendingCount, 1);
  assert.equal(loader.requests[0].disposals, 1);
  loader.requests[1].success(loader.requests[1].texture);
  assert.equal(await rain, true);
  const selected = skies.current.texture;
  const count = changes.length;
  loader.requests[0].success(loader.requests[0].texture);
  assert.equal(skies.current.texture, selected);
  assert.equal(changes.length, count, 'stale response does not repaint');
  assert.equal(loader.requests[0].disposals, 1, 'cancelled texture has one final disposal');
  assert.equal(skies.snapshot().kind, 'rain');
  assert.equal(skies.snapshot().residentCount, 1);
  skies.dispose();
  assert.equal(loader.requests[1].disposals, 1);
});

test('quality replacement retains the visible mission until ready, and failed replacement has a usable fallback', async () => {
  const loader = fakeLoader();
  const skies = new MissionSkyBackdrop({ loader, maxAnisotropy: 16 });
  const initial = skies.load('glacier');
  loader.requests[0].success(loader.requests[0].texture);
  await initial;
  assert.equal(skies.current.texture.colorSpace, THREE.SRGBColorSpace);
  assert.equal(skies.current.texture.anisotropy, 4);
  const original = skies.current.texture;
  const small = skies.load('glacier', 'low');
  assert.equal(skies.current.texture, original, 'no black/fallback flash during tier replacement');
  assert.equal(loader.requests[0].disposals, 0);
  loader.requests[1].success(loader.requests[1].texture);
  assert.equal(await small, true);
  assert.equal(loader.requests[0].disposals, 1);
  assert.equal(skies.snapshot().activeTier, 'low');
  const high = skies.load('glacier', 'high');
  loader.requests[2].failure();
  assert.equal(await high, false);
  assert.equal(skies.snapshot().status, 'fallback');
  assert.equal(skies.current.texture, loader.requests[1].texture);
  assert.equal(skies.snapshot().residentCount, 1);
  const nextMission = skies.load('volcano');
  assert.equal(skies.current, null, 'a glacier image never remains behind a volcano');
  assert.equal(loader.requests[1].disposals, 1);
  skies.dispose();
  assert.equal(await nextMission, false);
  assert.equal(skies.snapshot().residentCount, 0);
});

test('repeated selection reuses readiness; disposal and both failure paths settle safely', async () => {
  const loader = fakeLoader();
  let notifications = 0;
  const skies = new MissionSkyBackdrop({ loader, onChange: () => notifications++ });
  const pending = skies.load('snow');
  assert.equal(skies.load('snow'), pending);
  assert.equal(loader.requests.length, 1);
  skies.dispose();
  const count = notifications;
  assert.equal(await pending, false);
  loader.requests[0].success(loader.requests[0].texture);
  skies.dispose();
  assert.equal(notifications, count);
  assert.equal(loader.requests[0].disposals, 1);
  assert.equal(await skies.load('snow'), false);

  const throwing = new MissionSkyBackdrop({ loader: { load() { throw new Error('offline'); } } });
  assert.equal(await throwing.load('canyon'), false);
  assert.equal(throwing.snapshot().status, 'fallback');
  throwing.dispose();
  const failedLoader = fakeLoader();
  const failed = new MissionSkyBackdrop({ loader: failedLoader });
  const ready = failed.load('canyon');
  failedLoader.requests[0].failure();
  assert.equal(await ready, false);
  assert.equal(failed.snapshot().residentCount, 0);
  assert.equal(failedLoader.requests[0].disposals, 1);
  failed.dispose();
});

test('a loaded visible backdrop cannot trigger an environment rebuild or change the original probe inputs', async () => {
  const loader = fakeLoader();
  const originalProbeTexture = new THREE.Texture();
  const originalProbe = { marker: 'accepted lighting environment' };
  const view = {
    mission: MISSIONS[0], qualityTier: 'high', compatibility: false,
    skyMaterial: createMissionSkyMaterial(), skyTexture: originalProbeTexture,
    envMap: originalProbe, scene: { environment: originalProbe },
    renderer: { capabilities: { getMaxAnisotropy: () => 8 } },
    updateBiomeEnvironment() { assert.fail('background loading must not rebuild PMREM'); }
  };
  const ready = FlightView.prototype.initBackdropAsset.call(view, 'harbor', loader);
  loader.requests[0].success(loader.requests[0].texture);
  assert.equal(await ready, true);
  assert.equal(view.skyMaterial.uniforms.backdropMix.value, 1);
  assert.equal(view.skyMaterial.uniforms.backdropPhoto.value, loader.requests[0].texture);
  assert.equal(view.skyTexture, originalProbeTexture);
  assert.equal(view.envMap, originalProbe);
  assert.equal(view.scene.environment, originalProbe);
  buildBiomeEnvironment({ fromScene(scene) {
    const probe = scene.children[0].material;
    assert.equal(probe.defines.SKY_ENVIRONMENT, 1);
    assert.equal(probe.uniforms.backdropMix.value, 0);
    assert.equal(probe.uniforms.backdropPhoto.value, null);
    assert.equal(probe.uniforms.skyPhoto.value, originalProbeTexture);
    assert.equal(probe.uniforms.skyPhotoMix.value, 1);
    return {};
  } }, 'harbor', view.skyTexture);
  // Context loss releases a GPU generation; CPU texture identity remains valid
  // for Three's re-upload. A later final teardown still clears the uniform.
  const retained = view.skyMaterial.uniforms.backdropPhoto.value;
  retained.dispose();
  assert.equal(FlightView.prototype.initBackdropAsset.call(view, 'harbor', loader), ready);
  assert.equal(view.skyMaterial.uniforms.backdropPhoto.value, retained);
  assert.equal(loader.requests.length, 1);
  view.disposed = true;
  view.backdropAssets.dispose();
  assert.equal(view.skyMaterial.uniforms.backdropPhoto.value, null);
  assert.equal(view.skyMaterial.uniforms.backdropMix.value, 0);
  view.skyMaterial.dispose(); originalProbeTexture.dispose();
});

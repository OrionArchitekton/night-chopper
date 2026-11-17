import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Scene, SRGBColorSpace } from 'three';
import { FlightView } from '../src/view.js';

// Use the actual Three.js pass chain and observe which calls reach the renderer.
function fixture(quality) {
  const scene = new Scene(), draws = [], gl = { lost: false, NO_ERROR: 0, getError: () => 0 };
  gl.isContextLost = () => gl.lost;
  const renderer = {
    capabilities: {}, outputColorSpace: SRGBColorSpace, shadowMap: {},
    getContext: () => gl, getPixelRatio: () => 1, info: { render: { frame: 0, calls: 0 } },
    resetState() {}, getClearColor() {}, setClearColor() {}, getClearAlpha: () => 1, clear() {},
    getRenderTarget() { return this.target; }, setRenderTarget(target) { this.target = target; },
    render(object, camera) {
      draws.push({ object, target: this.target });
      this.info.render.frame++;
      this.info.render.calls = object === scene ? this.sceneCalls : 1;
      if (object === scene) scene.onAfterRender(this, scene, camera);
      if (object !== scene && this.target === null && this.failOutput) throw Error('output failed');
    },
    sceneCalls: 3, dispose() {}
  };
  const view = Object.assign(Object.create(FlightView.prototype), {
    scene, camera: new PerspectiveCamera(), renderer, qualityLevel: quality, sun: { shadow: {} },
    initEnvironment() {}, setQuality(level) { this.bloomPass.enabled = level === 'high'; },
    clearMissionModels() {}, labelLayer: {}
  });
  return { view, gl, renderer, draws };
}

globalThis.innerWidth = 64;
globalThis.innerHeight = 64;
globalThis.window = { removeEventListener() {} };

test('the first restored frame submits the retained scene and finishes the active output path', () => {
  for (const quality of ['high', 'low']) {
    const { view, draws } = fixture(quality);
    assert.equal(view.restoreGraphics(), true);
    assert.equal(draws[0].object, view.scene);
    if (quality === 'high') {
      assert.equal(draws[0].target, view.composer.writeBuffer); // swapped after output
      assert.ok(draws.some(draw => draw.target === view.bloomPass.renderTargetBright));
      assert.equal(draws.at(-1).target, null);
      assert.equal(draws.at(-1).object.material, view.outputPass.material);
    } else {
      assert.equal(draws.length, 1);
      assert.ok(draws[0].target == null);
    }
    view.dispose();
  }
});

test('fullscreen draws cannot mask an empty scene or a failed restored output pass', () => {
  const { view, renderer } = fixture('high');
  const observer = view.scene.onAfterRender;
  renderer.sceneCalls = 0;
  assert.equal(view.restoreGraphics(), false);
  assert.equal(view.scene.onAfterRender, observer);
  renderer.sceneCalls = 3;
  renderer.failOutput = true;
  assert.throws(() => view.restoreGraphics(), /output failed/);
  assert.equal(view.scene.onAfterRender, observer);
  view.dispose();
});

function observeOwnedResources({ composer, bloomPass, outputPass }) {
  const resources = [
    composer.renderTarget1, composer.renderTarget2, composer.copyPass.material,
    bloomPass.renderTargetBright, ...bloomPass.renderTargetsHorizontal, ...bloomPass.renderTargetsVertical,
    bloomPass.materialHighPassFilter, ...bloomPass.separableBlurMaterials, bloomPass.compositeMaterial,
    bloomPass.blendMaterial, outputPass.material
  ];
  const counts = new Map(resources.map(resource => [resource, 0]));
  for (const resource of resources) {
    resource.addEventListener('dispose', () => counts.set(resource, counts.get(resource) + 1));
  }
  return () => assert.deepEqual([...new Set(counts.values())], [1]);
}

test('repeated loss and teardown dispose targets and pass materials once per generation', () => {
  const { view, gl } = fixture('high');
  assert.ok(view.restoreGraphics());
  for (let i = 0; i < 3; i++) {
    const checkDisposed = observeOwnedResources(view);
    gl.lost = true;
    assert.ok(view.prepareGraphicsRecovery());
    assert.ok(view.prepareGraphicsRecovery());
    checkDisposed();
    gl.lost = false;
    assert.ok(view.restoreGraphics());
  }
  const checkDisposed = observeOwnedResources(view);
  view.dispose();
  view.dispose();
  checkDisposed();
});

test('restoration keeps High pending if its previous compositor could not be recreated', () => {
  const { view, gl, renderer } = fixture('high');
  assert.ok(view.restoreGraphics());
  gl.lost = true;
  assert.ok(view.prepareGraphicsRecovery());
  gl.lost = false;
  renderer.getPixelRatio = () => { throw Error('renderer not ready'); };
  assert.throws(() => view.restoreGraphics(), /renderer not ready/);
  assert.equal(view.composer, null);
  renderer.getPixelRatio = () => 1;
  assert.ok(view.restoreGraphics());
  view.dispose();
});

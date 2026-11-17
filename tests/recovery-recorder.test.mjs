import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { installProbe } from '../dev/verify-recovery.mjs';

function rendererProbe(composed) {
  const win = {}, fatal = { hidden: true };
  const context = { window: win, EventTarget, document: { getElementById: () => fatal } };
  vm.runInNewContext('(' + installProbe.toString() + ')()', context);
  const renderer = {
    isWebGLRenderer: true, domElement: new EventTarget(), info: { render: { calls: 0 } },
    getContext: () => ({ getExtension: () => null, getParameter: () => 'test renderer' }),
    getRenderTarget() { return this.target; },
    render(object) {
      if (object.fail) throw Error('output failed');
      this.info.render.calls = object.calls;
    }
  };
  const observe = Object.assign(new Event('observe'), { detail: renderer });
  win.__THREE_DEVTOOLS__.dispatchEvent(observe);
  const scene = { isScene: true, fog: {}, calls: 18 };
  const camera = { isPerspectiveCamera: true };
  const view = { renderer, scene, camera, composer: composed ? {} : null,
    bloomPass: { enabled: composed }, outputPass: { material: {} } };
  const probe = win.__ncRecovery;
  probe.view = view; // normally discovered via CDP at the first retained render.
  return { renderer, scene, camera, view, probe, fatal };
}

test('the recorder ignores PMREM draws and observes the exact High output while recovery is visible', () => {
  const { renderer, scene, camera, view, probe, fatal } = rendererProbe(true);
  renderer.domElement.dispatchEvent(new Event('webglcontextrestored'));
  renderer.target = {};
  renderer.render({ isScene: true, calls: 6 }, camera);
  assert.equal(probe.firstDraws.length, 0);
  assert.equal(probe.frames, 0);
  fatal.hidden = false;
  renderer.render(scene, camera);
  const draw = probe.firstDraws[0];
  assert.equal(draw.generation, 1);
  assert.equal(draw.returned, true);
  assert.equal(draw.calls, 18);
  assert.equal(draw.composed, true);
  assert.equal(draw.overlayVisible, true);
  renderer.render({ material: {}, calls: 1 }, {});
  assert.equal(draw.outputReturned, false, 'intermediate bloom targets cannot satisfy display output');
  renderer.target = null;
  assert.throws(() => renderer.render({ material: view.outputPass.material, fail: true }, {}), /output failed/);
  assert.equal(draw.outputReturned, false);
  renderer.render({ material: view.outputPass.material, calls: 1 }, {});
  assert.equal(draw.outputReturned, true);
  assert.equal(draw.outputOverlayVisible, true);
  assert.equal(draw.outputCalls, 1);
  assert.equal(probe.frames, 1, 'warm-up advances by flight frames rather than post-processing passes');
});

test('Performance recovery records the direct display draw and only one receipt per generation', () => {
  const { renderer, scene, camera, probe, fatal } = rendererProbe(false);
  renderer.target = null;
  for (let generation = 1; generation <= 2; generation++) {
    fatal.hidden = false;
    renderer.domElement.dispatchEvent(new Event('webglcontextrestored'));
    renderer.render(scene, camera);
    const draw = probe.firstDraws.at(-1);
    assert.equal(draw.generation, generation);
    assert.equal(draw.composed, false);
    assert.equal(draw.outputReturned, true);
    assert.equal(draw.outputCalls, 18);
    assert.equal(draw.outputOverlayVisible, true);
    fatal.hidden = true;
    renderer.render(scene, camera);
    assert.equal(probe.firstDraws.length, generation);
  }
});

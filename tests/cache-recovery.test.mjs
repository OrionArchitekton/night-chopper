import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Scene, PerspectiveCamera } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WebGLAttributes } from 'three/src/renderers/webgl/WebGLAttributes.js';
import { WebGLBindingStates } from 'three/src/renderers/webgl/WebGLBindingStates.js';
import { WebGLGeometries } from 'three/src/renderers/webgl/WebGLGeometries.js';
import { GP01Assets } from '../src/gp01-assets.js';
import { FlightView } from '../src/view.js';

async function loadGLB(url) {
  const bytes = await readFile(new URL('../public' + url, import.meta.url));
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

// Three.js owns the actual upload, dispose listeners and VAO caches. Only the
// GL calls are doubled. A lost context invalidates all its handles on restore.
function trackedRenderer() {
  let generation = 1;
  let lost = false;
  const live = new Set();
  const stale = { buffer: 0, vao: 0 };
  function allocate(kind) {
    assert.equal(lost, false, 'upload attempted during context loss');
    const handle = { kind, generation };
    live.add(handle);
    return handle;
  }
  function release(handle) {
    if (handle.generation !== generation) stale[handle.kind]++;
    else assert.ok(live.delete(handle), 'duplicate delete in a context generation');
  }
  const gl = {
    ARRAY_BUFFER: 0x8892, ELEMENT_ARRAY_BUFFER: 0x8893,
    FLOAT: 0x1406, UNSIGNED_SHORT: 0x1403, INT: 0x1404, UNSIGNED_INT: 0x1405,
    MAX_VERTEX_ATTRIBS: 0x8869, NO_ERROR: 0,
    isContextLost: () => lost, getError: () => 0, getParameter: () => 16,
    createBuffer: () => allocate('buffer'), createVertexArray: () => allocate('vao'),
    deleteBuffer: release, deleteVertexArray: release,
    bindVertexArray() {}, bindBuffer() {}, bufferData() {},
    enableVertexAttribArray() {}, vertexAttribPointer() {}, vertexAttribIPointer() {}
  };
  const program = { id: 1, getAttributes: () => ({ position: { location: 0, locationSize: 1 } }) };
  const info = { render: { frame: 0, calls: 0 } };
  function createRegistry() {
    const attributes = WebGLAttributes(gl);
    const bindings = WebGLBindingStates(gl, attributes);
    const geometries = WebGLGeometries(gl, attributes, { memory: { geometries: 0 } }, bindings);
    return mesh => {
      if (!mesh.isMesh) return;
      const geometry = geometries.get(mesh, mesh.geometry);
      geometries.update(geometry);
      bindings.setup(mesh, mesh.material, program, geometry, geometry.index);
      info.render.calls++;
    };
  }
  let register = createRegistry();
  return {
    info, stale, live, getContext: () => gl, resetState() {},
    render(scene) {
      info.render.calls = 0;
      info.render.frame++;
      scene.traverse(register);
    },
    lose() { lost = true; },
    restore() {
      generation++;
      lost = false;
      live.clear(); // The driver discarded these. Old JS listeners could still call delete.
      register = createRegistry();
    }
  };
}

async function exerciseCache(cycles, omitCacheDuringLoss = false) {
  const renderer = trackedRenderer(), assets = new GP01Assets(loadGLB);
  const view = Object.assign(Object.create(FlightView.prototype), {
    scene: new Scene(), camera: new PerspectiveCamera(), renderer, assets,
    sun: { shadow: {} }, qualityLevel: 'high', setQuality() {}
  });
  async function switchAndDraw(aircraft) {
    view.setAircraft(aircraft, 'niko');
    assert.ok(await view.helicopter.userData.ready);
    renderer.render(view.scene, view.camera);
  }
  // Each aircraft can have different topology. The single-program probe uses
  // one VAO per geometry and one buffer per distinct backing attribute.
  function expectedHandles(model) {
    const geometries = new Set(), buffers = new Set();
    model.traverse(({ geometry }) => {
      if (!geometry || geometries.has(geometry)) return;
      geometries.add(geometry);
      for (const attribute of Object.values(geometry.attributes)) buffers.add(attribute.data ?? attribute);
      if (geometry.index) buffers.add(geometry.index);
    });
    assert.ok(geometries.size > 0 && buffers.size > 0);
    return { buffer: buffers.size, vao: geometries.size };
  }
  await switchAndDraw('helicopter');
  const helicopter = expectedHandles(view.helicopter.userData.model);
  assert.equal(renderer.live.size, helicopter.buffer + helicopter.vao);
  await switchAndDraw('airplane');
  const airplane = expectedHandles(view.helicopter.userData.model);
  const releases = new Map(), arrays = new Map(), templates = new Map(assets.templates);
  for (const template of templates.values()) {
    template.traverse(({ geometry }) => {
      if (!geometry || releases.has(geometry)) return;
      releases.set(geometry, 0);
      geometry.addEventListener('dispose', () => releases.set(geometry, releases.get(geometry) + 1));
      for (const attribute of Object.values(geometry.attributes)) arrays.set(attribute, attribute.array);
      if (geometry.index) arrays.set(geometry.index, geometry.index.array);
    });
  }
  assert.equal(releases.size, helicopter.vao + airplane.vao);
  const warmed = renderer.live.size;
  assert.equal(warmed, helicopter.buffer + helicopter.vao + airplane.buffer + airplane.vao);
  for (let cycle = 1; cycle <= cycles; cycle++) {
    if (cycle > 1) {
      await switchAndDraw('helicopter');
      await switchAndDraw('airplane');
      assert.equal(renderer.live.size, warmed);
    }
    renderer.lose();
    if (omitCacheDuringLoss) view.assets = undefined; // Reproduce PR #3's scene-only sweep.
    assert.ok(view.prepareGraphicsRecovery());
    assert.ok(view.prepareGraphicsRecovery(), 'duplicate loss notifications must be idempotent');
    view.assets = assets;
    if (!omitCacheDuringLoss) {
      for (const count of releases.values()) assert.equal(count, cycle, 'each shared geometry released once per loss');
      assert.equal(renderer.live.size, 0, 'release happened before switching GL generation');
    }
    renderer.restore();
    assert.ok(view.restoreGraphics());
    renderer.render(view.scene, view.camera);
    for (const [key, template] of templates) assert.equal(assets.templates.get(key), template);
    for (const [attribute, array] of arrays) {
      assert.equal(attribute.array, array);
      assert.ok(array.byteLength > 0);
    }
    assert.equal(renderer.live.size, airplane.buffer + airplane.vao, 'only the active aircraft was re-uploaded');
    assert.deepEqual(renderer.stale, { buffer: 0, vao: 0 });
  }
  view.helicopter.userData.dispose();
  assets.dispose();
  assets.dispose();
  assert.equal(renderer.live.size, 0, 'final teardown releases the restored aircraft');
  return { stale: renderer.stale, helicopter };
}

test('scene-only control detects every stale buffer and VAO of the switched-out helicopter at teardown', async () => {
  const { stale, helicopter } = await exerciseCache(1, true);
  assert.deepEqual(stale, helicopter);
});

test('GP01 cache survives three aircraft-switch loss/restore cycles with zero stale deletes through teardown', async () => {
  const { stale } = await exerciseCache(3);
  assert.deepEqual(stale, { buffer: 0, vao: 0 });
});

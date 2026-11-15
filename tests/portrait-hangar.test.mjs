import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PerspectiveCamera, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GP01Assets } from '../src/gp01-assets.js';
import { createAirplane } from '../src/airplane.js';
import { createHelicopter } from '../src/world.js';
import { framePortraitHangar } from '../src/portrait-hangar.js';

test('portrait hangar keeps the animated four shipped models and both procedural fallbacks inside the preview', async () => {
  const cache = new GP01Assets(async path => {
    const bytes = await readFile(new URL('../public' + path, import.meta.url));
    return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  });
  const view = { width: 390, height: 844, camera: new PerspectiveCamera(47, 390 / 844, .2, 700), look: new Vector3() };
  const title = { getBoundingClientRect: () => ({ bottom: 140 }) };
  // Exercise the short preview while the flight setup picker is expanded.
  const loadout = { getBoundingClientRect: () => ({ left: 15, width: 360, top: 300 }) };
  const point = new Vector3();
  for (const craft of ['airplane', 'helicopter']) {
    for (const pilot of ['niko', 'kyrie', 'procedural']) {
      const fallback = craft === 'airplane' ? createAirplane() : createHelicopter();
      const root = pilot === 'procedural' ? fallback : cache.create(craft + '-' + pilot, fallback);
      if (root.userData.ready) assert.ok(await root.userData.ready);
      view.selectedAircraft = craft;
      view.helicopter = root;
      root.scale.setScalar(craft === 'airplane' ? 1.62 : 1.8);
      for (let phase = 0; phase < 24; phase++) {
        const t = phase * .773;
        root.position.set(18, 24 + Math.sin(t * 1.2) * .35, 9);
        root.rotation.set(.035 * Math.sin(t), -1.05 + Math.sin(t * .22) * .12, craft === 'airplane' ? -.12 : -.045);
        root.userData.animate?.(t);
        if (root.userData.rotor) root.userData.rotor.rotation.y = t * 54;
        if (root.userData.tailRotor) root.userData.tailRotor.rotation.x = t * 70;
        if (root.userData.propeller) root.userData.propeller.rotation.z = t * 65;
        framePortraitHangar(view, title, loadout);
        view.camera.lookAt(view.look);
        view.camera.updateMatrixWorld();
        root.updateMatrixWorld(true);
        root.traverseVisible(node => {
          if (!node.isMesh) return;
          const vertices = node.geometry.attributes.position;
          for (let i = 0; i < vertices.count; i++) {
            point.fromBufferAttribute(vertices, i).applyMatrix4(node.matrixWorld).project(view.camera);
            const x = (1 + point.x) * view.width / 2, y = (1 - point.y) * view.height / 2;
            assert.ok(x >= 23 && x <= 367 && y >= 148 && y <= 292);
          }
        });
      }
      root.userData.dispose();
    }
  }
  cache.dispose();
});

// Run from a checkout with npm ci: node dev/nc09/fire-census.mjs
// CPU reconstruction at one settled pose; output is JSON. No renderer or GPU timer.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MISSIONS, PILOTS } from '../../src/config.js';
import { GP01Assets } from '../../src/gp01-assets.js';
import { createSurfacePolish } from '../../src/surface-polish.js';
import { createHelicopter, createWorld } from '../../src/world.js';

const gameFile = path => new URL('../../' + path, import.meta.url);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const [worldSource, modelBytes] = await Promise.all([
  readFile(gameFile('src/world.js')),
  readFile(gameFile('public/gp01/helicopter-niko.glb'))
]);
// BASELINE-FILES.json and the NC-10-KIT GP01 runtime manifest identify these inputs.
assert.equal(sha256(worldSource), '8876e86773f00060919f822b3f542e1cd3c8870a38209f9e7961e60184240fc1');
assert.equal(sha256(modelBytes), '106d1437da48a499144b8848db79b8a752f1ebbbda1ada115310c514769df835');
assert.equal(THREE.REVISION, '180');

const width = 1296, height = 649; // Physical Fire High receipt viewport.
const mission = MISSIONS[7], { x, z } = mission.base;
assert.equal(mission.mapKind, 'wildfire');
const scene = new THREE.Scene();
// FlightView constructor and update in src/view.js, lines 49–54 and 151.
// Use the landscape camera target at zero velocity after damping has settled.
const camera = new THREE.PerspectiveCamera(47, width / height, .2, 700);
const lookAt = new THREE.Vector3(x, 5, z - 8);
camera.position.set(x, 18 + 65, z + 61);
camera.lookAt(lookAt);
camera.updateMatrixWorld();
const viewProjection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
const cameraFrustum = new THREE.Frustum().setFromProjectionMatrix(viewProjection);
const sun = new THREE.DirectionalLight();
sun.castShadow = true;
sun.position.set(-65, 100, 45);
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, {left: -110, right: 110, top: 110, bottom: -110, near: 5, far: 240});
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun, sun.target);

const world = createWorld(scene, mission);
const polish = createSurfacePolish(world, mission);
polish.userData.update(0, {quality: 'high', reduceMotion: false});
const roofs = polish.children.filter(o => o.isInstancedMesh && o.visible);
assert.equal(roofs.length, 1, 'Expected visible roof details only in GP01 Wildfire surface polish');
const art = polish.getObjectByName('Environment art / wildfire');
assert.ok(art);
const buildHelicopter = () => createHelicopter(PILOTS.niko.color);
const baselineCraft = buildHelicopter();
const loader = new GLTFLoader();
const cache = new GP01Assets(async () => loader.parseAsync(
  modelBytes.buffer.slice(modelBytes.byteOffset, modelBytes.byteOffset + modelBytes.length), ''
));
const gp01Craft = cache.create('helicopter-niko', buildHelicopter());
assert.equal(await gp01Craft.userData.ready, true);
for (const craft of [baselineCraft, gp01Craft]) craft.position.set(x, 18, z);
scene.add(polish, baselineCraft, gp01Craft);
scene.updateMatrixWorld(true);
sun.shadow.updateMatrices(sun);
const shadowFrustum = sun.shadow.getFrustum();

// Three r180 WebGLRenderer.projectObject/renderObject and WebGLShadowMap.renderObject.
// Count only the projected changed components. Fail if their primitive model changes.
function census(root) {
  const result = {colorCalls: 0, colorTriangles: 0, shadowCalls: 0, shadowTriangles: 0};
  root.traverseVisible(mesh => {
    if (mesh.isGroup || mesh.isLight || mesh.type === 'Object3D') return;
    assert.ok(mesh.isMesh && !mesh.isSkinnedMesh && !mesh.isBatchedMesh, 'Unsupported object: ' + mesh.type);
    const {material, geometry} = mesh;
    assert.ok(material.isMaterial && !material.wireframe && !material.transmission, 'Unsupported material');
    assert.deepEqual(geometry.drawRange, {start: 0, count: Infinity});
    assert.ok(!geometry.morphAttributes.position && !geometry.isInstancedBufferGeometry);
    if (!material.visible || !mesh.layers.test(camera.layers)) return;
    const instances = mesh.isInstancedMesh ? mesh.count : 1;
    if (!instances) return;
    const vertices = (geometry.index ?? geometry.attributes.position).count;
    assert.equal(vertices % 3, 0, 'Expected triangle list');
    const triangles = instances * vertices / 3;
    if (!mesh.frustumCulled || cameraFrustum.intersectsObject(mesh)) {
      const passes = material.transparent && material.side === THREE.DoubleSide && !material.forceSinglePass ? 2 : 1;
      result.colorCalls += passes;
      result.colorTriangles += passes * triangles;
    }
    if (mesh.castShadow && (!mesh.frustumCulled || shadowFrustum.intersectsObject(mesh))) {
      result.shadowCalls++;
      result.shadowTriangles += triangles;
    }
  });
  return result;
}

// Clip in homogeneous space before perspective divide (two planes on each axis).
// Summed projected area counts overlaps and ignores opaque depth tests and multisampling.
function clipPolygon(vertices, axis, sign) {
  if (vertices.length === 0) return vertices;
  const output = [];
  let a = vertices.at(-1), da = a.w + sign * a.getComponent(axis);
  for (const b of vertices) {
    const db = b.w + sign * b.getComponent(axis);
    if ((da < 0) !== (db < 0)) output.push(a.clone().lerp(b, da / (da - db)));
    if (db >= 0) output.push(b);
    a = b;
    da = db;
  }
  return output;
}

function smokeFootprint(mesh) {
  assert.ok(!mesh.geometry.index && !mesh.isInstancedMesh && mesh.material.forceSinglePass);
  const position = mesh.geometry.attributes.position;
  const matrix = new THREE.Matrix4().multiplyMatrices(viewProjection, mesh.matrixWorld);
  let summedAreaPx2 = 0, trianglesInViewport = 0;
  for (let i = 0; i < position.count; i += 3) {
    let polygon = [i, i+1, i+2].map(j =>
      new THREE.Vector4(position.getX(j), position.getY(j), position.getZ(j), 1).applyMatrix4(matrix));
    for (const axis of [0, 1, 2]) {
      polygon = clipPolygon(clipPolygon(polygon, axis, 1), axis, -1);
    }
    let twiceArea = 0;
    for (let j = 0; j < polygon.length; j++) {
      const a = polygon[j], b = polygon[(j + 1) % polygon.length];
      twiceArea += (a.x * b.y - a.y * b.x) / (a.w * b.w);
    }
    const area = Math.abs(twiceArea) * width * height / 8;
    if (area > 1e-6) trianglesInViewport++;
    summedAreaPx2 += area;
  }
  return {trianglesInViewport, summedAreaPx2: Number(summedAreaPx2.toFixed(2))};
}

const components = {
  v6Craft: census(baselineCraft),
  gp01Craft: census(gp01Craft),
  gp01Roofs: census(roofs[0]),
  combinedWildfireArt: census(art)
};
const delta = {};
for (const key of Object.keys(components.v6Craft)) {
  delta[key] = components.gp01Craft[key] - components.v6Craft[key]
    + components.gp01Roofs[key] + components.combinedWildfireArt[key];
}
const artBatches = Object.fromEntries(art.children.map(mesh => [mesh.name, census(mesh)]));
const smoke = art.children.filter(mesh => mesh.name.startsWith('mist/'));
assert.equal(smoke.length, 2);
console.log(JSON.stringify({
  source: {v6: '4f3a23d36ea6e3bd2e3dc27bf8022ac237554eeb', gp01: '5908f3d64ff9845830af61f3ca8f4adf2386d603',
    combined: 'db1318a49c3f25040b58e0c568e0f7b7a6dc4269', threeRevision: THREE.REVISION},
  fixture: {width, height, aircraft: 'Niko helicopter', position: baselineCraft.position.toArray(),
    camera: camera.position.toArray(), lookAt: lookAt.toArray(), sun: sun.position.toArray(),
    shadowMap: 'PCFSoftShadowMap 2048x2048', quality: 'high', reduceMotion: false},
  limits: 'CPU geometry reconstruction at settled home hover. Rest pose and rotor phase, zero camera kick and bob. Physical receipts do not record these transforms or individual passes. Dynamic/common scene contents excluded.',
  components, artBatches, reconstructedDelta: {...delta, totalCalls: delta.colorCalls + delta.shadowCalls,
    totalTriangles: delta.colorTriangles + delta.shadowTriangles},
  smokeProjection: Object.fromEntries(smoke.map(mesh => [mesh.name, smokeFootprint(mesh)])),
  projectionUnits: 'Summed geometric area in square pixels, including overlap, before depth testing. Distinct from physical fragment invocations or timing.'
}, null, 2));

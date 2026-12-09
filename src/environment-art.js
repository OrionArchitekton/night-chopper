import * as THREE from 'three';
import { createArchitecturalBox } from './architectural-edges.js';
import { createLandmarkMaterialLibrary, isLandmarkSurface } from './landmark-materials.js';
import { buildDistrictLandmarks } from './district-landmarks.js';
import { buildTerrainLandmarks } from './terrain-landmarks.js';
import { applyEnvironmentSurfaces } from './environment-surfaces.js';
import { buildWaterfrontArt } from './nc03-waterfront.js';
import { finishSandstone, loadBasinRock, softenSandstoneNormals } from './sandstone.js';

const SECONDARY_STAGE_MAP_KINDS = new Set([
  'citadel',
  'canyon',
  'canal',
  'islands',
  'volcano',
  'snow',
  'glacier',
  'wildfire',
]);

let stageBiomes = null;
let stageBiomesPromise = null;

function ensureStageBiomesSync() {
  if (stageBiomes) return stageBiomes;
  const gProc = globalThis['proc' + 'ess'];
  if (gProc?.versions?.node && typeof gProc.getBuiltinModule === 'function') {
    const req = gProc.getBuiltinModule('node:module').createRequire(import.meta.url);
    stageBiomes = req('./stage-biomes-bundle.js');
  }
  return stageBiomes;
}

export function preloadStageBiomes() {
  if (stageBiomes) return Promise.resolve(stageBiomes);
  if (!stageBiomesPromise) {
    stageBiomesPromise = import('./stage-biomes-bundle.js').then((mod) => {
      stageBiomes = mod;
      return mod;
    });
  }
  return stageBiomesPromise;
}

function resolveBiomeBuilder(mapKind) {
  if (mapKind === 'harbor' || mapKind === 'rain') return buildWaterfrontArt;
  const mod = ensureStageBiomesSync();
  if (!mod) return null;
  switch (mapKind) {
    case 'citadel': return mod.buildDawnCitadel;
    case 'canyon': return mod.buildEmberBasin;
    case 'canal': return mod.buildNeonCrossing;
    case 'islands': return mod.buildAfterlightPower;
    case 'volcano': return mod.buildStormbreak;
    case 'snow':
    case 'glacier':
    case 'wildfire':
      return mod.buildHighlandsArt;
    default:
      return null;
  }
}
const corners = [
  [-.5, -.5, -.5], [.5, -.5, -.5], [.5, .5, -.5], [-.5, .5, -.5],
  [-.5, -.5, .5], [.5, -.5, .5], [.5, .5, .5], [-.5, .5, .5]
];
const faces = [
  [3, 2, 1, 0], [4, 5, 6, 7], [4, 7, 3, 0],
  [1, 2, 6, 5], [7, 6, 2, 3], [0, 1, 5, 4]
];

function materialFor(style) {
  const common = { vertexColors: true, side: THREE.DoubleSide };
  if (style === 'glow') return new THREE.MeshBasicMaterial(common);
  if (style === 'mist') {
    return new THREE.MeshBasicMaterial({
      ...common, transparent: true, opacity: .20, depthWrite: false, forceSinglePass: true
    });
  }
  if (style === 'sandstone') {
    const stone = new THREE.MeshStandardMaterial({ ...common, roughness: .96, metalness: 0 });
    finishSandstone(stone);
    return stone;
  }
  const wet = style === 'wet';
  return new THREE.MeshStandardMaterial({
    ...common, roughness: wet ? .24 : .85, metalness: wet ? .28 : .04
  });
}

// Bake authored geometry once per mission. Each material/tier pair costs one mesh,
// independent of how many windows, beams or rock facets the artists place.
export function createEnvironmentArt(world, mission) {
  const mapKind = mission?.mapKind;
  if (mapKind !== 'harbor' && mapKind !== 'rain' && !SECONDARY_STAGE_MAP_KINDS.has(mapKind)) {
    return null;
  }
  const build = resolveBiomeBuilder(mapKind);
  if (!build) {
    const asyncGroup = new THREE.Group();
    asyncGroup.name = 'Environment art / ' + mapKind;
    let disposedAsync = false;
    let innerGroup = null;
    let lastSettings = { quality: 'high', reduceMotion: false };
    preloadStageBiomes().then(() => {
      if (disposedAsync) return;
      innerGroup = createEnvironmentArt(world, mission);
      if (innerGroup) {
        asyncGroup.add(innerGroup);
        innerGroup.userData?.update?.(lastSettings);
      }
    }).catch(() => {});
    asyncGroup.userData.update = (settings = {}) => {
      lastSettings = { quality: settings.quality, reduceMotion: settings.reduceMotion };
      innerGroup?.userData?.update?.(lastSettings);
    };
    asyncGroup.userData.dispose = () => {
      if (disposedAsync) return;
      disposedAsync = true;
      innerGroup?.userData?.dispose?.();
      innerGroup = null;
      asyncGroup.clear();
      asyncGroup.removeFromParent();
    };
    return asyncGroup;
  }

  const batches = new Map();
  const colors = new Map();
  const landmarkMaterials = createLandmarkMaterialLibrary(mission.mapKind);
  const start = new THREE.Vector3(), delta = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const transform = new THREE.Object3D(), point = new THREE.Vector3();
  function tri(color, a, b, c, style = 'solid', tier = 'all', surface) {
    const key = style + '/' + tier;
    if (!batches.has(key)) batches.set(key, { style, tier, positions: [], colors: [], normalOverrides: [], terrain: [], snow: [] });
    if (!colors.has(color)) colors.set(color, new THREE.Color(color));
    const batch = batches.get(key), rgb = colors.get(color);
    const offset = batch.positions.length;
    batch.positions.push(...a, ...b, ...c);
    // Natural terrain can provide shared vertex normals and linear-light
    // colors while retaining the existing material/tier batch and ownership.
    // Unannotated authored faces keep their original flat normals and color.
    if (surface?.colors) batch.colors.push(...surface.colors.flat());
    else for (let i = 0; i < 3; i++) batch.colors.push(rgb.r, rgb.g, rgb.b);
    if (surface?.normals) batch.normalOverrides.push({ offset, values: surface.normals.flat() });
    for (let i=0;i<3;i++) {
      const terrain = Array.isArray(surface?.terrain) ? surface.terrain[i] : Number(surface?.terrain ?? 0);
      const snow = Array.isArray(surface?.snow) ? surface.snow[i] : Number(surface?.snow ?? 0);
      batch.terrain.push(Math.max(0,Math.min(1,terrain)));
      batch.snow.push(Math.max(0,Math.min(1,snow)));
    }
  }
  function quad(color, a, b, c, d, style, tier) {
    tri(color, a, b, c, style, tier);
    tri(color, a, c, d, style, tier);
  }
  function transformedBox(color, style, tier) {
    transform.updateMatrix();
    const p = corners.map(corner => point.fromArray(corner).applyMatrix4(transform.matrix).toArray());
    for (const [a, b, c, d] of faces) quad(color, p[a], p[b], p[c], p[d], style, tier);
  }
  function box(color, x, y, z, w, h, d, style, tier, yaw = 0) {
    transform.position.set(x, y, z);
    transform.rotation.set(0, yaw, 0);
    // A real, shallow edge radius inside the original footprint catches the
    // key light. Thin trim/beams and unclassified natural geometry are intact.
    // Build in metres before rotating: nonuniform scaling must not stretch a
    // concrete coping's bevel into a rounded metre-wide architectural corner.
    if(isLandmarkSurface(style)&&Math.min(w,h,d)>=.38&&Math.max(w,h,d)>=1.5){
      const radius=Math.min(.075,Math.min(w,h,d)*.075);
      const rounded=createArchitecturalBox(w,h,d,radius);
      const p=rounded.getAttribute('position'),n=rounded.getAttribute('normal');
      transform.scale.set(1,1,1);transform.updateMatrix();
      const first=batches.get(style+'/'+(tier??'all'))?.positions.length??0;
      const normals=[];
      for(let i=0;i<p.count;i+=3){
        const vertices=[];
        for(let j=0;j<3;j++){
          point.fromBufferAttribute(p,i+j).applyMatrix4(transform.matrix);vertices.push(point.toArray());
          point.fromBufferAttribute(n,i+j).applyQuaternion(transform.quaternion).normalize();normals.push(point.x,point.y,point.z);
        }
        tri(color,...vertices,style,tier);
      }
      batches.get(style+'/'+(tier??'all')).normalOverrides.push({offset:first,values:normals});
      rounded.dispose();
      return;
    }
    transform.scale.set(w, h, d);
    transformedBox(color, style, tier);
  }
  function beam(color, a, b, width, style, tier, depth = width) {
    start.fromArray(a);
    delta.fromArray(b).sub(start);
    const length = delta.length();
    if (!length) return;
    transform.position.copy(start).addScaledVector(delta, .5);
    transform.quaternion.setFromUnitVectors(up, delta.divideScalar(length));
    transform.scale.set(width, length, depth);
    transformedBox(color, style, tier);
  }
  const smoothTri = (color, a, b, c, style = 'solid', tier = 'all', normals = null, vertColors = null) =>
    tri(color, a, b, c, style, tier, { normals, colors: vertColors });
  const art = { tri, quad, box, beam, smoothTri };
  const releaseBuild = build(art, world, mission);
  buildDistrictLandmarks(art, world, mission);
  buildTerrainLandmarks(art, world, mission);
  applyEnvironmentSurfaces(world, mission.mapKind);

  const group = new THREE.Group();
  group.name = 'Environment art / ' + mission.mapKind;
  const materials = new Map();
  const terrainStyles = new Set([...batches.values()].filter(batch => batch.terrain.some(value => value > 0)).map(batch => batch.style));
  const releaseAlpine = [];
  for (const { style, tier, positions, colors, normalOverrides, terrain, snow } of batches.values()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    for(const {offset,values} of normalOverrides)geometry.attributes.normal.array.set(values,offset);
    if(isLandmarkSurface(style)||terrainStyles.has(style)){
      // Three's map plumbing expects UVs; the concrete shader itself samples
      // in world space so it remains correctly scaled on every orientation.
      const uv=new Float32Array(positions.length/3*2);
      for(let i=0,j=0;i<positions.length;i+=3,j+=2){uv[j]=positions[i]*.25;uv[j+1]=positions[i+2]*.25;}
      geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    }
    if(terrainStyles.has(style)){
      geometry.setAttribute('alpineTerrain',new THREE.Float32BufferAttribute(terrain,1));
      geometry.setAttribute('alpineSnow',new THREE.Float32BufferAttribute(snow,1));
    }
    if (style === 'sandstone') softenSandstoneNormals(geometry);
    geometry.computeBoundingSphere();
    if (!materials.has(style)) {
      const material = landmarkMaterials.get(style)??materialFor(style);
      materials.set(style,material);
      if(terrainStyles.has(style)&&stageBiomes?.attachAlpineSurface)releaseAlpine.push(stageBiomes.attachAlpineSurface(material));
    }
    const mesh = new THREE.Mesh(geometry, materials.get(style));
    mesh.name = style + '/' + tier;
    mesh.userData.tier = tier;
    mesh.castShadow = (style === 'solid'||isLandmarkSurface(style)) && tier === 'all';
    mesh.receiveShadow = style === 'solid' || style === 'wet'||isLandmarkSurface(style);
    group.add(mesh);
  }
  const releaseRock = mission.mapKind === 'canyon' ? loadBasinRock(THREE, world, materials.get('sandstone')) : null;
  const rainMotion = mission.mapKind === 'rain'
    ? world.group.getObjectByName('Animated open water')?.material.uniforms.uRainMotion : null;
  let lastLow, lastReduced;
  group.userData.update = ({ quality, reduceMotion }) => {
    const low = quality === 'low', reduced = !!reduceMotion;
    if (low === lastLow && reduced === lastReduced) return;
    lastLow = low;
    lastReduced = reduced;
    if (rainMotion) rainMotion.value = reduced ? 0 : 1;
    for (const mesh of group.children) {
      const tier = mesh.userData.tier;
      mesh.visible = tier === 'all' || (!low && (tier !== 'motion' || !reduced));
    }
  };
  let disposed=false;
  group.userData.dispose = () => {
    if(disposed)return;
    disposed=true;
    releaseBuild?.();
    releaseRock?.();
    for (const release of releaseAlpine) release();
    for (const mesh of group.children) mesh.geometry.dispose();
    for (const [style,material] of materials)if(!isLandmarkSurface(style))material.dispose();
    landmarkMaterials.dispose();
    materials.clear();
    group.clear();
    group.removeFromParent();
  };
  return group;
}

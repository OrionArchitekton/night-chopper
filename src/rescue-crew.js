import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finishes, setPartFinish, usePartFinish } from './batched-finish.js';
import { bindAtlasSidecarPbr } from './atlas-pbr.js';

const ATLAS_SURVIVOR_URL = '/atlas/crew-survivor.glb';
let defaultSurvivorEntry = null;
const customSurvivorCaches = new WeakMap();

function getSurvivorEntry(loader) {
  return loader ? (customSurvivorCaches.get(loader) ?? null) : defaultSurvivorEntry;
}

function setSurvivorEntry(loader, entry) {
  if (loader) {
    if (entry) customSurvivorCaches.set(loader, entry);
    else customSurvivorCaches.delete(loader);
  } else {
    defaultSurvivorEntry = entry;
  }
}

function disposeSurvivorTree(root) {
  if (!root) return;
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  root.traverse(o => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) geometries.add(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      materials.add(m);
      for (const val of Object.values(m)) if (val?.isTexture) textures.add(val);
    }
  });
  textures.forEach(t => t.dispose());
  geometries.forEach(g => g.dispose());
  materials.forEach(m => m.dispose());
}

function findObjectByPattern(root, pattern) {
  let found = null;
  root.traverse(node => {
    if (!found && node.name && pattern.test(node.name)) found = node;
  });
  return found;
}

export function attachAtlasSurvivor(person, workingDeck = false, { loader, quality = 'high' } = {}) {
  if (!person || quality === 'low') return Promise.resolve(false);
  if (!loader && typeof Image === 'undefined') return Promise.resolve(false);

  const proceduralMeshes = [];
  person.traverse(node => {
    if (node.isMesh && !node.userData?.isAtlasModel) proceduralMeshes.push(node);
  });
  const proceduralArm = person.userData?.arm ?? null;

  let entry = getSurvivorEntry(loader);
  if (!entry) {
    const newEntry = { refs: 0, template: null, settled: false, promise: null };
    const invokeLoad = () => {
      try {
        if (typeof loader === 'function') return Promise.resolve(loader(ATLAS_SURVIVOR_URL));
        if (typeof loader?.loadAsync === 'function') return Promise.resolve(loader.loadAsync(ATLAS_SURVIVOR_URL));
        if (typeof loader?.load === 'function') {
          return new Promise((resolve, reject) => loader.load(ATLAS_SURVIVOR_URL, resolve, undefined, reject));
        }
        return new GLTFLoader().loadAsync(ATLAS_SURVIVOR_URL);
      } catch (err) {
        return Promise.reject(err);
      }
    };
    newEntry.promise = invokeLoad()
      .then(gltf => {
        newEntry.settled = true;
        if (!gltf?.scene) {
          if (getSurvivorEntry(loader) === newEntry) setSurvivorEntry(loader, null);
          return null;
        }
        if (newEntry.refs <= 0) {
          disposeSurvivorTree(gltf.scene);
          if (getSurvivorEntry(loader) === newEntry) setSurvivorEntry(loader, null);
          return null;
        }
        newEntry.template = gltf.scene;
        return newEntry.template;
      })
      .catch(() => {
        newEntry.settled = true;
        if (getSurvivorEntry(loader) === newEntry) setSurvivorEntry(loader, null);
        return null;
      });
    entry = newEntry;
    setSurvivorEntry(loader, entry);
  }
  entry.refs++;

  let dead = false;
  let released = false;
  let mountedModel = null;
  let clonedMaterials = [];
  let pbrUnbinders = [];
  let savedVisibility = null;
  const prevDispose = person.userData?.dispose;
  person.userData = person.userData || {};
  person.userData.atlasStatus = 'loading';
  person.userData.workingDeck = Boolean(workingDeck);

  const releaseRef = () => {
    if (released) return;
    released = true;
    entry.refs = Math.max(0, entry.refs - 1);
    if (entry.refs === 0 && entry.settled) {
      if (entry.template) {
        disposeSurvivorTree(entry.template);
        entry.template = null;
      }
      if (getSurvivorEntry(loader) === entry) setSurvivorEntry(loader, null);
    }
  };

  person.userData.dispose = () => {
    if (dead) return;
    dead = true;
    if (mountedModel) {
      mountedModel.removeFromParent();
      mountedModel = null;
    }
    for (const unbind of pbrUnbinders) unbind?.();
    pbrUnbinders = [];
    for (const m of clonedMaterials) m.dispose();
    clonedMaterials = [];
    releaseRef();
    prevDispose?.();
  };

  return entry.promise.then(template => {
    if (dead || !template) {
      if (!dead) person.userData.atlasStatus = 'fallback';
      releaseRef();
      return false;
    }
    try {
      const model = template.clone(true);
      model.name = 'atlas-crew-survivor';
      model.userData.isAtlasModel = true;
      const matClones = new Map();
      model.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        o.userData.isAtlasModel = true;
        const cloneMat = m => {
          if (!m) return m;
          if (!matClones.has(m)) matClones.set(m, m.clone());
          return matClones.get(m);
        };
        if (Array.isArray(o.material)) o.material = o.material.map(cloneMat);
        else if (o.material) o.material = cloneMat(o.material);
      });
      clonedMaterials = [...matClones.values()];
      for (const mat of clonedMaterials) {
        if (mat.userData?.atlasPbr) {
          const unbind = bindAtlasSidecarPbr(mat, () => dead);
          if (unbind) pbrUnbinders.push(unbind);
        }
      }

      const bodyNode = model.getObjectByName('survivor-body');
      if (bodyNode) model.userData.body = bodyNode;

      const rawArm = model.getObjectByName('survivor-arm')
        || model.getObjectByName('Signal arm')
        || findObjectByPattern(model, /arm/i);
      let mountedArm;
      if (rawArm) {
        const hasRestRotation = Math.abs(rawArm.quaternion.x) > 1e-4
          || Math.abs(rawArm.quaternion.y) > 1e-4
          || Math.abs(rawArm.quaternion.z) > 1e-4;
        if (hasRestRotation && rawArm.parent) {
          const pivot = new THREE.Group();
          pivot.name = 'Signal arm';
          pivot.position.copy(rawArm.position);
          rawArm.position.set(0, 0, 0);
          rawArm.parent.add(pivot);
          pivot.add(rawArm);
          mountedArm = pivot;
        } else {
          rawArm.name = 'Signal arm';
          mountedArm = rawArm;
        }
      } else {
        mountedArm = new THREE.Group();
        mountedArm.name = 'Signal arm';
        model.add(mountedArm);
      }

      savedVisibility = proceduralMeshes.map(m => [m, m.visible]);
      for (const [m] of savedVisibility) m.visible = false;
      if (proceduralArm && proceduralArm !== mountedArm && proceduralArm.parent === person) {
        proceduralArm.visible = false;
      }

      person.add(model);
      mountedModel = model;
      person.userData.arm = mountedArm;
      person.userData.atlasModel = model;
      person.userData.atlasStatus = 'ready';
      return true;
    } catch {
      if (savedVisibility) {
        for (const [m, vis] of savedVisibility) m.visible = vis;
        savedVisibility = null;
      }
      if (proceduralArm) proceduralArm.visible = true;
      for (const unbind of pbrUnbinders) unbind?.();
      pbrUnbinders = [];
      for (const m of clonedMaterials) m.dispose();
      clonedMaterials = [];
      if (!dead) person.userData.atlasStatus = 'fallback';
      releaseRef();
      return false;
    }
  });
}

const skinTones = ['#a66c50', '#e5b990', '#86533f', '#c28c66'];
const hairColors = ['#352b2b', '#5c4635', '#26232a', '#504036'];

// Cross sections from chin to crown give the face a continuous jawline and
// cheek plane. Curvature is baked into normals before the body is batched.
function faceSurface() {
  const rows = [
    [1.341,.039,.010,.060], [1.365,.072,.027,.110], [1.400,.100,.055,.132],
    [1.445,.115,.079,.135], [1.490,.132,.094,.141], [1.522,.130,.103,.128],
    [1.552,.132,.112,.133], [1.592,.134,.117,.128], [1.630,.124,.110,.107],
    [1.659,.091,.084,.082], [1.674,.024,.028,.024]
  ];
  const positions=[], indices=[], sides=24;
  for (const [height,width,back,front] of rows) {
    for (let i=0;i<sides;i++) {
      const angle=i*Math.PI*2/sides, c=Math.cos(angle);
      positions.push(width*Math.sin(angle),height,-(c>=0?front:back)*Math.sign(c)*Math.pow(Math.abs(c),.60));
    }
  }
  for(let row=1;row<rows.length;row++) for(let i=0;i<sides;i++){
    const a=(row-1)*sides+i,b=(row-1)*sides+(i+1)%sides;
    indices.push(a,a+sides,b,b,a+sides,b+sides);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);geo.computeVertexNormals();return geo;
}

// Shoulder-height gestures remain a single movable draw. The static sections
// bake their colors into the mesh so the uniform, face and helmet share a draw.
function meshBuilder(material, finishByColor) {
  const pieces = [];
  function part(shape, color, x, y, z, sx = 1, sy = 1, sz = 1, tilt = 0) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    geometry.deleteAttribute('uv');
    geometry.scale(sx, sy, sz);
    if (Array.isArray(tilt)) {
      if (tilt[0]) geometry.rotateX(tilt[0]);
      if (tilt[1]) geometry.rotateY(tilt[1]);
      if (tilt[2]) geometry.rotateZ(tilt[2]);
    } else if (tilt) {
      geometry.rotateZ(tilt);
    }
    geometry.translate(x, y, z);
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    setPartFinish(geometry, finishByColor.get(color) ?? finishes.canvas);
    pieces.push(geometry);
    if (geometry !== shape) shape.dispose();
  }
  function oval(color, x,y,z, sx,sy,sz, sides = 8) {
    part(new THREE.SphereGeometry(1,sides,5),color,x,y,z,sx,sy,sz);
  }
  function band(color, x,y,z, lower,upper,height, depth,tilt = 0) {
    part(new THREE.CylinderGeometry(upper,lower,height,8),color,x,y,z,1,1,depth,tilt);
  }
  function panel(color,x,y,z,w,h,d,tilt = 0) {
    part(new THREE.BoxGeometry(w,h,d),color,x,y,z,1,1,1,tilt);
  }
  function finish(name) {
    const geometry = mergeGeometries(pieces);
    for (const part of pieces) part.dispose();
    const mesh = new THREE.Mesh(geometry,material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
  return { part, oval, band, panel, finish };
}

export function createSurvivor(workingDeck = false, { variant = 0, medic = false } = {}) {
  const group = new THREE.Group();
  group.name = medic ? 'Harbor medic' : workingDeck ? 'Moving-deck passenger' : 'Rooftop survivor';
  const id = ((variant % skinTones.length) + skinTones.length) % skinTones.length;
  const skin = skinTones[id], hair = hairColors[id], uniform = medic ? '#277375' : '#34475a';
  const vest = workingDeck ? '#ff8737' : medic ? '#f2e5bc' : '#f2bd4e';
  const tape = workingDeck ? '#fff5a6' : '#e5f0cd', glove = workingDeck ? '#ffe774' : '#4c463c';
  const lip = ['#8d5146','#ac7566','#663e36','#975f51'][id];
  const headgear = workingDeck ? '#f5b855' : medic ? '#dde6dc' : '#3d5669';
  const visorTint = workingDeck ? '#2a4d5c' : '#1b3646';
  const harnessWeb = '#25343f';
  const alloyBuckle = '#b4c5cb';
  const radioCase = '#1e272d';
  const flareBody = '#cf4636';
  const flareEmber = '#fff0a4';
  const flareGlow = '#ff7438';
  const finishByColor = new Map([
    [skin, finishes.skin], [lip, finishes.skin], [headgear, finishes.shell],
    [tape, finishes.tape], ['#212c31', finishes.graphite], [visorTint, finishes.glass],
    [alloyBuckle, finishes.alloy], [radioCase, finishes.graphite],
    [flareBody, finishes.shell], [flareEmber, finishes.tape], [flareGlow, finishes.tape]
  ]);
  const material = new THREE.MeshStandardMaterial({vertexColors:true});
  usePartFinish(material);
  const body = meshBuilder(material, finishByColor), arm = meshBuilder(material, finishByColor);

  for (const side of [-1,1]) {
    const x = side * .14;
    body.band('#25384b',x,.59,0,.095,.133,.50,.89,side * -.045);
    body.band('#30465b',x + side*.013,.284,.015,.082,.102,.30,.94);
    body.band('#243143',x,.31,0,.103,.107,.09,.96);
    body.oval('#212c31',x,.101,-.055,.113,.094,.185);
    body.panel('#41494a',x,.041,-.04,.202,.043,.275);
    // Leg harness loop straps
    body.band(harnessWeb,x,.72,0,.122,.126,.042,.92,side * -.04);
  }
  body.band(uniform,0,1.025,0,.21,.292,.43,.71);
  body.band(vest,0,1.04,-.006,.225,.286,.335,.76);
  body.band(tape,0,.97,-.006,.247,.253,.052,.76);
  body.band('#25333b',0,.829,0,.218,.221,.072,.78);
  // Diagonal high-vis SAR chest & back harness straps + central carabiner D-ring
  for (const side of [-1,1]) {
    body.panel(tape,side*.133,1.11,-.186,.053,.18,.028,side * -.14);
    body.panel(tape,side*.116,1.108,.169,.056,.186,.028,side * .45);
    body.panel(harnessWeb,side*.085,1.055,-.194,.044,.38,.020,[0,0,side * .54]);
    body.panel(tape,side*.085,1.055,-.200,.018,.36,.014,[0,0,side * .54]);
    body.panel(harnessWeb,side*.085,1.055,.176,.044,.38,.020,[0,0,side * -.54]);
    body.panel(tape,side*.085,1.055,.182,.018,.36,.014,[0,0,side * -.54]);
    body.panel(medic?'#2f7779':'#7f552f',side*.115,.908,-.16,.12,.075,.035);
  }
  body.panel(alloyBuckle,0,1.04,-.204,.055,.065,.024);
  body.panel(alloyBuckle,0,.83,-.184,.068,.055,.026);
  // Back-mounted rescue radio pack + shoulder mic + flexible whip antenna (kept below helmet crown)
  body.panel(radioCase,-.075,1.04,.198,.135,.21,.078,[.06,0,0]);
  body.panel(tape,-.075,1.06,.239,.095,.055,.012,[.06,0,0]);
  body.panel(alloyBuckle,-.115,1.155,.202,.024,.032,.024);
  body.part(new THREE.CylinderGeometry(.0055,.011,.36,6),radioCase,-.145,1.31,.224,1,1,1,[.16,0,.18]);
  body.oval(flareGlow,-.175,1.48,.252,.012,.012,.012,6);
  body.panel(radioCase,-.155,1.17,-.178,.046,.068,.026,[0,.25,-.18]);
  body.band('#364854',0,1.28,0,.16,.12,.10,.86);
  body.band(skin,0,1.339,0,.085,.079,.105,.86);
  // Cheekbones, tapered jaw, nose, ears and a shadowed brow give a recognizable
  // three-quarter profile as the passenger turns toward the aircraft.
  body.part(faceSurface(),skin,0,0,0);
  body.oval(skin,0,1.495,-.140,.023,.055,.024,12);
  body.oval(skin,0,1.472,-.159,.030,.022,.024,12);
  for (const side of [-1,1]) {
    body.oval(skin,side*.131,1.477,-.006,.023,.041,.024,10);
    body.oval(lip,side*.151,1.479,-.012,.006,.018,.012);
    body.oval(skin,side*.026,1.469,-.145,.015,.013,.018);
    // Eye whites stay narrow enough to sit inside the orbit at flight distance.
    body.oval('#d0c2ac',side*.054,1.518,-.129,.030,.010,.009,12);
    body.oval(hair,side*.054,1.519,-.137,.009,.009,.006,10);
    body.oval('#252922',side*.054,1.519,-.141,.004,.006,.003);
    body.oval(hair,side*.055,1.539,-.129,.035,.007,.008,12);
  }
  body.oval(lip,0,1.429,-.135,.039,.008,.007,12);
  body.oval(skin,0,1.419,-.135,.035,.008,.008,12);
  body.oval(hair,0,1.546,.050,.133,.122,.087,12);
  body.band(headgear,0,1.595,0,.156,.141,.064,.98);
  body.oval(headgear,0,1.629,.005,.151,.103,.151,16);
  body.oval(headgear,0,1.587,workingDeck?-.015:-.069,.166,.020,workingDeck?.168:.159,16);
  // Sculpted wraparound SAR helmet visor + temple hinge pods
  body.part(new THREE.CylinderGeometry(.152,.157,.058,14,1,false,Math.PI-.95,1.90),visorTint,0,1.548,-.008,1,1,1.02,[.10,0,0]);
  for (const side of [-1,1]) {
    body.oval(alloyBuckle,side*.148,1.576,-.022,.018,.024,.024,8);
  }
  body.panel(workingDeck?'#61645a':'#cdd9cf',0,1.626,-.145,.065,.037,.020);
  if (medic) {
    body.panel('#307d79',.144,1.125,-.199,.063,.021,.014);
    body.panel('#307d79',.144,1.125,-.200,.021,.065,.014);
  }
  body.band(uniform,-.273,1.091,.003,.072,.095,.254,.97,-.18);
  body.band(uniform,-.315,.909,-.070,.059,.075,.193,1.04,.09);
  body.oval(glove,-.302,.821,-.089,.063,.089,.068);

  const pivot = new THREE.Group();
  pivot.name='Signal arm'; pivot.position.set(.244,1.22,0);
  arm.band(uniform,.066,.103,0,.083,.066,.233,.99,-.53);
  arm.band(vest,.101,.155,0,.071,.068,.052,1,-.53);
  arm.band(uniform,.158,.314,-.01,.066,.050,.255,1,-.30);
  arm.band(tape,.183,.397,-.01,.053,.051,.040,1,-.30);
  arm.oval(glove,.204,.506,-.012,.068,.102,.047);
  arm.oval(glove,.148,.497,-.012,.030,.048,.034);
  // Gripped bright signal flare stick in the raised glove
  arm.part(new THREE.CylinderGeometry(.021,.019,.24,8),flareBody,.214,.552,-.014,1,1,1,[0,0,-.22]);
  arm.part(new THREE.CylinderGeometry(.024,.024,.032,8),radioCase,.196,.476,-.014,1,1,1,[0,0,-.22]);
  arm.oval(flareGlow,.242,.668,-.014,.036,.052,.036,8);
  arm.oval(flareEmber,.246,.676,-.014,.022,.032,.022,8);
  const staticMesh=body.finish('Uniform, face and headgear'), armMesh=arm.finish('Raised signal sleeve and glove');
  pivot.add(armMesh);group.add(staticMesh,pivot);
  if (workingDeck) group.scale.setScalar(1.3);
  group.userData.arm=pivot;
  group.userData.dispose=()=>{
    staticMesh.geometry.dispose();armMesh.geometry.dispose();material.dispose();group.removeFromParent();
  };
  return group;
}

export function poseSurvivor(person, player, rescue, locked, reduced, time, index) {
  if (!person.visible) return;
  const arm=person.userData.arm;
  if (!arm) return;
  let downwash = 0;
  if (player) {
    const dx = player.x - rescue.x, dz = player.z - rescue.z;
    const distSq = dx * dx + dz * dz;
    if (distSq > 4) person.rotation.y = Math.atan2(-dx, -dz);
    if (!reduced && Number.isFinite(player.y) && rescue.progress <= 0 && !locked) {
      const dy = Math.abs(player.y - (rescue.y ?? 0));
      if (distSq < 256 && dy < 16) downwash = 1 - Math.sqrt(distSq) / 16;
    }
  }
  person.rotation.x = downwash > 0 ? -.16 * downwash : 0;
  if (locked) arm.rotation.z = -2.42;
  else if (rescue.progress > 0) arm.rotation.z = .48;
  else arm.rotation.z = reduced ? -.11 : -.11 + (.31 + downwash * .14) * Math.sin(time * (3.4 + downwash * 2.2) + index);
}

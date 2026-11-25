import * as THREE from 'three';
import { finishAirframeHardware, finishAirframePaint } from './airframe-finishes.js';

export const UPGRADE_POD_KEYS = Object.freeze([
  'hoistBoom',
  'sensorRadome',
  'ventralArmor',
  'rocketPylons',
]);

function makePodMaterial(name, opts, compatibility = false) {
  if (compatibility) {
    return new THREE.MeshBasicMaterial({ color: opts.color });
  }
  if (opts.kind === 'paint') {
    const mat = new THREE.MeshPhysicalMaterial({
      name,
      color: opts.color,
      roughness: 0.46,
      metalness: 0.04,
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
    });
    finishAirframePaint(mat);
    return mat;
  }
  const mat = new THREE.MeshStandardMaterial({
    name,
    color: opts.color,
    roughness: opts.roughness ?? 0.30,
    metalness: opts.metalness ?? 0.86,
    emissive: opts.emissive ?? '#000000',
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
  if (opts.kind === 'metal' || opts.kind === 'cockpitHardware') {
    finishAirframeHardware(mat);
  }
  return mat;
}

/**
 * GAME-24: Modular 3D rank upgrade pods for player airframes (helicopter & fixed-wing).
 * Preserves 100% indexed BufferGeometry and zero simulation coupling.
 */
export function createAirframeUpgradeRig({
  airframe = 'helicopter',
  compatibility = false,
  rank = 0,
} = {}) {
  const root = new THREE.Group();
  root.name = `airframe-upgrade-rig:${airframe}`;

  const isPlane = airframe === 'airplane';
  const geometries = new Set();
  const materials = new Set();

  const regGeo = g => { geometries.add(g); return g; };
  const regMat = m => { materials.add(m); return m; };

  const boxGeo = regGeo(new THREE.BoxGeometry(1, 1, 1));
  const cylGeo = regGeo(new THREE.CylinderGeometry(1, 1, 1, 12));
  const domeGeo = regGeo(new THREE.SphereGeometry(1, 14, 10));

  const alloyMat = regMat(makePodMaterial('Upgrade_HubAlloy', { color: '#b7c6cc', kind: 'metal' }, compatibility));
  const darkHwMat = regMat(makePodMaterial('Upgrade_Bezel', { color: '#24323c', kind: 'cockpitHardware' }, compatibility));
  const armorPaintMat = regMat(makePodMaterial('Upgrade_ArmorPaint', { color: '#d87a38', kind: 'paint' }, compatibility));
  const opticLensMat = regMat(makePodMaterial('Upgrade_OpticLens', {
    color: '#6ce8ff',
    roughness: 0.14,
    metalness: 0.25,
    emissive: '#3cc7eb',
    emissiveIntensity: 0.95,
  }, compatibility));

  const addMesh = (parent, geo, mat, pos, scale, rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.scale.set(scale[0], scale[1], scale[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = !compatibility;
    m.receiveShadow = !compatibility;
    parent.add(m);
    return m;
  };

  // 1. Rank 1: Heavy rescue hoist boom (starboard cabin shoulder / wing root)
  const hoistBoom = new THREE.Group();
  hoistBoom.name = 'upgrade-hoist-boom';
  const boomX = isPlane ? 0.92 : 1.05;
  const boomY = isPlane ? 0.18 : 0.68;
  addMesh(hoistBoom, boxGeo, darkHwMat, [boomX * 0.72, boomY, -0.35], [0.58, 0.16, 0.24]);
  addMesh(hoistBoom, cylGeo, alloyMat, [boomX, boomY + 0.04, -0.35], [0.13, 0.36, 0.13], [0, 0, Math.PI / 2]);
  addMesh(hoistBoom, cylGeo, armorPaintMat, [boomX + 0.18, boomY - 0.10, -0.35], [0.06, 0.28, 0.06]);
  root.add(hoistBoom);

  // 2. Rank 2: FLIR / millimeter-wave nose sensor radome gimbal
  const sensorRadome = new THREE.Group();
  sensorRadome.name = 'upgrade-sensor-radome';
  const radomeGimbal = new THREE.Group();
  radomeGimbal.name = 'upgrade-radome-gimbal';
  radomeGimbal.position.set(0, isPlane ? -0.44 : -0.58, isPlane ? -2.35 : -2.15);
  addMesh(sensorRadome, cylGeo, darkHwMat, [0, radomeGimbal.position.y + 0.18, radomeGimbal.position.z], [0.18, 0.22, 0.18]);
  addMesh(radomeGimbal, domeGeo, darkHwMat, [0, 0, 0], [0.24, 0.22, 0.26]);
  addMesh(radomeGimbal, domeGeo, opticLensMat, [0, -0.03, -0.18], [0.11, 0.11, 0.08]);
  sensorRadome.add(radomeGimbal);
  root.add(sensorRadome);

  // 3. Rank 3: Ballistic composite ventral belly armor plates
  const ventralArmor = new THREE.Group();
  ventralArmor.name = 'upgrade-ventral-armor';
  addMesh(ventralArmor, boxGeo, armorPaintMat, [0, -0.62, -0.25], [1.22, 0.09, 2.35]);
  for (const side of [-1, 1]) {
    addMesh(ventralArmor, boxGeo, darkHwMat, [side * 0.68, -0.54, -0.22], [0.18, 0.16, 2.15], [0, 0, side * 0.28]);
  }
  root.add(ventralArmor);

  // 4. Rank 4: Outboard stub-wing rocket / countermeasure pylons
  const rocketPylons = new THREE.Group();
  rocketPylons.name = 'upgrade-rocket-pylons';
  const pylonSpan = isPlane ? 2.15 : 1.52;
  const pylonY = isPlane ? -0.14 : -0.18;
  for (const side of [-1, 1]) {
    addMesh(rocketPylons, boxGeo, darkHwMat, [side * (pylonSpan * 0.68), pylonY + 0.12, 0.08], [pylonSpan * 0.58, 0.09, 0.42]);
    addMesh(rocketPylons, cylGeo, alloyMat, [side * pylonSpan, pylonY - 0.06, 0.05], [0.19, 1.18, 0.19], [Math.PI / 2, 0, 0]);
    addMesh(rocketPylons, cylGeo, armorPaintMat, [side * pylonSpan, pylonY - 0.06, -0.56], [0.17, 0.14, 0.17], [Math.PI / 2, 0, 0]);
  }
  root.add(rocketPylons);

  const pods = {
    hoistBoom,
    sensorRadome,
    ventralArmor,
    rocketPylons,
  };

  function setUpgrades(spec = {}) {
    const r = Number.isFinite(spec.rank) ? spec.rank : 0;
    hoistBoom.visible = typeof spec.hoistBoom === 'boolean' ? spec.hoistBoom : r >= 1;
    sensorRadome.visible = typeof spec.sensorRadome === 'boolean' ? spec.sensorRadome : r >= 2;
    ventralArmor.visible = typeof spec.ventralArmor === 'boolean' ? spec.ventralArmor : r >= 3;
    rocketPylons.visible = typeof spec.rocketPylons === 'boolean' ? spec.rocketPylons : r >= 4;
    root.userData.rank = r;
    return pods;
  }

  setUpgrades({ rank });

  let disposed = false;
  root.userData = {
    pods,
    radomeGimbal,
    rank,
    disposed: false,
    setUpgrades,
    update(time = 0, reduced = false) {
      if (disposed) return;
      radomeGimbal.rotation.y = reduced ? 0 : Math.sin(time * 1.9) * 0.48;
      radomeGimbal.rotation.x = reduced ? 0 : -0.10 + Math.cos(time * 1.3) * 0.06;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.userData.disposed = true;
      geometries.forEach(g => g.dispose());
      materials.forEach(m => m.dispose());
      geometries.clear();
      materials.clear();
      root.removeFromParent();
      root.clear();
    },
  };

  return root;
}

export function attachAirframeUpgradeRig(actor, options = {}) {
  if (!actor) return null;
  const assetKey = String(actor.userData?.asset || '');
  const airframe = assetKey.startsWith('airplane') ? 'airplane' : 'helicopter';
  const rig = createAirframeUpgradeRig({ ...options, airframe });
  const target = actor.userData?.visual || actor;
  target.add(rig);
  actor.userData = actor.userData || {};
  actor.userData.upgradeRig = rig;

  const prevDispose = actor.userData.dispose;
  actor.userData.dispose = () => {
    rig.userData.dispose();
    prevDispose?.();
  };
  return rig;
}

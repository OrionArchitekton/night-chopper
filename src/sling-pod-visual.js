import * as THREE from 'three';
import { bindAtlasSidecarPbr } from './atlas-pbr.js';
import { getSharedMeshoptGltfLoader } from './dynamic-models.js';

export const SLING_POD_PROP_KEY = 'prop-sling-pod';
const SLING_POD_URL = `/atlas/props/${SLING_POD_PROP_KEY}.glb`;

function requestSlingGlb(url, loader) {
  if (typeof loader === 'function') return Promise.resolve(loader(url));
  if (typeof loader?.loadAsync === 'function') return Promise.resolve(loader.loadAsync(url));
  if (typeof loader?.load === 'function') {
    return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
  }
  return getSharedMeshoptGltfLoader().loadAsync(url);
}

/**
 * GAME-02 / Section 8.6 Rescue Fantasy: 3D Slung Cargo Pod & Skyhook Recovery Rig.
 * Provides synchronous indexed PBR fallback geometry plus async /atlas/props/prop-sling-pod.glb upgrade.
 */
export function createSlingCargoPod({
  kind = 'medevac',
  compatibility = false,
  quality = 'high',
  loader = null,
} = {}) {
  const root = new THREE.Group();
  root.name = `sling-cargo-pod:${kind}`;

  const geometries = new Set();
  const materials = new Set();
  const regGeo = g => { geometries.add(g); return g; };
  const regMat = m => { materials.add(m); return m; };

  const mkStd = (color, roughness, metalness, emissive = null, emissiveIntensity = 0) =>
    regMat(compatibility
      ? new THREE.MeshBasicMaterial({ color: emissive || color })
      : new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness,
          ...(emissive ? { emissive, emissiveIntensity } : {}),
        }));

  const orangeShell = mkStd('#d96e34', 0.44, 0.14);
  const slateFrame = mkStd('#25343f', 0.58, 0.34);
  const steelCable = mkStd('#a9bac2', 0.28, 0.86);
  const skyhookGlow = mkStd('#6cf0ff', 0.20, 0.10, '#4be6ff', 1.25);
  const strobeAmber = mkStd('#ffbe5c', 0.22, 0.10, '#ffa938', 1.35);

  const cylGeo = regGeo(new THREE.CylinderGeometry(1, 1, 1, 12));
  const boxGeo = regGeo(new THREE.BoxGeometry(1, 1, 1));
  const torusGeo = regGeo(new THREE.TorusGeometry(0.46, 0.065, 8, 18));
  const sphereGeo = regGeo(new THREE.SphereGeometry(1, 12, 8));

  // Primary vertical hoist / Skyhook line anchored at helicopter belly hook (y = 0 downward)
  const cable = new THREE.Mesh(cylGeo, steelCable);
  cable.name = 'sling-hoist-cable';
  cable.scale.set(0.032, 6.0, 0.032);
  cable.position.set(0, -3.0, 0);
  root.add(cable);

  // Skyhook drogue capture collar along upper tether
  const drogue = new THREE.Group();
  drogue.name = 'skyhook-capture-collar';
  drogue.position.set(0, -1.35, 0);
  const drogueRing = new THREE.Mesh(torusGeo, skyhookGlow);
  drogueRing.rotation.x = Math.PI / 2;
  drogue.add(drogueRing);
  drogue.visible = kind === 'skyhook';
  root.add(drogue);

  // Pendulum payload pivot at bottom of sling line
  const payloadPivot = new THREE.Group();
  payloadPivot.name = 'sling-payload-pivot';
  payloadPivot.position.set(0, -6.0, 0);
  root.add(payloadPivot);

  // 4-point rigging bridle + swivel clevis above cargo pod
  const bridleGroup = new THREE.Group();
  bridleGroup.name = 'sling-bridle';
  const swivel = new THREE.Mesh(sphereGeo, steelCable);
  swivel.scale.set(0.11, 0.14, 0.11);
  bridleGroup.add(swivel);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const strut = new THREE.Mesh(cylGeo, steelCable);
      strut.position.set(sx * 0.36, -0.44, sz * 0.48);
      strut.scale.set(0.022, 0.96, 0.022);
      strut.rotation.set(sz * 0.44, 0, -sx * 0.34);
      bridleGroup.add(strut);
    }
  }
  payloadPivot.add(bridleGroup);

  // Procedural fallback cargo pod container
  const fallbackPod = new THREE.Group();
  fallbackPod.name = 'sling-pod-fallback';
  fallbackPod.position.set(0, -1.28, 0);
  const hull = new THREE.Mesh(boxGeo, orangeShell);
  hull.scale.set(1.42, 0.96, 2.08);
  hull.castShadow = !compatibility;
  hull.receiveShadow = !compatibility;
  fallbackPod.add(hull);

  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(boxGeo, slateFrame);
    skid.position.set(side * 0.62, -0.52, 0);
    skid.scale.set(0.14, 0.12, 2.24);
    fallbackPod.add(skid);

    const rib = new THREE.Mesh(boxGeo, slateFrame);
    rib.position.set(0, 0, side * 0.72);
    rib.scale.set(1.48, 1.02, 0.10);
    fallbackPod.add(rib);
  }
  const beacon = new THREE.Mesh(sphereGeo, strobeAmber);
  beacon.name = 'sling-pod-beacon';
  beacon.position.set(0, 0.56, -0.88);
  beacon.scale.set(0.11, 0.11, 0.11);
  fallbackPod.add(beacon);
  payloadPivot.add(fallbackPod);

  let disposed = false;
  let mountedGlb = null;
  let unbindPbr = null;

  root.userData = {
    kind,
    forward: '-Z',
    atlasStatus: 'idle',
    cable,
    drogue,
    payloadPivot,
    fallbackPod,
    ready: Promise.resolve(false),
    update(state = {}, time = 0, reduced = false) {
      if (disposed) return;
      const len = Math.max(1.5, Number.isFinite(state.cableLength) ? state.cableLength : 6.0);
      cable.scale.y = len;
      cable.position.y = -len * 0.5;
      payloadPivot.position.y = -len;
      drogue.visible = Boolean(state.hooked ?? (kind === 'skyhook'));
      drogue.position.y = -Math.min(1.6, len * 0.28);

      if (reduced) {
        payloadPivot.rotation.set(0, 0, 0);
        drogue.rotation.y = 0;
      } else {
        const swayX = Number.isFinite(state.swayX) ? state.swayX : Math.sin(time * 2.1) * 0.08;
        const swayZ = Number.isFinite(state.swayZ) ? state.swayZ : Math.cos(time * 1.7) * 0.06;
        payloadPivot.rotation.z = swayX;
        payloadPivot.rotation.x = swayZ;
        drogue.rotation.y = time * 2.4;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unbindPbr?.();
      unbindPbr = null;
      if (mountedGlb) {
        mountedGlb.traverse(o => {
          o.geometry?.dispose?.();
          for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
            m.dispose?.();
          }
        });
        mountedGlb.removeFromParent();
        mountedGlb = null;
      }
      geometries.forEach(g => g.dispose());
      materials.forEach(m => m.dispose());
      geometries.clear();
      materials.clear();
      root.removeFromParent();
      root.clear();
    },
  };

  const canLoadGlb = !compatibility && quality !== 'low' && (Boolean(loader) || typeof Image !== 'undefined');
  if (canLoadGlb) {
    root.userData.atlasStatus = 'loading';
    root.userData.ready = requestSlingGlb(SLING_POD_URL, loader)
      .then(gltf => {
        const scene = gltf?.scene || gltf;
        if (!scene || disposed) {
          scene?.traverse?.(o => {
            o.geometry?.dispose?.();
            for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) m.dispose?.();
          });
          if (!disposed) root.userData.atlasStatus = 'fallback';
          return false;
        }
        const clone = scene.clone(true);
        clone.name = 'atlas-prop-sling-pod';
        clone.position.set(0, -1.28, 0);
        const cleanups = [];
        clone.traverse(o => {
          if (!o.isMesh) return;
          o.castShadow = true;
          o.receiveShadow = true;
          o.geometry = o.geometry.clone();
          const baseMat = Array.isArray(o.material) ? o.material[0] : o.material;
          if (baseMat?.clone) {
            o.material = baseMat.clone();
            if (o.material.userData?.atlasPbr) {
              const u = bindAtlasSidecarPbr(o.material, () => disposed);
              if (u) cleanups.push(u);
            }
          }
        });
        scene.traverse?.(o => {
          o.geometry?.dispose?.();
          for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) m.dispose?.();
        });
        unbindPbr = () => cleanups.forEach(fn => fn());
        fallbackPod.visible = false;
        mountedGlb = clone;
        payloadPivot.add(clone);
        root.userData.atlasModel = clone;
        root.userData.atlasStatus = 'ready';
        return true;
      })
      .catch(() => {
        if (!disposed) root.userData.atlasStatus = 'fallback';
        return false;
      });
  }

  return root;
}

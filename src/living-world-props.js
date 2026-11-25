import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bindAtlasSidecarPbr } from './atlas-pbr.js';

export const VEHICLE_PROP_KEYS = [
  'prop-vehicle-sedan',
  'prop-vehicle-van',
  'prop-vehicle-truck',
];

export const DESTRUCTIBLE_PROP_BY_KIND = {
  fuel: 'prop-destructible-fuel',
  radar: 'prop-destructible-radar',
  cryo: 'prop-destructible-cryo',
  capacitor: 'prop-destructible-capacitor',
};

export const HARBOR_TUG_KEY = 'prop-harbor-tug';
export const SHIPPING_CONTAINER_KEY = 'prop-shipping-container';
export const RESCUE_BASKET_KEY = 'prop-rescue-basket';
export const SLING_POD_KEY = 'prop-sling-pod';
export const MODULAR_TOWER_PROP_KEYS = [
  'prop-bastion-tower',
  'prop-lookout-tower',
  'prop-cooling-tower',
  'prop-fuel-manifold',
];

export const ALL_LIVING_WORLD_PROP_KEYS = [
  ...VEHICLE_PROP_KEYS,
  ...Object.values(DESTRUCTIBLE_PROP_BY_KIND),
  HARBOR_TUG_KEY,
  SHIPPING_CONTAINER_KEY,
  RESCUE_BASKET_KEY,
  SLING_POD_KEY,
  ...MODULAR_TOWER_PROP_KEYS,
];

const VEHICLE_TINT_PALETTE = [
  '#db926a',
  '#78a6ac',
  '#c6d4da',
  '#526e80',
  '#d9b56a',
  '#6c8c99',
];

const ZERO_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0);

function extractPrimaryMesh(root) {
  let found = null;
  root?.traverse?.((o) => {
    if (!found && o.isMesh && o.geometry) found = o;
  });
  return found;
}

function disposeParsedScene(scene) {
  scene?.traverse?.((o) => {
    o.geometry?.dispose?.();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) m.dispose?.();
  });
}

function requestGlb(url, loader) {
  if (typeof loader === 'function') return Promise.resolve(loader(url));
  if (typeof loader?.loadAsync === 'function') return Promise.resolve(loader.loadAsync(url));
  if (typeof loader?.load === 'function') {
    return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
  }
  return new GLTFLoader().loadAsync(url);
}

/**
 * Load a Cycles-baked living-world prop GLB from /atlas/props/<propKey>.glb,
 * clone its geometry and material, attach shared sidecar PBR maps, and return
 * clean disposal handles. Skips cleanly in bare Node tests unless `loader` is passed.
 */
export function loadAtlasPropMesh(propKey, { loader, isDisposed } = {}) {
  if (!ALL_LIVING_WORLD_PROP_KEYS.includes(propKey)) return Promise.resolve(null);
  if (!loader && typeof Image === 'undefined') return Promise.resolve(null);
  const url = `/atlas/props/${propKey}.glb`;
  let loadPromise;
  try {
    loadPromise = requestGlb(url, loader);
  } catch (err) {
    loadPromise = Promise.reject(err);
  }
  return loadPromise.then((gltf) => {
    const scene = gltf?.scene || gltf;
    const srcMesh = extractPrimaryMesh(scene);
    if (!srcMesh || isDisposed?.()) {
      disposeParsedScene(scene);
      return null;
    }
    const geometry = srcMesh.geometry.clone();
    const baseMat = Array.isArray(srcMesh.material) ? srcMesh.material[0] : srcMesh.material;
    const material = baseMat?.clone ? baseMat.clone() : null;
    disposeParsedScene(scene);
    if (!material) {
      geometry.dispose();
      return null;
    }
    const unbindPbr = material.userData?.atlasPbr ? bindAtlasSidecarPbr(material, isDisposed) : null;
    return { propKey, geometry, material, unbindPbr };
  }).catch(() => null);
}

/**
 * Upgrade procedural 4-box street traffic into 3 instanced Cycles PBR vehicle
 * archetypes (sedan, van, truck) with per-instance coastal paint colors and
 * emissive headlights/taillights. Zeroes primitive box instances once upgraded.
 */
export function upgradeWorldTrafficVehicles(
  group,
  carEntries,
  carMeshes,
  { loader, isDisposed, onCleanup, onAttachMaterial } = {},
) {
  const activeBuckets = [];
  const dummy = new THREE.Object3D();

  const update = () => {
    if (!activeBuckets.length) return;
    for (const bucket of activeBuckets) {
      for (let i = 0; i < bucket.entries.length; i++) {
        const c = bucket.entries[i];
        dummy.position.set(c.x, 1.43, c.z);
        dummy.rotation.set(0, c.direction > 0 ? 0 : Math.PI, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bucket.mesh.setMatrixAt(i, dummy.matrix);
      }
      bucket.mesh.instanceMatrix.needsUpdate = true;
    }
  };

  if (!group || !carEntries?.length) {
    return { ready: Promise.resolve(false), update };
  }

  const partitioned = VEHICLE_PROP_KEYS.map((key) => ({ key, entries: [] }));
  carEntries.forEach((entry, idx) => {
    entry.color = entry.color || VEHICLE_TINT_PALETTE[idx % VEHICLE_TINT_PALETTE.length];
    partitioned[idx % partitioned.length].entries.push(entry);
  });

  const loads = partitioned
    .filter((b) => b.entries.length > 0)
    .map((bucket) =>
      loadAtlasPropMesh(bucket.key, { loader, isDisposed }).then((loaded) => {
        if (!loaded || isDisposed?.()) {
          if (loaded) {
            loaded.unbindPbr?.();
            loaded.geometry.dispose();
            loaded.material.dispose();
          }
          return false;
        }
        const inst = new THREE.InstancedMesh(loaded.geometry, loaded.material, bucket.entries.length);
        inst.name = `atlas-traffic:${bucket.key}`;
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.frustumCulled = false;
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        inst.userData.atlasPropKey = bucket.key;
        inst.userData.atlasStatus = 'ready';

        const tint = new THREE.Color();
        for (let i = 0; i < bucket.entries.length; i++) {
          const c = bucket.entries[i];
          c.upgraded = true;
          tint.set(c.color || '#c6d4da');
          inst.setColorAt(i, tint);
          // Hide legacy 4-box primitive slices for this vehicle
          if (carMeshes?.body && c.bodyIndex != null) carMeshes.body.setMatrixAt(c.bodyIndex, ZERO_MATRIX);
          if (carMeshes?.cabin && c.cabinIndex != null) carMeshes.cabin.setMatrixAt(c.cabinIndex, ZERO_MATRIX);
          if (carMeshes?.lamp && c.lampIndex != null) carMeshes.lamp.setMatrixAt(c.lampIndex, ZERO_MATRIX);
          if (carMeshes?.tail && c.tailIndex != null) carMeshes.tail.setMatrixAt(c.tailIndex, ZERO_MATRIX);
        }
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        for (const m of Object.values(carMeshes || {})) {
          if (m?.instanceMatrix) m.instanceMatrix.needsUpdate = true;
        }

        group.add(inst);
        onAttachMaterial?.(loaded.material);
        activeBuckets.push({ key: bucket.key, entries: bucket.entries, mesh: inst });
        update();

        onCleanup?.(() => {
          loaded.unbindPbr?.();
          inst.dispose();
          loaded.geometry.dispose();
          loaded.material.dispose();
          inst.removeFromParent();
        });
        return true;
      }),
    );

  return {
    ready: Promise.all(loads).then((results) => results.some(Boolean)),
    update,
  };
}

/**
 * Upgrade moored harbor tugboats and canal workboats to Cycles PBR prop-harbor-tug.glb,
 * preserving each boat group's rocking animation pivot.
 */
export function upgradeHarborBoats(
  boatRecords,
  { loader, isDisposed, onCleanup, onAttachMaterial } = {},
) {
  if (!boatRecords?.length) return Promise.resolve(false);
  return loadAtlasPropMesh(HARBOR_TUG_KEY, { loader, isDisposed }).then((loaded) => {
    if (!loaded || isDisposed?.()) {
      if (loaded) {
        loaded.unbindPbr?.();
        loaded.geometry.dispose();
        loaded.material.dispose();
      }
      return false;
    }
    const meshes = [];
    for (const rec of boatRecords) {
      const boatGroup = rec.group;
      if (!boatGroup) continue;
      for (const child of boatGroup.children) child.visible = false;
      const mesh = new THREE.Mesh(loaded.geometry, loaded.material);
      mesh.name = 'atlas-harbor-tug';
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const sx = (rec.bw || 7.8) / 3.9;
      const sz = (rec.bl || 17.2) / 8.6;
      const sy = Math.min(2.1, Math.max(1.16, sx * 0.96));
      mesh.scale.set(sx, sy, sz);
      mesh.position.set(0, 0.06, 0);
      boatGroup.add(mesh);
      boatGroup.userData = boatGroup.userData || {};
      boatGroup.userData.atlasPropKey = HARBOR_TUG_KEY;
      boatGroup.userData.atlasStatus = 'ready';
      meshes.push(mesh);
    }
    onAttachMaterial?.(loaded.material);
    onCleanup?.(() => {
      loaded.unbindPbr?.();
      for (const m of meshes) m.removeFromParent();
      loaded.geometry.dispose();
      loaded.material.dispose();
    });
    return true;
  });
}

/**
 * Upgrade Harbor dockside container stacks from flat boxes into one instanced
 * Cycles PBR corrugated shipping container mesh with per-instance color tint.
 */
export function upgradeHarborContainers(
  group,
  containerSpecs,
  meshByKey,
  { loader, isDisposed, onCleanup, onAttachMaterial } = {},
) {
  if (!group || !containerSpecs?.length) return Promise.resolve(false);
  return loadAtlasPropMesh(SHIPPING_CONTAINER_KEY, { loader, isDisposed }).then((loaded) => {
    if (!loaded || isDisposed?.()) {
      if (loaded) {
        loaded.unbindPbr?.();
        loaded.geometry.dispose();
        loaded.material.dispose();
      }
      return false;
    }
    const inst = new THREE.InstancedMesh(loaded.geometry, loaded.material, containerSpecs.length);
    inst.name = 'atlas-shipping-containers';
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.userData.atlasPropKey = SHIPPING_CONTAINER_KEY;
    inst.userData.atlasStatus = 'ready';

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const touched = new Set();
    for (let i = 0; i < containerSpecs.length; i++) {
      const c = containerSpecs[i];
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(c.w, c.h, c.d);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      tint.set(c.color);
      inst.setColorAt(i, tint);

      const bodyMesh = meshByKey?.get(`box:${c.bodyMat}`);
      if (bodyMesh && c.bodyIndex != null) {
        bodyMesh.setMatrixAt(c.bodyIndex, ZERO_MATRIX);
        touched.add(bodyMesh);
      }
      const metalMesh = meshByKey?.get('box:metal');
      if (metalMesh) {
        if (c.roofIndex != null) {
          metalMesh.setMatrixAt(c.roofIndex, ZERO_MATRIX);
          touched.add(metalMesh);
        }
        for (const ribIdx of c.ribIndices || []) {
          metalMesh.setMatrixAt(ribIdx, ZERO_MATRIX);
          touched.add(metalMesh);
        }
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    for (const m of touched) m.instanceMatrix.needsUpdate = true;

    group.add(inst);
    onAttachMaterial?.(loaded.material);
    onCleanup?.(() => {
      loaded.unbindPbr?.();
      inst.dispose();
      loaded.geometry.dispose();
      loaded.material.dispose();
      inst.removeFromParent();
    });
    return true;
  });
}

/**
 * Upgrade a tactical destructible objective group (fuel, radar, cryo, capacitor)
 * to its Cycles PBR GLB while preserving the structural pylon tower, spinning
 * hazard beacon, glowing pulse band, and rotating radar dish.
 */
export function upgradeDestructibleMesh(
  group,
  kind = 'fuel',
  { loader, isDisposed, onCleanup } = {},
) {
  if (!group) return Promise.resolve(false);
  const propKey = DESTRUCTIBLE_PROP_BY_KIND[kind] || DESTRUCTIBLE_PROP_BY_KIND.fuel;
  return loadAtlasPropMesh(propKey, { loader, isDisposed }).then((loaded) => {
    if (!loaded || isDisposed?.()) {
      if (loaded) {
        loaded.unbindPbr?.();
        loaded.geometry.dispose();
        loaded.material.dispose();
      }
      return false;
    }
    for (const child of group.children) {
      if (child.userData?.primitiveSilo) child.visible = false;
    }
    const mesh = new THREE.Mesh(loaded.geometry, loaded.material);
    mesh.name = `atlas-destructible:${kind}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    group.userData = group.userData || {};
    group.userData.atlasDestructibleKey = propKey;
    group.userData.atlasDestructibleMesh = mesh;
    group.userData.atlasStatus = 'ready';
    onCleanup?.(() => {
      loaded.unbindPbr?.();
      mesh.removeFromParent();
      loaded.geometry.dispose();
      loaded.material.dispose();
    });
    return true;
  });
}

/**
 * Upgrade the foreground helicopter SAR steel rescue basket to the Cycles PBR
 * prop-rescue-basket.glb mesh while preserving catenary spring physics and disposal.
 */
export function upgradeRescueBasket(
  basketGroup,
  { loader, isDisposed, onCleanup } = {},
) {
  if (!basketGroup) return Promise.resolve(false);
  return loadAtlasPropMesh(RESCUE_BASKET_KEY, { loader, isDisposed }).then((loaded) => {
    if (!loaded || isDisposed?.()) {
      if (loaded) {
        loaded.unbindPbr?.();
        loaded.geometry.dispose();
        loaded.material.dispose();
      }
      return false;
    }
    for (const child of basketGroup.children) child.visible = false;
    const mesh = new THREE.Mesh(loaded.geometry, loaded.material);
    mesh.name = 'atlas-rescue-basket';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    basketGroup.add(mesh);
    basketGroup.userData = basketGroup.userData || {};
    basketGroup.userData.atlasPropKey = RESCUE_BASKET_KEY;
    basketGroup.userData.atlasStatus = 'ready';
    onCleanup?.(() => {
      loaded.unbindPbr?.();
      mesh.removeFromParent();
      loaded.geometry.dispose();
      loaded.material.dispose();
    });
    return true;
  });
}

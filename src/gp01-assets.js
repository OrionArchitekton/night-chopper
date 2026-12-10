import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { finishFlightGlass, makeFlightReflection } from './flight-glazing.js';
import { finishBossMaterial } from './boss-finishes.js';
import {
  classifyAirframeMaterialSlot,
  finishAirframeHardware,
  finishAirframePaint,
} from './airframe-finishes.js';
import {
  bindAtlasSidecarPbr,
  getRegisteredAtlasRenderer,
  resolveAtlasKtx2Url,
} from './atlas-pbr.js';
import {
  getSharedKtx2Loader,
  loadAtlasTextureWithKtx2Fallback,
} from './ktx2-loader.js';
import { getLiverySpec, signaturePaintHexForPilot } from './hangar-paint-shop.js';
import { getSharedMeshoptGltfLoader } from './dynamic-models.js';

export const MODEL_KEYS = [
  'helicopter-niko',
  'helicopter-kyrie',
  'airplane-niko',
  'airplane-kyrie',
  'boss-gunship',
  'boss-storm',
  'boss-interceptor',
];

export const BOSS_STAGE_KEYS = [
  'boss-stage-0-harbor-warden',
  'boss-stage-1-crosswind',
  'boss-stage-2-blackout',
  'boss-stage-3-ridgekeeper',
  'boss-stage-4-whiteout',
  'boss-stage-5-daybreak',
  'boss-stage-6-downpour',
  'boss-stage-7-firebrand',
  'boss-stage-8-borealis',
  'boss-stage-9-tempest',
];

const ALL_MODEL_KEYS = new Set([...MODEL_KEYS, ...BOSS_STAGE_KEYS]);

export const bossVisual = stage =>
  ['gunship', 'interceptor', 'storm', 'gunship', 'storm', 'interceptor', 'storm', 'gunship', 'storm', 'interceptor'][stage] || 'gunship';

export const bossStageModelKey = stage => BOSS_STAGE_KEYS[stage] || BOSS_STAGE_KEYS[0];

export function applyBossDamageStage(actor, hpRatio = 1) {
  if (!actor || typeof actor.getObjectByName !== 'function') return;
  const ratio = Number.isFinite(hpRatio) ? hpRatio : 1;
  if (actor.userData) actor.userData.damageHpRatio = ratio;
  const target = actor.userData?.model || actor;
  const thresholds = [
    ['armor-l', 0.75],
    ['armor-r', 0.50],
    ['turret-0', 0.25],
  ];
  for (const [name, minRatio] of thresholds) {
    const visible = ratio >= minRatio;
    target.traverse(node => {
      if (node.name === name) node.visible = visible;
    });
  }
}

const axis = new THREE.Vector3(0, 1, 0);
const spin = new THREE.Quaternion();
const hitColor = new THREE.Color('#ffac78');

const PBR_TEXTURE_SPECS = {
  airframeNormal: {
    url: new URL('./textures/gp01/airframe-normal.webp', import.meta.url).href,
    colorSpace: THREE.NoColorSpace,
    repeat: true,
  },
  airframeOrm: {
    url: new URL('./textures/gp01/airframe-orm.webp', import.meta.url).href,
    colorSpace: THREE.NoColorSpace,
    repeat: true,
  },
  cockpitMfd: {
    url: new URL('./textures/gp01/cockpit-mfd.webp', import.meta.url).href,
    colorSpace: THREE.SRGBColorSpace,
    repeat: false,
  },
  bossArmorNormal: {
    url: new URL('./textures/gp01/boss-armor-normal.webp', import.meta.url).href,
    colorSpace: THREE.NoColorSpace,
    repeat: true,
  },
  bossArmorOrm: {
    url: new URL('./textures/gp01/boss-armor-orm.webp', import.meta.url).href,
    colorSpace: THREE.NoColorSpace,
    repeat: true,
  },
};

function disposeTree(root) {
  if (!root) return;
  const g = new Set();
  const m = new Set();
  const t = new Set();
  root.traverse(o => {
    if (o.geometry) g.add(o.geometry);
    for (const a of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      m.add(a);
      for (const val of Object.values(a)) if (val?.isTexture) t.add(val);
    }
  });
  t.forEach(x => x.dispose());
  g.forEach(x => x.dispose());
  m.forEach(x => x.dispose());
}

function toFloatAttribute(attr, itemSize) {
  if (!attr) return null;
  if (!attr.normalized && attr.array instanceof Float32Array && !attr.isInterleavedBufferAttribute) {
    return attr.clone();
  }
  const out = new Float32Array(attr.count * itemSize);
  for (let i = 0; i < attr.count; i++) {
    const base = i * itemSize;
    out[base] = attr.getX(i);
    if (itemSize > 1) out[base + 1] = attr.getY(i);
    if (itemSize > 2) out[base + 2] = attr.getZ(i);
    if (itemSize > 3) out[base + 3] = attr.getW(i);
  }
  return new THREE.BufferAttribute(out, itemSize);
}

function cloneIndexedFloatGeometry(srcGeo, matrix) {
  const g = new THREE.BufferGeometry();
  const posAttr = toFloatAttribute(srcGeo.getAttribute('position'), 3);
  g.setAttribute('position', posAttr);

  const normAttr = toFloatAttribute(srcGeo.getAttribute('normal'), 3);
  if (normAttr) g.setAttribute('normal', normAttr);

  const uvAttr = toFloatAttribute(srcGeo.getAttribute('uv'), 2);
  if (uvAttr) {
    g.setAttribute('uv', uvAttr);
  } else {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2));
  }

  if (srcGeo.index) {
    g.setIndex(srcGeo.index.clone());
  } else {
    const idx = posAttr.count > 65535
      ? new Uint32Array(posAttr.count)
      : new Uint16Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) idx[i] = i;
    g.setIndex(new THREE.BufferAttribute(idx, 1));
  }

  g.applyMatrix4(matrix);
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  return g;
}

function mergeSlotBucket(grp, scene, bucketChildren, matFactory, colorResolver) {
  if (bucketChildren.length <= 1) return;
  const col = new THREE.Color();
  const parts = [];
  for (const c of bucketChildren) {
    c.updateMatrix();
    const g = cloneIndexedFloatGeometry(c.geometry, c.matrix);
    const count = g.getAttribute('position').count;
    const rgb = new Float32Array(count * 3);
    colorResolver(c, col);
    for (let i = 0; i < count; i++) col.toArray(rgb, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    parts.push(g);
  }
  const mergedGeo = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!mergedGeo) return;
  mergedGeo.computeBoundingSphere();

  const first = bucketChildren[0];
  const mergedMat = matFactory(first);
  const mergedMesh = new THREE.Mesh(mergedGeo, mergedMat);
  mergedMesh.name = first.name;

  const usedElsewhere = new Set();
  for (const c of bucketChildren) grp.remove(c);
  scene.traverse(o => {
    if (o.isMesh) {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m) usedElsewhere.add(m);
      }
    }
  });
  for (const c of bucketChildren) {
    c.geometry.dispose();
    if (!usedElsewhere.has(c.material)) c.material.dispose();
  }
  grp.add(mergedMesh);
}

function optimizeGp01Template(scene, key) {
  if (!scene) return;
  const isBoss = key.startsWith('boss');
  const groups = [];
  scene.traverse(o => {
    if (isBoss) {
      if (o !== scene && o.isGroup && o.children.length > 1) groups.push(o);
    } else if (o !== scene && /^(main-rotor|tail-rotor|propeller|pilot-seat)/.test(o.name)) {
      groups.push(o);
    }
  });

  for (const grp of groups) {
    if (isBoss) {
      const carbonChildren = grp.children.filter(c => {
        if (!c.isMesh || !c.geometry || !c.material || Array.isArray(c.material)) return false;
        const m = c.material;
        return !m.map && !m.normalMap && !m.roughnessMap && !m.aoMap && m.name === 'Carbon belly';
      });
      const alloyChildren = grp.children.filter(c => {
        if (!c.isMesh || !c.geometry || !c.material || Array.isArray(c.material)) return false;
        const m = c.material;
        return !m.map && !m.normalMap && !m.roughnessMap && !m.aoMap && m.name === 'Machined alloy';
      });
      mergeSlotBucket(
        grp,
        scene,
        carbonChildren,
        first => new THREE.MeshStandardMaterial({
          name: 'Carbon belly',
          color: '#ffffff',
          vertexColors: true,
          roughness: 0.50,
          metalness: 0.36,
          side: first.material.side,
        }),
        (_c, col) => col.set('#293944')
      );
      mergeSlotBucket(
        grp,
        scene,
        alloyChildren,
        first => new THREE.MeshStandardMaterial({
          name: 'Machined alloy',
          color: '#ffffff',
          vertexColors: true,
          roughness: 0.28,
          metalness: 0.68,
          side: first.material.side,
        }),
        (_c, col) => col.set('#BDCDC9')
      );
      continue;
    }

    const paintChildren = [];
    const cockpitHwChildren = [];
    for (const c of grp.children) {
      if (!c.isMesh || !c.geometry || !c.material || Array.isArray(c.material)) continue;
      const m = c.material;
      if (m.map || m.normalMap || m.roughnessMap || m.aoMap || m.userData?.atlasPbr) continue;
      if (m.name === 'Enamel upper panels' || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) continue;
      const slot = classifyAirframeMaterialSlot(m);
      if (slot === 'paint') {
        paintChildren.push(c);
      } else if (slot === 'cockpitHardware') {
        cockpitHwChildren.push(c);
      }
    }

    mergeSlotBucket(
      grp,
      scene,
      paintChildren,
      first => new THREE.MeshStandardMaterial({
        name: first.material.name,
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.48,
        metalness: 0.04,
        side: first.material.side,
      }),
      (c, col) => col.copy(c.material.color)
    );

    mergeSlotBucket(
      grp,
      scene,
      cockpitHwChildren,
      first => new THREE.MeshStandardMaterial({
        name: first.material.name,
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.64,
        metalness: 0.16,
        side: first.material.side,
      }),
      (c, col) => col.copy(c.material.color)
    );
  }
}

/** Cache owns geometry/template materials and shared PBR maps. Each live visual owns only cloned materials. */
export class GP01Assets {
  constructor(load = null, { ktx2Loader = null, renderer = null, createImage = null } = {}) {
    this.reflection = makeFlightReflection();
    this.gltfLoader = typeof load === 'function' ? null : getSharedMeshoptGltfLoader();
    this.load = typeof load === 'function' ? load : (url => this.gltfLoader.loadAsync(url));
    this._ktx2Loader = ktx2Loader;
    this._renderer = renderer;
    this._createImage = createImage;
    this.qualityTier = 'high';
    this.pending = new Map();
    this.templates = new Map();
    this.lodPending = new Map();
    this.lodTemplates = new Map();
    this.disposed = false;
    this.failures = new Set();
    this._pbrMaps = new Map();
    this._pbrImages = new Set();
    this._pbrBindings = new Map();
    this._pbrRequested = false;
  }

  setQualityTier(tier = 'high') {
    this.qualityTier = ['low', 'reduced', 'medium', 'high'].includes(tier) ? tier : 'high';
    return this.qualityTier;
  }

  _canRequestPbrMaps() {
    const activeRenderer = this._renderer || getRegisteredAtlasRenderer();
    const ktx2Loader = this._ktx2Loader || (activeRenderer ? getSharedKtx2Loader(activeRenderer) : null);
    return Boolean(ktx2Loader || typeof this._createImage === 'function' || typeof Image !== 'undefined');
  }

  _ensureBrowserPbrMaps() {
    if (this.disposed || this._pbrRequested || !this._canRequestPbrMaps()) return;
    this._pbrRequested = true;
    const activeRenderer = this._renderer || getRegisteredAtlasRenderer();
    const activeKtx2Loader = this._ktx2Loader || (activeRenderer ? getSharedKtx2Loader(activeRenderer) : null);

    for (const [id, spec] of Object.entries(PBR_TEXTURE_SPECS)) {
      const wrapMode = spec.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      const ktx2Url = activeKtx2Loader ? resolveAtlasKtx2Url(spec.url) : null;

      if (activeKtx2Loader && ktx2Url) {
        const entry = { texture: null, ready: false };
        this._pbrMaps.set(id, entry);
        loadAtlasTextureWithKtx2Fallback({
          ktx2Url,
          webpUrl: spec.url,
          renderer: activeRenderer,
          ktx2Loader: activeKtx2Loader,
          colorSpace: spec.colorSpace,
          flipY: false,
          wrapS: wrapMode,
          wrapT: wrapMode,
          repeat: 1,
          name: 'GP01 PBR ' + id,
          createImage: this._createImage,
          allowProceduralFallback: false,
        })
          .then(tex => {
            if (!tex || this.disposed) {
              tex?.dispose?.();
              return;
            }
            if (!tex.isCompressedTexture) {
              tex.flipY = true;
              tex.needsUpdate = true;
            }
            entry.texture = tex;
            entry.ready = true;
            const waiters = this._pbrBindings.get(id);
            if (waiters) {
              for (const apply of waiters) apply(tex);
              waiters.clear();
            }
          })
          .catch(() => {});
        continue;
      }

      const texture = new THREE.Texture();
      texture.name = 'GP01 PBR ' + id;
      texture.colorSpace = spec.colorSpace;
      texture.wrapS = texture.wrapT = wrapMode;
      texture.anisotropy = 4;
      const entry = { texture, ready: false };
      this._pbrMaps.set(id, entry);
      try {
        const img = typeof this._createImage === 'function' ? this._createImage(spec.url) : new Image();
        this._pbrImages.add(img);
        img.onload = () => {
          this._pbrImages.delete(img);
          if (this.disposed) return;
          texture.image = img;
          texture.needsUpdate = true;
          entry.ready = true;
          const waiters = this._pbrBindings.get(id);
          if (waiters) {
            for (const apply of waiters) apply(texture);
            waiters.clear();
          }
        };
        img.onerror = () => {
          this._pbrImages.delete(img);
        };
        if (typeof img.src !== 'string' || !img.src) {
          img.src = spec.url;
        }
      } catch {
        // Keep geometry/shader fallback cleanly if Image decoding is unavailable.
      }
    }
  }

  _bindBrowserPbrMap(id, isDead, apply) {
    if (this.disposed || !this._canRequestPbrMaps()) return;
    this._ensureBrowserPbrMaps();
    const entry = this._pbrMaps.get(id);
    if (!entry) return;
    if (entry.ready && entry.texture) {
      if (!isDead()) apply(entry.texture);
      return;
    }
    let set = this._pbrBindings.get(id);
    if (!set) {
      set = new Set();
      this._pbrBindings.set(id, set);
    }
    const wrapped = tex => {
      if (!this.disposed && !isDead()) apply(tex);
    };
    set.add(wrapped);
    return () => set.delete(wrapped);
  }

  get(key, { lod = 'lod0' } = {}) {
    if (!ALL_MODEL_KEYS.has(key)) return Promise.reject(new Error('Unknown GP01 model'));
    if (lod === 'lod1') {
      if (!this.lodPending.has(key)) {
        this.lodPending.set(
          key,
          this.load('/gp01/lod1/' + key + '-lod1.glb')
            .then(g => {
              if (!g?.scene) throw Error('Invalid GP01 LOD1 model');
              if (this.disposed) {
                disposeTree(g.scene);
                throw Error('Disposed GP01 cache');
              }
              optimizeGp01Template(g.scene, key);
              this.lodTemplates.set(key, g.scene);
              return g.scene;
            })
            .catch(() => (this.disposed ? null : this.get(key)))
        );
      }
      return this.lodPending.get(key);
    }
    if (!this.pending.has(key)) {
      this.pending.set(
        key,
        this.load('/gp01/' + key + '.glb')
          .then(g => {
            if (!g?.scene) throw Error('Invalid GP01 model');
            if (this.disposed) {
              disposeTree(g.scene);
              throw Error('Disposed GP01 cache');
            }
            optimizeGp01Template(g.scene, key);
            this.templates.set(key, g.scene);
            return g.scene;
          })
          .catch(() => {
            this.failures.add(key);
            return null;
          })
      );
    }
    return this.pending.get(key);
  }

  preload() {
    return Promise.all(MODEL_KEYS.map(k => this.get(k)));
  }

  create(key, fallback) {
    const root = new THREE.Group();
    const visual = new THREE.Group();
    root.name = 'GP01 visual adapter';
    root.add(visual);
    visual.add(fallback);
    let dead = false;
    let loaded = false;
    let materials = [];
    let paintMaterials = [];
    let activeLiveryId = 'stock';
    const isKyrie = key.endsWith('-kyrie');
    const pilotId = isKyrie ? 'kyrie' : 'niko';
    const rotors = [];
    const saved = [];
    const bladeMats = [];
    const unbinders = [];

    const applyLiveryToMaterials = (liveryId = activeLiveryId) => {
      activeLiveryId = liveryId || 'stock';
      const spec = getLiverySpec(activeLiveryId);
      const isStock = spec.id === 'stock';
      const tintHex = isStock ? (isKyrie ? '#b4ecff' : '#ffd098') : spec.tintHex;
      const fallbackHex = isStock ? signaturePaintHexForPilot(pilotId) : spec.tintHex;
      for (const m of paintMaterials) {
        if (!m?.color) continue;
        m.userData = m.userData || {};
        if (m.userData.atlasPbr) {
          m.userData.liveryTintHex = tintHex;
          m.color.set(m.map ? tintHex : fallbackHex);
        } else if (!isStock && spec.tintHex) {
          if (!m.userData._stockColorHex) m.userData._stockColorHex = `#${m.color.getHexString()}`;
          m.color.set(m.userData._stockColorHex).lerp(new THREE.Color(spec.tintHex), 0.72);
        } else if (m.userData._stockColorHex) {
          m.color.set(m.userData._stockColorHex);
        }
        m.needsUpdate = true;
      }
      if (!loaded) {
        fallback.traverse?.(o => {
          if (o.isMesh && o.material?.isMeshStandardMaterial && !o.material.transparent && (o.material.metalness ?? 0) < 0.4 && !(o.material.emissive?.getHex?.() > 0)) {
            if (!o.material.userData._stockColorHex) o.material.userData._stockColorHex = `#${o.material.color.getHexString()}`;
            if (isStock) {
              o.material.color.set(o.material.userData._stockColorHex);
            } else if (spec.tintHex) {
              o.material.color.set(o.material.userData._stockColorHex).lerp(new THREE.Color(spec.tintHex), 0.78);
            }
          }
        });
      }
    };

    root.userData = {
      enemyType: key.startsWith('boss') ? 'boss' : undefined,
      asset: key,
      status: 'loading',
      visual,
      setLivery: applyLiveryToMaterials,
      controlDeflection: { aileron: 0, elevator: 0, rudder: 0 },
      setControlSurfaces(state = {}) {
        const scale = state.reduced ? 0.35 : 1;
        const clampD = (val, lim) => Math.max(-lim, Math.min(lim, val));
        this.controlDeflection.aileron = clampD((Number(state.bank) || 0) * 0.72 * scale, 0.42);
        this.controlDeflection.elevator = clampD(-(Number(state.pitch) || 0) * 0.9 * scale, 0.36);
        this.controlDeflection.rudder = clampD((Number(state.yaw) || 0) * 0.55 * scale, 0.34);
        if (!loaded) {
          fallback.userData?.setControlSurfaces?.(state);
          return;
        }
        if (root.userData.model && key.startsWith('airplane')) {
          root.userData.model.rotation.set(
            this.controlDeflection.elevator * 0.08,
            this.controlDeflection.rudder * 0.06,
            -this.controlDeflection.aileron * 0.09
          );
        }
      },
      animate(time, reduced = false, damage = 0, boost = false) {
        if (!loaded) {
          if (fallback.userData.rotor) fallback.userData.rotor.rotation.y = time * (boost ? 72 : 54);
          if (fallback.userData.tailRotor) fallback.userData.tailRotor.rotation.x = time * 70;
          if (fallback.userData.propeller) fallback.userData.propeller.rotation.z = time * (boost ? 96 : 65);
          for (const bm of fallback.userData.bladeMaterials || []) bm.opacity = reduced ? 1 : (boost ? .06 : .085);
          return;
        }
        for (const r of rotors) {
          spin.setFromAxisAngle(axis, time * (reduced ? 12 : r.speed * (boost ? 1.25 : 1)));
          r.node.quaternion.copy(r.rest).multiply(spin);
        }
        for (const bm of bladeMats) bm.opacity = reduced ? 1 : (boost ? .06 : .085);
        for (let i = 0; i < materials.length; i++) {
          const m = materials[i];
          if (m.emissive && saved[i]) {
            if (m.userData?._pendingSidecarEmissive && !m.emissiveMap) {
              m.emissive.setHex(0x000000);
            } else if (m.emissiveMap && Number.isInteger(m.userData?._sidecarEmissiveHex)) {
              m.emissive.setHex(m.userData._sidecarEmissiveHex);
            } else {
              m.emissive.copy(saved[i]);
            }
            if (damage > 0) m.emissive.lerp(hitColor, .35);
          }
        }
      },
      dispose() {
        if (dead) return;
        dead = true;
        for (const unbind of unbinders) unbind?.();
        unbinders.length = 0;
        if (!loaded) fallback.userData.dispose?.();
        materials.forEach(m => m.dispose());
        root.removeFromParent();
        visual.clear();
        root.clear();
      },
    };

    const isDead = () => dead;
    const lod = (this.qualityTier === 'low' || this.qualityTier === 'reduced') ? 'lod1' : 'lod0';
    root.userData.ready = this.get(key, { lod }).then(template => {
      if (dead || !template) {
        if (!dead) root.userData.status = 'fallback';
        return false;
      }
      const model = template.clone(true);
      const clones = new Map();
      const paintMats = [];
      const bossArmorMats = [];
      const mfdMats = [];
      const isBoss = key.startsWith('boss');

      model.traverse(o => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          const convert = m => {
            if (!clones.has(m)) {
              const rawSlot = classifyAirframeMaterialSlot(m);
              const nodeMetal = !isBoss && rawSlot === 'paint'
                && (/skid|exhaust|hub|mast|strut|tail-rotor|main-rotor|propeller/i.test(o.name || '')
                  || /main-rotor|tail-rotor|propeller/i.test(o.parent?.name || ''));
              const slot = nodeMetal ? 'metal' : rawSlot;
              const isPaint = !isBoss && slot === 'paint' && m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial;
              let n;
              if (isPaint) {
                n = new THREE.MeshPhysicalMaterial({
                  color: m.color,
                  map: m.map,
                  normalMap: m.normalMap,
                  normalScale: m.normalScale,
                  roughnessMap: m.roughnessMap,
                  metalnessMap: m.metalnessMap,
                  aoMap: m.aoMap,
                  aoMapIntensity: m.aoMapIntensity,
                  emissive: m.emissive,
                  emissiveMap: m.emissiveMap,
                  emissiveIntensity: m.emissiveIntensity,
                  roughness: 0.34,
                  metalness: 0.08,
                  transparent: m.transparent,
                  opacity: m.opacity,
                  side: m.side,
                  vertexColors: m.vertexColors,
                  clearcoat: 0.78,
                  clearcoatRoughness: 0.22,
                  ior: 1.5,
                  reflectivity: 0.62,
                });
                n.name = m.name;
                n.userData = { ...m.userData };
              } else {
                n = m.clone();
                if (slot === 'metal') {
                  n.metalness = Math.max(0.80, m.metalness || 0);
                  n.roughness = Math.min(0.28, Math.max(0.18, m.roughness || 0.24));
                } else if (slot !== 'avionics' && slot !== 'crew' && slot !== 'cockpitHardware') {
                  n.roughness = Math.max(0.18, n.roughness);
                  n.metalness = Math.min(0.7, n.metalness);
                }
              }

              if (isBoss) {
                finishBossMaterial(n, key, this.reflection);
                if (n.name === 'Enamel upper panels' || n.name === 'Identity stripe') {
                  bossArmorMats.push(n);
                }
              } else if (slot === 'avionics') {
                mfdMats.push(n);
              } else if (slot === 'glass') {
                n.roughness = 0.16;
                n.metalness = 0.38;
                n.color?.multiplyScalar?.(0.62);
                finishFlightGlass(n, this.reflection);
              } else if (slot === 'metal' || slot === 'cockpitHardware') {
                finishAirframeHardware(n);
              } else if (slot !== 'crew' && slot !== 'emissive') {
                if (finishAirframePaint(n)) {
                  if (n.isMeshPhysicalMaterial) {
                    n.clearcoat = 0.78;
                    n.clearcoatRoughness = 0.22;
                    n.roughness = 0.34;
                  }
                  paintMats.push(n);
                }
              }

              if (n.transparent && n.side === THREE.DoubleSide) n.forceSinglePass = true;
              clones.set(m, n);
            }
            return clones.get(m);
          };
          o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
        }
        if (/^(main-rotor|tail-rotor|propeller|boss-rotor)/.test(o.name)) {
          rotors.push({ node: o, rest: o.quaternion.clone(), speed: /main|boss/.test(o.name) ? 48 : 65 });
        }
      });

      materials = [...clones.values()];
      paintMaterials = paintMats;
      applyLiveryToMaterials(activeLiveryId);

      for (const mat of materials) {
        if (mat.userData?.atlasPbr) {
          const unbind = bindAtlasSidecarPbr(mat, isDead);
          if (unbind) unbinders.push(unbind);
        }
      }

      materials.forEach(m => saved.push(m.emissive?.clone()));

      // Attach shared PBR maps via KTX2-first loader (or Image fallback) without clobbering sidecars.
      for (const mat of paintMats) {
        if (!mat.userData?.atlasPbr && !mat.normalMap) {
          unbinders.push(this._bindBrowserPbrMap('airframeNormal', isDead, tex => {
            if (mat.normalMap) return;
            mat.normalMap = tex;
            mat.normalScale.set(0.55, 0.55);
            mat.needsUpdate = true;
          }));
        }
        if (!mat.userData?.atlasPbr && !mat.roughnessMap && !mat.aoMap) {
          unbinders.push(this._bindBrowserPbrMap('airframeOrm', isDead, tex => {
            if (mat.roughnessMap || mat.aoMap) return;
            mat.roughnessMap = tex;
            mat.aoMap = tex;
            mat.aoMapIntensity = 0.65;
            mat.needsUpdate = true;
          }));
        }
      }
      for (const mat of bossArmorMats) {
        if (!mat.userData?.atlasPbr && !mat.normalMap) {
          unbinders.push(this._bindBrowserPbrMap('bossArmorNormal', isDead, tex => {
            if (mat.normalMap) return;
            mat.normalMap = tex;
            mat.normalScale.set(0.85, 0.85);
            mat.needsUpdate = true;
          }));
        }
        if (!mat.userData?.atlasPbr && !mat.roughnessMap && !mat.aoMap) {
          unbinders.push(this._bindBrowserPbrMap('bossArmorOrm', isDead, tex => {
            if (mat.roughnessMap || mat.aoMap) return;
            mat.roughnessMap = tex;
            mat.aoMap = tex;
            mat.aoMapIntensity = 0.85;
            mat.needsUpdate = true;
          }));
        }
      }
      for (const mat of mfdMats) {
        if (!mat.map && !mat.emissiveMap) {
          const matIdx = materials.indexOf(mat);
          unbinders.push(this._bindBrowserPbrMap('cockpitMfd', isDead, tex => {
            if (mat.map || mat.emissiveMap) return;
            mat.map = tex;
            mat.emissiveMap = tex;
            mat.emissive.set('#ffffff');
            mat.emissiveIntensity = 1.45;
            if (matIdx >= 0 && saved[matIdx]) saved[matIdx].set('#ffffff');
            mat.needsUpdate = true;
          }));
        }
      }

      // Art-only scale; root remains under the existing view transform and never enters simulation.
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      model.scale.setScalar((isBoss ? 11 : key.startsWith('airplane') ? 9 : 8.8) / Math.max(size.x, size.z));
      model.updateMatrixWorld(true);

      if (!isBoss) {
        const wp = new THREE.Vector3();
        for (const r of rotors) {
          if (!/^(main-rotor|propeller)/.test(r.node.name)) continue;
          const isProp = r.node.name.startsWith('propeller');
          r.node.traverse(child => {
            if (!child.isMesh) return;
            for (const mat of Array.isArray(child.material) ? child.material : [child.material]) {
              if (mat && !bladeMats.includes(mat)) {
                mat.transparent = true;
                if (mat.side === THREE.DoubleSide) mat.forceSinglePass = true;
                bladeMats.push(mat);
              }
            }
          });
          if (!root.userData.blurMount) {
            const box = new THREE.Box3().setFromObject(r.node);
            const sz = box.getSize(new THREE.Vector3());
            const rad = Math.max(0.35, Math.min(isProp ? 1.35 : 3.9, Math.max(sz.x, sz.z) * 0.48));
            r.node.getWorldPosition(wp);
            visual.worldToLocal(wp);
            root.userData.blurMount = { pos: [wp.x, wp.y, wp.z], rad, isProp };
          }
        }
      }

      fallback.userData.dispose?.();
      visual.remove(fallback);
      visual.add(model);
      loaded = true;
      root.userData.status = 'ready';
      root.userData.model = model;
      root.userData.rotorNodes = rotors;
      if (root.userData.damageHpRatio !== undefined) {
        applyBossDamageStage(root, root.userData.damageHpRatio);
      }
      return true;
    });

    return root;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const img of this._pbrImages) {
      img.onload = null;
      img.onerror = null;
    }
    this._pbrImages.clear();
    this._pbrBindings.clear();
    for (const entry of this._pbrMaps.values()) {
      entry.texture?.dispose?.();
    }
    this._pbrMaps.clear();
    this.templates.forEach(disposeTree);
    this.templates.clear();
    this.pending.clear();
    this.lodTemplates.forEach(disposeTree);
    this.lodTemplates.clear();
    this.lodPending.clear();
  }
}

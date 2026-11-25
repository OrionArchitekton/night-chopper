import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { finishFlightGlass, makeFlightReflection } from './flight-glazing.js';
import { finishBossMaterial } from './boss-finishes.js';
import { finishAirframePaint } from './airframe-finishes.js';
import { bindAtlasSidecarPbr } from './atlas-pbr.js';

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
  const col = new THREE.Color();
  for (const grp of groups) {
    const isRotor = /^(main-rotor|tail-rotor|propeller)/.test(grp.name);
    const paintChildren = grp.children.filter(c => {
      if (!c.isMesh || !c.geometry || !c.material || Array.isArray(c.material)) return false;
      const m = c.material;
      if (isBoss) {
        return !m.map && !m.normalMap && !m.roughnessMap && !m.aoMap
          && (m.name === 'Carbon belly' || m.name === 'Machined alloy');
      }
      return !m.map && !m.normalMap && !m.roughnessMap && !m.aoMap
        && m.name !== 'Enamel upper panels'
        && !/glass|mfd|flight suit|visor/i.test(m.name)
        && m.userData?.previewSurfaceKind !== 5
        && m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial
        && (isRotor || m.metalness < .55) && !(m.emissive?.getHex() > 0);
    });
    if (paintChildren.length <= 1) continue;
    const parts = [];
    for (const c of paintChildren) {
      c.updateMatrix();
      const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
      for (const attrName of Object.keys(g.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') g.deleteAttribute(attrName);
      }
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
      g.applyMatrix4(c.matrix);
      const count = g.getAttribute('position').count;
      const rgb = new Float32Array(count * 3);
      if (isBoss) {
        col.set(c.material.name === 'Machined alloy' ? '#BDCDC9' : '#293944');
      } else {
        col.copy(c.material.color);
      }
      for (let i = 0; i < count; i++) col.toArray(rgb, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      parts.push(g);
    }
    const mergedGeo = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (!mergedGeo) continue;
    mergedGeo.computeBoundingSphere();
    const first = paintChildren[0];
    const mergedMat = new THREE.MeshStandardMaterial(isBoss ? {
      name: 'Carbon alloy trim',
      color: '#ffffff',
      vertexColors: true,
      roughness: .48,
      metalness: .40,
      side: first.material.side
    } : {
      name: first.material.name,
      color: '#ffffff',
      vertexColors: true,
      roughness: .52,
      metalness: isRotor ? .28 : 0.05
    });
    const mergedMesh = new THREE.Mesh(mergedGeo, mergedMat);
    mergedMesh.name = first.name;
    const usedElsewhere = new Set();
    for (const c of paintChildren) grp.remove(c);
    scene.traverse(o => {
      if (o.isMesh) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) usedElsewhere.add(m);
      }
    });
    for (const c of paintChildren) {
      c.geometry.dispose();
      if (!usedElsewhere.has(c.material)) c.material.dispose();
    }
    grp.add(mergedMesh);
  }
}

/** Cache owns geometry/template materials and shared PBR maps. Each live visual owns only cloned materials. */
export class GP01Assets {
  constructor(load = url => new GLTFLoader().loadAsync(url)) {
    this.reflection = makeFlightReflection();
    this.load = load;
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

  _ensureBrowserPbrMaps() {
    if (this.disposed || this._pbrRequested || typeof Image === 'undefined') return;
    this._pbrRequested = true;
    for (const [id, spec] of Object.entries(PBR_TEXTURE_SPECS)) {
      const texture = new THREE.Texture();
      texture.name = 'GP01 PBR ' + id;
      texture.colorSpace = spec.colorSpace;
      texture.wrapS = texture.wrapT = spec.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      texture.anisotropy = 4;
      const entry = { texture, ready: false };
      this._pbrMaps.set(id, entry);
      try {
        const img = new Image();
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
        img.src = spec.url;
      } catch {
        // Keep geometry/shader fallback cleanly if Image decoding is unavailable.
      }
    }
  }

  _bindBrowserPbrMap(id, isDead, apply) {
    if (this.disposed || typeof Image === 'undefined') return;
    this._ensureBrowserPbrMaps();
    const entry = this._pbrMaps.get(id);
    if (!entry) return;
    if (entry.ready) {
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
    const rotors = [];
    const saved = [];
    const bladeMats = [];
    const unbinders = [];

    root.userData = {
      enemyType: key.startsWith('boss') ? 'boss' : undefined,
      asset: key,
      status: 'loading',
      visual,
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
            m.emissive.copy(saved[i]);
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

      model.traverse(o => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          const convert = m => {
            if (!clones.has(m)) {
              const isGlass = m.userData?.previewSurfaceKind === 5 || /glass/i.test(m.name);
              const isMfd = /mfd/i.test(m.name);
              const isCrewWear = /(flight suit|visor)/i.test(m.name);
              const isMetalHardware = !key.startsWith('boss') && !isGlass && !isMfd && !isCrewWear
                && !(m.emissive?.getHex() > 0)
                && (m.metalness >= .32
                  || /metal|alloy|steel|skid|exhaust|turbine|hub|mast|strut|collar|intake/i.test(m.name || '')
                  || /skid|exhaust|hub|mast|strut|tail-rotor|main-rotor|propeller/i.test(o.name || '')
                  || /main-rotor|tail-rotor|propeller/i.test(o.parent?.name || ''));
              const isPaint = !key.startsWith('boss') && !isGlass && !isMfd && !isCrewWear && !isMetalHardware
                && m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial
                && m.metalness < .55 && !(m.emissive?.getHex() > 0);
              let n;
              if (isPaint) {
                n = new THREE.MeshPhysicalMaterial({
                  color: m.color, map: m.map, normalMap: m.normalMap, normalScale: m.normalScale,
                  roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap, aoMap: m.aoMap,
                  aoMapIntensity: m.aoMapIntensity, emissive: m.emissive,
                  emissiveMap: m.emissiveMap,
                  emissiveIntensity: m.emissiveIntensity, roughness: .28,
                  metalness: .04, transparent: m.transparent,
                  opacity: m.opacity, side: m.side, vertexColors: m.vertexColors,
                  clearcoat: .78, clearcoatRoughness: .14, ior: 1.5, reflectivity: .68,
                });
                n.name = m.name;
                n.userData = { ...m.userData };
              } else {
                n = m.clone();
                if (isMetalHardware) {
                  n.metalness = Math.max(.80, m.metalness || 0);
                  n.roughness = Math.min(.28, Math.max(.18, m.roughness || .24));
                } else if (!isMfd && !isCrewWear) {
                  n.roughness = Math.max(.18, n.roughness);
                  n.metalness = Math.min(.7, n.metalness);
                }
              }

              if (key.startsWith('boss')) {
                finishBossMaterial(n, key, this.reflection);
                if (n.name === 'Enamel upper panels' || n.name === 'Identity stripe') {
                  bossArmorMats.push(n);
                }
              } else if (isMfd) {
                mfdMats.push(n);
              } else if (isGlass) {
                n.roughness = .16;
                n.metalness = .38;
                n.color?.multiplyScalar?.(.62);
                finishFlightGlass(n, this.reflection);
              } else if (!isCrewWear && !isMetalHardware) {
                if (finishAirframePaint(n)) {
                  if (n.isMeshPhysicalMaterial) {
                    n.clearcoat = .78;
                    n.clearcoatRoughness = .14;
                    n.roughness = .28;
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
      materials.forEach(m => saved.push(m.emissive?.clone()));

      for (const mat of materials) {
        if (mat.userData?.atlasPbr) {
          const unbind = bindAtlasSidecarPbr(mat, isDead);
          if (unbind) unbinders.push(unbind);
        }
      }

      // Attach shared PBR maps strictly in browser runtime (no-op in headless Node)
      // and never overwrite sidecar-mapped or embedded GLB textures.
      for (const mat of paintMats) {
        if (!mat.userData?.atlasPbr && !mat.normalMap) {
          unbinders.push(this._bindBrowserPbrMap('airframeNormal', isDead, tex => {
            if (mat.normalMap) return;
            mat.normalMap = tex;
            mat.normalScale.set(.55, .55);
            mat.needsUpdate = true;
          }));
        }
        if (!mat.userData?.atlasPbr && !mat.roughnessMap && !mat.aoMap) {
          unbinders.push(this._bindBrowserPbrMap('airframeOrm', isDead, tex => {
            if (mat.roughnessMap || mat.aoMap) return;
            mat.roughnessMap = tex;
            mat.aoMap = tex;
            mat.aoMapIntensity = .65;
            mat.needsUpdate = true;
          }));
        }
      }
      for (const mat of bossArmorMats) {
        if (!mat.userData?.atlasPbr && !mat.normalMap) {
          unbinders.push(this._bindBrowserPbrMap('bossArmorNormal', isDead, tex => {
            if (mat.normalMap) return;
            mat.normalMap = tex;
            mat.normalScale.set(.85, .85);
            mat.needsUpdate = true;
          }));
        }
        if (!mat.userData?.atlasPbr && !mat.roughnessMap && !mat.aoMap) {
          unbinders.push(this._bindBrowserPbrMap('bossArmorOrm', isDead, tex => {
            if (mat.roughnessMap || mat.aoMap) return;
            mat.roughnessMap = tex;
            mat.aoMap = tex;
            mat.aoMapIntensity = .85;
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
      model.scale.setScalar((key.startsWith('boss') ? 11 : key.startsWith('airplane') ? 9 : 8.8) / Math.max(size.x, size.z));
      model.updateMatrixWorld(true);

      if (!key.startsWith('boss')) {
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
            const rad = Math.max(.35, Math.min(isProp ? 1.35 : 3.9, Math.max(sz.x, sz.z) * .48));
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
      entry.texture.dispose();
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

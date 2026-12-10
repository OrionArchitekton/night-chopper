import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createSurfacePbrMaps } from './procedural-textures.js';
import { createTerrainSampler } from './terrain-mesh.js';

const TAU = Math.PI * 2;

function buildAshlarBastionGeometry() {
  // 24-sided coursed masonry tower drum with flared corbel cornice and battlements
  // Normalized around unit radius=1, height=1 (y in [-0.5, 0.5]) to match CylinderGeometry(1,1,1) instance scales
  const parts = [];

  const basePlinth = new THREE.CylinderGeometry(1.04, 1.10, 0.16, 24, 1);
  basePlinth.translate(0, -0.42, 0);
  parts.push(basePlinth);

  const mainDrum = new THREE.CylinderGeometry(0.97, 1.03, 0.72, 24, 3);
  mainDrum.translate(0, -0.01, 0);
  parts.push(mainDrum);

  const stringCourse = new THREE.CylinderGeometry(1.02, 1.02, 0.035, 24, 1);
  stringCourse.translate(0, 0.16, 0);
  parts.push(stringCourse);

  const corbel = new THREE.CylinderGeometry(1.08, 0.98, 0.08, 24, 1);
  corbel.translate(0, 0.38, 0);
  parts.push(corbel);

  const parapet = new THREE.CylinderGeometry(1.08, 1.08, 0.06, 24, 1);
  parapet.translate(0, 0.44, 0);
  parts.push(parapet);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const merlon = new THREE.BoxGeometry(0.32, 0.07, 0.16);
    merlon.rotateY(-a);
    merlon.translate(Math.sin(a) * 0.99, 0.495, Math.cos(a) * 0.99);
    parts.push(merlon);
  }

  for (const p of parts) {
    const count = p.attributes.position.count;
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const y = p.attributes.position.getY(i);
      const shade = 0.84 + 0.20 * Math.max(0, Math.min(1, y + 0.5));
      cols[i * 3] = shade;
      cols[i * 3 + 1] = shade * 0.98;
      cols[i * 3 + 2] = shade * 0.94;
    }
    p.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function buildIndustrialTankGeometry() {
  // 24-sided ribbed industrial pressure/cooling cylinder with structural hoops and crown manifold
  const parts = [];

  const pad = new THREE.CylinderGeometry(1.06, 1.08, 0.10, 24, 1);
  pad.translate(0, -0.45, 0);
  parts.push(pad);

  const shell = new THREE.CylinderGeometry(0.95, 0.99, 0.80, 24, 2);
  shell.translate(0, 0.0, 0);
  parts.push(shell);

  for (const ry of [-0.22, 0.04, 0.28]) {
    const hoop = new THREE.CylinderGeometry(1.01, 1.01, 0.03, 24, 1);
    hoop.translate(0, ry, 0);
    parts.push(hoop);
  }

  const dome = new THREE.SphereGeometry(0.95, 20, 8, 0, TAU, 0, Math.PI * 0.42);
  dome.scale(1, 0.22, 1);
  dome.translate(0, 0.39, 0);
  parts.push(dome);

  const vent = new THREE.CylinderGeometry(0.24, 0.28, 0.09, 16, 1);
  vent.translate(0, 0.46, 0);
  parts.push(vent);

  for (const p of parts) {
    const count = p.attributes.position.count;
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const y = p.attributes.position.getY(i);
      const shade = 0.80 + 0.24 * Math.max(0, Math.min(1, y + 0.5));
      cols[i * 3] = shade;
      cols[i * 3 + 1] = shade;
      cols[i * 3 + 2] = shade * 1.02;
    }
    p.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createVolcanoMagmaPool(ownedGeos, ownedMats, uTime) {
  const geo = new THREE.CircleGeometry(21.5, 48);
  geo.rotateX(-Math.PI / 2);
  ownedGeos.push(geo);

  const mat = new THREE.ShaderMaterial({
    name: 'VolcanoCrustedMagmaShader',
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      uTime
    },
    vertexShader: `
      varying vec2 vLocalXZ;
      varying vec3 vWorldPos;
      void main() {
        vLocalXZ = position.xz;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vLocalXZ;
      varying vec3 vWorldPos;

      float magmaHash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }

      float magmaNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(magmaHash(i), magmaHash(i + vec2(1.0, 0.0)), u.x),
          mix(magmaHash(i + vec2(0.0, 1.0)), magmaHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float magmaVoronoiCrack(vec2 x, float t) {
        vec2 n = floor(x);
        vec2 f = fract(x);
        float md1 = 8.0;
        float md2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            float hA = magmaHash(n + g);
            float hB = magmaHash(n + g + vec2(17.3, 9.1));
            vec2 o = 0.5 + 0.36 * sin(t * 0.35 + 6.2831 * vec2(hA, hB));
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < md1) {
              md2 = md1;
              md1 = d;
            } else if (d < md2) {
              md2 = d;
            }
          }
        }
        return sqrt(md2) - sqrt(md1);
      }

      void main() {
        float rad = length(vLocalXZ) / 21.5;
        if (rad > 1.0) discard;

        vec2 p = vLocalXZ * 0.24;
        float warpX = magmaNoise(p * 1.4 + vec2(uTime * 0.08, -uTime * 0.06)) - 0.5;
        float warpY = magmaNoise(p * 1.4 + vec2(-uTime * 0.07, uTime * 0.09)) - 0.5;
        vec2 warped = p + vec2(warpX, warpY) * 0.55;

        float edgeDist = magmaVoronoiCrack(warped, uTime);
        float fissure = 1.0 - smoothstep(0.02, 0.16, edgeDist);
        float coreVent = 1.0 - smoothstep(0.0, 0.42, rad);
        float pulse = 0.84 + 0.16 * sin(uTime * 2.6 - rad * 5.0);

        // Cooled dark ropy pahoehoe basalt plates over incandescent linear-HDR magma veins
        vec3 cooledCrust = mix(vec3(0.045, 0.038, 0.044), vec3(0.11, 0.085, 0.082), magmaNoise(warped * 3.8));
        vec3 redMagma = vec3(0.95, 0.19, 0.03);
        vec3 orangeCore = vec3(1.85, 0.72, 0.14);
        vec3 hotMelt = mix(redMagma, orangeCore, clamp(fissure * 0.78 + coreVent * 0.55, 0.0, 1.0)) * pulse;

        float meltMask = clamp(fissure * (1.0 - rad * 0.35) + coreVent * 0.48, 0.0, 1.0);
        vec3 col = mix(cooledCrust, hotMelt, meltMask);
        float rimFade = 1.0 - smoothstep(0.76, 1.0, rad);
        gl_FragColor = vec4(col, rimFade * 0.96);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  ownedMats.push(mat);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'studio-remaster-volcano-magma-pool';
  mesh.position.set(0, -3.14, 0);
  mesh.renderOrder = 1;
  return mesh;
}

function conformHazardRingToTerrain(ringMesh, hazardGroup, sampler, clearance = 0.28) {
  if (!ringMesh?.isMesh || !ringMesh.geometry || !sampler) return;
  const geo = ringMesh.geometry;
  if (!geo.userData.studioClonedForTerrain) {
    ringMesh.geometry = geo.clone();
    ringMesh.geometry.userData.studioClonedForTerrain = true;
    const pos = ringMesh.geometry.getAttribute('position');
    const baseXZ = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      baseXZ[i * 2] = pos.getX(i);
      baseXZ[i * 2 + 1] = pos.getZ(i);
    }
    ringMesh.geometry.userData.baseXZ = baseXZ;
  }
  const activeGeo = ringMesh.geometry;
  const baseXZ = activeGeo.userData.baseXZ;
  const hx = hazardGroup.position.x;
  const hy = hazardGroup.position.y;
  const hz = hazardGroup.position.z;
  const sx = ringMesh.scale.x || 1;
  const sz = ringMesh.scale.z || 1;
  const key = `${hx.toFixed(2)},${hy.toFixed(2)},${hz.toFixed(2)},${sx.toFixed(2)},${sz.toFixed(2)}`;
  if (ringMesh.userData._terrainConformKey === key) return;
  ringMesh.userData._terrainConformKey = key;
  ringMesh.position.y = 0;
  const pos = activeGeo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const wx = hx + baseXZ[i * 2] * sx;
    const wz = hz + baseXZ[i * 2 + 1] * sz;
    const gy = sampler.sample(wx, wz).y;
    const targetWorldY = (Number.isFinite(gy) ? gy : 1.2) + clearance;
    pos.setY(i, targetWorldY - hy);
  }
  pos.needsUpdate = true;
  activeGeo.computeBoundingSphere();
}

function retrofitStormOrFireTerrainRings(hazardGroup, sampler, ownedGeos) {
  if (!hazardGroup || !sampler || hazardGroup.userData?.studioTerrainRingWrapped) return false;
  hazardGroup.userData.studioTerrainRingWrapped = true;
  const boundary = hazardGroup.userData?.boundary;
  const heatRing = hazardGroup.userData?.heatRing;
  const origUpdate = hazardGroup.userData?.update?.bind(hazardGroup.userData);
  if (origUpdate) {
    hazardGroup.userData.update = (state, time, reduced) => {
      origUpdate(state, time, reduced);
      if (boundary?.visible) {
        conformHazardRingToTerrain(boundary, hazardGroup, sampler, 0.28);
        if (boundary.geometry?.userData?.studioClonedForTerrain && !ownedGeos.includes(boundary.geometry)) {
          ownedGeos.push(boundary.geometry);
        }
      }
      if (heatRing?.visible) {
        conformHazardRingToTerrain(heatRing, hazardGroup, sampler, 0.34);
        if (heatRing.geometry?.userData?.studioClonedForTerrain && !ownedGeos.includes(heatRing.geometry)) {
          ownedGeos.push(heatRing.geometry);
        }
      }
    };
  }
  return true;
}

function retrofitFireHazardVisual(hazardGroup, sampler, ownedGeos, ownedMats, uTime) {
  if (!hazardGroup || hazardGroup.userData?.studioVolumetricUpgraded) return false;
  hazardGroup.userData.studioVolumetricUpgraded = true;

  // Hide legacy 5-sided paper-cutout ConeGeometry spikes while keeping hazard update loop safe
  hazardGroup.traverse((node) => {
    if (node.isMesh && node.geometry?.parameters?.radialSegments === 5) {
      node.visible = false;
      node.userData.hiddenLegacySpike = true;
    }
  });

  // Conform hazard warning/scorch ring to local terrain elevation if sampler provided
  const desc = hazardGroup.userData?.descriptor;
  if (desc?.center && sampler) {
    const groundY = sampler.sample(desc.center.x, desc.center.z).y;
    if (Number.isFinite(groundY)) {
      hazardGroup.userData.groundSurfaceY = groundY;
    }
  }

  // Add smooth multi-lobed volumetric plasma/ash plume column driven by uTime
  const plumeGeo = new THREE.CylinderGeometry(0.45, 1.15, 1.0, 20, 4, true);
  plumeGeo.translate(0, 0.5, 0);
  ownedGeos.push(plumeGeo);

  const plumeMat = new THREE.ShaderMaterial({
    name: 'VolumetricThermalBurstPlume',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uTime,
      uIntensity: { value: 0.45 }
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec3 p = position;
        float sway = sin(uTime * 4.5 + p.y * 5.2) * 0.14 * p.y;
        p.x += sway;
        p.z += cos(uTime * 3.8 + p.y * 4.6) * 0.12 * p.y;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vViewDir = normalize(-mv.xyz);
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float facing = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.35);
        float turbA = sin(vUv.x * 18.8495 + vUv.y * 9.0 - uTime * 7.5) * 0.5 + 0.5;
        float turbB = cos(vUv.x * 31.4159 - vUv.y * 14.0 - uTime * 10.2) * 0.5 + 0.5;
        float wisp = smoothstep(0.18, 0.88, turbA * 0.62 + turbB * 0.38);
        float vert = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        vec3 baseFire = mix(vec3(1.45, 0.58, 0.12), vec3(0.68, 0.14, 0.03), vUv.y);
        float alpha = facing * wisp * vert * uIntensity;
        gl_FragColor = vec4(baseFire, alpha);
      }
    `
  });
  ownedMats.push(plumeMat);

  const radius = desc?.radius ?? 12;
  const plumeGroup = new THREE.Group();
  plumeGroup.name = 'studio-volumetric-fire-plumes';
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    const r = i === 0 ? 0 : radius * 0.34;
    const m = new THREE.Mesh(plumeGeo, plumeMat);
    m.position.set(Math.cos(a) * r, 0.15, Math.sin(a) * r);
    m.scale.set(radius * (i === 0 ? 0.34 : 0.22), i === 0 ? 9.5 : 6.2, radius * (i === 0 ? 0.34 : 0.22));
    plumeGroup.add(m);
  }
  hazardGroup.add(plumeGroup);

  const origUpdate = hazardGroup.userData?.update?.bind(hazardGroup.userData);
  if (origUpdate) {
    hazardGroup.userData.update = (state, time, reduced) => {
      origUpdate(state, time, reduced);
      hazardGroup.traverse((n) => {
        if (n.userData?.hiddenLegacySpike) n.visible = false;
      });
      const active = state?.phase === 'active' || state?.phase === 'burst';
      const warn = state?.phase === 'warning' || (state?.progress ?? 0) > 0.05;
      plumeGroup.visible = Boolean(active || warn);
      plumeMat.uniforms.uIntensity.value = active ? 0.72 : warn ? 0.24 : 0.0;
    };
  }
  return true;
}

function cullOverlappingLegacyWindows(world, kind) {
  if (!world?.group) return 0;
  // Collect building footprints that already carry PBR relief facades or authored shells
  const hasPbrFacades = Boolean(
    world.buildingFacades ||
    world.group.children.some((c) => /facade|citadel|stormbreak/i.test(c.name || ''))
  );
  if (!hasPbrFacades) return 0;

  const footprints = [];
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();

  const bMesh = world.group.getObjectByName('box:building');
  if (bMesh?.isInstancedMesh) {
    for (let i = 0; i < bMesh.count; i++) {
      bMesh.getMatrixAt(i, m4);
      m4.decompose(pos, quat, scl);
      footprints.push({
        x: pos.x,
        z: pos.z,
        hw: Math.abs(scl.x) * 0.5 + 1.15,
        hd: Math.abs(scl.z) * 0.5 + 1.15,
        topY: pos.y + Math.abs(scl.y) * 0.5 + 1.0
      });
    }
  }
  if (kind === 'citadel') {
    // Central Dawn Citadel bastion & Gothic gatehouse envelope
    footprints.push({ x: 0, z: -30, hw: 24, hd: 22, topY: 38 });
  }
  if (!footprints.length) return 0;

  let culled = 0;
  for (const winBatch of ['box:window', 'box:warm']) {
    const inst = world.group.getObjectByName(winBatch);
    if (!inst?.isInstancedMesh || inst.count === 0) continue;
    let write = 0;
    const tmpColor = new THREE.Color();
    const hasColor = Boolean(inst.instanceColor);
    for (let i = 0; i < inst.count; i++) {
      inst.getMatrixAt(i, m4);
      m4.decompose(pos, quat, scl);
      const overlapsBuilding = footprints.some(
        (fp) => Math.abs(pos.x - fp.x) <= fp.hw && Math.abs(pos.z - fp.z) <= fp.hd && pos.y <= fp.topY
      );
      if (overlapsBuilding) {
        culled++;
        continue;
      }
      if (write !== i) {
        inst.setMatrixAt(write, m4);
        if (hasColor) {
          inst.getColorAt(i, tmpColor);
          inst.setColorAt(write, tmpColor);
        }
      }
      write++;
    }
    if (write !== inst.count) {
      inst.count = write;
      inst.visible = write > 0;
      inst.instanceMatrix.needsUpdate = true;
      if (hasColor) inst.instanceColor.needsUpdate = true;
    }
  }
  return culled;
}

/**
 * Retrofits arcade UFO saucer / raw cyan triangle enemy visuals into grounded
 * gunmetal SAR EW twin-ducted rotorcraft and tactical sensor pods (GFX-018).
 */
export function retrofitEnemyVisual(mesh, enemyType, compatibility = false) {
  if (!mesh || compatibility || mesh.userData?.studioEnemyRetrofitted) return mesh;
  mesh.userData.studioEnemyRetrofitted = true;

  // Replace unshaded raw cyan pyramid/triangle basic materials with gunmetal + amber/crimson optic lenses
  mesh.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const mat = node.material;
    if (mat.isMeshBasicMaterial && mat.color) {
      const hex = mat.color.getHex();
      // Convert raw cyan geometric cones/triangles into tactical amber/crimson warning strobes
      if ((hex === 0x00ffff || hex === 0x7ef6ff || hex === 0x6ef5ee || hex === 0x88f4ff) && node.geometry?.type === 'ConeGeometry') {
        mat.color.set('#ff9642');
      }
    }
  });

  if (enemyType === 'shield') {
    // Hide flat flying-saucer disc rings and attach a grounded gunmetal coaxial twin-ducted EW shroud
    mesh.traverse((node) => {
      if (node.isMesh && node.geometry?.type === 'CylinderGeometry') {
        const p = node.geometry.parameters;
        if (p && Math.max(p.radiusTop ?? 0, p.radiusBottom ?? 0) > (p.height ?? 1) * 1.6) {
          node.visible = false;
        }
      }
    });

    const ewGroup = new THREE.Group();
    ewGroup.name = 'studio-ew-rotorcraft';
    const hullGeo = new THREE.BoxGeometry(1.35, 0.62, 2.35);
    const ductGeo = new THREE.TorusGeometry(0.78, 0.13, 8, 20);
    ductGeo.rotateX(Math.PI / 2);
    const radomeGeo = new THREE.SphereGeometry(0.44, 14, 10);
    radomeGeo.scale(1, 0.52, 1);

    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: '#344450',
      roughness: 0.36,
      metalness: 0.68
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#d97a38',
      roughness: 0.42,
      metalness: 0.28
    });
    const lensMat = new THREE.MeshBasicMaterial({
      color: '#ff6e48',
      toneMapped: false
    });

    const hull = new THREE.Mesh(hullGeo, gunmetalMat);
    const ductL = new THREE.Mesh(ductGeo, gunmetalMat);
    ductL.position.set(-1.12, 0.08, 0);
    const ductR = new THREE.Mesh(ductGeo, gunmetalMat);
    ductR.position.set(1.12, 0.08, 0);
    const radome = new THREE.Mesh(radomeGeo, trimMat);
    radome.position.set(0, 0.44, -0.15);
    const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lensMat);
    strobe.position.set(0, -0.36, 0.85);

    ewGroup.add(hull, ductL, ductR, radome, strobe);
    mesh.add(ewGroup);

    const prevDispose = mesh.userData.dispose;
    mesh.userData.dispose = () => {
      hullGeo.dispose();
      ductGeo.dispose();
      radomeGeo.dispose();
      strobe.geometry.dispose();
      gunmetalMat.dispose();
      trimMat.dispose();
      lensMat.dispose();
      ewGroup.removeFromParent();
      prevDispose?.();
    };
  }

  return mesh;
}

function createHelipadScorchDecals(world, mission, ownedGeos, ownedMats, ownedTex, ownedInstanced) {
  const pads = [];
  const base = mission?.base ?? world?.base;
  if (base && Number.isFinite(base.x) && Number.isFinite(base.z)) {
    pads.push({ x: base.x, y: (base.y ?? 1.5) + 0.032, z: base.z, r: 5.8 });
  }
  const sites = world?.rescueSites ?? mission?.sites ?? [];
  for (const s of sites) {
    if (s?.platform || !Number.isFinite(s?.x) || !Number.isFinite(s?.z)) continue;
    pads.push({ x: s.x, y: (s.y ?? 2.0) + 0.032, z: s.z, r: 3.85 });
  }
  if (!pads.length) return null;

  const size = 64;
  const bytes = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    const v = ((py + 0.5) / size) * 2 - 1;
    for (let px = 0; px < size; px++) {
      const u = ((px + 0.5) / size) * 2 - 1;
      const r = Math.hypot(u, v);
      const ang = Math.atan2(v, u);
      const streak = 0.78 + 0.22 * Math.sin(ang * 6.0 + r * 5.0) * Math.cos(ang * 3.0 - r * 3.5);
      const centerOil = Math.exp(-r * r * 5.2) * 0.52;
      const skidRing = Math.exp(-Math.pow((r - 0.56) * 4.4, 2)) * 0.36;
      const fade = Math.max(0, 1 - Math.max(0, (r - 0.72) / 0.28));
      const alpha = Math.round(Math.min(1, (centerOil + skidRing) * streak * fade) * 255);
      const idx = (py * size + px) * 4;
      bytes[idx] = 22;
      bytes[idx + 1] = 24;
      bytes[idx + 2] = 28;
      bytes[idx + 3] = alpha;
    }
  }
  const tex = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  ownedTex.push(tex);

  const geo = new THREE.PlaneGeometry(2, 2);
  geo.rotateX(-Math.PI / 2);
  ownedGeos.push(geo);

  const mat = new THREE.MeshBasicMaterial({
    name: 'StudioHelipadExhaustScorchMat',
    map: tex,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2
  });
  ownedMats.push(mat);

  const inst = new THREE.InstancedMesh(geo, mat, pads.length);
  inst.name = 'studio-helipad-scorch-decals';
  inst.renderOrder = 1;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, i * 1.17, 0);
    dummy.scale.set(p.r, 1, p.r);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  ownedInstanced.push(inst);
  return inst;
}

function createHolidayBaseLights(world, mission, ownedGeos, ownedMats, ownedInstanced, uTime) {
  const base = mission?.base ?? world?.base;
  if (!base || !Number.isFinite(base.x) || !Number.isFinite(base.z)) return null;
  const kind = mission?.mapKind ?? world?.mapKind ?? 'harbor';
  const bx = base.x;
  const by = base.y ?? 1.5;
  const bz = base.z;
  const hz = bz - (kind === 'canal' ? 10 : 4);

  const points = [];
  // HDR linear colors (> 1.0) so UnrealBloom adds a warm festive halo around each bulb
  const palette = [
    new THREE.Color(2.4, 0.35, 0.42),
    new THREE.Color(0.28, 2.25, 0.85),
    new THREE.Color(2.55, 1.95, 0.42),
    new THREE.Color(0.42, 2.15, 2.65),
    new THREE.Color(2.45, 1.05, 0.32),
  ];
  const pushArc = (x0, y0, z0, x1, y1, z1, count, sag = 0.28) => {
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const drop = Math.sin(t * Math.PI) * sag;
      points.push({
        x: x0 + (x1 - x0) * t,
        y: y0 + (y1 - y0) * t - drop,
        z: z0 + (z1 - z0) * t,
        scale: 1.0,
      });
    }
  };

  if (kind === 'islands') {
    // Stage 3 Home Base is an aircraft carrier at sea: trim flight deck rails & island tower (zero ocean overhang)
    const deckY = by + 0.58;
    pushArc(bx - 10.2, deckY, bz - 12.5, bx - 10.2, deckY, bz + 12.5, 16, 0.16);
    pushArc(bx + 10.2, deckY, bz - 12.5, bx + 10.2, deckY, bz + 12.5, 16, 0.16);
    pushArc(bx - 10.2, deckY, bz - 12.5, bx + 10.2, deckY, bz - 12.5, 10, 0.14);
    pushArc(bx - 10.2, deckY, bz + 12.5, bx + 10.2, deckY, bz + 12.5, 10, 0.14);
    points.push({ x: bx + 8.6, y: by + 6.4, z: bz + 1.5, scale: 2.1, color: new THREE.Color(2.9, 2.45, 0.9) });
  } else {
    // Hangar roofline eaves (front facing pad + side gables + top beacon star)
    pushArc(bx - 11.75, 7.82, hz - 9.4, bx - 11.75, 7.82, hz + 9.4, 18, 0.34);
    pushArc(bx - 22.15, 7.82, hz - 9.4, bx - 11.75, 7.82, hz - 9.4, 9, 0.22);
    pushArc(bx - 22.15, 7.82, hz + 9.4, bx - 11.75, 7.82, hz + 9.4, 9, 0.22);
    pushArc(bx - 11.82, 6.82, hz - 6.1, bx - 11.82, 6.82, hz + 6.1, 10, 0.24);

    // Home Base helipad apron festive perimeter garland
    const padCount = 24;
    for (let i = 0; i < padCount; i++) {
      const a = (i / padCount) * Math.PI * 2;
      const r = 10.6;
      const scallop = Math.abs(Math.sin(a * 4.0)) * 0.22;
      points.push({
        x: bx + Math.cos(a) * r,
        y: by + 0.68 + scallop,
        z: bz + Math.sin(a) * r,
        scale: 0.96,
      });
    }

    // Festive glowing golden star perched on the Hangar roof corner
    points.push({ x: bx - 12.1, y: 8.9, z: hz + 8.6, scale: 2.3, color: new THREE.Color(2.9, 2.45, 0.9) });
  }

  // Also string festive garlands around rooftop rescue helipad parapets so Hangar & flight skyline sparkle
  const sites = world?.rescueSites ?? mission?.sites ?? [];
  for (const s of sites) {
    if (s?.platform || !Number.isFinite(s?.x) || !Number.isFinite(s?.z)) continue;
    const sy = (s.y ?? 2.0) + 0.78;
    const ringCount = 14;
    const sr = 5.1;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2;
      points.push({
        x: s.x + Math.cos(a) * sr,
        y: sy + Math.abs(Math.sin(a * 3.0)) * 0.18,
        z: s.z + Math.sin(a) * sr,
        scale: 1.0,
      });
    }
  }

  const geo = new THREE.SphereGeometry(0.32, 8, 6);
  ownedGeos.push(geo);

  const mat = new THREE.MeshBasicMaterial({
    name: 'StudioHolidayLightsMat',
    color: new THREE.Color(1, 1, 1),
    toneMapped: false,
  });
  ownedMats.push(mat);

  const inst = new THREE.InstancedMesh(geo, mat, points.length);
  inst.name = 'studio-holiday-lights';
  inst.frustumCulled = false;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    dummy.position.set(pt.x, pt.y, pt.z);
    dummy.rotation.set(0, i * 0.4, 0);
    dummy.scale.setScalar(pt.scale);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    inst.setColorAt(i, pt.color || palette[i % palette.length]);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  ownedInstanced.push(inst);
  return inst;
}

export function createStudioGraphicsRemaster(world, mission, options = {}) {
  const kind = mission?.mapKind ?? world?.mapKind ?? 'harbor';
  const compatibility = Boolean(options?.compatibility);
  const group = new THREE.Group();
  group.name = `studio-graphics-remaster-${kind}`;

  const ownedGeos = [];
  const ownedMats = [];
  const ownedTex = [];
  const ownedInstanced = [];
  const hiddenBlobTreeBatches = [];
  const uTime = { value: 0 };
  const stats = {
    replacedTowerCount: 0,
    culledWindowOverlays: 0,
    retiredBlobTreeBatches: 0,
    volcanoMagmaPool: false,
    retrofittedFireHazards: 0,
    drawCalls: 0
  };

  if (!compatibility && world?.group) {
    // 0. GFX-015: Retire legacy icosahedral/cone blob tree batches on HIGH/MEDIUM tiers
    //    where wind-animated foliage-cards canopy renders (restored dynamically if switched to LOW).
    const hideBlobTrees = options?.quality !== 'low';
    for (const treeBatchName of ['sphere:tree', 'cone:tree', 'coniferSnow:snow', 'coniferSnow:tree']) {
      const treeBatch = world.group.getObjectByName(treeBatchName);
      if (treeBatch) {
        hiddenBlobTreeBatches.push(treeBatch);
        treeBatch.visible = !hideBlobTrees;
        if (hideBlobTrees) stats.retiredBlobTreeBatches++;
      }
    }
    // 1. GFX-012: Purge legacy box:window / box:warm slabs overlapping PBR/authored facades
    stats.culledWindowOverlays = cullOverlappingLegacyWindows(world, kind);

    // 2. GFX-005: Replace untextured cylinder:stone castle towers & flat industrial tanks with PBR geometry
    const rawCyl = world.group.getObjectByName('cylinder:stone');
    if (rawCyl?.isInstancedMesh && rawCyl.count > 0) {
      rawCyl.visible = false;
      const isCitadel = kind === 'citadel';
      const towerGeo = isCitadel ? buildAshlarBastionGeometry() : buildIndustrialTankGeometry();
      ownedGeos.push(towerGeo);

      const pbr = createSurfacePbrMaps(isCitadel ? 'stone' : 'metal', 128, 3);
      ownedTex.push(pbr.normalMap, pbr.roughnessMap);

      const towerMat = new THREE.MeshStandardMaterial({
        name: isCitadel ? 'StudioAshlarBastionMat' : 'StudioIndustrialTankMat',
        color: isCitadel ? '#b8af98' : '#6c7780',
        vertexColors: true,
        roughness: isCitadel ? 0.86 : 0.48,
        metalness: isCitadel ? 0.04 : 0.42,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(0.72, 0.72),
        roughnessMap: pbr.roughnessMap
      });
      ownedMats.push(towerMat);

      const towerInst = new THREE.InstancedMesh(towerGeo, towerMat, rawCyl.count);
      towerInst.name = 'studio-remaster-towers';
      towerInst.castShadow = true;
      towerInst.receiveShadow = true;
      const m4 = new THREE.Matrix4();
      const col = new THREE.Color();
      for (let i = 0; i < rawCyl.count; i++) {
        rawCyl.getMatrixAt(i, m4);
        towerInst.setMatrixAt(i, m4);
        if (rawCyl.instanceColor) {
          rawCyl.getColorAt(i, col);
          towerInst.setColorAt(i, col);
        }
      }
      towerInst.instanceMatrix.needsUpdate = true;
      if (towerInst.instanceColor) towerInst.instanceColor.needsUpdate = true;
      towerInst.computeBoundingSphere();
      ownedInstanced.push(towerInst);
      group.add(towerInst);
      stats.replacedTowerCount = rawCyl.count;
      stats.drawCalls++;
    }

    // 3. GFX-029: Stage 10 Volcano black-crust cracked magma caldera pool
    if (kind === 'volcano') {
      const magmaPool = createVolcanoMagmaPool(ownedGeos, ownedMats, uTime);
      group.add(magmaPool);
      stats.volcanoMagmaPool = true;
      stats.drawCalls++;
    }

    // 3b. GFX-042: Weathered helipad oil/exhaust scorch ring decals under H markings
    const scorchDecals = createHelipadScorchDecals(world, mission, ownedGeos, ownedMats, ownedTex, ownedInstanced);
    if (scorchDecals) {
      group.add(scorchDecals);
      stats.helipadScorchCount = scorchDecals.count;
      stats.drawCalls++;
    }

    // 4. GFX-025 & GFX-029: Conform storm/fire warning rings to local terrain slopes & replace 5-sided fire cones
    if (options?.mapHazardModels?.values) {
      const sampler = createTerrainSampler(mission, world.obstacles ?? []);
      for (const hm of options.mapHazardModels.values()) {
        const hKind = hm?.userData?.descriptor?.kind || hm?.userData?.hazardKind;
        if (hKind === 'fire') {
          if (retrofitFireHazardVisual(hm, sampler, ownedGeos, ownedMats, uTime)) {
            stats.retrofittedFireHazards++;
          }
          retrofitStormOrFireTerrainRings(hm, sampler, ownedGeos);
        } else if (hKind === 'storm') {
          if (retrofitStormOrFireTerrainRings(hm, sampler, ownedGeos)) {
            stats.retrofittedStormRings = (stats.retrofittedStormRings || 0) + 1;
          }
        }
      }
    }
  }

  // Festive Holiday Base & Rescue Helipad Lights (toggleable via settings.holidayLights)
  let holidayLightsMesh = null;
  if (!compatibility) {
    holidayLightsMesh = createHolidayBaseLights(world, mission, ownedGeos, ownedMats, ownedInstanced, uTime);
    if (holidayLightsMesh) {
      holidayLightsMesh.visible = Boolean(options?.holidayLights);
      group.add(holidayLightsMesh);
      stats.holidayLightCount = holidayLightsMesh.count;
    }
  }

  let disposed = false;
  function update(time = 0, settings = {}) {
    if (disposed) return;
    uTime.value = settings?.reduceMotion ? 0 : (Number.isFinite(time) ? time : 0);
    if (holidayLightsMesh) {
      const showHoliday = Boolean(settings?.holidayLights);
      holidayLightsMesh.visible = showHoliday;
      if (showHoliday && holidayLightsMesh.material?.color) {
        const pulse = settings?.reduceMotion ? 1.0 : (0.90 + 0.16 * Math.sin(uTime.value * 2.8));
        holidayLightsMesh.material.color.setScalar(pulse);
      }
    }
    if (hiddenBlobTreeBatches.length) {
      const showLegacyLowTrees = settings?.quality === 'low';
      for (const b of hiddenBlobTreeBatches) b.visible = showLegacyLowTrees;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const im of ownedInstanced) im.dispose();
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMats) m.dispose();
    for (const t of ownedTex) t.dispose();
    group.clear();
    group.removeFromParent();
  }

  group.userData = { stats, update, dispose };
  return { group, stats, update, dispose };
}

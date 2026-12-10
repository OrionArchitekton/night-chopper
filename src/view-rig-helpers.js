import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HEIGHT_FOG_FACTOR_GLSL } from './mission-height-fog.js';
import { DEPTH_READER_LAYER, syncSharedDepth } from './post-effects.js';
import { upgradeDestructibleMesh } from './living-world-props.js';
import { resetComposerFrameBuffers } from './engine/gpu-lifecycle.js';

let heightFogInstalled = false;

export function installHeightFog() {
  if (heightFogInstalled) return;
  heightFogInstalled = true;
  THREE.ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
\tvarying float vFogDepth;
\tvarying float vFogWorldY;
#endif
`;
  THREE.ShaderChunk.fog_vertex = `
#ifdef USE_FOG
\tvFogDepth = - mvPosition.z;
\tvFogWorldY = cameraPosition.y + dot( viewMatrix[ 1 ].xyz, mvPosition.xyz );
#endif
`;
  THREE.ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
\tuniform vec3 fogColor;
\tvarying float vFogDepth;
\tvarying float vFogWorldY;
\t#ifdef FOG_EXP2
\t\tuniform float fogDensity;
\t#else
\t\tuniform float fogNear;
\t\tuniform float fogFar;
\t#endif
#endif
`;
  THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
\t#ifdef FOG_EXP2
${HEIGHT_FOG_FACTOR_GLSL}
\t#else
\t\tfloat fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
\t#endif
\tvec3 flightFogColor = fogColor;
\t#ifdef TONE_MAPPING
\t\t// Three r180 uploads fogColor in linear-sRGB. Tone-map and encode once
\t\t// on the direct-render path; inside EffectComposer TONE_MAPPING is off.
\t\tflightFogColor = linearToOutputTexel( vec4( toneMapping( fogColor ), 1.0 ) ).rgb;
\t#endif
\tgl_FragColor.rgb = mix( gl_FragColor.rgb, flightFogColor, fogFactor );
#endif
`;
}

export function createAircraftContactShadow() {
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + .5) / size * 2 - 1, dy = (y + .5) / size * 2 - 1;
    const r2 = dx * dx + dy * dy;
    const opacity = Math.exp(-r2 * 2.4) * Math.pow(Math.max(0, 1 - r2), 1.2);
    const i = (y * size + x) * 4, a = Math.round(opacity * 255);
    data[i] = data[i + 1] = data[i + 2] = a; data[i + 3] = 255;
  }
  const alphaMap = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  alphaMap.minFilter = alphaMap.magFilter = THREE.LinearFilter;
  alphaMap.needsUpdate = true;
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(4.8, 32), new THREE.MeshBasicMaterial({
    color: '#020914', transparent: true, opacity: .3, alphaMap, depthWrite: false
  }));
  shadow.name = 'Soft aircraft contact shadow';
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}

export function detectSoftwareRenderer(renderer) {
  try {
    const gl = renderer?.getContext?.(); if (!gl) return true;
    const ext = gl.getExtension?.('WEBGL_debug_renderer_info');
    const info = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return /swiftshader|llvmpipe|software|mesa offscreen/i.test(String(info || ''));
  } catch { return false; }
}

export function hasHighEffectsQueryFlag() {
  try {
    const raw = globalThis.location?.search || '';
    return typeof URLSearchParams === 'function' && new URLSearchParams(raw).get('highEffects') === '1';
  } catch {
    return false;
  }
}

export function reviewsHighEffects(view) {
  return Boolean(view.highEffectsReview || hasHighEffectsQueryFlag());
}

export function usesBloom(view) {
  return Boolean(view.composer && view.bloomPass?.enabled && !view.compatibility && (!view.isSoftwareGl || reviewsHighEffects(view)));
}

export function drawFlightFrame(view) {
  const composed = usesBloom(view);
  view.world?.setComposerHdrMode?.(composed);
  if (composed) {
    view.syncComposerDepthUniforms?.();
    view.contactShadowPass?.setSunDirection?.(view._sunOffset, view.camera);
    resetComposerFrameBuffers(view.composer);
    view.composer.render();
  } else {
    syncSharedDepth(null);
    view.camera?.layers?.enable?.(DEPTH_READER_LAYER);
    view.renderer?.render?.(view.scene, view.camera);
  }
}

export function disposePostProcessing(view) {
  syncSharedDepth(null);
  view.bloomPass?.materialHighPassFilter.dispose();
  view.bloomPass?.dispose();
  view.depthAoPass?.dispose?.();
  view.contactShadowPass?.dispose?.();
  view.mainDepthTexture?.dispose?.();
  view.smaaPass?.dispose?.();
  view.gradePass?.material?.dispose?.();
  view.gradePass?.dispose?.();
  view.outputPass?.dispose();
  view.renderPass?.dispose();
  view.composer?.dispose();
  view.renderPass = view.depthAoPass = view.contactShadowPass = view.mainDepthTexture = view.bloomPass = view.smaaPass = view.gradePass = view.outputPass = view.composer = null;
}

export function mergeStaticMeshParts(parts, { keepVertexColors = false } = {}) {
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _e = new THREE.Euler();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const _c = new THREE.Color();
  const geos = parts.map(({ geo, pos, rot, scale, color = '#ffffff' }) => {
    const owned = geo.index ? geo.toNonIndexed() : geo;
    if (owned !== geo) geo.dispose();
    for (const attrName of Object.keys(owned.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
        owned.deleteAttribute(attrName);
      }
    }
    _p.set(...(pos ?? [0, 0, 0]));
    _e.set(...(rot ?? [0, 0, 0]));
    _q.setFromEuler(_e);
    _s.set(...(scale ?? [1, 1, 1]));
    _m.compose(_p, _q, _s);
    owned.applyMatrix4(_m);
    if (keepVertexColors) {
      const count = owned.attributes.position.count;
      const rgb = new Float32Array(count * 3);
      _c.set(color);
      for (let i = 0; i < count; i++) _c.toArray(rgb, i * 3);
      owned.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    }
    return owned;
  });
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) throw new Error('Failed to merge static destructible mesh parts');
  return merged;
}

export function createDestructibleMesh(kind = 'fuel', opts = {}) {
  const group = new THREE.Group();
  const isCapacitor = kind === 'capacitor', isCryo = kind === 'cryo', isRadar = kind === 'radar';
  const bodyColor = isRadar ? '#2f3747' : isCryo ? '#287c96' : isCapacitor ? '#2b5d7a' : '#c94b35';
  const trimColor = isRadar ? '#8fa4bf' : isCryo ? '#8fd8e6' : isCapacitor ? '#6cb8d4' : '#d99546';
  const tetherColor = isRadar ? '#566378' : isCryo ? '#5a8d9e' : isCapacitor ? '#4e7f98' : '#5c6d78';
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: .36, metalness: .58 });
  const trimMat = isRadar ? new THREE.MeshStandardMaterial({ color: trimColor, roughness: .38, metalness: .52 }) : null;
  const glowMat = new THREE.MeshBasicMaterial({ color: isRadar ? '#ff66d9' : isCryo ? '#aefaff' : isCapacitor ? '#79f6ff' : '#ffba6b', toneMapped: false });
  const supportMat = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: .46, metalness: .62 });
  const markPrim = m => { m.userData.primitiveSilo = true; return m; };
  const primParts = [
    { geo: new THREE.CylinderGeometry(1.14, 1.14, 2.45, 14), color: bodyColor },
    { geo: new THREE.SphereGeometry(1.13, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), pos: [0, 1.22, 0], scale: [1, .52, 1], color: '#1d2b38' },
    { geo: new THREE.SphereGeometry(1.13, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), pos: [0, -1.22, 0], scale: [1, .48, 1], color: '#1d2b38' },
    { geo: new THREE.TorusGeometry(1.2, .09, 6, 16), pos: [0, -.35, 0], rot: [Math.PI / 2, 0, 0], color: trimColor },
    { geo: new THREE.TorusGeometry(1.2, .09, 6, 16), pos: [0, 1.05, 0], rot: [Math.PI / 2, 0, 0], color: trimColor }
  ];
  const band = markPrim(new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, .36, 14), glowMat)); band.position.y = .42;
  if (isRadar) {
    const dishGroup = new THREE.Group();
    dishGroup.position.y = 2.05;
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.05, 14, 10, 0, Math.PI * 2, 0, Math.PI * .42), trimMat);
    dish.rotation.x = Math.PI * .38;
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .95, 6), glowMat);
    feed.rotation.x = Math.PI * .38;
    feed.position.set(0, .42, .38);
    dishGroup.add(dish, feed);
    group.add(dishGroup);
    group.userData.dish = dishGroup;
  } else if (isCapacitor) {
    const coils = markPrim(new THREE.Mesh(mergeStaticMeshParts(
      [-.78, .02, .82].map(y => ({ geo: new THREE.TorusGeometry(1.38, .08, 6, 16), pos: [0, y, 0], rot: [Math.PI / 2, 0, 0] }))
    ), glowMat));
    group.add(coils);
  } else if (isCryo) {
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      primParts.push({ geo: new THREE.BoxGeometry(.16, 2.1, .42), pos: [Math.cos(a) * 1.24, 0, Math.sin(a) * 1.24], rot: [0, -a, 0], color: trimColor });
    }
  } else {
    for (const side of [-1, 1]) {
      primParts.push({ geo: new THREE.CylinderGeometry(.14, .14, 2.5, 8), pos: [side * 1.26, 0, 0], color: trimColor });
    }
  }
  const primBody = markPrim(new THREE.Mesh(mergeStaticMeshParts(primParts, { keepVertexColors: true }), bodyMat));
  const beacon = new THREE.Group(); beacon.position.y = isRadar ? 3.25 : 2.28;
  const beaconMesh = new THREE.Mesh(mergeStaticMeshParts([
    { geo: new THREE.OctahedronGeometry(.46, 0) },
    { geo: new THREE.TorusGeometry(.72, .055, 5, 14), rot: [Math.PI / 2, 0, 0] }
  ]), glowMat);
  beacon.add(beaconMesh);
  const supportParts = [
    { geo: new THREE.CylinderGeometry(.26, .42, 16.4, 6), pos: [0, -9.5, 0], color: tetherColor }
  ];
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    supportParts.push({
      geo: new THREE.CylinderGeometry(.11, .15, 16.2, 6),
      pos: [Math.cos(a) * .82, -9.5, Math.sin(a) * .82],
      rot: [-Math.sin(a) * .04, 0, Math.cos(a) * .04],
      color: '#1d2b38'
    });
  }
  supportParts.push(
    { geo: new THREE.CylinderGeometry(.95, 1.45, .9, 8), pos: [0, -16.05, 0], color: '#1d2b38' },
    { geo: new THREE.CylinderGeometry(1.6, 1.75, .38, 8), pos: [0, -16.65, 0], color: '#1d2b38' },
    { geo: new THREE.CylinderGeometry(.76, .88, .45, 8), pos: [0, -1.72, 0], color: isRadar ? '#ff66d9' : isCryo ? '#aefaff' : isCapacitor ? '#79f6ff' : '#ffba6b' }
  );
  const supportMesh = new THREE.Mesh(mergeStaticMeshParts(supportParts, { keepVertexColors: true }), supportMat);
  group.add(primBody, band, beacon, supportMesh);
  let disposed = false;
  const cleanups = [];
  group.userData.beacon = beacon;
  group.userData.band = band;
  group.userData.glowMat = glowMat;
  group.userData.baseGlow = glowMat.color.clone();
  group.userData.atlasReady = upgradeDestructibleMesh(group, kind, {
    loader: opts.loader,
    isDisposed: () => disposed,
    onCleanup: fn => cleanups.push(fn),
  });
  group.userData.dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const fn of cleanups.splice(0)) { try { fn(); } catch {} }
    const geometries = new Set(), materials = new Set(), textures = new Set();
    group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) geometries.add(o.geometry); for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) { materials.add(m); for (const value of Object.values(m)) if (value?.isTexture) textures.add(value); } });
    textures.forEach(t => t.dispose()); geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
    group.removeFromParent();
  };
  return group;
}

export const disposeModel = group => {
  if (!group) return;
  if (group.userData?.dispose) { group.userData.dispose(); return; }
  const geometries = new Set(), materials = new Set(), textures = new Set();
  group.traverse(o => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) geometries.add(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      materials.add(m);
      for (const value of Object.values(m)) if (value?.isTexture) textures.add(value);
    }
  });
  textures.forEach(t => t.dispose());
  geometries.forEach(g => g.dispose());
  materials.forEach(m => m.dispose());
  group.removeFromParent();
};

export const trackHeading = site => {
  const path = site.platform?.path;
  if (!path || path.length < 2) return 0;
  return Math.atan2(path[1].x - path[0].x, -(path[1].z - path[0].z));
};

export const initialHazard = d => {
  const angle = d.kind === 'cargo' ? (d.fromAngle ?? 0) : d.path?.length > 1 ? Math.atan2(d.path[1].x - d.path[0].x, -(d.path[1].z - d.path[0].z)) : 0;
  const p = d.kind === 'cargo' ? { x: d.anchor.x + Math.sin(angle) * d.arm, z: d.anchor.z - Math.cos(angle) * d.arm } : d.path?.[0] ?? d.center ?? { x: 0, z: 0 };
  return { ...d, ...p, y: 18, angle, phase: 'idle', phaseProgress: 0, vx: 0, vz: 0 };
};

export const createRescueLock = () => {
  const group = new THREE.Group();
  const amber = new THREE.MeshBasicMaterial({ color: '#ffba6b', transparent: true, opacity: .92, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true, toneMapped: false });
  const coreMat = new THREE.MeshBasicMaterial({ color: '#ff7a48', transparent: true, opacity: .88, toneMapped: false });
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.62, 8), amber);
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(.68, .84, 8), coreMat);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(.42, 0), coreMat);
  const spinner = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(.22, .72, .12), amber);
    bar.position.set(Math.cos(a) * 1.95, Math.sin(a) * 1.95, 0);
    bar.rotation.z = a + Math.PI / 2;
    spinner.add(bar);
  }
  group.add(outerRing, innerRing, core, spinner);
  group.userData.spinner = spinner;
  group.userData.core = core;
  group.visible = false;
  return group;
};

export function createPatrolSearchlight() {
  const group = new THREE.Group();
  group.name = 'Enemy patrol searchlight';
  const baseMat = new THREE.MeshStandardMaterial({ color: '#1b2734', roughness: .55, metalness: .55 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffe5a8', toneMapped: false });
  const coneMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
    uniforms: { uColor: { value: new THREE.Color('#ffe5a8') }, uOpacity: { value: .14 } },
    vertexShader: `
      varying vec2 vUv; varying vec3 vNormalView; varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity;
      varying vec2 vUv; varying vec3 vNormalView; varying vec3 vViewDir;
      void main() {
        float fromBulb = 1.0 - vUv.y;
        float apexFade = smoothstep(0.0, 0.12, fromBulb);
        float lengthFade = pow(clamp(vUv.y, 0.0, 1.0), 1.45) * smoothstep(0.0, 0.25, vUv.y);
        float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.45);
        float alpha = uOpacity * apexFade * lengthFade * fresnel;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }`
  });
  const spotMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uColor: { value: new THREE.Color('#ffe5a8') }, uOpacity: { value: .2 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
      void main() {
        float r = length(vUv - vec2(0.5)) * 2.0;
        float falloff = exp(-(r * r) * 4.2) * smoothstep(1.0, 0.18, r);
        float alpha = uOpacity * falloff;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }`
  });
  const postGeo = new THREE.CylinderGeometry(.45, .75, 2.6, 10);
  const headGeo = new THREE.SphereGeometry(.55, 12, 8);
  const coneGeo = new THREE.ConeGeometry(7.2, 24, 24, 1, true);
  coneGeo.translate(0, -12, 0);
  coneGeo.rotateX(Math.PI / 2);
  const spotGeo = new THREE.CircleGeometry(6.8, 32);
  spotGeo.rotateX(-Math.PI / 2);

  const post = new THREE.Mesh(postGeo, baseMat); post.position.y = 1.3;
  const pivot = new THREE.Group(); pivot.position.y = 2.6;
  const bulb = new THREE.Mesh(headGeo, bulbMat);
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.rotation.x = .24;
  pivot.add(bulb, cone);
  const spot = new THREE.Mesh(spotGeo, spotMat);
  spot.position.set(0, .22, -20);
  pivot.add(spot);
  group.add(post, pivot);
  group.visible = false;
  group.userData = {
    pivot, cone, spot, bulbMat, coneMat, spotMat,
    dispose() {
      for (const g of [postGeo, headGeo, coneGeo, spotGeo]) g.dispose();
      for (const m of [baseMat, bulbMat, coneMat, spotMat]) m.dispose();
      group.removeFromParent();
    }
  };
  return group;
}

export function recordDecalBaseXZ(geo) {
  const pos = geo.getAttribute('position');
  const baseXZ = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    baseXZ[i * 2] = pos.getX(i);
    baseXZ[i * 2 + 1] = pos.getZ(i);
  }
  geo.userData.baseXZ = baseXZ;
  return geo;
}

export function conformDecalMeshToTerrain(mesh, cx, cz, sx, sz, yaw, sampleY, clearance = 0.32) {
  const geo = mesh?.geometry;
  const baseXZ = geo?.userData?.baseXZ;
  if (!baseXZ || typeof sampleY !== 'function') return;
  const key = `${cx.toFixed(2)},${cz.toFixed(2)},${sx.toFixed(2)},${sz.toFixed(2)},${yaw.toFixed(3)},${clearance.toFixed(2)}`;
  mesh.position.set(cx, 0, cz);
  mesh.rotation.set(0, -yaw, 0);
  mesh.scale.set(1, 1, 1);
  if (mesh.userData._decalKey === key) return;
  mesh.userData._decalKey = key;
  const pos = geo.getAttribute('position');
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  for (let i = 0; i < pos.count; i++) {
    const lx = baseXZ[i * 2] * sx;
    const lz = baseXZ[i * 2 + 1] * sz;
    const wx = cx + lx * c - lz * s;
    const wz = cz + lx * s + lz * c;
    const gy = sampleY(wx, wz);
    pos.setXYZ(i, lx, (Number.isFinite(gy) ? gy : 0.5) + clearance, lz);
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
}

function createSoftRadialDecalTexture(size = 64) {
  const bytes = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    const v = ((py + 0.5) / size) * 2 - 1;
    for (let px = 0; px < size; px++) {
      const u = ((px + 0.5) / size) * 2 - 1;
      const r = Math.hypot(u, v);
      const disc = r <= 1 ? Math.pow(Math.max(0, 1 - Math.max(0, (r - 0.72) / 0.28)), 1.4) * (0.55 + 0.45 * r) : 0;
      const idx = (py * size + px) * 4;
      const a = Math.round(Math.min(1, disc) * 255);
      bytes[idx] = bytes[idx + 1] = bytes[idx + 2] = a;
      bytes[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createBossTelegraphVisual() {
  const group = new THREE.Group();
  group.name = 'Boss attack telegraph';
  const ringGeo = new THREE.RingGeometry(0.84, 1.0, 48, 3);
  ringGeo.rotateX(-Math.PI / 2);
  recordDecalBaseXZ(ringGeo);
  const fillGeo = new THREE.PlaneGeometry(2, 2, 16, 16);
  fillGeo.rotateX(-Math.PI / 2);
  recordDecalBaseXZ(fillGeo);
  const bandGeo = new THREE.PlaneGeometry(1, 1, 8, 16);
  bandGeo.rotateX(-Math.PI / 2);
  recordDecalBaseXZ(bandGeo);
  const fillAlpha = createSoftRadialDecalTexture(64);

  const matOpts = (opacity, alphaMap = null) => ({
    color: '#ff9d54', alphaMap, transparent: true, opacity, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  });
  const ringMat = new THREE.MeshBasicMaterial(matOpts(0.76));
  const fillMat = new THREE.MeshBasicMaterial(matOpts(0.18, fillAlpha));
  const bandMat = new THREE.MeshBasicMaterial(matOpts(0.32));

  const ring = new THREE.Mesh(ringGeo, ringMat);
  const fill = new THREE.Mesh(fillGeo, fillMat);
  const bandA = new THREE.Mesh(bandGeo, bandMat);
  const bandB = new THREE.Mesh(bandGeo.clone(), bandMat);
  recordDecalBaseXZ(bandB.geometry);
  ring.frustumCulled = fill.frustumCulled = bandA.frustumCulled = bandB.frustumCulled = false;
  group.add(ring, fill, bandA, bandB);
  group.visible = false;
  group.userData = {
    ring, fill, bandA, bandB, ringMat, fillMat, bandMat,
    dispose() {
      ringGeo.dispose(); fillGeo.dispose(); bandGeo.dispose(); bandB.geometry.dispose();
      fillAlpha.dispose(); ringMat.dispose(); fillMat.dispose(); bandMat.dispose();
      group.removeFromParent();
    }
  };
  return group;
}

export function createSearchlightSpotMesh() {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(6.2, 32),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color('#c7f5ff') }, uIntensity: { value: .42 }, uTime: { value: 0 }, uWet: { value: 0 }, uLocked: { value: 0 } },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uIntensity,uTime,uWet,uLocked; varying vec2 vUv;
        void main(){
          float r=length(vUv); if(r>1.0)discard;
          float theta=atan(vUv.y,vUv.x); float core=pow(1.0-r,1.85);
          float goboRing1=exp(-pow((r-0.84)*11.0,2.0))*0.32;
          float goboRing2=exp(-pow((r-0.52)*15.0,2.0))*0.18*(0.65+0.35*cos(theta*4.0+uTime*1.8));
          float baffle=1.0-0.14*exp(-pow(min(abs(vUv.x),abs(vUv.y))*26.0,2.0))*smoothstep(0.22,0.85,r);
          float caustic=uWet*(0.14*sin(vUv.x*14.0+uTime*4.8)*cos(vUv.y*14.0-uTime*4.2));
          float shimmer=0.92+0.08*sin(uTime*5.0+r*8.0)+caustic;
          vec3 spotCol=mix(uColor,vec3(0.72,1.0,0.88),uLocked*0.35);
          gl_FragColor=vec4(spotCol,(core+goboRing1+goboRing2)*baffle*uIntensity*shimmer);
        }`
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  return mesh;
}

export function createRotorBlurDiscMesh() {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(1, 32),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      uniforms: { uTime: { value: 0 }, uBoost: { value: 0 }, uProp: { value: 0 }, uColor: { value: new THREE.Color('#dff6fa') }, uTip: { value: new THREE.Color('#f7e8bc') } },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `
        uniform float uTime,uBoost,uProp;uniform vec3 uColor,uTip;varying vec2 vUv;
        void main(){
          float r=length(vUv);if(r>1.0||r<0.12)discard;
          float nBlades=mix(4.0,3.0,uProp); float sweep=r*0.26;
          float a=atan(vUv.y,vUv.x)-sweep+uTime*(mix(18.0,25.0,uProp)+uBoost*13.0);
          float sector=0.5+0.5*cos(a*nBlades);
          float streak=pow(sector,2.4)*0.82+pow(0.5+0.5*cos((a+0.42)*nBlades),5.0)*0.34;
          float body=smoothstep(0.12,0.28,r)*(1.0-smoothstep(0.86,1.0,r));
          float tip=smoothstep(0.87,0.925,r)*(1.0-smoothstep(0.955,1.0,r));
          float innerTip=smoothstep(0.81,0.84,r)*(1.0-smoothstep(0.85,0.875,r));
          vec3 col=mix(uColor,uTip,clamp(tip+innerTip*0.72,0.0,1.0));
          float alpha=(body*(0.115+0.27*streak)+tip*(0.46+0.20*uBoost)+innerTip*0.18)*(1.0+0.34*uBoost);
          gl_FragColor=vec4(col,min(alpha,0.88));
        }`
    })
  );
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.visible = false;
  return mesh;
}

export function createWinchBasketGroup() {
  const basket = new THREE.Group();
  const basketRing = new THREE.Mesh(new THREE.TorusGeometry(.92, .09, 6, 16), new THREE.MeshStandardMaterial({ color: '#f29c4b', roughness: .45, metalness: .3 }));
  basketRing.rotation.x = Math.PI / 2;
  const basketBase = new THREE.Mesh(new THREE.CylinderGeometry(.82, .72, .28, 12), new THREE.MeshStandardMaterial({ color: '#263f4e', roughness: .6, metalness: .4 }));
  basketBase.position.y = -.32;
  const basketGlowMat = new THREE.MeshBasicMaterial({ color: '#9fffe0', toneMapped: false });
  const basketGlow = new THREE.Mesh(new THREE.TorusGeometry(.98, .04, 4, 16), basketGlowMat);
  basketGlow.rotation.x = Math.PI / 2; basketGlow.position.y = .08;
  const basketLampMat = new THREE.MeshBasicMaterial({ color: '#fff6c2', toneMapped: false });
  const basketLamp = new THREE.Mesh(new THREE.OctahedronGeometry(.22, 0), basketLampMat);
  basketLamp.position.y = .42;
  const latchMat = new THREE.MeshStandardMaterial({ color: '#d8e4ec', roughness: .38, metalness: .55 });
  const latchGeo = new THREE.BoxGeometry(.16, .55, .16);
  const latchLeft = new THREE.Mesh(latchGeo, latchMat); latchLeft.position.set(-.92, .14, 0);
  const latchRight = new THREE.Mesh(latchGeo, latchMat); latchRight.position.set(.92, .14, 0);
  basket.add(basketRing, basketBase, basketGlow, basketLamp, latchLeft, latchRight);
  basket.userData = { glowMat: basketGlowMat, lamp: basketLamp, lampMat: basketLampMat, latchLeft, latchRight };
  basket.visible = false;
  return basket;
}

export function createSparkInstancedMesh(compatibility = false) {
  const sparkGeo = new THREE.OctahedronGeometry(.28, 0);
  sparkGeo.scale(.45, 2.2, .45);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: !compatibility,
    opacity: .94,
    blending: compatibility ? THREE.NormalBlending : THREE.AdditiveBlending,
    depthWrite: compatibility,
    toneMapped: false
  });
  const mesh = new THREE.InstancedMesh(sparkGeo, sparkMat, 360);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  return mesh;
}

export const BIOME_LIGHT_PALETTES = {
  harbor: ['#ffbd76', '#72e3ff', '#ffd094', '#7fd8ff'],
  canal: ['#75f0ff', '#ff7ae2', '#82e8ff', '#ff98b5'],
  islands: ['#7effd0', '#ffd080', '#70e2ff', '#ffbe70'],
  canyon: ['#ff9c54', '#ff7038', '#ffc17c', '#ff8548'],
  snow: ['#8ce8ff', '#a8ffdf', '#9cd4ff', '#d4f6ff'],
  citadel: ['#ffd084', '#ff9c58', '#80e6ff', '#ffe29c'],
  rain: ['#7ce2ff', '#ffd182', '#64c8f0', '#96ffe0'],
  wildfire: ['#ff7d3b', '#ff5124', '#ffb15c', '#ff6b35'],
  glacier: ['#78ebff', '#8effd2', '#a8dfff', '#b5fff0'],
  volcano: ['#ff5e28', '#ff8f3a', '#ff441c', '#ffae54'],
};

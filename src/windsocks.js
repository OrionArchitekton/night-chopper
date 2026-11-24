import * as THREE from 'three';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createWindsocks(mission, sites = mission?.sites ?? []) {
  const group = new THREE.Group();
  group.name = 'Aviation windsocks';

  const placements = [];
  if (mission?.base && Number.isFinite(mission.base.x) && Number.isFinite(mission.base.z)) {
    const baseY = Number.isFinite(mission.base.y) ? mission.base.y : 1.5;
    placements.push({
      kind: 'base',
      x: mission.base.x + 9.2,
      y: baseY,
      z: mission.base.z - 9.8
    });
  }

  let roofCount = 0;
  for (const s of sites || []) {
    if (roofCount >= 4) break;
    if (!s || s.platform || !Number.isFinite(s.x) || !Number.isFinite(s.z) || !Number.isFinite(s.y)) continue;
    placements.push({
      kind: 'rooftop',
      x: s.x + 5.2,
      y: s.y,
      z: s.z - 5.2
    });
    roofCount++;
  }

  const poleHeight = 3.2;
  const poleGeo = new THREE.CylinderGeometry(0.055, 0.08, poleHeight, 8);
  const capGeo = new THREE.SphereGeometry(0.09, 8, 6);
  const ringGeo = new THREE.TorusGeometry(0.28, 0.025, 6, 14);
  const sockGeo = new THREE.CylinderGeometry(0.10, 0.28, 1.50, 14, 10, true);
  sockGeo.rotateX(Math.PI / 2);
  sockGeo.translate(0, 0, 0.89);

  const poleMat = new THREE.MeshStandardMaterial({
    color: '#bccad4',
    roughness: 0.42,
    metalness: 0.65
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: '#ff5244',
    emissive: '#ff3b2e',
    emissiveIntensity: 0.85,
    roughness: 0.4
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: '#ff6e1f',
    roughness: 0.68,
    metalness: 0.06,
    side: THREE.DoubleSide
  });

  const uniforms = {
    uTime: { value: 0 },
    uWindSpeed: { value: 2.0 },
    uDroop: { value: 0.72 },
    uReduceMotion: { value: 0 }
  };

  const prevKey = sockMat.customProgramCacheKey;
  const prevCompile = sockMat.onBeforeCompile;
  sockMat.customProgramCacheKey = function () {
    const baseKey = prevKey ? prevKey.call(this) : '';
    return `${baseKey}/afterlight-windsock-v1`;
  };
  sockMat.onBeforeCompile = function (shader, renderer) {
    if (prevCompile) prevCompile.call(this, shader, renderer);
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindSpeed = uniforms.uWindSpeed;
    shader.uniforms.uDroop = uniforms.uDroop;
    shader.uniforms.uReduceMotion = uniforms.uReduceMotion;

    shader.vertexShader = `
      uniform float uTime;
      uniform float uWindSpeed;
      uniform float uDroop;
      uniform float uReduceMotion;
      varying float vSockT;
    \n` + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float sockT = clamp((position.z - 0.14) / 1.50, 0.0, 1.0);
      vSockT = sockT;
      #ifdef USE_INSTANCING
        vec3 sockOrigin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #else
        vec3 sockOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #endif
      float sockPhase = sockOrigin.x * 0.37 + sockOrigin.z * 0.53;
      float waveRate = 4.2 + uWindSpeed * 0.72;
      float waveAmp = (1.0 - uReduceMotion) * (0.045 + clamp(uWindSpeed / 16.0, 0.0, 1.0) * 0.095);
      float flutterX = sin(sockT * 8.5 - uTime * waveRate + sockPhase) * waveAmp * sockT;
      float flutterY = cos(sockT * 10.5 - uTime * (waveRate * 1.15) + sockPhase * 1.3) * waveAmp * 0.65 * sockT;
      float droopArc = uDroop * (sockT * sockT * 0.72);
      transformed.x += flutterX;
      transformed.y += flutterY - droopArc;
      transformed.z -= droopArc * 0.28 * sockT;`
    );

    shader.fragmentShader = `
      varying float vSockT;
    \n` + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float stripeBand = floor(clamp(vSockT, 0.0, 0.999) * 5.0);
      float whiteBand = mod(stripeBand, 2.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.96, 0.97), whiteBand);`
    );
  };

  const count = placements.length;
  const dummy = new THREE.Object3D();
  const sockDummy = new THREE.Object3D();
  sockDummy.rotation.order = 'YXZ';
  const poleMesh = count ? new THREE.InstancedMesh(poleGeo, poleMat, count) : null;
  const capMesh = count ? new THREE.InstancedMesh(capGeo, capMat, count) : null;
  const ringMesh = count ? new THREE.InstancedMesh(ringGeo, poleMat, count) : null;
  const sockInstMesh = count ? new THREE.InstancedMesh(sockGeo, sockMat, count) : null;
  if (count) {
    poleMesh.name = 'Windsock poles';
    poleMesh.castShadow = true;
    poleMesh.receiveShadow = true;
    capMesh.name = 'Windsock caps';
    ringMesh.name = 'Windsock swivel rings';
    sockInstMesh.name = 'Windsock fabrics';
    sockInstMesh.castShadow = false;
    sockInstMesh.receiveShadow = true;
    for (let i = 0; i < count; i++) {
      const p = placements[i];
      dummy.position.set(p.x, p.y + poleHeight * 0.5, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + poleHeight + 0.05, p.z);
      dummy.updateMatrix();
      capMesh.setMatrixAt(i, dummy.matrix);
    }
    poleMesh.instanceMatrix.needsUpdate = true;
    capMesh.instanceMatrix.needsUpdate = true;
    poleMesh.computeBoundingSphere();
    capMesh.computeBoundingSphere();
    group.add(poleMesh, capMesh, ringMesh, sockInstMesh);
  }

  const windsocks = placements.map((p, i) => {
    const assembly = new THREE.Group();
    assembly.name = `Windsock ${p.kind} ${i}`;
    assembly.position.set(p.x, p.y, p.z);

    const pivot = new THREE.Group();
    pivot.name = `Windsock pivot ${i}`;
    pivot.position.set(0, poleHeight - 0.14, 0);

    const sockMesh = new THREE.Object3D();
    sockMesh.name = `Windsock fabric ${i}`;
    pivot.add(sockMesh);
    assembly.add(pivot);

    return { assembly, pivot, sockMesh, placement: p };
  });

  let currentYaw = 0;
  let disposed = false;

  function syncDynamicMatrices(yaw, cpuPitch) {
    if (!count) return;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    for (let i = 0; i < count; i++) {
      const p = placements[i];
      const py = p.y + poleHeight - 0.14;
      dummy.position.set(p.x + sinY * 0.14, py, p.z + cosY * 0.14);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ringMesh.setMatrixAt(i, dummy.matrix);

      sockDummy.position.set(p.x, py, p.z);
      sockDummy.rotation.set(cpuPitch, yaw, 0);
      sockDummy.scale.set(1, 1, 1);
      sockDummy.updateMatrix();
      sockInstMesh.setMatrixAt(i, sockDummy.matrix);
    }
    ringMesh.instanceMatrix.needsUpdate = true;
    sockInstMesh.instanceMatrix.needsUpdate = true;
  }

  syncDynamicMatrices(currentYaw, uniforms.uDroop.value * 0.34);

  function update(time = 0, windX = 0, windZ = 0, reduceMotion = false) {
    if (disposed) return;

    const wx = Number.isFinite(windX) ? windX : 0;
    const wz = Number.isFinite(windZ) ? windZ : 0;
    const speed = Math.hypot(wx, wz);

    if (speed > 0.05) {
      currentYaw = Math.atan2(wx, wz);
    }

    const droop = clamp(1.0 - speed / 11.0, 0.05, 0.92);
    uniforms.uWindSpeed.value = speed;
    uniforms.uDroop.value = droop;
    uniforms.uReduceMotion.value = reduceMotion ? 1 : 0;
    if (!reduceMotion && Number.isFinite(time)) {
      uniforms.uTime.value = time;
    }

    const cpuPitch = droop * 0.34;
    for (let i = 0; i < windsocks.length; i++) {
      const ws = windsocks[i];
      ws.pivot.rotation.y = currentYaw;
      ws.sockMesh.rotation.x = cpuPitch;
    }
    syncDynamicMatrices(currentYaw, cpuPitch);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    poleMesh?.dispose();
    capMesh?.dispose();
    ringMesh?.dispose();
    sockInstMesh?.dispose();
    poleGeo.dispose();
    capGeo.dispose();
    ringGeo.dispose();
    sockGeo.dispose();
    poleMat.dispose();
    capMat.dispose();
    sockMat.dispose();
    windsocks.length = 0;
    group.clear();
    group.removeFromParent();
  }

  const api = {
    group,
    windsocks,
    uniforms,
    update,
    dispose
  };
  group.userData = {
    windsocks,
    uniforms,
    update,
    dispose
  };
  return api;
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, lerp } from './config.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

const SLING_KIND_COLORS = Object.freeze({
  retardant: '#dc4b34',
  cryo: '#62def5',
  generator: '#ebb849',
  pump: '#47b8b0',
  supply: '#eb7d3c',
});

function buildBakedPart(geo, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]) {
  const g = geo.clone();
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3(...pos);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
  const s = new THREE.Vector3(...scale);
  m.compose(p, q, s);
  g.applyMatrix4(m);
  return g;
}

function mergeStaticParts(parts) {
  const clones = parts.map(({ geo, pos, scale, rot }) => buildBakedPart(geo, pos, scale, rot));
  const merged = mergeGeometries(clones, false);
  for (const c of clones) c.dispose();
  return merged;
}

/**
 * Create a 1:1 metric (1.80 m tall) high-visibility SAR evacuee figure with dual
 * articulated signal arms so crew readability comes from motion & strobe contrast,
 * never giant 4.9 m scaling (GFX-010, GAME-16).
 */
function createMetricEvacueeFigure(shared, variant = 0) {
  const root = new THREE.Group();
  root.name = `sar-evacuee-${variant}`;

  const vestMat = variant % 2 === 0 ? shared.vestOrangeMat : shared.vestAmberMat;
  const bodyMesh = new THREE.Mesh(shared.evacueeBodyGeo, shared.suitMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;

  const vestMesh = new THREE.Mesh(shared.evacueeVestGeo, vestMat);
  vestMesh.castShadow = true;

  const strobeMesh = new THREE.Mesh(shared.strobePipGeo, shared.vestStrobeMat);
  strobeMesh.position.set(0, 1.18, -0.16);

  const headMesh = new THREE.Mesh(shared.evacueeHeadGeo, shared.helmetMat);
  headMesh.castShadow = true;

  const leftArm = new THREE.Group();
  leftArm.name = 'left-signal-arm';
  leftArm.position.set(-0.24, 1.33, 0);
  const leftLimb = new THREE.Mesh(shared.evacueeArmGeo, vestMat);
  leftArm.add(leftLimb);

  const rightArm = new THREE.Group();
  rightArm.name = 'right-signal-arm';
  rightArm.position.set(0.24, 1.33, 0);
  const rightLimb = new THREE.Mesh(shared.evacueeArmGeo, vestMat);
  const wand = new THREE.Mesh(shared.signalWandGeo, shared.wandGlowMat);
  wand.position.set(0, 0.42, 0);
  rightArm.add(rightLimb, wand);

  root.add(bodyMesh, vestMesh, strobeMesh, headMesh, leftArm, rightArm);
  root.userData = { leftArm, rightArm, strobeMesh, phaseOffset: variant * 1.37 };
  return root;
}

/**
 * Realizes Section 8.6 Rescue Fantasy world staging across all 10 missions:
 * - 1:1 metric (1.80 m) animated survivor clusters scaled dynamically to remainingEvacuees (1-3+)
 * - 4-segment airspeed/wind-damped hoist cable & ascending rescue basket (GAME-16, GFX-026)
 * - Visible 3D slung supply pod (staged -> carried -> delivered) + target drop-ring (GAME-02)
 * - Fixed-wing Fulton Skyhook helium lift balloon, taut tow-line & snatch reel
 * - Dynamic FARP & Forward Extraction Vessel deck readiness / approach strobes (GAME-13)
 */
export function createRescueVisuals(mission, { base = mission?.base ?? { x: -68, y: 1.5, z: 52 } } = {}) {
  const group = new THREE.Group();
  group.name = `Rescue fantasy staging (${mission?.id ?? mission?.name ?? 'mission'})`;

  const ownedGeos = [];
  const ownedMats = [];
  const regGeo = g => { ownedGeos.push(g); return g; };
  const regMat = m => { ownedMats.push(m); return m; };

  const boxBase = new THREE.BoxGeometry(1, 1, 1);
  const cylBase = new THREE.CylinderGeometry(1, 1, 1, 16);
  const sphereBase = new THREE.SphereGeometry(1, 14, 10);
  regGeo(boxBase);
  regGeo(cylBase);
  regGeo(sphereBase);

  // Exact 1.80 m human proportions: boots/legs [0..0.82], torso [0.82..1.42], head/helmet [1.42..1.80]
  const evacueeBodyGeo = regGeo(mergeStaticParts([
    { geo: boxBase, pos: [-0.11, 0.07, 0.02], scale: [0.14, 0.14, 0.24] },
    { geo: boxBase, pos: [0.11, 0.07, 0.02], scale: [0.14, 0.14, 0.24] },
    { geo: cylBase, pos: [-0.11, 0.46, 0], scale: [0.075, 0.66, 0.075] },
    { geo: cylBase, pos: [0.11, 0.46, 0], scale: [0.075, 0.66, 0.075] },
    { geo: boxBase, pos: [0, 0.86, 0], scale: [0.34, 0.18, 0.22] },
  ]));
  const evacueeVestGeo = regGeo(mergeStaticParts([
    { geo: boxBase, pos: [0, 1.16, 0], scale: [0.40, 0.48, 0.26] },
    { geo: boxBase, pos: [0, 1.36, 0.04], scale: [0.34, 0.10, 0.24] },
  ]));
  const evacueeHeadGeo = regGeo(mergeStaticParts([
    { geo: sphereBase, pos: [0, 1.56, 0], scale: [0.115, 0.125, 0.115] },
    { geo: cylBase, pos: [0, 1.695, 0], scale: [0.13, 0.21, 0.13] },
  ]));
  const evacueeArmGeo = regGeo(buildBakedPart(cylBase, [0, 0.19, 0], [0.052, 0.38, 0.052]));
  const signalWandGeo = regGeo(buildBakedPart(cylBase, [0, 0, 0], [0.028, 0.22, 0.028]));
  const strobePipGeo = regGeo(new THREE.BoxGeometry(0.14, 0.08, 0.05));
  const pipCylGeo = regGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.22, 12));
  const plumeConeGeo = regGeo(new THREE.CylinderGeometry(0.55, 0.16, 4.6, 14, 1, true));
  const cableSegGeo = regGeo(new THREE.CylinderGeometry(0.038, 0.038, 1, 8));
  const basketGeo = regGeo(mergeStaticParts([
    { geo: cylBase, pos: [0, 0.06, 0], scale: [0.68, 0.12, 0.48] },
    { geo: cylBase, pos: [0, 0.38, 0], scale: [0.74, 0.06, 0.54] },
    { geo: boxBase, pos: [-0.66, 0.22, 0], scale: [0.05, 0.32, 0.42] },
    { geo: boxBase, pos: [0.66, 0.22, 0], scale: [0.05, 0.32, 0.42] },
  ]));
  const podBodyGeo = regGeo(mergeStaticParts([
    { geo: boxBase, pos: [0, 0, 0], scale: [1.55, 0.92, 1.15] },
    { geo: cylBase, pos: [0, 0.16, 0], scale: [0.46, 1.42, 0.46], rot: [0, 0, Math.PI / 2] },
  ]));
  const podFrameGeo = regGeo(mergeStaticParts([
    { geo: boxBase, pos: [0, -0.50, 0], scale: [1.72, 0.10, 1.28] },
    { geo: boxBase, pos: [-0.78, 0, 0], scale: [0.08, 0.98, 1.24] },
    { geo: boxBase, pos: [0.78, 0, 0], scale: [0.08, 0.98, 1.24] },
  ]));
  const ringUnitGeo = regGeo(new THREE.RingGeometry(0.86, 1.0, 36));
  ringUnitGeo.rotateX(-Math.PI / 2);
  const balloonGeo = regGeo(new THREE.SphereGeometry(0.92, 16, 12));
  const gateTorusGeo = regGeo(new THREE.TorusGeometry(2.3, 0.08, 8, 28));

  const shared = {
    evacueeBodyGeo,
    evacueeVestGeo,
    evacueeHeadGeo,
    evacueeArmGeo,
    signalWandGeo,
    strobePipGeo,
    suitMat: regMat(new THREE.MeshStandardMaterial({ color: '#1d3247', roughness: 0.72, metalness: 0.12 })),
    vestOrangeMat: regMat(new THREE.MeshStandardMaterial({ color: '#f06c32', emissive: '#a83c14', emissiveIntensity: 0.38, roughness: 0.48 })),
    vestAmberMat: regMat(new THREE.MeshStandardMaterial({ color: '#f2b838', emissive: '#9c6812', emissiveIntensity: 0.34, roughness: 0.48 })),
    helmetMat: regMat(new THREE.MeshStandardMaterial({ color: '#eef4f7', roughness: 0.36, metalness: 0.18 })),
    vestStrobeMat: regMat(new THREE.MeshBasicMaterial({ color: '#fff4b8', toneMapped: false })),
    wandGlowMat: regMat(new THREE.MeshBasicMaterial({ color: '#64f7c8', toneMapped: false })),
  };

  // 1. Per-shelter multi-evacuee staging clusters
  const sourceShelters = Array.isArray(mission?.shelterGroups) && mission.shelterGroups.length
    ? mission.shelterGroups
    : (mission?.sites ?? []);

  const shelters = sourceShelters.map((site, idx) => {
    const cluster = new THREE.Group();
    cluster.name = `shelter-stage-${idx}`;
    cluster.position.set(site.x ?? 0, site.y ?? 1.5, site.z ?? 0);
    group.add(cluster);

    const maxCrew = clamp(Math.floor(site.evacuees ?? 1), 1, 6);
    const figures = [];
    for (let k = 0; k < maxCrew; k++) {
      const fig = createMetricEvacueeFigure(shared, idx + k);
      const angle = maxCrew === 1 ? 0 : ((k / maxCrew) * TAU + idx * 0.45);
      const radius = maxCrew === 1 ? 0 : 1.35 + (k % 2) * 0.28;
      fig.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      cluster.add(fig);
      figures.push(fig);
    }

    const statusColorMat = regMat(new THREE.MeshBasicMaterial({ color: '#52f0a8', toneMapped: false }));
    const plumeMat = regMat(new THREE.MeshBasicMaterial({
      color: '#52f0a8',
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }));

    const pips = [];
    for (let k = 0; k < maxCrew; k++) {
      const pip = new THREE.Mesh(pipCylGeo, statusColorMat);
      const a = (k / Math.max(1, maxCrew)) * Math.PI * 0.9 - 0.45;
      pip.position.set(Math.sin(a) * 2.35, 0.12, Math.cos(a) * 2.35);
      cluster.add(pip);
      pips.push(pip);
    }

    const smokePlume = new THREE.Mesh(plumeConeGeo, plumeMat);
    smokePlume.position.set(1.85, 2.35, -1.65);
    smokePlume.castShadow = false;
    cluster.add(smokePlume);

    return {
      index: idx,
      site,
      group: cluster,
      figures,
      pips,
      smokePlume,
      statusColorMat,
      plumeMat,
      lastRemaining: maxCrew,
    };
  });

  // 2. Damped 4-segment hoist cable & ascending SAR rescue basket
  const cableMat = regMat(new THREE.MeshStandardMaterial({ color: '#b7c8d1', roughness: 0.35, metalness: 0.78 }));
  const basketMat = regMat(new THREE.MeshStandardMaterial({ color: '#ee6e2e', emissive: '#7a280a', emissiveIntensity: 0.35, roughness: 0.44, metalness: 0.25 }));
  const hoistGroup = new THREE.Group();
  hoistGroup.name = 'rescue-hoist-rig';
  hoistGroup.visible = false;
  group.add(hoistGroup);

  const hoistSegments = Array.from({ length: 4 }, () => {
    const seg = new THREE.Mesh(cableSegGeo, cableMat);
    hoistGroup.add(seg);
    return seg;
  });
  const basketMesh = new THREE.Mesh(basketGeo, basketMat);
  hoistGroup.add(basketMesh);

  const hoistRig = {
    group: hoistGroup,
    segments: hoistSegments,
    basket: basketMesh,
    lagX: 0,
    lagZ: 0,
    lateralLagMeters: 0,
  };

  // 3. Visible 3D Slung Cargo Pod (staged -> carried -> delivered) + target drop ring
  const podBodyMat = regMat(new THREE.MeshStandardMaterial({ color: '#ebb849', roughness: 0.44, metalness: 0.26 }));
  const podFrameMat = regMat(new THREE.MeshStandardMaterial({ color: '#394b58', roughness: 0.48, metalness: 0.66 }));
  const dropRingMat = regMat(new THREE.MeshBasicMaterial({
    color: '#ffd166',
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  }));

  const slingGroup = new THREE.Group();
  slingGroup.name = 'sling-cargo-system';
  group.add(slingGroup);

  const podGroup = new THREE.Group();
  podGroup.name = 'sling-cargo-pod';
  podGroup.visible = false;
  const podMesh = new THREE.Mesh(podBodyGeo, podBodyMat);
  const podFrame = new THREE.Mesh(podFrameGeo, podFrameMat);
  const podStrobe = new THREE.Mesh(pipCylGeo, shared.vestStrobeMat);
  podStrobe.position.set(0, 0.62, 0);
  podGroup.add(podMesh, podFrame, podStrobe);
  slingGroup.add(podGroup);

  const slingSegments = Array.from({ length: 4 }, () => {
    const seg = new THREE.Mesh(cableSegGeo, cableMat);
    seg.visible = false;
    slingGroup.add(seg);
    return seg;
  });

  const dropRing = new THREE.Mesh(ringUnitGeo, dropRingMat);
  dropRing.name = 'sling-drop-ring';
  dropRing.visible = false;
  slingGroup.add(dropRing);

  const slingPod = {
    group: slingGroup,
    podGroup,
    podBodyMat,
    segments: slingSegments,
    dropRing,
    activeKind: null,
    lagX: 0,
    lagZ: 0,
  };

  // 4. Fixed-wing Fulton Skyhook rig
  const skyhookGroup = new THREE.Group();
  skyhookGroup.name = 'fulton-skyhook-rig';
  group.add(skyhookGroup);
  const skyhookBalloonMat = regMat(new THREE.MeshStandardMaterial({
    color: '#5ef2dc',
    emissive: '#228c7d',
    emissiveIntensity: 0.65,
    roughness: 0.32,
  }));
  const skyhookGateMat = regMat(new THREE.MeshBasicMaterial({
    color: '#ffb650',
    transparent: true,
    opacity: 0.68,
    toneMapped: false,
  }));

  const skyhookMarkers = shelters.map((sh, idx) => {
    const mGroup = new THREE.Group();
    mGroup.name = `skyhook-site-${idx}`;
    mGroup.visible = false;
    const balloon = new THREE.Mesh(balloonGeo, skyhookBalloonMat);
    balloon.scale.set(0.85, 1.18, 0.85);
    const tether = new THREE.Mesh(cableSegGeo, cableMat);
    const gate = new THREE.Mesh(gateTorusGeo, skyhookGateMat);
    mGroup.add(balloon, tether, gate);
    skyhookGroup.add(mGroup);
    return {
      group: mGroup,
      balloon,
      tether,
      gate,
      snatchTimer: 0,
      get visible() {
        return mGroup.visible;
      },
    };
  });

  const skyhookRig = { group: skyhookGroup, markers: skyhookMarkers };

  // 5. Dynamic FARP & Forward Extraction Vessel approach beacons
  const extractionGroup = new THREE.Group();
  extractionGroup.name = 'extraction-zone-beacons';
  group.add(extractionGroup);

  const farpRingMat = regMat(new THREE.MeshBasicMaterial({
    color: '#ffb668',
    transparent: true,
    opacity: 0.76,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  }));
  const farpRing = new THREE.Mesh(ringUnitGeo, farpRingMat);
  farpRing.visible = false;
  extractionGroup.add(farpRing);

  const vesselBeaconMats = Array.from({ length: 4 }, () =>
    regMat(new THREE.MeshBasicMaterial({ color: '#5ef2dc', transparent: true, opacity: 0.45, toneMapped: false }))
  );
  const vesselApproachGroup = new THREE.Group();
  vesselApproachGroup.name = 'vessel-approach-sequence';
  vesselApproachGroup.visible = false;
  const vesselPips = vesselBeaconMats.map((mat, i) => {
    const pip = new THREE.Mesh(pipCylGeo, mat);
    pip.position.set(0, 0.2, 6.0 + i * 2.4);
    vesselApproachGroup.add(pip);
    return pip;
  });
  extractionGroup.add(vesselApproachGroup);

  const extractionBeacons = {
    group: extractionGroup,
    farpRing,
    farpRingMat,
    vesselApproachGroup,
    vesselPips,
  };

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const segDelta = new THREE.Vector3();

  function positionCurvedCable(segments, topX, topY, topZ, botX, botY, botZ, sagX, sagZ) {
    const n = segments.length;
    for (let i = 0; i < n; i++) {
      const t0 = i / n;
      const t1 = (i + 1) / n;
      const bow0 = Math.sin(t0 * Math.PI);
      const bow1 = Math.sin(t1 * Math.PI);
      p0.set(lerp(topX, botX, t0) + sagX * bow0, lerp(topY, botY, t0), lerp(topZ, botZ, t0) + sagZ * bow0);
      p1.set(lerp(topX, botX, t1) + sagX * bow1, lerp(topY, botY, t1), lerp(topZ, botZ, t1) + sagZ * bow1);
      segDelta.copy(p1).sub(p0);
      const len = Math.max(0.05, segDelta.length());
      const seg = segments[i];
      seg.visible = true;
      seg.position.copy(p0).addScaledVector(segDelta, 0.5);
      seg.scale.set(1, len, 1);
      seg.quaternion.setFromUnitVectors(UP, segDelta.normalize());
    }
  }

  let disposed = false;

  return {
    group,
    shelters,
    hoistRig,
    slingPod,
    skyhookRig,
    extractionBeacons,
    update(game, dt = 1 / 60, time = 0, { reduceMotion = false } = {}) {
      if (disposed || !game) return;
      const player = game.player;
      const isPlane = game.aircraft === 'airplane';
      const stepDt = clamp(dt || 1 / 60, 0.001, 0.1);
      const damp = 1 - Math.exp(-stepDt * 7.5);
      const windX = game.wind?.x ?? 0;
      const windZ = game.wind?.z ?? 0;

      // Update survivor staging clusters & locate any active helicopter winch target
      let activeHoistSite = null;
      for (let i = 0; i < shelters.length; i++) {
        const sh = shelters[i];
        const r = game.rescues?.[i] ?? sh.site;
        const waiting = !r.status || r.status === 'waiting';
        const locked = Boolean(game.isRescueLocked?.(r));
        const rawRem = waiting ? Number(r.remainingEvacuees ?? r.evacuees ?? 1) : 0;
        const remaining = waiting ? clamp(Math.floor(rawRem), 0, sh.figures.length) : 0;

        sh.group.position.set(r.x ?? sh.site.x, r.y ?? sh.site.y, r.z ?? sh.site.z);
        const paletteHex = locked ? '#ffb648' : '#52f0a8';
        sh.statusColorMat.color.set(paletteHex);
        sh.plumeMat.color.set(paletteHex);
        sh.smokePlume.visible = remaining > 0;
        if (sh.smokePlume.visible) {
          const hScale = 0.72 + remaining * 0.22;
          sh.smokePlume.scale.set(1, hScale, 1);
          sh.smokePlume.position.y = 2.3 * hScale;
          sh.plumeMat.opacity = reduceMotion ? 0.16 : 0.14 + 0.05 * Math.sin(time * 2.4 + i);
        }

        for (let k = 0; k < sh.pips.length; k++) {
          sh.pips[k].visible = k < remaining;
        }

        const faceYaw = player ? Math.atan2(player.x - sh.group.position.x, player.z - sh.group.position.z) : 0;
        for (let k = 0; k < sh.figures.length; k++) {
          const fig = sh.figures[k];
          fig.visible = k < remaining;
          if (!fig.visible) continue;
          fig.rotation.y = faceYaw;
          const phase = time * 5.2 + fig.userData.phaseOffset;
          if (locked) {
            fig.userData.leftArm.rotation.z = 0.25;
            fig.userData.rightArm.rotation.z = -0.25;
          } else if (reduceMotion) {
            fig.userData.leftArm.rotation.z = 2.55;
            fig.userData.rightArm.rotation.z = -2.65;
          } else {
            fig.userData.leftArm.rotation.z = 2.45 + Math.sin(phase) * 0.42;
            fig.userData.rightArm.rotation.z = -2.55 + Math.cos(phase * 1.12) * 0.48;
          }
        }

        if (!isPlane && waiting && (r.progress ?? 0) > 0.01) {
          activeHoistSite = r;
        }

        // Fixed-wing Skyhook rig per site
        const marker = skyhookMarkers[i];
        if (sh.lastRemaining > remaining && isPlane) {
          marker.snatchTimer = 0.55;
        }
        sh.lastRemaining = remaining;

        if (isPlane && (remaining > 0 || marker.snatchTimer > 0)) {
          marker.group.visible = true;
          marker.snatchTimer = Math.max(0, marker.snatchTimer - stepDt);
          const ringY = game.pickupAltitude ? game.pickupAltitude(r) : Math.max(18, (r.y ?? 1.5) + 12);
          const liftBoost = marker.snatchTimer > 0 ? (0.55 - marker.snatchTimer) * 14 : 0;
          const topY = ringY + liftBoost;
          const span = Math.max(0.5, topY - (r.y ?? 1.5));
          marker.group.position.set(r.x, r.y ?? 1.5, r.z);
          marker.balloon.position.set(0, span + 1.4, 0);
          marker.gate.position.set(0, span, 0);
          if (player) {
            marker.gate.rotation.y = Math.atan2(player.x - r.x, player.z - r.z);
          }
          marker.tether.position.set(0, span * 0.5, 0);
          marker.tether.scale.set(1, span, 1);
        } else {
          marker.group.visible = false;
        }
      }

      // Update damped helicopter hoist cable & ascending rescue basket
      if (player && activeHoistSite) {
        const targetLagX = clamp(-(player.vx ?? 0) * 0.085 + windX * 0.05, -1.8, 1.8);
        const targetLagZ = clamp(-(player.vz ?? 0) * 0.085 + windZ * 0.05, -1.8, 1.8);
        hoistRig.lagX = reduceMotion ? targetLagX * 0.25 : lerp(hoistRig.lagX, targetLagX, damp);
        hoistRig.lagZ = reduceMotion ? targetLagZ * 0.25 : lerp(hoistRig.lagZ, targetLagZ, damp);
        hoistRig.lateralLagMeters = Math.hypot(hoistRig.lagX, hoistRig.lagZ);

        const prog = clamp(activeHoistSite.progress ?? 0, 0, 1);
        const topX = player.x;
        const topY = player.y - 1.15;
        const topZ = player.z;
        const botX = lerp(activeHoistSite.x, topX + hoistRig.lagX, prog);
        const botY = lerp((activeHoistSite.y ?? 1.5) + 0.35, topY - 1.25, prog);
        const botZ = lerp(activeHoistSite.z, topZ + hoistRig.lagZ, prog);

        hoistGroup.visible = true;
        positionCurvedCable(hoistSegments, topX, topY, topZ, botX, botY, botZ, hoistRig.lagX * 0.55, hoistRig.lagZ * 0.55);
        basketMesh.position.set(botX, botY, botZ);
        basketMesh.rotation.set(hoistRig.lagZ * 0.14, time * (reduceMotion ? 0 : 0.8), -hoistRig.lagX * 0.14);
      } else {
        hoistGroup.visible = false;
        hoistRig.lagX = lerp(hoistRig.lagX, 0, damp);
        hoistRig.lagZ = lerp(hoistRig.lagZ, 0, damp);
        hoistRig.lateralLagMeters = Math.hypot(hoistRig.lagX, hoistRig.lagZ);
      }

      // Update 3D Slung Cargo Pod (staged on base -> suspended under craft -> delivered at shelter)
      const sling = game.slingMission ?? game.slingLoad ?? null;
      if (sling && (sling.active || sling.carrying || sling.completed)) {
        const kind = sling.kind || 'generator';
        slingPod.activeKind = kind;
        podBodyMat.color.set(SLING_KIND_COLORS[kind] || SLING_KIND_COLORS.generator);
        const targetSite = Number.isInteger(sling.targetSiteIndex) ? game.rescues?.[sling.targetSiteIndex] : null;

        if (sling.carrying && player) {
          const targetLagX = clamp(-(player.vx ?? 0) * 0.11 + windX * 0.06, -2.2, 2.2);
          const targetLagZ = clamp(-(player.vz ?? 0) * 0.11 + windZ * 0.06, -2.2, 2.2);
          slingPod.lagX = reduceMotion ? targetLagX * 0.25 : lerp(slingPod.lagX, targetLagX, damp);
          slingPod.lagZ = reduceMotion ? targetLagZ * 0.25 : lerp(slingPod.lagZ, targetLagZ, damp);

          const topX = player.x;
          const topY = player.y - 1.2;
          const topZ = player.z;
          const podX = topX + slingPod.lagX;
          const podY = topY - 3.6;
          const podZ = topZ + slingPod.lagZ;

          podGroup.visible = true;
          podGroup.position.set(podX, podY, podZ);
          podGroup.rotation.set(slingPod.lagZ * 0.12, -(player.angle ?? 0), -slingPod.lagX * 0.12);
          positionCurvedCable(slingSegments, topX, topY, topZ, podX, podY + 0.55, podZ, slingPod.lagX * 0.35, slingPod.lagZ * 0.35);

          if (targetSite) {
            dropRing.visible = true;
            dropRing.position.set(targetSite.x, (targetSite.y ?? 1.5) + 0.14, targetSite.z);
            const rScale = (sling.radius || 10.5) * (reduceMotion ? 1 : 0.96 + 0.05 * Math.sin(time * 4.5));
            dropRing.scale.setScalar(rScale);
          } else {
            dropRing.visible = false;
          }
        } else if (sling.completed && targetSite) {
          podGroup.visible = true;
          podGroup.position.set(targetSite.x - 3.6, (targetSite.y ?? 1.5) + 0.55, targetSite.z + 3.2);
          podGroup.rotation.set(0, 0, 0);
          for (const seg of slingSegments) seg.visible = false;
          dropRing.visible = false;
        } else {
          // Staged on Home Base cargo apron awaiting deliberate pickup
          const bx = game.mission?.base?.x ?? base.x;
          const by = game.mission?.base?.y ?? base.y ?? 1.5;
          const bz = game.mission?.base?.z ?? base.z;
          podGroup.visible = true;
          podGroup.position.set(bx + 11, by + 0.58, bz);
          podGroup.rotation.set(0, 0.35, 0);
          for (const seg of slingSegments) seg.visible = false;
          dropRing.visible = true;
          dropRing.position.set(bx + 11, by + 0.08, bz);
          dropRing.scale.setScalar(reduceMotion ? 3.2 : 3.1 + 0.2 * Math.sin(time * 3.6));
        }
      } else {
        podGroup.visible = false;
        dropRing.visible = false;
        for (const seg of slingSegments) seg.visible = false;
        slingPod.activeKind = null;
      }

      // Update FARP & Forward Extraction Vessel approach strobes
      const farp = game.farpPad ?? game.extractionZones?.farp ?? null;
      if (farp && Number.isFinite(farp.x) && Number.isFinite(farp.z)) {
        const isCaptured = Boolean(farp.captured || game.farpState?.captured);
        farpRing.visible = true;
        farpRing.position.set(farp.x, (farp.y ?? 1.5) + 0.12, farp.z);
        farpRingMat.color.set(isCaptured ? '#72ffcf' : '#ffb668');
        farpRing.scale.setScalar((farp.radius || 10) * (reduceMotion ? 1 : 0.98 + 0.04 * Math.sin(time * 3.4)));
      } else {
        farpRing.visible = false;
      }

      const vessel = game.extractionZones?.forwardVessel ?? game.earlyMissionSlice?.forwardVessel ?? null;
      if (vessel && Number.isFinite(vessel.x) && Number.isFinite(vessel.z)) {
        vesselApproachGroup.visible = true;
        vesselApproachGroup.position.set(vessel.x, vessel.y ?? 1.8, vessel.z);
        const carryingCrew = (player?.cabin ?? 0) > 0;
        for (let i = 0; i < vesselPips.length; i++) {
          const wave = reduceMotion ? 0.8 : 0.5 + 0.5 * Math.sin(time * (carryingCrew ? 8.5 : 3.2) - i * 0.9);
          vesselBeaconMats[i].color.set(carryingCrew ? '#72ffcf' : '#5ef2dc');
          vesselBeaconMats[i].opacity = carryingCrew ? 0.45 + 0.55 * wave : 0.28 + 0.25 * wave;
        }
      } else {
        vesselApproachGroup.visible = false;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const g of ownedGeos) g.dispose();
      for (const m of ownedMats) m.dispose();
      group.removeFromParent();
    },
  };
}

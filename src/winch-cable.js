import * as THREE from 'three';
import { upgradeRescueBasket } from './living-world-props.js';

const SEGMENT_COUNT = 10;
const POINT_COUNT = SEGMENT_COUNT + 1;
const UP = new THREE.Vector3(0, 1, 0);

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function createWinchCable(opts = {}) {
  const group = new THREE.Group();
  group.name = 'Winch cable and rescue basket';

  const geometries = [];
  const materials = [];
  const trackGeo = (g) => { geometries.push(g); return g; };
  const trackMat = (m) => { materials.push(m); return m; };

  // Helicopter 10-segment catenary steel cable
  const cableGroup = new THREE.Group();
  cableGroup.name = 'Helicopter catenary winch cable';
  group.add(cableGroup);

  const segGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 1, 6));
  const cableMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#c9d7e0',
    roughness: 0.36,
    metalness: 0.72
  }));

  const segments = [];
  for (let i = 0; i < SEGMENT_COUNT; i++) {
    const seg = new THREE.Mesh(segGeo, cableMat);
    seg.name = `Winch cable segment ${i}`;
    seg.castShadow = false;
    seg.receiveShadow = false;
    cableGroup.add(seg);
    segments.push(seg);
  }
  cableGroup.visible = false;

  // Detailed steel rescue basket with orange float collar & green beacon dot
  const basketGroup = new THREE.Group();
  basketGroup.name = 'Steel rescue basket';
  group.add(basketGroup);

  const steelMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#6e8291',
    roughness: 0.34,
    metalness: 0.76
  }));
  const darkBaseMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#293947',
    roughness: 0.56,
    metalness: 0.45
  }));
  const collarMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#f57622',
    roughness: 0.42,
    metalness: 0.14
  }));
  const beaconMat = trackMat(new THREE.MeshBasicMaterial({
    color: '#34ff96',
    toneMapped: false
  }));

  const basketFloorGeo = trackGeo(new THREE.CylinderGeometry(0.74, 0.64, 0.18, 12));
  const basketFloor = new THREE.Mesh(basketFloorGeo, darkBaseMat);
  basketFloor.position.y = -0.34;
  basketGroup.add(basketFloor);

  const lowerRimGeo = trackGeo(new THREE.TorusGeometry(0.74, 0.045, 6, 16));
  const lowerRim = new THREE.Mesh(lowerRimGeo, steelMat);
  lowerRim.rotation.x = Math.PI / 2;
  lowerRim.position.y = -0.24;
  basketGroup.add(lowerRim);

  const upperRimGeo = trackGeo(new THREE.TorusGeometry(0.84, 0.05, 6, 18));
  const upperRim = new THREE.Mesh(upperRimGeo, steelMat);
  upperRim.rotation.x = Math.PI / 2;
  upperRim.position.y = 0.20;
  basketGroup.add(upperRim);

  const collarGeo = trackGeo(new THREE.TorusGeometry(0.88, 0.11, 8, 18));
  const floatCollar = new THREE.Mesh(collarGeo, collarMat);
  floatCollar.rotation.x = Math.PI / 2;
  floatCollar.position.y = 0.04;
  basketGroup.add(floatCollar);

  const ribGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.56, 6));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const rib = new THREE.Mesh(ribGeo, steelMat);
    rib.position.set(Math.cos(a) * 0.78, -0.02, Math.sin(a) * 0.78);
    basketGroup.add(rib);
  }

  const yokeGeo = trackGeo(new THREE.TorusGeometry(0.64, 0.036, 6, 12, Math.PI));
  const yoke = new THREE.Mesh(yokeGeo, steelMat);
  yoke.position.y = 0.20;
  basketGroup.add(yoke);

  const hookGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 8));
  const hook = new THREE.Mesh(hookGeo, steelMat);
  hook.position.y = 0.84;
  basketGroup.add(hook);

  const beaconGeo = trackGeo(new THREE.SphereGeometry(0.11, 8, 6));
  const beaconDot = new THREE.Mesh(beaconGeo, beaconMat);
  beaconDot.name = 'Basket green beacon dot';
  beaconDot.position.set(0, 0.88, 0.22);
  basketGroup.add(beaconDot);
  basketGroup.visible = false;

  // Airplane Fulton skyhook mast + elastic snatch line arc
  const skyhookGroup = new THREE.Group();
  skyhookGroup.name = 'Airplane Fulton skyhook mast';
  group.add(skyhookGroup);

  const mastMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#9bb0bd',
    roughness: 0.32,
    metalness: 0.78
  }));
  const armGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.06, 2.35, 6));
  const leftArm = new THREE.Mesh(armGeo, mastMat);
  leftArm.position.set(-0.46, 0.35, -4.15);
  leftArm.rotation.set(Math.PI * 0.44, 0, 0.36);
  const rightArm = new THREE.Mesh(armGeo, mastMat);
  rightArm.position.set(0.46, 0.35, -4.15);
  rightArm.rotation.set(Math.PI * 0.44, 0, -0.36);
  const crossGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 1.05, 6));
  const crossbar = new THREE.Mesh(crossGeo, mastMat);
  crossbar.position.set(0, 0.22, -3.55);
  crossbar.rotation.z = Math.PI / 2;
  const tipBeaconGeo = trackGeo(new THREE.SphereGeometry(0.09, 8, 6));
  const leftTip = new THREE.Mesh(tipBeaconGeo, beaconMat);
  leftTip.position.set(-0.92, 0.56, -5.05);
  const rightTip = new THREE.Mesh(tipBeaconGeo, beaconMat);
  rightTip.position.set(0.92, 0.56, -5.05);
  skyhookGroup.add(leftArm, rightArm, crossbar, leftTip, rightTip);
  skyhookGroup.visible = false;

  const snatchGroup = new THREE.Group();
  snatchGroup.name = 'Airplane elastic snatch line';
  group.add(snatchGroup);

  const snatchGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 1, 6));
  const snatchMat = trackMat(new THREE.MeshBasicMaterial({
    color: '#98ffd2',
    toneMapped: false
  }));
  const snatchSegments = [];
  for (let i = 0; i < SEGMENT_COUNT; i++) {
    const seg = new THREE.Mesh(snatchGeo, snatchMat);
    seg.name = `Skyhook snatch segment ${i}`;
    snatchGroup.add(seg);
    snatchSegments.push(seg);
  }
  const snatchPodGeo = trackGeo(new THREE.SphereGeometry(0.32, 8, 6));
  const snatchPod = new THREE.Mesh(snatchPodGeo, collarMat);
  snatchGroup.add(snatchPod);
  snatchGroup.visible = false;

  // Pre-allocated scratch buffers (zero allocations inside update)
  const ptX = new Float64Array(POINT_COUNT);
  const ptY = new Float64Array(POINT_COUNT);
  const ptZ = new Float64Array(POINT_COUNT);
  const vDir = new THREE.Vector3();
  const vLocal = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const quat = new THREE.Quaternion();

  // Internal 2D spring-damper pendulum state for velocity/wind bow dynamics
  let swayX = 0;
  let swayZ = 0;
  let velX = 0;
  let velZ = 0;
  let prevAirVx = 0;
  let prevAirVz = 0;
  let hasPrevVel = false;
  let snatchTimer = 0;
  let lastTargetRef = null;
  let lastTargetStatus = '';
  let lastTargetProgress = 0;
  let disposed = false;

  function placeSegmentArray(segArray, count) {
    for (let i = 0; i < count; i++) {
      const ax = ptX[i], ay = ptY[i], az = ptZ[i];
      const bx = ptX[i + 1], by = ptY[i + 1], bz = ptZ[i + 1];
      vDir.set(bx - ax, by - ay, bz - az);
      const segLen = Math.max(0.04, vDir.length());
      const seg = segArray[i];
      seg.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
      seg.scale.set(1, segLen, 1);
      vDir.multiplyScalar(1 / segLen);
      seg.quaternion.setFromUnitVectors(UP, vDir);
    }
  }

  function update(dt = 0.016, time = 0, state = null) {
    if (disposed) return;

    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.25) : 0.016;
    const tNow = Number.isFinite(time) ? time : 0;

    if (!state) {
      cableGroup.visible = false;
      basketGroup.visible = false;
      skyhookGroup.visible = false;
      snatchGroup.visible = false;
      return;
    }

    const p = state.player || state;
    const aircraft = state.aircraft === 'airplane' ? 'airplane' : 'helicopter';
    const px = Number.isFinite(p.x) ? p.x : 0;
    const py = Number.isFinite(p.y) ? p.y : 18;
    const pz = Number.isFinite(p.z) ? p.z : 0;
    const vx = Number.isFinite(p.vx) ? p.vx : (Number.isFinite(state.vx) ? state.vx : 0);
    const vz = Number.isFinite(p.vz) ? p.vz : (Number.isFinite(state.vz) ? state.vz : 0);
    const angle = Number.isFinite(p.angle) ? p.angle : (Number.isFinite(state.angle) ? state.angle : 0);
    const bank = Number.isFinite(p.bank) ? p.bank : (Number.isFinite(state.bank) ? state.bank : 0);
    const pitch = Number.isFinite(p.pitch) ? p.pitch : (Number.isFinite(state.pitch) ? state.pitch : 0);
    const windX = Number.isFinite(state.windX) ? state.windX : (Number.isFinite(state.weatherFront?.windX) ? state.weatherFront.windX : (Number.isFinite(p.windX) ? p.windX : 0));
    const windZ = Number.isFinite(state.windZ) ? state.windZ : (Number.isFinite(state.weatherFront?.windZ) ? state.weatherFront.windZ : (Number.isFinite(p.windZ) ? p.windZ : 0));
    const reduceMotion = Boolean(state.reduceMotion);
    const target = state.target || state.hoverTarget || state.rescue || state.site || null;

    if (aircraft === 'airplane') {
      cableGroup.visible = false;
      basketGroup.visible = false;

      if (target !== lastTargetRef) {
        if (lastTargetRef && lastTargetStatus === 'waiting' && lastTargetProgress > 0 && !target) {
          snatchTimer = Math.max(snatchTimer, 1.5);
        }
        lastTargetRef = target;
        lastTargetStatus = target?.status || '';
        lastTargetProgress = target?.progress || 0;
      } else if (target) {
        if (lastTargetStatus === 'waiting' && target.status === 'aboard') {
          snatchTimer = Math.max(snatchTimer, 1.5);
        }
        lastTargetStatus = target.status || '';
        lastTargetProgress = target.progress || 0;
      }

      if (state.pickupTriggered || state.snatchActive || state.recentPickup || state.justPickedUp) {
        snatchTimer = Math.max(snatchTimer, Number.isFinite(state.snatchDuration) ? state.snatchDuration : 1.5);
      } else if (Number.isFinite(state.snatchTimer)) {
        snatchTimer = Math.max(0, state.snatchTimer);
      } else if (snatchTimer > 0 && safeDt > 0) {
        snatchTimer = Math.max(0, snatchTimer - safeDt);
      }

      const targetWaiting = Boolean(target && (target.status == null || target.status === 'waiting'));
      const progress = clamp(Number.isFinite(state.progress) ? state.progress : (Number.isFinite(target?.progress) ? target.progress : 0), 0, 1);
      const mastActive = Boolean(state.skyhookActive || state.active || state.winching || targetWaiting || progress > 0 || snatchTimer > 0);
      const arcActive = Boolean(state.snatchActive || state.pickupTriggered || state.recentPickup || state.justPickedUp || snatchTimer > 0 || progress > 0 || (state.skyhookActive && target));

      skyhookGroup.visible = mastActive;
      snatchGroup.visible = arcActive;

      if (mastActive) {
        skyhookGroup.position.set(px, py, pz);
        skyhookGroup.rotation.set(pitch, -angle, -bank, 'YXZ');
      }

      if (arcActive) {
        euler.set(pitch, -angle, -bank, 'YXZ');
        quat.setFromEuler(euler);
        vLocal.set(0, 0.32, -4.45).applyQuaternion(quat);
        const startX = px + vLocal.x;
        const startY = py + vLocal.y;
        const startZ = pz + vLocal.z;

        const fwdX = Math.sin(angle);
        const fwdZ = -Math.cos(angle);
        const snatchPhase = snatchTimer > 0 ? clamp(1 - snatchTimer / 1.5, 0, 1) : progress;
        const tx = target && Number.isFinite(target.x) && snatchPhase < 0.35
          ? lerp(target.x, px - fwdX * 7.5, snatchPhase / 0.35)
          : px - fwdX * (9.5 - snatchPhase * 5.0) - windX * 0.14;
        const ty = target && Number.isFinite(target.y) && snatchPhase < 0.35
          ? lerp(target.y + 1.4, py - 4.2, snatchPhase / 0.35)
          : py - lerp(5.4, 1.3, snatchPhase);
        const tz = target && Number.isFinite(target.z) && snatchPhase < 0.35
          ? lerp(target.z, pz - fwdZ * 7.5, snatchPhase / 0.35)
          : pz - fwdZ * (9.5 - snatchPhase * 5.0) - windZ * 0.14;

        const whipAmp = reduceMotion ? 0 : Math.sin(tNow * 14) * 0.35 * (1 - snatchPhase);
        const sideX = Math.cos(angle);
        const sideZ = Math.sin(angle);
        const arcSag = Math.max(0.8, Math.abs(startY - ty) * 0.38 + 1.4 * (1 - snatchPhase * 0.6));

        for (let i = 0; i < POINT_COUNT; i++) {
          const u = i / SEGMENT_COUNT;
          const parabola = 4 * u * (1 - u);
          ptX[i] = lerp(startX, tx, u) + (sideX * whipAmp + windX * 0.08) * parabola;
          ptY[i] = lerp(startY, ty, u) - arcSag * parabola;
          ptZ[i] = lerp(startZ, tz, u) + (sideZ * whipAmp + windZ * 0.08) * parabola;
        }
        placeSegmentArray(snatchSegments, SEGMENT_COUNT);
        snatchPod.position.set(tx, ty, tz);
      }
      return;
    }

    // Helicopter catenary winch mode
    skyhookGroup.visible = false;
    snatchGroup.visible = false;
    snatchTimer = 0;
    lastTargetRef = target;

    const progress = clamp(Number.isFinite(state.progress) ? state.progress : (Number.isFinite(target?.progress) ? target.progress : 0), 0, 1);
    const active = Boolean(target && (state.active || state.winching || progress > 0 || state.progress > 0));

    if (!active) {
      cableGroup.visible = false;
      basketGroup.visible = false;
      hasPrevVel = false;
      swayX *= 0.85;
      swayZ *= 0.85;
      velX *= 0.85;
      velZ *= 0.85;
      return;
    }

    cableGroup.visible = true;
    basketGroup.visible = true;

    const tx = Number.isFinite(target.x) ? target.x : px;
    const ty = Number.isFinite(target.y) ? target.y : Math.max(0, py - 10);
    const tz = Number.isFinite(target.z) ? target.z : pz;

    const startX = px;
    const startY = py - 0.72;
    const startZ = pz;

    const airVx = vx - windX;
    const airVz = vz - windZ;
    if (!hasPrevVel) {
      prevAirVx = airVx;
      prevAirVz = airVz;
      hasPrevVel = true;
    }
    if (safeDt > 1e-5 && !reduceMotion) {
      const ax = (airVx - prevAirVx) / safeDt;
      const az = (airVz - prevAirVz) / safeDt;
      prevAirVx = airVx;
      prevAirVz = airVz;

      const lineLen = clamp((py - ty) * (1 - progress * 0.72), 2.5, 16);
      const stiffness = 15.5 / lineLen;
      const damp = Math.exp(-3.1 * safeDt);
      velX = (velX + (-stiffness * swayX - ax * 0.032 - airVx * 0.075 + windX * 0.14) * safeDt) * damp;
      velZ = (velZ + (-stiffness * swayZ - az * 0.032 - airVz * 0.075 + windZ * 0.14) * safeDt) * damp;
      swayX = clamp(swayX + velX * safeDt, -2.4, 2.4);
      swayZ = clamp(swayZ + velZ * safeDt, -2.4, 2.4);
    }

    const extAngleX = Number.isFinite(p.cableAngleX) ? p.cableAngleX * 3.2 : 0;
    const extAngleZ = Number.isFinite(p.cableAngleZ) ? p.cableAngleZ * 3.2 : 0;
    const swayScale = reduceMotion ? 0 : (1 - progress * 0.82);

    const endSwayX = clamp(swayX + extAngleX - vx * 0.045 + windX * 0.045 + (reduceMotion ? 0 : Math.sin(tNow * 2.5) * 0.12), -2.6, 2.6) * swayScale;
    const endSwayZ = clamp(swayZ + extAngleZ - vz * 0.045 + windZ * 0.045 + (reduceMotion ? 0 : Math.cos(tNow * 2.1) * 0.12), -2.6, 2.6) * swayScale;

    const endX = lerp(tx, startX, progress) + endSwayX;
    const endZ = lerp(tz, startZ, progress) + endSwayZ;
    const endY = Math.min(startY - 0.3, ty + 1.45 + progress * (py - ty - 2.35));

    const tension = clamp(Number.isFinite(p.cableTension) ? p.cableTension : (0.42 + progress * 0.45), 0.15, 1);
    const bowScale = (1 - tension * 0.48) * (1 - progress * 0.72);
    const bowX = (endSwayX * 0.52 - vx * 0.042 + windX * 0.11) * bowScale;
    const bowZ = (endSwayZ * 0.52 - vz * 0.042 + windZ * 0.11) * bowScale;
    const sagY = Math.max(0.10, (startY - endY) * 0.09 * bowScale);

    for (let i = 0; i < POINT_COUNT; i++) {
      const u = i / SEGMENT_COUNT;
      const parabola = 4 * u * (1 - u);
      ptX[i] = lerp(startX, endX, u) + bowX * parabola;
      ptY[i] = lerp(startY, endY, u) - sagY * parabola;
      ptZ[i] = lerp(startZ, endZ, u) + bowZ * parabola;
    }

    placeSegmentArray(segments, SEGMENT_COUNT);

    basketGroup.position.set(endX, endY - 0.84, endZ);
    const tiltX = clamp((velZ * 0.14 + endSwayZ * 0.34), -0.42, 0.42);
    const tiltZ = clamp(-(velX * 0.14 + endSwayX * 0.34), -0.42, 0.42);
    basketGroup.rotation.set(tiltX, reduceMotion ? 0 : tNow * 0.85, tiltZ);

    const pulse = reduceMotion ? 1.0 : (0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(tNow * 8.0), 2));
    beaconDot.scale.setScalar(0.85 + pulse * 0.35);
    beaconMat.color.setRGB(0.18 * pulse + 0.08, 0.82 * pulse + 0.28, 0.48 * pulse + 0.18);
  }

  const basketCleanups = [];
  const basketReady = upgradeRescueBasket(basketGroup, {
    loader: opts.loader,
    isDisposed: () => disposed,
    onCleanup: (fn) => basketCleanups.push(fn),
  });

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const fn of basketCleanups.splice(0)) {
      try { fn(); } catch { /* ignore cleanup errors */ }
    }
    for (let i = 0; i < geometries.length; i++) geometries[i].dispose();
    for (let i = 0; i < materials.length; i++) materials[i].dispose();
    geometries.length = 0;
    materials.length = 0;
    group.clear();
    group.removeFromParent();
  }

  return {
    group,
    segments,
    snatchSegments,
    basket: basketGroup,
    basketReady,
    skyhook: skyhookGroup,
    update,
    dispose
  };
}

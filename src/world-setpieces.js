import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MISSIONS, clamp, lerp } from './config.js';
import { getMapLayout } from './map-layouts.js';

const TAU = Math.PI * 2;
const MAP_KINDS = ['harbor', 'canal', 'islands', 'canyon', 'snow', 'citadel', 'rain', 'wildfire', 'glacier', 'volcano'];

const FROSTLINE_SPEC = Object.freeze({
  x: -30,
  lowZ: 47,
  highZ: -7,
  lowY: 13,
  highY: 36,
  travel: 16,
  dwell: 6,
});

function sampleFrostlinePose(time) {
  const { x, lowY, highY, lowZ, highZ, dwell, travel } = FROSTLINE_SPEC;
  const half = dwell + travel;
  const t = Math.max(0, time) % (2 * half);
  const descending = t >= half;
  const legTime = descending ? t - half : t;
  const u = clamp((legTime - dwell) / travel, 0, 1);
  const smooth = u * u * (3 - 2 * u);
  const fraction = descending ? 1 - smooth : smooth;
  return {
    x,
    y: lerp(lowY, highY, fraction),
    z: lerp(lowZ, highZ, fraction),
  };
}

function bakeParts(entries, { keepUv = false } = {}) {
  const m4 = new THREE.Matrix4();
  const pv = new THREE.Vector3();
  const qv = new THREE.Quaternion();
  const ev = new THREE.Euler();
  const sv = new THREE.Vector3();
  const cv = new THREE.Color();
  const list = entries.map(({ geo, color = '#ffffff', pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0] }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && !(keepUv && k === 'uv')) g.deleteAttribute(k);
    }
    pv.set(...pos);
    ev.set(...rot);
    qv.setFromEuler(ev);
    sv.set(...scale);
    m4.compose(pv, qv, sv);
    g.applyMatrix4(m4);
    cv.set(color);
    const n = g.attributes.position.count;
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      rgb[i * 3] = cv.r;
      rgb[i * 3 + 1] = cv.g;
      rgb[i * 3 + 2] = cv.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    return g;
  });
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return merged;
}

/**
 * Section 8.4 Live Set-Piece World Visuals across all 10 campaign stages.
 * Zero imports from src/missions/* or src/game.js so world-scenery stays 100% lazy-loaded.
 */
export function createStageSetPieceVisuals(world, mission = MISSIONS[0], opts = {}) {
  const compatibility = Boolean(opts?.compatibility);
  const stage = clamp(Number.isInteger(mission?.index) ? mission.index : MAP_KINDS.indexOf(mission?.mapKind), 0, 9);
  const mapKind = mission?.mapKind ?? MAP_KINDS[stage] ?? 'harbor';
  const base = mission?.base ?? world?.base ?? { x: -68, y: 1.5, z: 52 };
  const layout = getMapLayout(mapKind, base);

  const group = new THREE.Group();
  group.name = `Stage ${stage + 1} set-piece visuals (${mapKind})`;

  const ownedGeos = new Set();
  const ownedMats = new Set();
  const regGeo = g => { ownedGeos.add(g); return g; };
  const regMat = m => { ownedMats.add(m); return m; };

  const boxTmp = new THREE.BoxGeometry(1, 1, 1);
  const cylTmp = new THREE.CylinderGeometry(1, 1, 1, 16);
  const coneTmp = new THREE.ConeGeometry(1, 1, 16, 1, true);

  const elements = {};
  const state = {
    stage,
    mapKind,
    hotLaunchReady: false,
    runawayActive: false,
    barricadeOpen: false,
    blackoutLevel: 0,
    powerRestored: false,
    ceilingState: 'armed',
    whiteoutActive: false,
    gondolaRoll: 0,
    breachGateOpen: false,
    floodCrestY: 1.5,
    submergedBeaconCount: 0,
    coolantPlumeActive: false,
    corridorExtinguished: false,
    safePocketHighlighted: false,
    escalationTier: 1,
    hotExfilLit: false,
  };

  const buildAuroraRibbons = (intensity = 0.82) => {
    const auroraUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: intensity },
    };
    const auroraMat = regMat(compatibility
      ? new THREE.MeshBasicMaterial({
        color: '#4de8c8',
        transparent: true,
        opacity: Math.min(0.45, intensity * 0.4),
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
      : new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      uniforms: auroraUniforms,
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(uv.x * 12.566 + uTime * 0.42) * 8.5 + cos(uv.x * 21.0 - uTime * 0.28) * 4.2;
          p.z += wave * (0.35 + uv.y * 0.65);
          p.y += sin(uv.x * 7.5 + uTime * 0.31) * 5.0 * uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float edgeX = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
          float baseCut = smoothstep(0.0, 0.18, vUv.y);
          float topFade = pow(max(0.0, 1.0 - vUv.y), 1.55);
          float raysA = 0.5 + 0.5 * sin(vUv.x * 46.0 + uTime * 0.72 + sin(vUv.x * 11.0 - uTime * 0.25) * 2.4);
          float raysB = 0.5 + 0.5 * cos(vUv.x * 84.0 - uTime * 1.05 + vUv.y * 3.2);
          float curtain = pow(mix(raysA, raysB, 0.42), 1.65);
          float shimmer = 0.72 + 0.28 * sin(vUv.x * 15.0 - uTime * 0.6);
          vec3 emerald = vec3(0.16, 0.96, 0.64);
          vec3 cyan = vec3(0.24, 0.84, 1.0);
          vec3 violet = vec3(0.66, 0.36, 1.0);
          vec3 col = mix(emerald, cyan, smoothstep(0.12, 0.55, vUv.y));
          col = mix(col, violet, smoothstep(0.52, 0.94, vUv.y));
          float alpha = edgeX * baseCut * topFade * (0.28 + 0.72 * curtain) * shimmer * uIntensity;
          gl_FragColor = vec4(col * (0.85 + 0.55 * curtain), clamp(alpha, 0.0, 0.78));
        }
      `,
    }));
    const auroraGroup = new THREE.Group();
    auroraGroup.name = `${mapKind}-aurora-ribbons`;
    const specs = [
      { x: -16, y: 78, z: -176, w: 320, h: 58, bend: 34, ry: 0.06 },
      { x: 34, y: 90, z: -214, w: 380, h: 66, bend: -40, ry: -0.14 },
      { x: -54, y: 72, z: -156, w: 250, h: 48, bend: 26, ry: 0.24 },
    ];
    for (const s of specs) {
      const geo = regGeo(new THREE.PlaneGeometry(s.w, s.h, 40, 6));
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i) / (s.w * 0.5);
        pos.setZ(i, pos.getZ(i) + Math.sin(u * Math.PI) * s.bend + Math.cos(u * Math.PI * 2) * (s.bend * 0.28));
      }
      geo.computeBoundingSphere();
      const ribbon = new THREE.Mesh(geo, auroraMat);
      ribbon.position.set(s.x, s.y, s.z);
      ribbon.rotation.y = s.ry;
      ribbon.frustumCulled = false;
      auroraGroup.add(ribbon);
    }
    group.add(auroraGroup);
    return { auroraGroup, auroraUniforms };
  };

  let updateStage = () => {};

  if (mapKind === 'harbor') {
    const launchRingGeo = regGeo(new THREE.RingGeometry(8.6, 9.5, 40));
    launchRingGeo.rotateX(-Math.PI / 2);
    const launchMat = regMat(new THREE.MeshBasicMaterial({
      color: '#ffb35c',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const launchRing = new THREE.Mesh(launchRingGeo, launchMat);
    launchRing.position.set(base.x, (base.y ?? 1.5) + 0.09, base.z);
    group.add(launchRing);

    const vectorGeo = regGeo(bakeParts([
      { geo: cylTmp, color: '#5ef2dc', pos: [-22, 1.4, 52], scale: [0.35, 1.8, 0.35] },
      { geo: cylTmp, color: '#5ef2dc', pos: [34, 1.4, 53], scale: [0.35, 1.8, 0.35] },
      { geo: cylTmp, color: '#5ef2dc', pos: [74, 1.4, 54], scale: [0.35, 1.8, 0.35] },
    ]));
    const vectorMat = regMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: '#3cd8c4',
      emissiveIntensity: 1.4,
      roughness: 0.45,
    }));
    const cutterLane = new THREE.Mesh(vectorGeo, vectorMat);
    group.add(cutterLane);
    elements.launchRing = launchRing;
    elements.cutterLane = cutterLane;

    updateStage = (game, dt, time) => {
      const early = game?.earlyMissionSlice ?? game?.earlySlice;
      const ready = Boolean(early?.hotLaunchReady || (game?.time ?? 0) >= 1.8);
      state.hotLaunchReady = ready;
      launchMat.color.set(ready ? '#62f5c8' : '#ffb35c');
      launchMat.opacity = 0.45 + 0.25 * Math.sin(time * 3.8);
      vectorMat.emissiveIntensity = early?.phase === 'cutter_exfil' ? 2.4 : 1.25;
    };
  } else if (mapKind === 'canal') {
    // Stage 2: Runaway Express high-beam headlights + East Viaduct Rail Barricade
    const expressGroup = new THREE.Group();
    expressGroup.name = 'canal-runaway-express-rig';
    expressGroup.position.set(-40, 9.2, -21);
    const beamGeo = regGeo(bakeParts([
      { geo: coneTmp, color: '#fff3c4', pos: [5.5, 0.85, -0.65], scale: [1.35, 11.0, 1.35], rot: [0, 0, -Math.PI / 2] },
      { geo: coneTmp, color: '#fff3c4', pos: [5.5, 0.85, 0.65], scale: [1.35, 11.0, 1.35], rot: [0, 0, -Math.PI / 2] },
    ]));
    const beamMat = regMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: '#ffe9ad',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const headlightBeams = new THREE.Mesh(beamGeo, beamMat);
    const sparkGeo = regGeo(new THREE.OctahedronGeometry(0.42, 0));
    const sparkMat = regMat(new THREE.MeshBasicMaterial({ color: '#ff5d4c', toneMapped: false }));
    const sparkStrobe = new THREE.Mesh(sparkGeo, sparkMat);
    sparkStrobe.position.set(0, 2.35, 0);
    expressGroup.add(headlightBeams, sparkStrobe);
    group.add(expressGroup);

    const barricadeGroup = new THREE.Group();
    barricadeGroup.name = 'canal-viaduct-barricade';
    barricadeGroup.position.set(54, 9.2, -21);
    const pylonGeo = regGeo(bakeParts([
      { geo: boxTmp, color: '#2b3d4f', pos: [0, 1.4, -1.75], scale: [0.65, 2.8, 0.65] },
      { geo: boxTmp, color: '#2b3d4f', pos: [0, 1.4, 1.75], scale: [0.65, 2.8, 0.65] },
    ]));
    const pylonMat = regMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 }));
    const gateBeamGeo = regGeo(bakeParts([
      { geo: boxTmp, color: '#ffffff', pos: [0, 1.25, 0], scale: [0.28, 0.34, 3.4] },
      { geo: boxTmp, color: '#ffffff', pos: [0, 2.05, 0], scale: [0.22, 0.24, 3.4] },
    ]));
    const gateMat = regMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: '#ff5447',
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    }));
    const gateBars = new THREE.Mesh(gateBeamGeo, gateMat);
    barricadeGroup.add(new THREE.Mesh(pylonGeo, pylonMat), gateBars);
    group.add(barricadeGroup);

    elements.expressRig = expressGroup;
    elements.railBarricade = barricadeGroup;
    elements.gateBars = gateBars;

    updateStage = (game, dt, time) => {
      const early = game?.earlyMissionSlice ?? game?.earlySlice;
      const speedMult = early?.trainSpeedMult ?? 1.0;
      const runaway = Boolean(early?.trainPressureActive || speedMult > 1.05);
      const open = Boolean(early?.routeShortcutUnlocked || game?.barricadeCleared);
      state.runawayActive = runaway;
      state.barricadeOpen = open;

      const trainSite = (game?.rescues || []).find(r => r?.platform?.type === 'train');
      if (trainSite) {
        expressGroup.position.set(trainSite.x, trainSite.y ?? 9.2, trainSite.z);
        expressGroup.rotation.y = (trainSite.vx ?? 1) < 0 ? Math.PI : 0;
      } else {
        expressGroup.position.set(-68 + ((time * 5 * speedMult) % 138), 9.2, -21);
      }

      beamMat.opacity = runaway ? 0.46 + 0.14 * Math.sin(time * 9.0) : 0.18;
      beamMat.color.set(runaway ? '#ffcf87' : '#d8f6ff');
      headlightBeams.scale.set(runaway ? 1.35 : 1.0, 1, 1);
      sparkStrobe.visible = runaway;
      sparkStrobe.scale.setScalar(0.85 + 0.4 * Math.abs(Math.sin(time * 14)));

      gateMat.color.set(open ? '#58f5b8' : '#ff5447');
      gateMat.opacity = open ? 0.35 : 0.88;
      gateBars.position.y = open ? 1.85 : 0;
      gateBars.scale.set(1, open ? 0.25 : 1, 1);
    };
  } else if (mapKind === 'islands') {
    // Stage 3: Grid Blackout Substation Arc & Stealth Lifeboat Corridor
    const subGeo = regGeo(bakeParts([
      { geo: cylTmp, color: '#395165', pos: [0, 1.6, 0], scale: [1.35, 3.2, 1.35] },
      { geo: cylTmp, color: '#8deeff', pos: [0, 3.6, 0], scale: [0.42, 1.4, 0.42] },
    ]));
    const subMat = regMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: '#47d9ff',
      emissiveIntensity: 1.5,
      roughness: 0.38,
    }));
    const substationRig = new THREE.Mesh(subGeo, subMat);
    substationRig.position.set(38, 1.1, -28);
    group.add(substationRig);

    const ringGeo = regGeo(new THREE.RingGeometry(10.5, 11.4, 40));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = regMat(new THREE.MeshBasicMaterial({
      color: '#ffd166',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const blackoutRing = new THREE.Mesh(ringGeo, ringMat);
    blackoutRing.position.set(38, 1.25, -28);
    group.add(blackoutRing);

    elements.substationRig = substationRig;
    elements.islandBlackoutRing = blackoutRing;

    updateStage = (game, dt, time) => {
      const slice = game?.afterlightSlice ?? game?.afterlight;
      const anchor = slice?.substationAnchor ?? { x: 38, z: -28 };
      substationRig.position.set(anchor.x, 1.1, anchor.z);
      blackoutRing.position.set(anchor.x, 1.25, anchor.z);
      state.blackoutLevel = clamp(slice?.blackoutLevel ?? 0, 0, 1);
      state.powerRestored = Boolean(slice?.powerRestored);
      if (state.powerRestored) {
        subMat.emissive.set('#5cf5c2');
        subMat.emissiveIntensity = 2.1;
        ringMat.color.set('#5cf5c2');
        ringMat.opacity = 0.62;
      } else if (state.blackoutLevel > 0.1) {
        subMat.emissive.set('#ff6b4a');
        subMat.emissiveIntensity = 0.6 + 1.6 * Math.abs(Math.sin(time * 7.5));
        ringMat.color.set('#ff884d');
        ringMat.opacity = 0.35 + 0.35 * state.blackoutLevel;
      } else {
        subMat.emissive.set('#47d9ff');
        subMat.emissiveIntensity = 1.4;
        ringMat.color.set('#47d9ff');
        ringMat.opacity = 0.28;
      }
    };
  } else if (mapKind === 'canyon') {
    // Stage 4: y=22.0m Radar Corridor Ceiling Laser Grid & Canyon Ore Convoy Escort Rig
    const ceilingGroup = new THREE.Group();
    ceilingGroup.name = 'canyon-radar-ceiling-boundary';
    ceilingGroup.position.set(0, 22, -6);
    const frameGeo = regGeo(bakeParts([
      { geo: boxTmp, color: '#ffffff', pos: [0, 0, -68], scale: [164, 0.16, 0.36] },
      { geo: boxTmp, color: '#ffffff', pos: [0, 0, 68], scale: [164, 0.16, 0.36] },
      { geo: boxTmp, color: '#ffffff', pos: [-82, 0, 0], scale: [0.36, 0.16, 136] },
      { geo: boxTmp, color: '#ffffff', pos: [82, 0, 0], scale: [0.36, 0.16, 136] },
      { geo: boxTmp, color: '#ffffff', pos: [0, 0, -22], scale: [162, 0.09, 0.22] },
      { geo: boxTmp, color: '#ffffff', pos: [0, 0, 22], scale: [162, 0.09, 0.22] },
    ]));
    const ceilingMat = regMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: '#ffb347',
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      toneMapped: false,
    }));
    const ceilingFrame = new THREE.Mesh(frameGeo, ceilingMat);
    ceilingGroup.add(ceilingFrame);
    group.add(ceilingGroup);

    const towerGeo = regGeo(bakeParts([
      [-82, -68], [82, -68], [-82, 62], [82, 62],
    ].flatMap(([tx, tz]) => [
      { geo: cylTmp, color: '#5c463a', pos: [tx, 11.5, tz - 6], scale: [0.38, 21.0, 0.38] },
      { geo: cylTmp, color: '#ffb347', pos: [tx, 22.1, tz - 6], scale: [0.58, 0.45, 0.58] },
    ])));
    const towerMat = regMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: '#ff8a3d',
      emissiveIntensity: 1.1,
      roughness: 0.52,
    }));
    const rimTowers = new THREE.Mesh(towerGeo, towerMat);
    group.add(rimTowers);

    const convoyGeo = regGeo(new THREE.CylinderGeometry(1.6, 2.4, 0.22, 20));
    const convoyMat = regMat(new THREE.MeshBasicMaterial({
      color: '#ffd166',
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      toneMapped: false,
    }));
    const convoyRig = new THREE.Mesh(convoyGeo, convoyMat);
    convoyRig.position.set(-40, 1.4, -57);
    group.add(convoyRig);

    elements.ceilingBoundary = ceilingGroup;
    elements.rimTowers = rimTowers;
    elements.convoyRig = convoyRig;

    updateStage = (game, dt, time) => {
      const early = game?.earlyMissionSlice ?? game?.earlySlice;
      const ceilingY = early?.ceilingMeters ?? 22;
      ceilingGroup.position.y = ceilingY;
      const suppressed = (early?.suppressRemaining ?? 0) > 0 || (game?.samSuppressedTimer ?? 0) > 0;
      const lockProg = clamp(Math.max(early?.radarLockProgress ?? 0, game?.samLock ?? 0), 0, 1);

      if (suppressed) {
        state.ceilingState = 'suppressed';
        ceilingMat.color.set('#56f0b0');
        ceilingMat.opacity = 0.20;
        towerMat.emissive.set('#3ad89c');
        towerMat.emissiveIntensity = 0.65;
      } else if (early?.radarLocked || lockProg >= 0.99) {
        state.ceilingState = 'locked';
        ceilingMat.color.set('#ff3248');
        ceilingMat.opacity = 0.72 + 0.22 * Math.sin(time * 14);
        towerMat.emissive.set('#ff2942');
        towerMat.emissiveIntensity = 2.6;
      } else if (lockProg > 0.05) {
        state.ceilingState = 'locking';
        ceilingMat.color.set('#ff5e3a');
        ceilingMat.opacity = 0.45 + 0.35 * lockProg;
        towerMat.emissive.set('#ff5e3a');
        towerMat.emissiveIntensity = 1.4 + lockProg * 1.2;
      } else {
        state.ceilingState = 'armed';
        ceilingMat.color.set('#ffb347');
        ceilingMat.opacity = 0.36 + 0.08 * Math.sin(time * 2.5);
        towerMat.emissive.set('#ff8a3d');
        towerMat.emissiveIntensity = 1.05;
      }

      const convoy = (game?.rescues || []).find(r => r?.platform?.type === 'convoy') ?? game?.rescues?.[0];
      if (convoy) {
        convoyRig.position.set(convoy.x, (convoy.y ?? 1.3) + 0.12, convoy.z);
      }
    };
  } else if (mapKind === 'snow') {
    // Stage 5: Active Swinging Cableway Gondola Rescue Cabin & Dual Tower Whiteout Beacons
    const pylonBeaconGeo = regGeo(bakeParts([
      { geo: cylTmp, color: '#ffffff', pos: [-24, 14.3, 47], scale: [0.65, 0.7, 0.65] },
      { geo: cylTmp, color: '#ffffff', pos: [-24, 37.3, -7], scale: [0.65, 0.7, 0.65] },
      { geo: coneTmp, color: '#9cf4ff', pos: [-24, 10.5, 47], scale: [2.8, 7.5, 2.8] },
      { geo: coneTmp, color: '#9cf4ff', pos: [-24, 33.5, -7], scale: [2.8, 7.5, 2.8] },
    ]));
    const pylonBeaconMat = regMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: '#8eeeff',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const towerBeacons = new THREE.Mesh(pylonBeaconGeo, pylonBeaconMat);
    group.add(towerBeacons);

    const gondolaGroup = new THREE.Group();
    gondolaGroup.name = 'frostline-active-gondola';
    const gondolaGeo = regGeo(bakeParts([
      { geo: boxTmp, color: '#c44533', pos: [0, -1.55, 0], scale: [3.8, 2.75, 4.9] },
      { geo: boxTmp, color: '#eef4f7', pos: [0, -0.08, 0], scale: [3.95, 0.18, 5.05] },
      { geo: cylTmp, color: '#ffbe55', pos: [0, 0.22, 0], scale: [0.42, 0.34, 0.42] },
    ]));
    const gondolaMat = regMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: '#7a2c18',
      emissiveIntensity: 0.45,
      roughness: 0.52,
    }));
    gondolaGroup.add(new THREE.Mesh(gondolaGeo, gondolaMat));
    group.add(gondolaGroup);

    const frostAurora = buildAuroraRibbons(0.36);
    elements.towerBeacons = towerBeacons;
    elements.gondolaRig = gondolaGroup;
    elements.auroraRibbons = frostAurora.auroraGroup;

    updateStage = (game, dt, time, { reduceMotion = false } = {}) => {
      frostAurora.auroraUniforms.uTime.value = reduceMotion ? 0 : time;
      const early = game?.earlyMissionSlice ?? game?.earlySlice;
      const whiteout = Boolean(early?.whiteoutActive);
      state.whiteoutActive = whiteout;
      pylonBeaconMat.opacity = whiteout ? 0.72 + 0.22 * Math.sin(time * 8.0) : 0.34;
      pylonBeaconMat.color.set(whiteout ? '#ffcf70' : '#8eeeff');

      const pose = game?.cableRescue ?? sampleFrostlinePose(time);
      const scale = reduceMotion ? 0.25 : 1.0;
      const ox = (early?.pendulumOffset?.x ?? 0) * scale;
      const oz = (early?.pendulumOffset?.z ?? 0) * scale;
      const roll = (Number.isFinite(early?.pendulumAngle)
        ? early.pendulumAngle
        : Math.sin(time * 1.35) * 0.04) * scale;
      state.gondolaRoll = roll;
      gondolaGroup.position.set(pose.x + ox, pose.y, pose.z + oz);
      gondolaGroup.rotation.set(oz * 0.04, 0, roll);
      // Avoid double-drawing cabin if view.js already mounted its own legacy cableway
      gondolaGroup.visible = !game?._externalFrostlineCabinMounted;
    };
  } else if (mapKind === 'citadel') {
    // Stage 6: Inner Bastion Siege Breach Gate & Pylon Conduit Ring
    const gateGroup = new THREE.Group();
    gateGroup.name = 'citadel-siege-breach-gate';
    gateGroup.position.set(0, 1.2, -45);
    const curtainGeo = regGeo(bakeParts([
      { geo: boxTmp, color: '#ffffff', pos: [0, 3.2, 0], scale: [12.5, 5.8, 0.32] },
      { geo: cylTmp, color: '#ffffff', pos: [-6.6, 3.4, 0], scale: [0.55, 6.8, 0.55] },
      { geo: cylTmp, color: '#ffffff', pos: [6.6, 3.4, 0], scale: [0.55, 6.8, 0.55] },
    ]));
    const curtainMat = regMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: '#ff964f',
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const breachGate = new THREE.Mesh(curtainGeo, curtainMat);
    gateGroup.add(breachGate);
    group.add(gateGroup);
    elements.breachGate = gateGroup;

    updateStage = (game, dt, time) => {
      const late = game?.lateMissionSlice ?? game?.lateSlice;
      const open = Boolean(late?.breachGateOpen);
      state.breachGateOpen = open;
      curtainMat.color.set(open ? '#5ef2c4' : '#ff964f');
      curtainMat.opacity = open ? 0.22 : 0.55 + 0.14 * Math.sin(time * 4.0);
      breachGate.scale.set(1, open ? 0.18 : 1, 1);
    };
  } else if (mapKind === 'rain') {
    // Stage 7: Advancing Spillway Flood Crest Foam/Surge Line & Submerging Shelter Warning Beacons
    const crestGeo = regGeo(bakeParts([
      { geo: new THREE.RingGeometry(24, 26.2, 48), color: '#d8fbff', pos: [0, 0, -10], rot: [-Math.PI / 2, 0, 0] },
      { geo: boxTmp, color: '#e6fcff', pos: [12, 0.04, -84], scale: [68, 0.12, 2.2] },
    ]));
    const crestMat = regMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: '#aef6ff',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const floodCrestRing = new THREE.Mesh(crestGeo, crestMat);
    floodCrestRing.position.y = 1.55;
    group.add(floodCrestRing);

    const siteList = mission?.shelterGroups ?? mission?.sites ?? [];
    const beaconGeo = regGeo(bakeParts([
      { geo: cylTmp, color: '#ff5247', pos: [0, 2.8, 0], scale: [0.28, 5.6, 0.28] },
      { geo: new THREE.RingGeometry(4.9, 5.5, 32), color: '#ff8a47', pos: [0, 0.14, 0], rot: [-Math.PI / 2, 0, 0] },
    ]));
    const beaconMat = regMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: '#ff5c47',
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const shelterFloodBeacons = siteList.map((s, idx) => {
      const m = new THREE.Mesh(beaconGeo, beaconMat);
      m.name = `rain-submerge-beacon-${idx}`;
      m.position.set(s.x, s.y ?? 1.5, s.z);
      m.visible = false;
      group.add(m);
      return m;
    });

    elements.floodCrestRing = floodCrestRing;
    elements.shelterFloodBeacons = shelterFloodBeacons;

    updateStage = (game, dt, time) => {
      const late = game?.lateMissionSlice ?? game?.lateSlice;
      const cleared = Boolean(late?.floodgateCleared);
      const baseY = late?.floodBaseY ?? 1.5;
      const crestY = cleared ? baseY : (late?.floodCrestY ?? baseY);
      state.floodCrestY = crestY;
      world?.setFloodCrest?.(crestY, baseY);

      floodCrestRing.position.y = crestY + 0.08;
      floodCrestRing.position.z = -10 + Math.sin(time * 1.4) * 3.5;
      crestMat.opacity = cleared ? 0.14 : 0.35 + clamp((crestY - baseY) / 8.0, 0, 1) * 0.5;

      const submerged = cleared ? new Set() : new Set(late?.submergedSiteIndices ?? []);
      let litCount = 0;
      for (let i = 0; i < shelterFloodBeacons.length; i++) {
        const site = game?.rescues?.[i];
        const posSrc = site ?? siteList[i];
        const m = shelterFloodBeacons[i];
        if (posSrc) m.position.set(posSrc.x, posSrc.y ?? 1.5, posSrc.z);
        const show = !cleared && submerged.has(i);
        m.visible = show;
        if (show) litCount++;
      }
      state.submergedBeaconCount = litCount;
    };
  } else if (mapKind === 'wildfire') {
    // Stage 8: Animated Volumetric Canyon Fireline Curtain + [V] Coolant Drop Plume + Steam Corridor
    const ribbonGeo = new THREE.PlaneGeometry(1, 1, 12, 6);
    const firelineGeo = regGeo(bakeParts([
      { geo: ribbonGeo, color: '#ff6a2b', pos: [-18, 3.8, -16], scale: [14.5, 6.2, 1], rot: [0, 0.22, 0] },
      { geo: ribbonGeo, color: '#ff9d3b', pos: [6, 4.1, -16], scale: [16.5, 6.8, 1], rot: [0, -0.15, 0] },
      { geo: ribbonGeo, color: '#ff5226', pos: [28, 3.6, 4], scale: [13.5, 5.8, 1], rot: [0, -0.78, 0] },
      { geo: ribbonGeo, color: '#ff7d30', pos: [28, 3.4, 4], scale: [12.5, 5.2, 1], rot: [0, 0.65, 0] },
    ], { keepUv: true }));
    ribbonGeo.dispose();
    const firelineUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0.78 },
    };
    const firelineMat = regMat(compatibility
      ? new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
      : new THREE.ShaderMaterial({
      uniforms: firelineUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorld;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 p = position;
          float sway = sin(p.x * 0.25 + uTime * 3.1 + uv.y * 2.4) * 0.45 * uv.y;
          p.z += sway;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vWorld;
        uniform float uTime;
        uniform float uOpacity;
        float fHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float fNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x),
                     mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.52;
          for (int i = 0; i < 4; i++) {
            v += a * fNoise(p);
            p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.05;
            a *= 0.5;
          }
          return v;
        }
        void main() {
          float edgeX = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float baseFade = smoothstep(0.0, 0.14, vUv.y);
          vec2 q = vec2(vWorld.x * 0.24 + vWorld.z * 0.18, vUv.y * 2.4 - uTime * 1.65);
          float n = fbm(q + vec2(0.0, fbm(q * 1.4 - uTime * 0.8) * 0.65));
          float flame = smoothstep(vUv.y * 0.92 + 0.08, vUv.y * 0.92 + 0.44, n + 0.28);
          float alpha = flame * edgeX * baseFade * (1.0 - smoothstep(0.68, 1.0, vUv.y)) * uOpacity;
          if (alpha < 0.015) discard;
          vec3 deepRed = vec3(0.75, 0.12, 0.03);
          vec3 brightOrg = vec3(1.15, 0.44, 0.08);
          vec3 coreGold = vec3(1.45, 0.96, 0.42);
          vec3 col = mix(deepRed, brightOrg, smoothstep(0.15, 0.62, n * (1.1 - vUv.y * 0.45)));
          col = mix(col, coreGold, smoothstep(0.55, 0.88, n) * (1.0 - vUv.y * 0.75));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    }));
    const firelineCurtain = new THREE.Mesh(firelineGeo, firelineMat);
    group.add(firelineCurtain);

    const plumeGeo = regGeo(bakeParts([
      { geo: coneTmp, color: '#7ef7ff', pos: [0, -3.8, 0], scale: [3.6, 7.6, 3.6] },
      { geo: new THREE.RingGeometry(4.2, 5.4, 32), color: '#aefcff', pos: [0, -7.4, 0], rot: [-Math.PI / 2, 0, 0] },
    ]));
    const plumeMat = regMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: '#7ef7ff',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const coolantPlume = new THREE.Mesh(plumeGeo, plumeMat);
    coolantPlume.name = 'wildfire-coolant-drop-plume';
    coolantPlume.visible = false;
    group.add(coolantPlume);

    const steamGeo = regGeo(bakeParts([
      { geo: cylTmp, color: '#d8f7f2', pos: [26, 3.5, 4], scale: [3.2, 7.0, 3.2] },
      { geo: cylTmp, color: '#c4f5ec', pos: [14, 3.2, -8], scale: [2.8, 6.4, 2.8] },
      { geo: cylTmp, color: '#e2fcf8', pos: [6, 3.4, -16], scale: [3.4, 6.8, 3.4] },
    ]));
    const steamMat = regMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: '#dcfaf5',
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const steamCorridor = new THREE.Mesh(steamGeo, steamMat);
    steamCorridor.visible = false;
    group.add(steamCorridor);

    elements.firelineCurtain = firelineCurtain;
    elements.coolantPlume = coolantPlume;
    elements.steamCorridor = steamCorridor;

    updateStage = (game, dt, time) => {
      const late = game?.lateMissionSlice ?? game?.lateSlice;
      const p = game?.player;
      const tender = (game?.rescues || []).find(r => r?.platform?.type === 'convoy');
      const coolantActive = Boolean(
        (p?.suppressCd ?? 0) > 8.5 ||
        (p?.coolantCd ?? 0) > 8.5 ||
        (p?.coolantVisualTimer ?? 0) > 0 ||
        tender?.sprayTarget
      );
      state.coolantPlumeActive = coolantActive;
      coolantPlume.visible = coolantActive;
      if (coolantActive) {
        const tx = tender?.sprayTarget?.x ?? p?.x ?? 0;
        const ty = p?.y ?? 14;
        const tz = tender?.sprayTarget?.z ?? p?.z ?? 0;
        coolantPlume.position.set(tx, Math.max(9.0, ty), tz);
      }

      const extinguished = Boolean(late?.smokeWallCleared || tender?.steamTarget);
      state.corridorExtinguished = extinguished;
      steamCorridor.visible = extinguished;
      firelineUniforms.uTime.value = time;
      firelineUniforms.uOpacity.value = extinguished ? 0.16 : 0.78;
      if (compatibility) firelineMat.opacity = extinguished ? 0.16 : 0.78;
      firelineCurtain.scale.set(1, extinguished ? 0.26 : 0.96 + 0.08 * Math.sin(time * 4.2), 1);
    };
  } else if (mapKind === 'glacier') {
    // Stage 9: Safe Low Lagoon Pocket [5.0m, 16.5m], Violet EMP Storm Ring, and Icebreaker Cut
    const lagoon = layout.frozenLagoon ?? { x: -1, z: 5, w: 76, d: 89, y: -3.65 };
    const ceilingRingGeo = regGeo(new THREE.RingGeometry(26, 28.2, 48));
    ceilingRingGeo.rotateX(-Math.PI / 2);
    const safeMat = regMat(new THREE.MeshBasicMaterial({
      color: '#5ef5d8',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const lagoonSafeCeiling = new THREE.Mesh(ceilingRingGeo, safeMat);
    lagoonSafeCeiling.name = 'polar-safe-lagoon-ceiling';
    lagoonSafeCeiling.position.set(lagoon.x, 16.5, lagoon.z);
    group.add(lagoonSafeCeiling);

    const floorBeaconGeo = regGeo(bakeParts(
      Array.from({ length: 8 }, (_, i) => {
        const a = (i * TAU) / 8;
        return {
          geo: cylTmp,
          color: '#64f7dc',
          pos: [lagoon.x + Math.cos(a) * 27, 5.0, lagoon.z + Math.sin(a) * 27],
          scale: [0.35, 1.4, 0.35],
        };
      })
    ));
    const lagoonFloorBeacons = new THREE.Mesh(floorBeaconGeo, safeMat);
    group.add(lagoonFloorBeacons);

    const empRingGeo = regGeo(new THREE.RingGeometry(0.92, 1.0, 48));
    empRingGeo.rotateX(-Math.PI / 2);
    const empRingMat = regMat(new THREE.MeshBasicMaterial({
      color: '#c76bff',
      transparent: true,
      opacity: 0.74,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const empBoundaryRing = new THREE.Mesh(empRingGeo, empRingMat);
    empBoundaryRing.name = 'polar-emp-storm-ring';
    empBoundaryRing.position.set(0, 21.5, -30);
    empBoundaryRing.visible = false;
    group.add(empBoundaryRing);

    const cutGeo = regGeo(bakeParts([
      { geo: boxTmp, color: '#7ce8ff', pos: [0, 9.25, -32.6], scale: [176, 0.14, 0.22] },
      { geo: boxTmp, color: '#7ce8ff', pos: [0, 9.25, -27.4], scale: [176, 0.14, 0.22] },
    ]));
    const cutMat = regMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: '#7ce8ff',
      transparent: true,
      opacity: 0.48,
      toneMapped: false,
    }));
    const icebreakerCut = new THREE.Mesh(cutGeo, cutMat);
    group.add(icebreakerCut);

    const polarAurora = buildAuroraRibbons(0.84);
    elements.lagoonSafeCeiling = lagoonSafeCeiling;
    elements.lagoonFloorBeacons = lagoonFloorBeacons;
    elements.empBoundaryRing = empBoundaryRing;
    elements.icebreakerCut = icebreakerCut;
    elements.auroraRibbons = polarAurora.auroraGroup;

    updateStage = (game, dt, time, { reduceMotion = false } = {}) => {
      polarAurora.auroraUniforms.uTime.value = reduceMotion ? 0 : time;
      const late = game?.lateMissionSlice ?? game?.lateSlice;
      const empActive = Boolean(late?.empCycle && late.empCycle !== 'idle');
      state.safePocketHighlighted = empActive;
      safeMat.opacity = empActive ? 0.76 + 0.16 * Math.sin(time * 8.0) : 0.28;
      safeMat.color.set(empActive ? '#68ffcf' : '#52d9e8');

      empBoundaryRing.visible = empActive;
      if (empActive) {
        const ox = late?.empOrigin?.x ?? 0;
        const oz = late?.empOrigin?.z ?? -30;
        const r = late?.empRadius ?? 42;
        empBoundaryRing.position.set(ox, 20.5, oz);
        empBoundaryRing.scale.setScalar(r);
        empRingMat.color.set(late.empCycle === 'pulse' ? '#ff64d8' : '#c76bff');
      }

      const integrity = clamp((late?.convoyIntegrity ?? 100) / 100, 0, 1);
      cutMat.color.set(integrity < 0.45 ? '#ff7058' : '#7ce8ff');
    };
  } else {
    // Stage 10 (volcano): 3-Phase Volcanic Evacuation Escalation
    const craterGlowGeo = regGeo(new THREE.RingGeometry(12.5, 21.5, 48));
    craterGlowGeo.rotateX(-Math.PI / 2);
    const craterGlowMat = regMat(new THREE.MeshBasicMaterial({
      color: '#ff6e2b',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const craterVentGlow = new THREE.Mesh(craterGlowGeo, craterGlowMat);
    craterVentGlow.position.set(0, 1.42, -8);
    group.add(craterVentGlow);

    const plumeUniforms = { uTime: { value: 0 }, uTier: { value: 1 } };
    const ashMat = regMat(compatibility
      ? new THREE.MeshBasicMaterial({
        color: '#6d4b43',
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
      : new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      uniforms: plumeUniforms,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime;
        uniform float uTier;
        varying vec2 vUv;
        void main() {
          float spread = mix(0.18, 0.48, pow(vUv.y, 0.72));
          float cx = (vUv.x - 0.5) / spread;
          float shape = smoothstep(1.0, 0.14, abs(cx)) * smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.58, vUv.y);
          float billow = 0.55 + 0.45 * sin(vUv.y * 11.0 - uTime * 1.15 + sin(vUv.x * 9.0 + uTime * 0.4) * 1.3);
          float ember = (1.0 - smoothstep(0.0, 0.52, vUv.y)) * (0.65 + 0.35 * sin(uTime * 2.4 + vUv.x * 7.0));
          vec3 ash = vec3(0.24, 0.19, 0.21);
          vec3 glow = vec3(1.15, 0.44, 0.12);
          vec3 col = mix(ash, glow, ember * (0.55 + 0.15 * uTier));
          gl_FragColor = vec4(col, clamp(shape * billow * (0.38 + 0.12 * uTier), 0.0, 0.72));
        }
      `,
    }));
    const ashPlumes = new THREE.Group();
    ashPlumes.name = 'volcano-ash-plumes';
    const makePlumePair = (x, y, z, w, h) => {
      const g = regGeo(new THREE.PlaneGeometry(w, h));
      for (const ry of [0, Math.PI * 0.5]) {
        const m = new THREE.Mesh(g, ashMat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        ashPlumes.add(m);
      }
    };
    makePlumePair(0, 14, -8, 22, 26);
    makePlumePair(-125, 134, -272, 92, 118);
    makePlumePair(270, 96, 74, 62, 82);
    group.add(ashPlumes);

    const exfilGeo = regGeo(bakeParts([
      { geo: new THREE.RingGeometry(8.4, 9.6, 40), color: '#6cf7c8', pos: [base.x, (base.y ?? 1.5) + 0.12, base.z], rot: [-Math.PI / 2, 0, 0] },
      { geo: new THREE.RingGeometry(8.4, 9.6, 40), color: '#ffd166', pos: [-14, 1.62, -52], rot: [-Math.PI / 2, 0, 0] },
    ]));
    const exfilMat = regMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: '#6cf7c8',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }));
    const hotExfilBeacons = new THREE.Mesh(exfilGeo, exfilMat);
    hotExfilBeacons.visible = false;
    group.add(hotExfilBeacons);

    elements.craterVentGlow = craterVentGlow;
    elements.ashPlumes = ashPlumes;
    elements.hotExfilBeacons = hotExfilBeacons;

    updateStage = (game, dt, time, { reduceMotion = false } = {}) => {
      const late = game?.lateMissionSlice ?? game?.lateSlice;
      const phase = late?.calderaPhase ?? late?.phase ?? 'outer_flak_net';
      const tier = phase === 'tempest_dreadnought' ? 3 : phase === 'conduit_vent_run' ? 2 : 1;
      state.escalationTier = tier;

      craterGlowMat.opacity = (0.32 + tier * 0.18) + 0.08 * Math.sin(time * (2.2 + tier));
      craterGlowMat.color.set(tier === 3 ? '#ffaa44' : tier === 2 ? '#ff7d33' : '#eb5a28');
      plumeUniforms.uTime.value = reduceMotion ? 0 : time;
      plumeUniforms.uTier.value = tier;
      if (compatibility) {
        ashMat.opacity = 0.36 + tier * 0.1;
        ashMat.color.set(tier === 3 ? '#b85c38' : tier === 2 ? '#8f5242' : '#6d4b43');
      }
      ashPlumes.scale.set(1, 0.88 + tier * 0.12, 1);

      const hotExfil = Boolean(late?.hotExtractionUnlocked || game?.hotExtractionActive);
      state.hotExfilLit = hotExfil;
      hotExfilBeacons.visible = hotExfil;
    };
  }

  boxTmp.dispose();
  cylTmp.dispose();
  coneTmp.dispose();

  let disposed = false;

  return {
    stage,
    mapKind,
    group,
    elements,
    state,
    update(game, dt = 1 / 60, time = 0, opts = {}) {
      if (disposed) return;
      updateStage(game, dt, time, opts);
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

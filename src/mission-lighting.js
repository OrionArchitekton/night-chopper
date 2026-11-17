import * as THREE from 'three';
import { setReflectionLight } from './flight-glazing.js';

// Colors are authored in display sRGB. Fog and the bottom of the sky share a
// color so distant geometry can dissolve into the horizon on either renderer.
// Key positions are in world space, looking back towards the centre of the map.
const profiles = {
  // The quay has amber work lights, with blue water and steel on its shadow side.
  harbor: {
    sky: '#172238', haze: '#766568', density: .0052, glow: '#c88d68', glowStrength: .58,
    key: '#ffca98', keyPower: 2.68, from: [96, 42, -57], exposure: .98,
    overhead: '#aabbd2', bounce: '#745444', ambient: 1.28, rim: '#b1d4ee', rimPower: 1.34, env: .55,
    stars: .29
  },
  canal: {
    sky: '#101b38', haze: '#465e80', density: .0060, glow: '#677490', glowStrength: .36,
    key: '#c5d7ed', keyPower: 2.20, from: [67, 62, -81], exposure: 1.00,
    overhead: '#96abc9', bounce: '#434059', ambient: 1.22, rim: '#91d3dc', rimPower: 1.05,
    stars: .34
  },
  // Broad cool light catches the top of the aircraft. Low ambient leaves the
  // roofs dark enough for the stock beacons and warm station windows to carry.
  islands: {
    sky: '#081225', haze: '#30435e', density: .0055, glow: '#4c526d', glowStrength: .26,
    key: '#c9e0ff', keyPower: 2.85, from: [-86, 68, 37], exposure: 1.04,
    overhead: '#a0b8d5', bounce: '#594853', ambient: 1.18, rim: '#f4bd97', rimPower: 1.44, env: .56,
    stars: .48
  },
  // Rake the sandstone across and from behind. Front faces on the near wall
  // stay in cool skylight while the far crest takes on the dusty blue haze.
  canyon: {
    sky: '#5189a2', haze: '#a6bdc6', density: .0050, glow: '#ebcb9d', glowStrength: .44,
    key: '#ffe3b9', keyPower: 3.35, from: [-95, 57, -30], exposure: 1.04,
    overhead: '#bfd1df', bounce: '#887267', ambient: 1.28, rim: '#b7ccd4', rimPower: .46,
    stars: 0
  },
  snow: {
    sky: '#273b56', haze: '#90a4b2', density: .0063, glow: '#baabb1', glowStrength: .33,
    key: '#c6def6', keyPower: 2.05, from: [-78, 51, -80], exposure: 1.00,
    overhead: '#b7cadc', bounce: '#879caf', ambient: 1.48, rim: '#d3c2c0', rimPower: .55,
    stars: .06
  },
  // A low east key splits the gate faces and reaches across the convoy street.
  // Keep the fill and exposure down so pale stone leaves room for the tracer.
  citadel: {
    sky: '#566986', haze: '#aaa3a3', density: .0061, glow: '#efbd8f', glowStrength: .64,
    key: '#ffd0a3', keyPower: 3.10, from: [98, 56, -46], exposure: 1.04,
    overhead: '#b2c0d2', bounce: '#75636a', ambient: 1.16, rim: '#b2bed7', rimPower: .68,
    stars: .025, bloom: .34, env: .58
  },
  rain: {
    sky: '#283c4a', haze: '#677e87', density: .0075, glow: '#88999b', glowStrength: .30,
    key: '#cbdfdf', keyPower: 1.84, from: [-62, 84, -62], exposure: 1.03,
    overhead: '#b5ced2', bounce: '#60767a', ambient: 1.65, rim: '#aac6da', rimPower: .72,
    stars: 0, bloom: .32, env: .52
  },
  wildfire: {
    sky: '#453945', haze: '#9c7b6d', density: .0067, glow: '#dfa277', glowStrength: .62,
    key: '#ffc28e', keyPower: 2.85, from: [-91, 51, -62], exposure: 1.00,
    overhead: '#c5b5b1', bounce: '#88523d', ambient: 1.27, rim: '#a5b4c2', rimPower: .72,
    stars: 0, bloom: .46, env: .56
  },
  glacier: {
    sky: '#42647c', haze: '#b1c5cd', density: .0056, glow: '#deddd2', glowStrength: .35,
    key: '#eef7ff', keyPower: 2.6, from: [69, 91, -49], exposure: 1.04,
    overhead: '#c4dbe7', bounce: '#97b4c3', ambient: 1.44, rim: '#acd7dd', rimPower: .71,
    stars: 0, bloom: .28, env: .68
  },
  volcano: {
    sky: '#322e43', haze: '#8b757b', density: .0062, glow: '#ca8d74', glowStrength: .56,
    key: '#ffbea3', keyPower: 2.63, from: [85, 52, -70], exposure: 1.02,
    overhead: '#b4afc2', bounce: '#86564b', ambient: 1.18, rim: '#a6b4d1', rimPower: .80,
    stars: 0, bloom: .48, env: .54
  }
};

const studio = {
  overhead: '#e4f0ff', bounce: '#c5a991', ambient: 1.12, haze: '#506475',
  key: '#ffecd1', keyPower: 2.5, from: [-3, 6, -4], exposure: 1.1,
  rim: '#b1defc', rimPower: 2.3, fillFrom: [4, 2, 4], env: .52
};

export function buildBiomeEnvironment(pmremGenerator, mapKind = 'harbor') {
  const p = profiles[mapKind] ?? profiles.harbor;
  const envScene = new THREE.Scene();
  const keyDir = new THREE.Vector3(...p.from).normalize();
  const accentColor = mapKind === 'canal' ? '#58e3ff'
    : mapKind === 'volcano' ? '#ff672c'
    : mapKind === 'wildfire' ? '#ff8e47'
    : mapKind === 'glacier' || mapKind === 'snow' ? '#cbeeff'
    : mapKind === 'harbor' ? '#ffb76b'
    : p.glow;
  const underGlow = mapKind === 'volcano' ? 0.55 : mapKind === 'wildfire' ? 0.35 : mapKind === 'canal' ? 0.25 : 0.0;

  const domeGeo = new THREE.SphereGeometry(28, 24, 14);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uSky: { value: new THREE.Color(p.sky) },
      uHaze: { value: new THREE.Color(p.haze) },
      uBounce: { value: new THREE.Color(p.bounce) },
      uKey: { value: new THREE.Color(p.key) },
      uRim: { value: new THREE.Color(p.rim) },
      uAccent: { value: new THREE.Color(accentColor) },
      uKeyDir: { value: keyDir },
      uUnderGlow: { value: underGlow }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uSky, uHaze, uBounce, uKey, uRim, uAccent, uKeyDir;
      uniform float uUnderGlow;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 base = d.y >= 0.0
          ? mix(uHaze, uSky, smoothstep(0.0, 0.72, d.y))
          : mix(uHaze * 0.75, uBounce * 0.6, smoothstep(0.0, -0.65, d.y));
        float keySpot = pow(max(dot(d, uKeyDir), 0.0), 18.0);
        float rimBand = pow(max(dot(d, normalize(vec3(-uKeyDir.x, 0.35, -uKeyDir.z))), 0.0), 8.0);
        float horizonBand = exp(-abs(d.y) * 9.0);
        vec3 col = base * 1.15 + uKey * keySpot * 2.2 + uRim * rimBand * 0.9 + uAccent * horizonBand * 0.42;
        if (uUnderGlow > 0.0 && d.y < 0.0) {
          col += uAccent * smoothstep(-0.05, -0.7, d.y) * uUnderGlow * 1.3;
        }
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);

  const cardGeo = new THREE.PlaneGeometry(10, 6);
  const keyCardMat = new THREE.MeshBasicMaterial({ color: p.key, side: THREE.DoubleSide });
  keyCardMat.color.multiplyScalar(2.4);
  const keyCard = new THREE.Mesh(cardGeo, keyCardMat);
  keyCard.position.copy(keyDir).multiplyScalar(20);
  keyCard.lookAt(0, 0, 0);
  envScene.add(keyCard);

  const rimCardMat = new THREE.MeshBasicMaterial({ color: accentColor, side: THREE.DoubleSide });
  rimCardMat.color.multiplyScalar(1.3);
  const rimCard = new THREE.Mesh(cardGeo, rimCardMat);
  rimCard.position.set(-keyDir.x * 18, 4, -keyDir.z * 18);
  rimCard.lookAt(0, 0, 0);
  envScene.add(rimCard);

  const rt = pmremGenerator.fromScene(envScene, 0.04);
  domeGeo.dispose(); domeMat.dispose();
  cardGeo.dispose(); keyCardMat.dispose(); rimCardMat.dispose();
  return rt;
}

// Models in the inspector use the same key, fill, exposure and canopy uniforms as flight.
export function applyObjectLighting(view, kind) {
  const p = kind === 'studio' ? studio : profiles[kind] ?? profiles.harbor;
  const { scene, renderer, hemisphere, sun, fill } = view;
  if (view.assets?.reflection) setReflectionLight(view.assets.reflection, p);
  renderer.toneMappingExposure = p.exposure;
  scene.environmentIntensity = p.env ?? (p.stars > .2 ? .48 : .62);
  hemisphere.color.set(p.overhead);
  hemisphere.groundColor.set(p.bounce);
  hemisphere.intensity = p.ambient;
  sun.color.set(p.key);
  sun.intensity = p.keyPower;
  sun.position.set(...p.from);
  fill.color.set(p.rim);
  fill.intensity = p.rimPower;
  // Fill the side away from the key on tiers that have no cast shadows too.
  if (p.fillFrom) fill.position.set(...p.fillFrom);
  else fill.position.set(-p.from[0], 38, -p.from[2]);

  return p;
}

export function applyMissionLighting(view, mapKind) {
  const p = applyObjectLighting(view, mapKind);
  const { scene, sun, skyMaterial, moon, stars } = view;
  view.updateBiomeEnvironment?.(mapKind);
  scene.fog.color.set(p.haze);
  scene.fog.density = p.density;
  scene.background.set(p.haze);
  // The Canvas renderer paints its own two-stop sky and water gradients.
  scene.userData.backgroundPalette = {
    skyTop: p.sky, skyBottom: p.haze,
    waterTop: mapKind === 'rain' ? '#153342' : '#102b40',
    waterBottom: mapKind === 'rain' ? '#234a53' : '#163b4b'
  };

  if (view.bloomPass) {
    view.bloomPass.strength = p.bloom ?? (p.stars > .2 ? .44 : .34);
    view.bloomPass.threshold = p.stars > .2 ? .88 : .96;
  }
  const u = skyMaterial.uniforms;
  u.zenith.value.set(p.sky);
  u.horizon.value.set(p.haze);
  u.glow.value.set(p.glow);
  u.strength.value = p.glowStrength;
  u.bearing.value.set(p.from[0], p.from[2]).normalize();
  moon.position.copy(sun.position).normalize().multiplyScalar(345);
  moon.material.color.set(p.key);
  stars.material.opacity = p.stars;

  const waterUniforms = view.world?.group?.getObjectByName('Animated open water')?.material?.uniforms;
  if (waterUniforms?.uSunDir) {
    waterUniforms.uSunDir.value.copy(sun.position).normalize();
    waterUniforms.uSunColor.value.set(p.key);
    waterUniforms.uSkyColor.value.set(p.sky);
    waterUniforms.uHorizonColor.value.set(p.haze);
  }
  if (view.baseLighting) {
    view.baseLighting.sunIntensity = sun.intensity;
    view.baseLighting.sunColor.copy(sun.color);
    view.baseLighting.glowStrength = u.strength.value;
    view.lightningFlash = 0;
  }
}

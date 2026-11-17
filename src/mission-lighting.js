import * as THREE from 'three';
import { setReflectionLight } from './flight-glazing.js';
import { createMissionSkyMaterial, createMissionSkyUniforms, setMissionSkyUniforms } from './mission-sky.js';

// Colors are authored in display sRGB. Fog and the bottom of the sky share a
// color so distant geometry can dissolve into the horizon on either renderer.
// Key positions are in world space, looking back towards the centre of the map.
const profiles = {
  // The quay has amber work lights, with blue water and steel on its shadow side.
  harbor: {
    sky: '#10243b', haze: '#526c80', density: .0054, glow: '#c7b59a', glowStrength: .20,
    key: '#f7e7d3', keyPower: 1.96, from: [96, 54, -57], exposure: .98,
    overhead: '#acc4d8', bounce: '#454e57', ambient: .76, rim: '#b7cee0', rimPower: .26, env: 1.02,
    stars: .05, cloudCover: .52, cloudLight: '#8199ad', cloudShade: '#253d55'
  },
  canal: {
    sky: '#101b38', haze: '#465e80', density: .0060, glow: '#677490', glowStrength: .36,
    key: '#c5d7ed', keyPower: 2.20, from: [67, 62, -81], exposure: 1.00,
    overhead: '#96abc9', bounce: '#434059', ambient: .84, rim: '#91d3dc', rimPower: .48, env: .78,
    stars: .34, cloudCover: .52, cloudLight: '#697e98', cloudShade: '#182b48'
  },
  // Broad cool light catches the top of the aircraft. Low ambient leaves the
  // roofs dark enough for the stock beacons and warm station windows to carry.
  islands: {
    sky: '#081225', haze: '#30435e', density: .0055, glow: '#4c526d', glowStrength: .26,
    key: '#c9e0ff', keyPower: 2.85, from: [-86, 68, 37], exposure: 1.04,
    overhead: '#a0b8d5', bounce: '#594853', ambient: .79, rim: '#f4bd97', rimPower: .62, env: .84,
    stars: .48, cloudCover: .40, cloudLight: '#697a93', cloudShade: '#122039'
  },
  // Rake the sandstone across and from behind. Front faces on the near wall
  // stay in cool skylight while the far crest takes on the dusty blue haze.
  canyon: {
    sky: '#5189a2', haze: '#a6bdc6', density: .0050, glow: '#ebcb9d', glowStrength: .44,
    key: '#ffe3b9', keyPower: 3.35, from: [-95, 57, -30], exposure: 1.04,
    overhead: '#bfd1df', bounce: '#887267', ambient: .86, rim: '#b7ccd4', rimPower: .24, env: .82,
    stars: 0, cloudCover: .31, cloudLight: '#dfd7c6', cloudShade: '#66849b'
  },
  snow: {
    sky: '#273b56', haze: '#90a4b2', density: .0063, glow: '#baabb1', glowStrength: .33,
    key: '#c6def6', keyPower: 2.05, from: [-78, 51, -80], exposure: 1.00,
    overhead: '#b7cadc', bounce: '#879caf', ambient: 1.13, rim: '#d3c2c0', rimPower: .27, env: .76,
    stars: .06, cloudCover: .71, cloudLight: '#bec9d2', cloudShade: '#465d78'
  },
  // A low east key splits the gate faces and reaches across the convoy street.
  // Keep the fill and exposure down so pale stone leaves room for the tracer.
  citadel: {
    sky: '#566986', haze: '#aaa3a3', density: .0061, glow: '#efbd8f', glowStrength: .64,
    key: '#ffd0a3', keyPower: 3.10, from: [98, 56, -46], exposure: 1.04,
    overhead: '#b2c0d2', bounce: '#75636a', ambient: .82, rim: '#b2bed7', rimPower: .31,
    stars: .025, bloom: .25, env: .80, cloudCover: .44, cloudLight: '#d2b9a7', cloudShade: '#596780'
  },
  rain: {
    sky: '#283c4a', haze: '#677e87', density: .0075, glow: '#88999b', glowStrength: .30,
    key: '#cbdfdf', keyPower: 1.84, from: [-62, 84, -62], exposure: 1.03,
    overhead: '#b5ced2', bounce: '#60767a', ambient: 1.20, rim: '#aac6da', rimPower: .34,
    stars: 0, bloom: .24, env: .76, cloudCover: .85, cloudLight: '#9baeb5', cloudShade: '#314a5c'
  },
  wildfire: {
    sky: '#453945', haze: '#9c7b6d', density: .0067, glow: '#dfa277', glowStrength: .62,
    key: '#ffc28e', keyPower: 2.85, from: [-91, 51, -62], exposure: 1.00,
    overhead: '#c5b5b1', bounce: '#88523d', ambient: .91, rim: '#a5b4c2', rimPower: .30,
    stars: 0, bloom: .32, env: .80, cloudCover: .66, cloudLight: '#c1a08a', cloudShade: '#554c59'
  },
  glacier: {
    sky: '#42647c', haze: '#b1c5cd', density: .0056, glow: '#deddd2', glowStrength: .35,
    key: '#eef7ff', keyPower: 2.6, from: [69, 91, -49], exposure: 1.04,
    overhead: '#c4dbe7', bounce: '#97b4c3', ambient: 1.05, rim: '#acd7dd', rimPower: .32,
    stars: 0, bloom: .22, env: .85, cloudCover: .48, cloudLight: '#dfedf0', cloudShade: '#65869b'
  },
  volcano: {
    sky: '#322e43', haze: '#8b757b', density: .0062, glow: '#ca8d74', glowStrength: .56,
    key: '#ffbea3', keyPower: 2.63, from: [85, 52, -70], exposure: 1.02,
    overhead: '#b4afc2', bounce: '#86564b', ambient: .86, rim: '#a6b4d1', rimPower: .33,
    stars: 0, bloom: .34, env: .78, cloudCover: .70, cloudLight: '#b99b9e', cloudShade: '#48475c'
  }
};

const studio = {
  overhead: '#e4f0ff', bounce: '#c5a991', ambient: 1.12, haze: '#506475',
  key: '#ffecd1', keyPower: 2.5, from: [-3, 6, -4], exposure: 1.1,
  rim: '#b1defc', rimPower: 2.3, fillFrom: [4, 2, 4], env: .52
};

export function buildBiomeEnvironment(pmremGenerator, mapKind = 'harbor', photoTexture = null) {
  const p = profiles[mapKind] ?? profiles.harbor;
  const envScene = new THREE.Scene();
  const uniforms = createMissionSkyUniforms({ photoTexture });
  setMissionSkyUniforms(uniforms, p, mapKind);
  const geometry = new THREE.SphereGeometry(28, 24, 14);
  const material = createMissionSkyMaterial({ environment: true, uniforms });
  envScene.add(new THREE.Mesh(geometry, material));
  // The cube-UV target owns the result; the temporary source has no lifetime
  // past this call, including a failed allocation during graphics recovery.
  try {
    return pmremGenerator.fromScene(envScene, .025);
  } finally {
    geometry.dispose();
    material.dispose();
  }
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
    view.bloomPass.strength = p.bloom ?? (p.stars > .2 ? .31 : .25);
    view.bloomPass.threshold = p.stars > .2 ? 1.05 : 1.12;
  }
  const u = skyMaterial.uniforms;
  setMissionSkyUniforms(u, p, mapKind);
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

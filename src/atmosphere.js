import * as THREE from 'three';
import { clamp, rng } from './config.js';
import { getRenderQuality } from './render-quality.js';
import { createDistrictWeather } from './district-weather.js';

const PRESETS = {
  rain: { color: '#b0dae8', opacity: .43, speed: 29, drift: 5.2, width: 168, depth: 144, height: 49, budget: 360 },
  snow: { color: '#e8f8ff', opacity: .82, speed: 3.7, drift: 2.8, width: 168, depth: 144, height: 48, budget: 300 },
  embers: { color: '#ffb35d', opacity: .8, speed: -3.8, drift: 1.9, width: 160, depth: 138, height: 40, budget: 120 },
  ash: { color: '#d1c5b7', opacity: .57, speed: 2.2, drift: 2.4, width: 160, depth: 138, height: 46, budget: 190 }
};
const wrap = (value, size) => ((value % size) + size) % size;
const ORIGIN = Object.freeze({x:0,z:0});

/** Decorative weather shares simulation time, so pausing also stops every flake.
 * Damage and wind remain in the announced map hazards, never in this renderer. */
export function createAtmosphere(mission, { compatibility = false } = {}) {
  const group = new THREE.Group();
  group.name = 'mission-atmosphere';
  const kind = mission.weather?.kind, preset = PRESETS[kind];
  let disposed = false;
  if (!preset) {
    group.userData.update = () => {};
    group.userData.dispose = () => { group.removeFromParent(); };
    return group;
  }
  const intensity = clamp(Number.isFinite(mission.weather.intensity) ? mission.weather.intensity : .5, 0, 1);
  const limit = intensity === 0 ? 0 : Math.round(preset.budget * (compatibility ? .68 : 1) * (.45 + intensity * .55));
  const isBillboardFlake = !compatibility && kind !== 'rain';
  const geometry = kind === 'rain'
    ? new THREE.BoxGeometry(1, 1, 1)
    : isBillboardFlake
      ? new THREE.PlaneGeometry(1.55, 1.55)
      : new THREE.IcosahedronGeometry(1, 0);
  const material = new THREE.MeshBasicMaterial({ color: preset.color, transparent: true, opacity: preset.opacity, depthWrite: false });
  const weatherUniforms = {
    uSubTime: { value: 0 },
    uSpeed: { value: preset.speed },
    uDrift: { value: preset.drift },
    uHeight: { value: preset.height },
    uRain: { value: kind === 'rain' ? 1 : 0 }
  };
  if (!compatibility) {
    material.customProgramCacheKey = () => `nc-gpu-weather-v2-${kind}`;
    material.onBeforeCompile = shader => {
      shader.uniforms.uSubTime = weatherUniforms.uSubTime;
      shader.uniforms.uSpeed = weatherUniforms.uSpeed;
      shader.uniforms.uDrift = weatherUniforms.uDrift;
      shader.uniforms.uHeight = weatherUniforms.uHeight;
      shader.uniforms.uRain = weatherUniforms.uRain;
      const begin = '#include <begin_vertex>';
      if (shader.vertexShader.includes(begin)) {
        shader.vertexShader = `
          uniform float uSubTime;
          uniform float uSpeed;
          uniform float uDrift;
          uniform float uHeight;
          uniform float uRain;
          varying float vWeatherSpan;
          varying vec2 vFlakeUv;
        \n` + shader.vertexShader.replace(begin, begin + `
          vWeatherSpan = position.y + 0.5;
          vFlakeUv = uv;
          #ifdef USE_INSTANCING
            float instY = instanceMatrix[3][1];
            float dy = mod(instY - 2.0 - uSubTime * uSpeed, uHeight) + 2.0 - instY;
            float phase = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.53;
            float swayX = (1.0 - uRain) * sin(uSubTime * 2.4 + phase) * 0.45;
            float swayZ = (1.0 - uRain) * cos(uSubTime * 1.9 + phase * 1.7) * 0.35;
            float swayY = (1.0 - uRain) * sin(uSubTime * 1.4 + phase * 1.3) * 0.14;
            vec3 gpuOffset = vec3(uSubTime * uDrift + swayX, dy + swayY, uSubTime * 0.55 + swayZ);
          #endif
        `).replace('#include <project_vertex>', isBillboardFlake ? `
          vec4 mvPosition = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            vec3 instCenter = instanceMatrix[3].xyz + gpuOffset;
            float instScale = length(instanceMatrix[0].xyz);
            mvPosition = modelViewMatrix * vec4(instCenter, 1.0);
            float spinAng = phase + uSubTime * 0.65;
            vec2 rPos = vec2(
              position.x * cos(spinAng) - position.y * sin(spinAng),
              position.x * sin(spinAng) + position.y * cos(spinAng)
            );
            mvPosition.xy += rPos * instScale;
          #else
            mvPosition = modelViewMatrix * mvPosition;
          #endif
          gl_Position = projectionMatrix * mvPosition;
        ` : `
          vec4 mvPosition = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
            mvPosition.x += uRain * (position.y * uDrift * 0.014);
            mvPosition.xyz += gpuOffset;
          #endif
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;
        `);
      }
      if (kind === 'rain' && shader.fragmentShader.includes('#include <dithering_fragment>')) {
        shader.fragmentShader = `varying float vWeatherSpan;\n` + shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `gl_FragColor.a *= sin(clamp(vWeatherSpan, 0.0, 1.0) * 3.14159265) * 0.85 + 0.15;\n#include <dithering_fragment>`
        );
      } else if (isBillboardFlake && shader.fragmentShader.includes('#include <dithering_fragment>')) {
        shader.fragmentShader = `varying vec2 vFlakeUv;\n` + shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `vec2 fc = vFlakeUv * 2.0 - 1.0;
          float fr = length(fc);
          if (fr > 1.0) discard;
          float bokeh = exp(-fr * fr * 3.4) * smoothstep(1.0, 0.22, fr);
          ${kind === 'snow' ? 'float hexFacet = 0.86 + 0.14 * cos(atan(fc.y, fc.x) * 6.0); bokeh *= hexFacet;' : ''}
          gl_FragColor.a *= bokeh;
          #include <dithering_fragment>`
        );
      }
    };
  }
  const particles = new THREE.InstancedMesh(geometry, material, limit);
  particles.name = `${kind}-particles`;
  particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  particles.frustumCulled = false;
  group.add(particles);
  const localWeather = createDistrictWeather(mission, compatibility);
  if (localWeather) group.add(localWeather.group);
  const random = rng((mission.seed || 1) + 9107), transform = new THREE.Object3D();
  const seeds = Array.from({ length: limit }, () => ({ x: random() * preset.width, z: random() * preset.depth,
    y: random() * preset.height, size: .075 + random() * .12, phase: random() * Math.PI * 2 }));
  group.userData.kind = kind;
  group.userData.particles = particles;
  let lastTick=NaN,lastTickTime=0,lastX=NaN,lastZ=NaN,lastReduced=null,lastQuality=null;
  group.userData.update = (time, center = ORIGIN, settings = {}) => {
    if (disposed) return;
    const reduced = !!settings.reduceMotion;
    const front = reduced ? 0 : clamp(Number.isFinite(settings.frontIntensity) ? settings.frontIntensity : 0, 0, 1);
    const windX = reduced ? 0 : (Number.isFinite(settings.windX) ? settings.windX : 0);
    const windZ = reduced ? 0 : (Number.isFinite(settings.windZ) ? settings.windZ : 0);
    const quality=settings.quality==='low'?'low':'high',budget=getRenderQuality(quality);
    const rawTime=Number.isFinite(time)?time:0,tick=Math.floor(rawTime*budget.weatherHz);
    const x0=Number.isFinite(center?.x)?center.x:0,z0=Number.isFinite(center?.z)?center.z:0;
    const tickTime=tick/budget.weatherHz*(reduced?.18:1);
    if (!compatibility) {
      weatherUniforms.uSubTime.value = (rawTime * (reduced ? .18 : 1)) - lastTickTime;
      weatherUniforms.uSpeed.value = preset.speed * (1 + front * .48);
      weatherUniforms.uDrift.value = preset.drift * (1 + front * 1.15) + windX * .45;
    }
    if(tick===lastTick&&Math.abs(x0-lastX)<8&&Math.abs(z0-lastZ)<8&&lastReduced===reduced&&lastQuality===quality)return;
    lastTick=tick;lastTickTime=tickTime;lastX=x0;lastZ=z0;lastReduced=reduced;lastQuality=quality;
    if (!compatibility) weatherUniforms.uSubTime.value = 0;
    const t=tickTime;
    localWeather?.update(t,quality,reduced);
    const count = Math.min(limit, Math.round(limit * budget.weatherScale * (reduced ? .22 : 1 + front * .25)));
    particles.count = count;
    material.opacity = clamp(preset.opacity * (reduced ? .68 : 1 + front * .28 + (kind === 'embers' ? .08 : 0)), 0, .95);
    const slantX = clamp(windX * 0.025, -0.35, 0.35);
    const slantZ = clamp(windZ * 0.025, -0.35, 0.35);
    for (let i = 0; i < count; i++) {
      const seed = seeds[i], wave = Math.sin(t * .6 + seed.phase);
      const x = wrap(seed.x + t * (preset.drift * (1 + front * .9) + windX * .45) - x0, preset.width) + x0 - preset.width / 2;
      const z = wrap(seed.z + t * (.55 + windZ * .45) - z0, preset.depth) + z0 - preset.depth / 2;
      const y = 2 + wrap(seed.y - t * preset.speed * (1 + front * .35), preset.height);
      transform.position.set(x + (kind === 'rain' ? 0 : wave * (1.2 + front * .8)), y, z);
      if (kind === 'rain') {
        transform.rotation.set(.03 + slantZ, 0, .18 + front * .16 - slantX);
        transform.scale.set(.048, (1.7 + seed.size * 6) * (1 + front * .22), .048);
      } else {
        transform.rotation.set(seed.phase + t * .25, seed.phase, t * .17);
        transform.scale.setScalar(seed.size * (kind === 'snow' ? 1.2 : kind === 'embers' ? 1.15 : 1) * (1 + front * .15));
      }
      transform.updateMatrix();
      particles.setMatrixAt(i, transform.matrix);
    }
    particles.instanceMatrix.needsUpdate = true;
  };
  group.userData.dispose = () => {
    if (disposed) return;
    disposed = true;
    localWeather?.dispose();
    particles.dispose(); geometry.dispose(); material.dispose();
    group.removeFromParent();
  };
  group.userData.update(0);
  return group;
}

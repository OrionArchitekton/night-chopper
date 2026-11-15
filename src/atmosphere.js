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
  const geometry = kind === 'rain' ? new THREE.BoxGeometry(1, 1, 1) : new THREE.IcosahedronGeometry(1, 0);
  const material = new THREE.MeshBasicMaterial({ color: preset.color, transparent: true, opacity: preset.opacity, depthWrite: false });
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
  let lastTick=NaN,lastX=NaN,lastZ=NaN,lastReduced=null,lastQuality=null;
  group.userData.update = (time, center = ORIGIN, settings = {}) => {
    if (disposed) return;
    const reduced = !!settings.reduceMotion;
    const quality=settings.quality==='low'?'low':'high',budget=getRenderQuality(quality);
    const rawTime=Number.isFinite(time)?time:0,tick=Math.floor(rawTime*budget.weatherHz);
    const x0=Number.isFinite(center?.x)?center.x:0,z0=Number.isFinite(center?.z)?center.z:0;
    if(tick===lastTick&&Math.abs(x0-lastX)<8&&Math.abs(z0-lastZ)<8&&lastReduced===reduced&&lastQuality===quality)return;
    lastTick=tick;lastX=x0;lastZ=z0;lastReduced=reduced;lastQuality=quality;
    const t=tick/budget.weatherHz*(reduced?.18:1);
    localWeather?.update(t,quality,reduced);
    const count = Math.round(limit * budget.weatherScale * (reduced ? .22 : 1));
    particles.count = count;
    material.opacity = preset.opacity * (reduced ? .68 : 1);
    for (let i = 0; i < count; i++) {
      const seed = seeds[i], wave = Math.sin(t * .6 + seed.phase);
      const x = wrap(seed.x + t * preset.drift - x0, preset.width) + x0 - preset.width / 2;
      const z = wrap(seed.z + t * .55 - z0, preset.depth) + z0 - preset.depth / 2;
      const y = 2 + wrap(seed.y - t * preset.speed, preset.height);
      transform.position.set(x + (kind === 'rain' ? 0 : wave * 1.2), y, z);
      if (kind === 'rain') {
        transform.rotation.set(.03, 0, .18);
        transform.scale.set(.048, 1.7 + seed.size * 6, .048);
      } else {
        transform.rotation.set(seed.phase + t * .25, seed.phase, t * .17);
        transform.scale.setScalar(seed.size * (kind === 'snow' ? 1.2 : 1));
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

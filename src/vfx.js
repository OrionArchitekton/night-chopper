import * as THREE from 'three';
import { getRenderQuality } from './render-quality.js';

const MAX_SPRITES = 240;
const MAX_SMOKE = 140;
const MAX_RINGS = 28;
const LIGHT_POOL = 3;

function radialTexture(stops, size = 64) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSearchlightCone() {
  const geo = new THREE.ConeGeometry(7.2, 22, 24, 1, true);
  geo.translate(0, -11, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color('#e4edf2') },
      uIntensity: { value: 0.075 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        float vertical = smoothstep(0.0, 0.72, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 1.35);
        float alpha = vertical * edge * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Searchlight beam cone';
  mesh.position.set(0, -0.7, -1.4);
  mesh.rotation.x = -0.18;
  mesh.frustumCulled = false;
  return mesh;
}

export function createVfxManager(scene, { compatibility = false } = {}) {
  const group = new THREE.Group();
  group.name = 'VFX system';
  scene.add(group);

  const glowTex = radialTexture([
    [0.0, 'rgba(255,255,255,1)'],
    [0.25, 'rgba(255,232,175,0.9)'],
    [0.55, 'rgba(255,130,60,0.38)'],
    [1.0, 'rgba(255,80,20,0)']
  ]);
  const smokeTex = radialTexture([
    [0.0, 'rgba(210,220,232,0.55)'],
    [0.45, 'rgba(120,132,148,0.32)'],
    [1.0, 'rgba(40,48,60,0)']
  ]);

  const quadGeo = new THREE.PlaneGeometry(1, 1);
  const spriteMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: '#ffffff',
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  });
  const smokeMat = new THREE.MeshBasicMaterial({
    map: smokeTex,
    color: '#ffffff',
    transparent: true,
    opacity: 0.48,
    depthWrite: false
  });
  const ringGeo = new THREE.RingGeometry(0.72, 1.0, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false
  });

  const spriteMesh = new THREE.InstancedMesh(quadGeo, spriteMat, MAX_SPRITES);
  const smokeMesh = new THREE.InstancedMesh(quadGeo, smokeMat, MAX_SMOKE);
  const ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, MAX_RINGS);
  for (const m of [spriteMesh, smokeMesh, ringMesh]) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    group.add(m);
  }

  // Pooled dynamic lights for explosions, rockets, and impact flashes.
  const lights = [];
  if (!compatibility) {
    for (let i = 0; i < LIGHT_POOL; i++) {
      const light = new THREE.PointLight('#ffaa60', 0, 46, 1.6);
      light.castShadow = false;
      scene.add(light);
      lights.push({ light, life: 0, max: 1, baseIntensity: 0 });
    }
  }

  const sprites = [];
  const smokes = [];
  const rings = [];
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  function flashLight(x, y, z, hex, intensity = 38, distance = 48, duration = 0.28) {
    if (!lights.length) return;
    let slot = lights[0];
    for (const l of lights) if (l.life <= 0 || l.life < slot.life) slot = l;
    slot.light.position.set(x, y, z);
    slot.light.color.set(hex);
    slot.baseIntensity = intensity;
    slot.light.distance = distance;
    slot.life = duration;
    slot.max = duration;
    slot.light.intensity = intensity;
  }

  function pushSprite(p) {
    if (sprites.length >= MAX_SPRITES) sprites.shift();
    sprites.push(p);
  }
  function pushSmoke(p) {
    if (smokes.length >= MAX_SMOKE) smokes.shift();
    smokes.push(p);
  }
  function pushRing(p) {
    if (rings.length >= MAX_RINGS) rings.shift();
    rings.push(p);
  }

  function spawnExplosion(x, y, z, big = false, kind = 'explosion', quality = 'high', reduceMotion = false) {
    const budget = getRenderQuality(quality);
    const scale = budget.burstScale * (reduceMotion ? 0.45 : 1);
    if (kind === 'rescue') {
      pushRing({ x, y: y + 0.4, z, radius: 1.5, maxRadius: 8.5, life: 0.45, max: 0.45, color: '#8effd2' });
      const sparks = Math.max(4, Math.round(12 * scale));
      for (let i = 0; i < sparks; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 4 + Math.random() * 6;
        pushSprite({
          x, y, z, vx: Math.cos(a) * spd, vy: 5 + Math.random() * 7, vz: Math.sin(a) * spd,
          life: 0.45 + Math.random() * 0.25, max: 0.7, size0: 1.4, size1: 0.3,
          color: '#b8ffdf', gravity: 4
        });
      }
      flashLight(x, y + 2, z, '#7af5c6', 24, 34, 0.32);
      return;
    }

    if (kind === 'hit') {
      pushSprite({
        x, y, z, vx: 0, vy: 0, vz: 0, life: 0.14, max: 0.14,
        size0: 2.2, size1: 4.5, color: '#ff9c6e', gravity: 0
      });
      const sparks = Math.max(3, Math.round(8 * scale));
      for (let i = 0; i < sparks; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 6 + Math.random() * 11;
        pushSprite({
          x, y, z, vx: Math.cos(a) * spd, vy: (Math.random() - 0.3) * 8, vz: Math.sin(a) * spd,
          life: 0.2 + Math.random() * 0.2, max: 0.4, size0: 1.1, size1: 0.15,
          color: '#ffd08e', gravity: 10
        });
      }
      flashLight(x, y, z, '#ff7744', 22, 28, 0.16);
      return;
    }

    // Core fireball + expanding shockwave ring + smoke + hot sparks
    const coreSize = big ? 13 : 6.8;
    pushSprite({
      x, y, z, vx: 0, vy: 1.5, vz: 0, life: big ? 0.42 : 0.26, max: big ? 0.42 : 0.26,
      size0: coreSize * 0.35, size1: coreSize, color: '#fff3c4', gravity: -1
    });
    pushRing({
      x, y, z, radius: big ? 2.5 : 1.2, maxRadius: big ? 22 : 11,
      life: big ? 0.55 : 0.35, max: big ? 0.55 : 0.35, color: big ? '#ffb86b' : '#ff9854'
    });

    const fireballs = Math.max(4, Math.round((big ? 18 : 9) * scale));
    for (let i = 0; i < fireballs; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (big ? 16 : 9) * (0.25 + Math.random() * 0.85);
      const life = 0.28 + Math.random() * (big ? 0.45 : 0.25);
      pushSprite({
        x: x + (Math.random() - 0.5) * 2, y: y + (Math.random() - 0.5) * 1.5, z: z + (Math.random() - 0.5) * 2,
        vx: Math.cos(a) * spd, vy: (Math.random() - 0.2) * (big ? 11 : 6), vz: Math.sin(a) * spd,
        life, max: life, size0: big ? 4.4 : 2.6, size1: 0.4,
        color: Math.random() > 0.35 ? '#ff9f4d' : '#ff5f3d', gravity: 3
      });
    }

    const smokeCount = Math.max(3, Math.round((big ? 14 : 6) * scale));
    for (let i = 0; i < smokeCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (big ? 8 : 4.5) * Math.random();
      const life = 0.7 + Math.random() * (big ? 1.1 : 0.65);
      pushSmoke({
        x: x + (Math.random() - 0.5) * 2.2, y, z: z + (Math.random() - 0.5) * 2.2,
        vx: Math.cos(a) * spd, vy: 2.5 + Math.random() * 4.5, vz: Math.sin(a) * spd,
        life, max: life, size0: big ? 2.8 : 1.7, size1: big ? 8.5 : 4.8,
        color: big ? '#3e3842' : '#4a525e'
      });
    }

    flashLight(x, y, z, '#ff944d', big ? 68 : 42, big ? 72 : 46, big ? 0.48 : 0.28);
  }

  function spawnMuzzle(x, y, z, angle, hex = '#9fffe4', isRocket = false) {
    const fx = x + Math.sin(angle) * 2.5;
    const fz = z - Math.cos(angle) * 2.5;
    pushSprite({
      x: fx, y, z: fz, vx: Math.sin(angle) * 6, vy: 0, vz: -Math.cos(angle) * 6,
      life: isRocket ? 0.16 : 0.09, max: isRocket ? 0.16 : 0.09,
      size0: isRocket ? 3.4 : 1.9, size1: isRocket ? 1.2 : 0.6,
      color: hex, gravity: 0
    });
    if (isRocket) {
      pushSmoke({
        x: fx, y, z: fz, vx: -Math.sin(angle) * 4, vy: 1.2, vz: Math.cos(angle) * 4,
        life: 0.45, max: 0.45, size0: 1.0, size1: 3.4, color: '#a8b6c4'
      });
      flashLight(fx, y, fz, '#ffad66', 28, 32, 0.16);
    }
  }

  function spawnRocketTrail(x, y, z, quality = 'high') {
    if (quality === 'low' && Math.random() > 0.5) return;
    pushSprite({
      x, y, z, vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5, vz: (Math.random() - 0.5) * 1.5,
      life: 0.16, max: 0.16, size0: 1.45, size1: 0.25, color: '#ffbb6b', gravity: 0
    });
    pushSmoke({
      x, y, z, vx: (Math.random() - 0.5) * 1.2, vy: 0.8 + Math.random(), vz: (Math.random() - 0.5) * 1.2,
      life: 0.42, max: 0.42, size0: 0.85, size1: 2.7, color: '#8f9cab'
    });
  }

  function spawnScrape(x, y, z, hex = '#ffd485') {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * 10;
      pushSprite({
        x, y, z, vx: Math.cos(a) * spd, vy: 1 + Math.random() * 6, vz: Math.sin(a) * spd,
        life: 0.22 + Math.random() * 0.15, max: 0.37, size0: 0.9, size1: 0.15,
        color: hex, gravity: 14
      });
    }
  }

  function spawnEvade(x, y, z) {
    pushRing({ x, y, z, radius: 1.8, maxRadius: 8.5, life: 0.34, max: 0.34, color: '#7eefff' });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      pushSprite({
        x, y, z, vx: Math.cos(a) * 11, vy: (Math.random() - 0.3) * 4, vz: Math.sin(a) * 11,
        life: 0.28, max: 0.28, size0: 1.5, size1: 0.2, color: '#8df4ff', gravity: 2
      });
    }
    flashLight(x, y, z, '#7eefff', 26, 36, 0.22);
  }

  function update(dt, camera) {
    for (const slot of lights) {
      if (slot.life <= 0) continue;
      slot.life = Math.max(0, slot.life - dt);
      const t = slot.life / slot.max;
      slot.light.intensity = slot.baseIntensity * t * t;
    }

    const camQuat = camera.quaternion;
    let sCount = 0;
    for (let i = 0; i < sprites.length; i++) {
      const p = sprites[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      sprites[sCount] = p;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy -= dt * (p.gravity ?? 0);
      const t = 1 - p.life / p.max;
      const size = p.size0 + (p.size1 - p.size0) * t;
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.copy(camQuat);
      dummy.scale.setScalar(Math.max(0.01, size));
      dummy.updateMatrix();
      spriteMesh.setMatrixAt(sCount, dummy.matrix);
      spriteMesh.setColorAt(sCount, color.set(p.color).multiplyScalar(Math.max(0, 1 - t * 0.85)));
      sCount++;
    }
    sprites.length = sCount;
    spriteMesh.count = sCount;
    if (sCount) {
      spriteMesh.instanceMatrix.needsUpdate = true;
      if (spriteMesh.instanceColor) spriteMesh.instanceColor.needsUpdate = true;
    }

    let kCount = 0;
    for (let i = 0; i < smokes.length; i++) {
      const p = smokes[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      smokes[kCount] = p;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vx *= Math.max(0, 1 - dt * 1.4);
      p.vz *= Math.max(0, 1 - dt * 1.4);
      const t = 1 - p.life / p.max;
      const size = p.size0 + (p.size1 - p.size0) * t;
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.copy(camQuat);
      dummy.scale.setScalar(Math.max(0.01, size));
      dummy.updateMatrix();
      smokeMesh.setMatrixAt(kCount, dummy.matrix);
      smokeMesh.setColorAt(kCount, color.set(p.color).multiplyScalar(Math.max(0, 1 - t)));
      kCount++;
    }
    smokes.length = kCount;
    smokeMesh.count = kCount;
    if (kCount) {
      smokeMesh.instanceMatrix.needsUpdate = true;
      if (smokeMesh.instanceColor) smokeMesh.instanceColor.needsUpdate = true;
    }

    let rCount = 0;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      r.life -= dt;
      if (r.life <= 0) continue;
      rings[rCount] = r;
      const t = 1 - r.life / r.max;
      const rad = r.radius + (r.maxRadius - r.radius) * (1 - (1 - t) * (1 - t));
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(rad, 1, rad);
      dummy.updateMatrix();
      ringMesh.setMatrixAt(rCount, dummy.matrix);
      ringMesh.setColorAt(rCount, color.set(r.color).multiplyScalar(Math.max(0, 1 - t)));
      rCount++;
    }
    rings.length = rCount;
    ringMesh.count = rCount;
    if (rCount) {
      ringMesh.instanceMatrix.needsUpdate = true;
      if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
    }
  }

  function clear() {
    sprites.length = smokes.length = rings.length = 0;
    spriteMesh.count = smokeMesh.count = ringMesh.count = 0;
    for (const slot of lights) { slot.life = 0; slot.light.intensity = 0; }
  }

  function dispose() {
    clear();
    for (const slot of lights) slot.light.removeFromParent();
    lights.length = 0;
    for (const m of [spriteMesh, smokeMesh, ringMesh]) m.dispose();
    quadGeo.dispose();
    ringGeo.dispose();
    spriteMat.dispose();
    smokeMat.dispose();
    ringMat.dispose();
    glowTex?.dispose();
    smokeTex?.dispose();
    group.removeFromParent();
  }

  return {
    group,
    spawnExplosion,
    spawnMuzzle,
    spawnRocketTrail,
    spawnScrape,
    spawnEvade,
    flashLight,
    update,
    clear,
    dispose
  };
}

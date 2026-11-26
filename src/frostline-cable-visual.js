import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CABLE_PYLONS, FROSTLINE_CAR as car } from './frostline-cable.js';

// Bake the fixed kit and the moving cabin separately: a single draw for each.
function parts() {
  const geometries = [];
  function add(color, size, point, rotation) {
    const geometry = new THREE.BoxGeometry(...size);
    if (rotation) geometry.applyQuaternion(rotation);
    geometry.translate(...point);
    const c = new THREE.Color(color);
    const colors = [];
    for (let i = 0; i < geometry.attributes.position.count; i++) colors.push(c.r, c.g, c.b);
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometries.push(geometry);
  }
  function beam(color, a, b, width, depth=width) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const size = [width,delta.length(),depth];
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
    add(color,size,start.lerp(end,.5).toArray(),rotation);
  }
  function finish(name) {
    const geom=mergeGeometries(geometries);
    geometries.forEach(g=>g.dispose());
    const mesh=new THREE.Mesh(geom,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.16}));
    mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;
    return mesh;
  }
  return {add,beam,finish};
}

export function createFrostlineCable() {
  const group = new THREE.Group(), cabin = parts(), line = parts();
  group.name = 'Frostline research cableway';
  cabin.add('#b53e2f',[3.94,2.95,5.08],[0,-1.62,0]);
  cabin.add('#eff2d4',[4,.18,5.2],[0,-.09,0]);
  cabin.add('#2c4955',[3.7,.19,4.92],[0,-3.1,0]);
  for (const side of [-1,1]) {
    for (const z of [-1.52,0,1.52]) cabin.add('#8acabf',[.07,1.13,1.15],[side*1.97,-1.18,z]);
    cabin.add('#ffc365',[.09,.2,4.75],[side*1.98,-2.14,0]);
    for (const x of [-.93,.93]) cabin.add('#49727d',[1.52,1.08,.08],[x,-1.19,side*2.54]);
  }
  cabin.beam('#425d6a',[1.9,-1.4,0],[3.8,.73,0],.21);
  cabin.add('#d39744',[.43,.32,1.05],[3.8,.74,0]);
  // High-visibility rescue strobe housing baked into the cabin's single merged mesh
  cabin.add('#ff7048',[.62,.24,.62],[0,.12,0]);
  cabin.add('#ffe89a',[.44,.16,.44],[0,.28,0]);
  const wireX=car.x+3.8;
  line.beam('#566572',[wireX,car.lowY+.85,car.lowZ],[wireX,car.highY+.85,car.highZ],.12);
  for(const p of CABLE_PYLONS) {
    const base=-.8, height=p.h-base;
    line.add('#4a6672',[p.w,height,p.d],[p.x,base+height/2,p.z]);
    line.add('#c76442',[p.w+.07,1.2,p.d+.08],[p.x,p.h-1.6,p.z]);
    line.add('#d0c7a4',[2.8,.35,.54],[p.x-1,p.h-.4,p.z]);
    line.add('#ffbb54',[.64,.35,.54],[wireX,p.h-.36,p.z]);
  }
  const fixed = line.finish('Lower and upper cable terminals');
  const moving = cabin.finish('Rescue 03 cable car');
  group.add(fixed, moving);
  let disposed = false;
  group.userData = {
    terminals: fixed,
    cabin: moving,
    update(pose, sway = null, time = 0, reduceMotion = false) {
      if (disposed) return;
      const px = Number.isFinite(pose?.x) ? pose.x : car.x;
      const py = Number.isFinite(pose?.y) ? pose.y : car.lowY;
      const pz = Number.isFinite(pose?.z) ? pose.z : car.lowZ;
      const motionScale = reduceMotion ? 0.25 : 1.0;
      const ox = (sway?.pendulumOffset?.x ?? 0) * motionScale;
      const oz = (sway?.pendulumOffset?.z ?? 0) * motionScale;
      const roll = (Number.isFinite(sway?.pendulumAngle)
        ? sway.pendulumAngle
        : Math.sin(time * 1.35) * 0.035) * motionScale;
      moving.position.set(px + ox, py, pz + oz);
      moving.rotation.set(oz * 0.04, 0, roll);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      fixed.geometry.dispose();
      fixed.material.dispose();
      moving.geometry.dispose();
      moving.material.dispose();
      group.removeFromParent();
    },
  };
  return group;
}

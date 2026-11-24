import * as THREE from 'three';
import { PILOTS } from './config.js';
import { createAirplane } from './airplane.js';
import { createHelicopter } from './world.js';

// Four inward-facing arrowheads leave the survivor, winch and skyhook unobstructed.
// One mesh serves both the meeting point and the mark at the moving deck.
function createMark(color) {
  const points = [];
  for (let i = 0; i < 4; i++) {
    const x = Math.cos(i * Math.PI / 2), z = Math.sin(i * Math.PI / 2);
    points.push(x * 6.8, 0, z * 6.8,
      x * 9 - z * 1.35, 0, z * 9 + x * 1.35,
      x * 9 + z * 1.35, 0, z * 9 - x * 1.35);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  const mark = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color, side: THREE.DoubleSide, toneMapped: false
  }));
  mark.name = 'Wingmate rendezvous and deck mark';
  return mark;
}

export function createWingmateVisual(assets, relay) {
  const color = PILOTS[relay.pilot].color;
  const fallback = relay.aircraft === 'airplane' ? createAirplane(color) : createHelicopter(color);
  if (fallback.userData.light) fallback.userData.light.visible = false;
  const aircraft = assets.create(relay.aircraft + '-' + relay.pilot, fallback);
  if (aircraft.userData?.ready) {
    aircraft.userData.ready = aircraft.userData.ready.then(ok => {
      if (ok && aircraft.userData?.model) {
        for (const name of ['pilot-seat', 'cockpit-mfd']) {
          const node = aircraft.userData.model.getObjectByName(name);
          if (node) node.visible = false;
        }
      }
      return ok;
    });
  }
  const mark = createMark(color);
  const group = new THREE.Group();
  group.name = 'Wingmate relay';
  group.add(aircraft, mark);
  group.userData.update = (state, time, reducedMotion) => {
    const pose = state.pose;
    aircraft.position.set(pose.x, pose.y, pose.z);
    aircraft.rotation.y = -pose.angle;
    aircraft.userData.visual.rotation.z = -pose.bank * (reducedMotion ? .5 : 1);
    aircraft.userData.animate(time, reducedMotion);
    const target = state.phase === 'rendezvous' ? state.rendezvous : state.marker;
    mark.visible = !!target;
    if (target) mark.position.set(target.x, target.y + .65, target.z);
  };
  group.userData.dispose = () => {
    // The GP01 adapter owns the fallback and cloned materials. Its cache owns GLB geometry.
    aircraft.userData.dispose();
    mark.geometry.dispose();
    mark.material.dispose();
    group.removeFromParent();
    group.clear();
  };
  return group;
}

import * as THREE from 'three';
import { clamp } from './config.js';

// A swept-wing silhouette with pale leading edges and hot outboard lamps.
// Each color shares one draw across both wings. Forward is local -Z.
export function createInterceptor() {
  const metal = [], edge = [], glow = [];
  const nose = [0, 0, -2.9], spine = [0, .56, -.25], keel = [0, -.35, -.1];
  const tail = [0, .16, 1.9], fin = [0, 1.1, 1.65];
  for (const side of [-1, 1]) {
    const root = [side * .72, 0, -.85], heel = [side * .63, 0, 1.75];
    const tip = [side * 3.05, .12, 1.1], aft = [side * 2.7, .12, 1.52];
    const stripe = [side * 1.72, .075, .43], light = [side * 2.35, .11, .72];
    metal.push(nose, root, spine, root, heel, spine, spine, heel, tail,
      nose, keel, root, keel, heel, root, keel, tail, heel,
      root, heel, stripe, stripe, heel, aft, stripe, aft, light,
      [side * .22, .19, .5], fin, tail);
    edge.push(root, tip, stripe);
    glow.push(stripe, tip, light, light, tip, aft);
  }
  const geometry = new THREE.BufferGeometry();
  const faces = [metal, edge, glow];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(2), 3));
  let start = 0;
  faces.forEach((triangles, materialIndex) => {
    geometry.addGroup(start, triangles.length, materialIndex);
    start += triangles.length;
  });
  geometry.computeVertexNormals();
  const materials = [
    new THREE.MeshStandardMaterial({color: '#a64a54', roughness: .54, metalness: .25, flatShading: true}),
    new THREE.MeshBasicMaterial({color: '#e7bb9e'}),
    new THREE.MeshBasicMaterial({color: '#ff704f', toneMapped: false})
  ];
  materials.forEach(m => { m.side = THREE.DoubleSide; });
  const mesh = new THREE.Mesh(geometry, materials);
  mesh.name = 'Swept-wing interceptor';
  mesh.castShadow = true;
  mesh.userData.enemyType = 'interceptor';
  return mesh;
}

export function poseInterceptor(mesh, enemy, reducedMotion) {
  const pass = enemy.pass;
  const pitch = pass?.phase === 'tell' ? pass.direction * .15 : Math.atan2(enemy.vy, 27);
  mesh.rotation.set(clamp(pitch, -.32, .32), -enemy.angle, (pass?.bank || 0) * (reducedMotion ? .65 : 1), 'YXZ');
}

export function createInterceptorLabels(layer) {
  const warning = document.createElement('div');
  warning.className = 'interceptor-warning';
  warning.innerHTML = '<i aria-hidden="true"></i><span>INTERCEPTOR<b></b></span>';
  const nearMiss = document.createElement('div');
  nearMiss.className = 'interceptor-near-miss';
  nearMiss.textContent = 'NEAR MISS';
  warning.hidden = nearMiss.hidden = true;
  layer.append(warning, nearMiss);
  return {warning, detail: warning.querySelector('b'), nearMiss, alerts: document.querySelector('.flight-alerts')};
}

export function positionInterceptorLabels(view) {
  const {game, width, height} = view;
  const {warning, detail, nearMiss, alerts} = view.interceptorLabels;
  let threat, nearest = Infinity, feedback = false;
  for (const enemy of game.enemies) {
    if (enemy.dead || !enemy.pass) continue;
    const pass = enemy.pass;
    if (pass.feedbackUntil > game.time) feedback = true;
    if (pass.phase !== 'tell' && pass.phase !== 'commit') continue;
    const range = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y, enemy.z - game.player.z);
    if (range < nearest) { threat = enemy; nearest = range; }
  }
  warning.hidden = !threat;
  if (threat) {
    const pass = threat.pass;
    // Use fixed CSS pixels at both render qualities. A warning at the edge
    // still identifies the level change when the interceptor leaves the camera.
    const p = view.project(threat.x, threat.y + 2.3, threat.z);
    const x = p.visible ? p.x : width / 2;
    const y = p.visible ? p.y - 6 : height * .38;
    const marginX = 60; // Badge is 112 CSS pixels wide.
    const left = clamp(x, marginX, width - marginX);
    const panel = alerts.getBoundingClientRect();
    const underAlerts = left + marginX > panel.left && left - marginX < panel.right;
    const safeTop = Math.max(Math.min(152, height * .32), underAlerts ? panel.bottom + 43 : 0);
    let top = clamp(y, safeTop, height * (width < height ? .61 : .69));
    // The interceptor crosses the player's screen position at closest approach.
    // Clear the pilot and rotors before the badge can pass over the cockpit.
    const pilot = game.player;
    const cockpit = view.project(pilot.x, pilot.y, pilot.z);
    const rotorTop = view.project(pilot.x, pilot.y + 4, pilot.z).y;
    if (Math.abs(left - cockpit.x) < marginX + 45 && top > rotorTop && top - 35 < cockpit.y + 25) {
      top = Math.max(safeTop, rotorTop - 7);
    }
    warning.style.transform = `translate(${left}px,${top}px) translate(-50%,-100%)`;
    const direction = pass.direction > 0 ? 'climb' : 'dive';
    if (warning.dataset.direction !== direction) warning.dataset.direction = direction;
    if (warning.dataset.phase !== pass.phase) warning.dataset.phase = pass.phase;
    const text = pass.phase === 'tell' ? (direction === 'climb' ? 'Climbing' : 'Diving') : 'On pass';
    if (detail.textContent !== text) detail.textContent = text;
  }
  nearMiss.hidden = !feedback;
  if (feedback) {
    const p = game.player;
    const point = view.project(p.x, p.y + 3.2, p.z);
    nearMiss.style.transform = 'translate(' + clamp(point.x, 45, width - 45) + 'px,' +
      clamp(point.y - 10, 100, height - 70) + 'px) translate(-50%,-100%)';
  }
}

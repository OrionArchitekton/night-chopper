import * as THREE from 'three';

const capacity = 260;
const rim = new THREE.Color('#190c17');
const core = new THREE.Color('#ffe7b4');
const friendly = new THREE.Color('#c9fff1');
const overdrive = new THREE.Color('#fff29c');
const railShot = new THREE.Color('#7ff6ff');
const wingmateShot = new THREE.Color('#9effc9');
const rocket = new THREE.Color('#ffd49c');

// Adjacent colored faces share depth and never overlap. The center remains
// legible against dark roofs and the unlit wine-colored rim against pale stone.
function hostileGeometry() {
  const shape = [[-.5,0],[-.39,-.5],[.39,-.5],[.5,0],[.39,.5],[-.39,.5]];
  const positions = [], colors = [], indices = [];
  function loop(scaleX, scaleY, tint) {
    for (const [x,y] of shape) {
      positions.push(x * scaleX, y * scaleY, 0);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  loop(1, 1, rim);
  loop(.76, .54, rim);
  loop(.76, .54, core);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    indices.push(i, j, j + 6, i, j + 6, i + 6);
  }
  for (let i = 1; i < 5; i++) indices.push(12, i + 12, i + 13);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.addGroup(0, 36, 0);
  geometry.addGroup(36, 12, 1);
  return geometry;
}

function batch(geometry, material) {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  return mesh;
}

export function createProjectileMeshes(compatibility = false) {
  const playerMat = new THREE.MeshBasicMaterial({ toneMapped: compatibility });
  const player = batch(new THREE.BoxGeometry(.22, .22, 1), playerMat);
  // Keep the two-tone warning legible through mission haze. Depth testing still
  // hides it behind the world. Canvas uses material groups for the two colors.
  const material = compatibility
    ? [rim, core].map(color => new THREE.MeshBasicMaterial({ color, fog: false }))
    : new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false });
  const hostile = batch(hostileGeometry(), material);
  const samGeo = new THREE.ConeGeometry(.38, 2.2, 6);
  samGeo.rotateX(-Math.PI / 2);
  const samMat = new THREE.MeshBasicMaterial({ color: '#ff5c42', fog: false, toneMapped: compatibility });
  const sam = new THREE.InstancedMesh(samGeo, samMat, 48);
  sam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sam.frustumCulled = false;
  sam.count = 0;
  sam.visible = false;
  const group = new THREE.Group();
  group.name = 'Projectiles';
  player.name = 'Player shots';
  hostile.name = 'Hostile tracers';
  sam.name = 'SAM missiles';
  group.add(player, hostile, sam);
  const pose = new THREE.Object3D();
  const center = new THREE.Vector3(), direction = new THREE.Vector3();
  const matrix = new THREE.Matrix4();

  function clear() {
    player.count = hostile.count = sam.count = 0;
    player.visible = hostile.visible = sam.visible = false;
  }

  function update(shots, camera, viewportHeight) {
    clear();
    const metersPerDepth = 2 / (viewportHeight * camera.projectionMatrix.elements[5]);
    for (let i = 0; i < Math.min(capacity, shots.length); i++) {
      const s = shots[i];
      if (!s.enemy) {
        pose.position.set(s.x, s.y, s.z);
        pose.rotation.set(s.pitch ?? 0, -s.angle, 0, 'YXZ');
        const sx = s.rocket ? 2.8 : s.overdrive ? 1.25 : 0.92;
        const sz = s.rocket ? 3.1 : s.rail ? 5.2 : s.overdrive ? 4.4 : 3.8;
        pose.scale.set(sx, sx, sz);
        pose.updateMatrix();
        player.setMatrixAt(player.count, pose.matrix);
        const tint = s.rocket ? rocket : s.overdrive ? overdrive : s.rail ? railShot : s.wingmate ? wingmateShot : friendly;
        player.setColorAt(player.count++, tint);
        continue;
      }

      if (s.sam && sam.count < 48) {
        pose.position.set(s.x, s.y, s.z);
        pose.rotation.set(s.pitch ?? 0, -s.angle, 0, 'YXZ');
        pose.scale.set(1, 1, 1);
        pose.updateMatrix();
        sam.setMatrixAt(sam.count++, pose.matrix);
        continue;
      }

      center.set(s.x, s.y, s.z).applyMatrix4(camera.matrixWorldInverse);
      const depth = -center.z;
      if (depth < camera.near || depth > camera.far) continue;
      const pixel = depth * metersPerDepth;
      const pitch = s.pitch ?? 0;
      direction.set(Math.sin(s.angle) * Math.cos(pitch), Math.sin(pitch),
        -Math.cos(s.angle) * Math.cos(pitch)).transformDirection(camera.matrixWorldInverse);
      // Derivative of perspective projection includes the motion toward the lens.
      const dx = direction.x + center.x * direction.z / depth;
      const dy = direction.y + center.y * direction.z / depth;
      const magnitude = Math.hypot(dx, dy);
      const cos = magnitude > .001 ? dx / magnitude : 1;
      const sin = magnitude > .001 ? dy / magnitude : 0;
      const width = 6 * pixel;
      const length = THREE.MathUtils.clamp(1.9 * magnitude + width * .5, width * 1.35, width * 5);
      // Camera-facing surface at the real shot's depth. Ordinary material depth
      // testing clips the whole cross-section against opaque scene geometry.
      matrix.set(cos * length, -sin * width, 0, center.x,
                 sin * length,  cos * width, 0, center.y,
                 0,             0,           1, center.z,
                 0,             0,           0, 1);
      matrix.premultiply(camera.matrixWorld);
      hostile.setMatrixAt(hostile.count++, matrix);
    }
    hostile.visible = hostile.count > 0;
    sam.visible = sam.count > 0;
    player.visible = player.count > 0;
    if (hostile.count) hostile.instanceMatrix.needsUpdate = true;
    if (sam.count) sam.instanceMatrix.needsUpdate = true;
    if (player.count) {
      player.instanceMatrix.needsUpdate = true;
      player.instanceColor.needsUpdate = true;
    }
  }

  return { group, clear, update };
}

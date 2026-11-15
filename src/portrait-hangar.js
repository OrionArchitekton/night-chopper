import { Quaternion, Matrix4, Vector3 } from 'three';

// Extents in the hangar camera's right/up/back axes. Include the animated
// rotor/propeller sweep, the idle bank and both pilots, at unit model scale.
const envelopes = {
  helicopter: { min: [-5.5, -2.0, -2.5], max: [3.7, 3.4, 4.1] },
  airplane: { min: [-3.6, -2.6, -3.7], max: [3.8, 3.4, 4.4] },
  procedural: { min: [-6.6, -2.6, -4.0], max: [4.5, 4.1, 5.0] }
};
const back = new Vector3(31, 41, 70).normalize();
const rotation = new Quaternion().setFromRotationMatrix(
  new Matrix4().lookAt(back, new Vector3(), new Vector3(0, 1, 0))
);
const offset = new Vector3();

// Translate a regular perspective camera parallel to its image plane. Canvas
// and WebGL then use exactly the same projection, including off-center slots.
export function framePortraitHangar(view, title, loadout) {
  const heading = title.getBoundingClientRect();
  const controls = loadout.getBoundingClientRect();
  const top = heading.bottom + 8;
  const bottom = controls.top - 8;
  const halfWidth = Math.max(1, controls.width / 2 - 8);
  const halfHeight = Math.max(1, (bottom - top) / 2);
  const centerX = controls.left + controls.width / 2 - view.width / 2;
  const centerY = view.height / 2 - (top + bottom) / 2;
  const focal = view.height / (2 * Math.tan(view.camera.fov * Math.PI / 360));
  const aircraft = view.helicopter;
  const { min, max } = envelopes[aircraft.userData.status === 'ready' ? view.selectedAircraft : 'procedural'];
  const scale = aircraft.scale.x;
  const halfX = (max[0] - min[0]) * scale / 2;
  const halfY = (max[1] - min[1]) * scale / 2;
  const halfZ = (max[2] - min[2]) * scale / 2;

  // The nearest corner magnifies more, especially in the upper half of a
  // portrait screen. Fit both dimensions before positioning the camera.
  const depth = halfZ + Math.max((focal * halfX + Math.abs(centerX) * halfZ) / halfWidth,
                                 (focal * halfY + Math.abs(centerY) * halfZ) / halfHeight);
  offset.set((min[0] + max[0]) * scale / 2 - centerX * depth / focal,
             (min[1] + max[1]) * scale / 2 - centerY * depth / focal,
             (min[2] + max[2]) * scale / 2 + depth).applyQuaternion(rotation);
  view.camera.position.copy(aircraft.position).add(offset);
  view.look.copy(view.camera.position).addScaledVector(back, -depth);
}

// The eroded spur ends west of the Copper Ridge gate line. Each bench shares
// its horizontal footprint and roof height with the flight collision world.
import * as THREE from 'three';
import { finishSandstone, softenSandstoneNormals } from './sandstone.js';

const SPUR = [
  // x, z, width, depth and top of successively narrower beds, in metres.
  [-69, 2.6, [[21, 8, 8], [19.5, 7.4, 18.5], [17.8, 6.6, 27.3], [15.4, 5.4, 35.8]]],
  [-58, 2.9, [[17, 8.6, 12], [15.7, 8, 23.8], [14.2, 7, 33.5], [11.8, 6.2, 40.7]]],
  [-51.7, -3.8, [[13.3, 13.2, 9.9], [12.1, 12.1, 18.4], [10.9, 11, 27.4], [9.2, 9.5, 33.4]]],
  [-53, -11.1, [[8.7, 6.1, 8.3], [7.9, 5.5, 14.9], [6.5, 4.7, 21]]]
];
const BEDS = ['#b7815f', '#c69a75', '#ac7859', '#a16e53', '#d2a780', '#c0936a', '#a77659'];
// More points on the flight-facing side catch light on split planes. Small
// offsets follow the same fracture through successive sedimentary layers.
const OUTLINE = [
  [-.74,-.89], [-.38,-1], [.23,-.87], [.61,-.95], [.89,-.67], [.98,-.39],
  [.83,.07], [1,.41], [.85,.68], [.56,.93], [.25,.85], [-.14,1],
  [-.49,.78], [-.73,.82], [-.96,.56], [-.88,-.08], [-1,-.48]
];

export function addEmberShoulder(group, obstacles) {
  const positions = [], colors = [];
  const tint = new THREE.Color();
  function triangle(a, b, c, color) {
    positions.push(...a, ...b, ...c);
    tint.set(color);
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b);
  }
  function connect(lower, upper, color) {
    for (let i = 0; i < lower.length; i++) {
      const next = (i + 1) % lower.length;
      triangle(lower[i], upper[i], lower[next], color);
      triangle(upper[i], upper[next], lower[next], color);
    }
  }
  for (const [x, z, benches] of SPUR) {
    let floor = .9, lip;
    for (const [w, d, h] of benches) {
      obstacles.push({ x, z, w, d, h, surface: 'rock' });
      function section(y, setback, crest = false) {
        return OUTLINE.map(([u, v], i) => {
          // Keep the direction of the bedding across the entire buttress.
          // Deep vertical joints wander separately through the softer bands.
          const joint = .5 + .5 * Math.sin(i * 1.86 + x + y * .074);
          const cut = Math.pow(joint, 3) * (d > 7 ? 1.24 : .70);
          const climb = THREE.MathUtils.clamp((y - floor) / (h - floor), 0, 1);
          const inset = setback + .11 + cut + climb * (.58 + .29 * u);
          const px = x + u * (w * .5 - inset);
          const pz = z + v * (d * .5 - inset);
          const dip = -.13 * (px - x) - .23 * (pz - z) + .35 * Math.sin(px * .51 + pz * .25);
          const yOffset = crest ? Math.min(-.06, dip - .72 - .51 * joint) : dip;
          return [px, y + yOffset, pz];
        });
      }
      let lower = section(floor, .07);
      if (lip) connect(lip, lower, '#d2a27a');
      // Narrow parting planes undercut the thicker sandstone beds. Large
      // fractures bend between layers, so they slide past separately in chase.
      for (let y = floor + 2.15; y < h - 1; y += 3.65) {
        const seam = section(y, .42);
        const edge = section(y + .38, .05);
        connect(lower, seam, BEDS[Math.floor(y * .32) % BEDS.length]);
        connect(seam, edge, '#9c6b51');
        lower = edge;
      }
      lip = section(h, 0, true);
      connect(lower, lip, '#c79a73');
      const center = [x - w * .14, h, z - d * .09];
      for (let i = 0; i < lip.length; i++) {
        triangle(center, lip[(i + 1) % lip.length], lip[i], '#d4aa80');
      }
      floor = h;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  softenSandstoneNormals(geometry);
  const material = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.96, metalness:0});
  finishSandstone(material);
  const shoulder = new THREE.Mesh(geometry, material);
  shoulder.name = 'Copper ridge shoulder';
  shoulder.castShadow = true;
  shoulder.receiveShadow = true;
  group.add(shoulder);
}

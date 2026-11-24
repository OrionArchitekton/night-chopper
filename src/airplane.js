import * as THREE from 'three';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

/** Build a closed, faceted solid with outward-facing triangles on every face. */
function solidGeometry(vertices, faces, name) {
  const points = vertices.map(v => new THREE.Vector3(...v));
  const center = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / points.length);
  const positions = [], geometry = new THREE.BufferGeometry();
  const normal = new THREE.Vector3(), edge = new THREE.Vector3(), faceCenter = new THREE.Vector3();
  for (const definition of faces) {
    const ids = [...(definition.indices || definition)];
    normal.subVectors(points[ids[1]], points[ids[0]]).cross(edge.subVectors(points[ids[2]], points[ids[0]]));
    faceCenter.set(0, 0, 0);
    for (const id of ids) faceCenter.add(points[id]);
    faceCenter.multiplyScalar(1 / ids.length).sub(center);
    if (normal.dot(faceCenter) < 0) ids.reverse();
    const start = positions.length / 3;
    for (let i = 1; i < ids.length - 1; i++) for (const id of [ids[0], ids[i], ids[i + 1]]) positions.push(...vertices[id]);
    geometry.addGroup(start, positions.length / 3 - start, definition.material || 0);
  }
  geometry.name = name;
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.userData.closedSolid = true;
  return geometry;
}

/** Extrude a convex planar outline; the explicit thickness gives fins real edges. */
function prism(outline, thickness, name, top = 0, bottom = 0, edge = 0) {
  const n = outline.length;
  const vertices = [-.5, .5].flatMap(side => outline.map(p => p.map((value, axis) => value + thickness[axis] * side)));
  const faces = [
    { indices: Array.from({ length: n }, (_, i) => i), material: bottom },
    { indices: Array.from({ length: n }, (_, i) => n + i), material: top },
  ];
  for (let i = 0; i < n; i++) faces.push({ indices: [i, (i + 1) % n, (i + 1) % n + n, i + n], material: edge });
  return solidGeometry(vertices, faces, name);
}

/** An exterior panel has a deliberate facing, including its mirrored counterpart. */
function panel(points, facing, name) {
  const polygon = points.map(p => [...p]);
  const a = new THREE.Vector3(...polygon[0]), b = new THREE.Vector3(...polygon[1]), c = new THREE.Vector3(...polygon[2]);
  const normal = b.sub(a).cross(c.sub(a));
  if (normal.dot(new THREE.Vector3(...facing)) < 0) polygon.reverse();
  const vertices = [];
  for (let i = 1; i < polygon.length - 1; i++) vertices.push(...polygon[0], ...polygon[i], ...polygon[i + 1]);
  const geometry = new THREE.BufferGeometry();
  geometry.name = name;
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  geometry.userData.facing = facing;
  return geometry;
}

/**
 * Afterlight's compact rescue turboprop. Model origin is the fuselage center,
 * forward is -Z, and the nose propeller spins around its local Z axis.
 * Geometry/materials belong to this instance; dispose() is idempotent.
 */
export function createAirplane(color = '#ff8754') {
  const aircraft = new THREE.Group();
  aircraft.name = 'Afterlight Skylark rescue airplane';
  const geometries = new Set(), materials = new Set();
  const finish = (paint, roughness = .48, metalness = .18) => new THREE.MeshStandardMaterial({ color: paint, roughness, metalness, flatShading: true });
  const paint = finish(color, .37, .28);
  const cream = finish('#f4e9ce', .45, .18);
  const teal = finish('#164b58', .42, .3);
  const dark = finish('#142333', .62, .12);
  const metal = finish('#839ea9', .35, .65);
  const glass = new THREE.MeshStandardMaterial({ color: '#76cddd', emissive: '#143848', emissiveIntensity: .45, roughness: .19, metalness: .58, flatShading: true });
  const light = paint => new THREE.MeshStandardMaterial({ color: paint, emissive: paint, emissiveIntensity: 2.4, roughness: .35 });
  const portLamp = light('#ff6169'), starboardLamp = light('#76ffd1'), whiteLamp = light('#deffff');
  const box = new THREE.BoxGeometry(1, 1, 1), sphere = new THREE.SphereGeometry(1, 10, 6);

  function add(name, geometry, material, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0], parent = aircraft) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(...position); mesh.scale.set(...scale); mesh.rotation.set(...rotation);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); geometries.add(geometry);
    for (const value of Array.isArray(material) ? material : [material]) materials.add(value);
    return mesh;
  }
  function rod(name, from, to, radius, material, parent = aircraft, sides = 6) {
    const start = new THREE.Vector3(...from), end = new THREE.Vector3(...to), delta = end.clone().sub(start);
    const mesh = add(name, new THREE.CylinderGeometry(radius, radius, delta.length(), sides), material, [0, 0, 0], [1, 1, 1], [0, 0, 0], parent);
    mesh.position.copy(start.add(end).multiplyScalar(.5));
    mesh.quaternion.setFromUnitVectors(UP, delta.normalize());
    return mesh;
  }

  // Twelve-sided fuselage: a substantial engine cowling, roomy cabin, cream
  // belly and long tapered tail. The side stripe is part of the closed hull.
  const sections = [
    [-3.42, .5, .5, .1], [-3.1, .7, .64, .1], [-2.42, .79, .72, .06],
    [-1.28, .84, .77, 0], [.35, .77, .7, -.02], [1.25, .58, .57, -.01],
    [2.55, .31, .32, .08], [3.65, .16, .19, .18], [4.05, .08, .12, .22],
  ];
  const hullVertices = [], hullFaces = [], ringSize = 12;
  for (const [z, rx, ry, cy] of sections) for (let i = 0; i < ringSize; i++) {
    const angle = i * TAU / ringSize;
    hullVertices.push([Math.cos(angle) * rx, Math.sin(angle) * ry + cy, z]);
  }
  for (let row = 0; row < sections.length - 1; row++) for (let i = 0; i < ringSize; i++) {
    const next = (i + 1) % ringSize;
    hullFaces.push({ indices: [row * ringSize + i, row * ringSize + next, (row + 1) * ringSize + next, (row + 1) * ringSize + i], material: i === 6 || i === 11 ? 2 : i >= 7 && i <= 10 ? 1 : 0 });
  }
  hullFaces.push({ indices: Array.from({ length: ringSize }, (_, i) => i), material: 0 });
  hullFaces.push({ indices: Array.from({ length: ringSize }, (_, i) => (sections.length - 1) * ringSize + i), material: 0 });
  add('Faceted rescue fuselage', solidGeometry(hullVertices, hullFaces, 'Closed fuselage'), [paint, cream, teal]);

  // Engine face, intake and exhausts give the nose a readable mechanical center.
  add('Engine intake', new THREE.CylinderGeometry(.495, .495, .065, 12), dark, [0, .1, -3.445], [1, 1, 1], [Math.PI / 2, 0, 0]);
  add('Cowling rim', new THREE.TorusGeometry(.5, .045, 5, 16), cream, [0, .1, -3.49]);
  add('Lower air scoop', box, teal, [0, -.4, -2.84], [.48, .19, .66]);
  add('Scoop opening', box, dark, [0, -.405, -3.18], [.35, .11, .025]);
  for (const side of [-1, 1]) {
    add('Exhaust shroud', new THREE.CylinderGeometry(.105, .105, .36, 8), metal, [side * .74, -.18, -2.5], [1, 1, 1], [0, 0, Math.PI / 2]);
    add('Exhaust opening', new THREE.CylinderGeometry(.073, .073, .018, 8), dark, [side * .93, -.18, -2.5], [1, 1, 1], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 3; i++) add('Cowling vent', box, dark, [side * .783, .09, -2.38 + i * .18], [.022, .22, .063]);
  }

  // Framed wraparound glazing stays opaque for reliable rendering in both the
  // WebGL and compatibility paths. Each mirrored pane is wound outward.
  for (const side of [-1, 1]) {
    const windshield = [[side * .055, .66, -2.17], [side * .635, .54, -1.99], [side * .51, 1.2, -1.55], [side * .055, 1.29, -1.57]];
    const sideWindow = [[side * .66, .55, -1.96], [side * .535, 1.2, -1.52], [side * .535, 1.16, -.25], [side * .745, .5, .06]];
    add('Split windshield', panel(windshield, [side * .2, .45, -1], 'Windshield pane'), glass);
    add('Cabin side glazing', panel(sideWindow, [side, .25, 0], 'Cabin side pane'), glass);
    add('Canopy roof', panel([[side * .055, 1.29, -1.54], [side * .51, 1.205, -1.52], [side * .535, 1.165, -.25], [side * .055, 1.235, -.18]], [side * .15, 1, 0], 'Canopy roof pane'), glass);
    add('Rear canopy', panel([[side * .055, 1.23, -.15], [side * .53, 1.16, -.23], [side * .65, .55, .4], [side * .055, .69, .54]], [side * .3, .65, 1], 'Rear canopy pane'), glass);
    rod('Windshield outer frame', [side * .645, .55, -2], [side * .52, 1.215, -1.55], .032, cream);
    rod('Cabin roof rail', [side * .52, 1.215, -1.55], [side * .54, 1.18, -.23], .033, teal);
    rod('Cabin rear pillar', [side * .54, 1.18, -.23], [side * .755, .505, .07], .041, cream);
    rod('Cabin sill', [side * .665, .55, -1.96], [side * .755, .505, .07], .035, teal);
    add('Door handle', box, cream, [side * .785, .16, .02], [.035, .055, .2]);
    add('Cabin step', box, metal, [side * .92, -.63, -.02], [.37, .06, .62]);
  }
  rod('Center windshield mullion', [0, .66, -2.18], [0, 1.3, -1.57], .037, cream);
  rod('Canopy spine', [0, 1.3, -1.57], [0, 1.25, -.16], .034, teal);

  // Broad tapered wings with a small dihedral, light undersides and distinct
  // white rescue marks. Real edge thickness keeps their silhouette solid.
  const wingY = x => .62 + (Math.abs(x) - .62) * .066;
  const wingPlan = [[.62, -.95], [4.62, -.48], [5.14, -.1], [4.95, .7], [.62, 1.14]];
  const navigationLights = [];
  const aileronGeometry = prism([[-.90, 0, .01], [.90, 0, .01], [.88, 0, .14], [-.88, 0, .14]], [0, .085, 0], 'Closed articulated aileron', 0, 1, 0);
  const ailerons = {};
  for (const side of [-1, 1]) {
    const outline = wingPlan.map(([x, z]) => [side * x, wingY(x), z]);
    add(side < 0 ? 'Port rescue wing' : 'Starboard rescue wing', prism(outline, [0, .17, 0], 'Closed tapered wing', 0, 1, 0), [paint, cream]);
    const bank = side * Math.atan(.066);
    for (const x of [3.92, 4.24]) add('Wingtip recognition stripe', box, cream, [side * x, wingY(x) + .094, .1], [.145, .018, 1.13], [0, 0, bank]);
    add('Rescue wing marking', box, cream, [side * 2.55, wingY(2.55) + .095, .06], [.76, .02, .2], [0, 0, bank]);
    add('Rescue wing marking', box, cream, [side * 2.55, wingY(2.55) + .107, .06], [.2, .02, .76], [0, 0, bank]);
    rod('Aileron hinge', [side * 2.72, wingY(2.72) + .092, .78], [side * 4.62, wingY(4.62) + .092, .59], .012, teal);
    const aileronPivot = new THREE.Group();
    aileronPivot.name = side < 0 ? 'Port aileron pivot' : 'Starboard aileron pivot';
    aileronPivot.position.set(side * 3.67, wingY(3.67), .685);
    aileronPivot.rotation.set(0, side * Math.atan2(.19, 1.9), bank);
    aircraft.add(aileronPivot);
    add(side < 0 ? 'Port aileron' : 'Starboard aileron', aileronGeometry, [cream, teal], [0, 0, 0], [1, 1, 1], [0, 0, 0], aileronPivot);
    if (side < 0) ailerons.port = aileronPivot;
    else ailerons.starboard = aileronPivot;
    rod('Lift strut', [side * .57, -.32, .26], [side * 2.85, wingY(2.85) - .085, .24], .038, metal);
    rod('Lift strut brace', [side * .58, -.24, -.47], [side * 2.48, wingY(2.48) - .085, -.32], .028, teal);
    add('Wingtip light housing', sphere, dark, [side * 5.04, wingY(5.04), .1], [.18, .105, .22]);
    const lamp = add(side < 0 ? 'Port red navigation light' : 'Starboard green navigation light', sphere, side < 0 ? portLamp : starboardLamp, [side * 5.15, wingY(5.04) + .035, .08], [.078, .07, .115]);
    lamp.castShadow = false; navigationLights.push(lamp);
    add('Landing light housing', sphere, teal, [side * 1.23, wingY(1.23) - .04, -.91], [.22, .16, .15]);
    add('Landing light lens', sphere, whiteLamp, [side * 1.23, wingY(1.23) - .035, -1.01], [.14, .095, .045]).castShadow = false;
  }

  const tailplane = [[-2.02, .37, 3.18], [-1.83, .37, 3.73], [0, .37, 4.06], [1.83, .37, 3.73], [2.02, .37, 3.18], [0, .37, 2.57]];
  add('Tapered horizontal stabilizer', prism(tailplane, [0, .105, 0], 'Closed tailplane', 0, 1, 0), [paint, cream]);
  const elevator = new THREE.Group();
  elevator.name = 'Articulated elevator pivot';
  elevator.position.set(0, .37, 3.72);
  aircraft.add(elevator);
  for (const side of [-1, 1]) {
    add('Tailplane recognition stripe', box, cream, [side * 1.57, .431, 3.45], [.18, .015, .46]);
    rod('Elevator hinge', [side * .35, .427, 3.82], [side * 1.72, .427, 3.59], .011, teal);
    const elevatorOutline = [[side * .36, 0, .09], [side * 1.70, 0, -.12], [side * 1.66, 0, -.01], [side * .36, 0, .22]];
    add(side < 0 ? 'Port elevator' : 'Starboard elevator', prism(elevatorOutline, [0, .065, 0], 'Closed articulated elevator', 0, 1, 0), [cream, teal], [0, 0, 0], [1, 1, 1], [0, 0, 0], elevator);
  }
  const fin = [[0, .24, 2.55], [0, 1.67, 3.16], [0, 1.9, 3.5], [0, 1.86, 3.88], [0, .25, 4.13]];
  add('Swept vertical tail', prism(fin, [.17, 0, 0], 'Closed vertical fin'), paint);
  const rudder = new THREE.Group();
  rudder.name = 'Articulated rudder pivot';
  rudder.position.set(0, .37, 3.80);
  aircraft.add(rudder);
  add('Articulated rudder', prism([[0, .06, .08], [0, 1.24, -.07], [0, 1.20, .09], [0, .06, .24]], [.085, 0, 0], 'Closed articulated rudder'), cream, [0, 0, 0], [1, 1, 1], [0, 0, 0], rudder);
  for (const side of [-1, 1]) {
    add('Tail flash', panel([[side * .087, .87, 3.02], [side * .087, 1.19, 3.16], [side * .087, 1.18, 3.96], [side * .087, .86, 4.01]], [side, 0, 0], 'Tail flash'), cream);
    rod('Rudder hinge', [side * .088, .42, 3.88], [side * .088, 1.64, 3.72], .012, teal);
  }
  add('Tail navigation light', sphere, whiteLamp, [0, .3, 4.17], [.07, .075, .085]).castShadow = false;
  add('Anti-collision light', sphere, portLamp, [0, 1.925, 3.57], [.085, .065, .09]).castShadow = false;
  rod('Radio antenna', [0, .83, .8], [0, 1.28, 1.01], .021, dark);

  // Fixed bush-plane gear: visible tires, machined hubs, and a triangulated
  // undercarriage. The small rear wheel stays clear of the rescue pod.
  const tireGeometry = new THREE.CylinderGeometry(.35, .35, .22, 12);
  const hubGeometry = new THREE.CylinderGeometry(.145, .145, .235, 10);
  for (const side of [-1, 1]) {
    rod('Main gear leg', [side * .49, -.43, -.79], [side * 1.2, -1.19, -1.09], .062, metal);
    rod('Main gear trailing brace', [side * .49, -.46, .2], [side * 1.2, -1.19, -1.09], .041, teal);
    add('Main wheel tire', tireGeometry, dark, [side * 1.23, -1.2, -1.09], [1, 1, 1], [0, 0, Math.PI / 2]);
    add('Main wheel hub', hubGeometry, cream, [side * 1.23, -1.2, -1.09], [1, 1, 1], [0, 0, Math.PI / 2]);
    add('Axle cap', sphere, metal, [side * 1.36, -1.2, -1.09], [.055, .075, .075]);
  }
  rod('Tailwheel fork', [0, .06, 3.35], [0, -.48, 3.66], .044, metal);
  add('Tailwheel tire', new THREE.CylinderGeometry(.205, .205, .15, 10), dark, [0, -.5, 3.67], [1, 1, 1], [0, 0, Math.PI / 2]);
  add('Tailwheel hub', new THREE.CylinderGeometry(.08, .08, .16, 8), metal, [0, -.5, 3.67], [1, 1, 1], [0, 0, Math.PI / 2]);

  const skyhook = new THREE.Group(); skyhook.name = 'Rescue skyhook pod'; skyhook.position.set(0, -.87, .36); aircraft.add(skyhook);
  add('Streamlined rescue pod', sphere, teal, [0, 0, 0], [.35, .25, .7], [0, 0, 0], skyhook);
  add('Pod protective keel', box, cream, [0, -.19, .03], [.23, .08, .71], [0, 0, 0], skyhook);
  add('Skyhook pickup eye', new THREE.TorusGeometry(.13, .035, 5, 10), metal, [0, -.28, .15], [1, 1, 1], [0, Math.PI / 2, 0], skyhook);
  add('Rescue searchlight', sphere, whiteLamp, [0, -.14, -.48], [.155, .11, .08], [0, 0, 0], skyhook).castShadow = false;

  // Three swept propeller blades lie in XY. Only this group needs rotation.z
  // animation; its spinner shares the same shaft and the disc stays independent.
  const propeller = new THREE.Group(); propeller.name = 'Three-blade propeller'; propeller.position.set(0, .1, -3.69); aircraft.add(propeller);
  const bladeOutline = [[.16, -.075, 0], [.94, -.13, 0], [1.31, .005, 0], [1.27, .165, 0], [.24, .11, 0]];
  const bladeGeometry = prism(bladeOutline, [0, 0, .055], 'Closed propeller blade');
  const tipGeometry = prism([[1.08, -.078, 0], [1.31, .005, 0], [1.27, .165, 0], [1.08, .155, 0]], [0, 0, .057], 'Closed propeller tip');
  const propBladeDark = dark.clone(); propBladeDark.transparent = true;
  const propBladeCream = cream.clone(); propBladeCream.transparent = true;
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Group(); blade.name = 'Propeller blade assembly'; blade.rotation.z = i * TAU / 3; propeller.add(blade);
    add('Swept propeller blade', bladeGeometry, propBladeDark, [0, 0, 0], [1, 1, 1], [0, 0, 0], blade);
    add('Propeller safety tip', tipGeometry, propBladeCream, [0, 0, 0], [1, 1, 1], [0, 0, 0], blade);
  }
  add('Propeller hub', new THREE.CylinderGeometry(.26, .26, .15, 10), metal, [0, 0, -.005], [1, 1, 1], [Math.PI / 2, 0, 0], propeller);
  add('Nose spinner', new THREE.ConeGeometry(.3, .61, 12), paint, [0, 0, -.22], [1, 1, 1], [-Math.PI / 2, 0, 0], propeller);
  const propBlurMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { uTime: { value: 0 }, uBoost: { value: 0 }, uColor: { value: new THREE.Color('#dcefed') }, uTip: { value: new THREE.Color('#f7e8bc') } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uBoost; uniform vec3 uColor, uTip; varying vec2 vUv;
      void main() {
        float r = length(vUv); if (r > 1.0 || r < 0.16) discard;
        float a = atan(vUv.y, vUv.x) + uTime * (22.0 + uBoost * 16.0);
        float streak = pow(0.5 + 0.5 * cos(a * 3.0), 3.0);
        float body = smoothstep(0.16, 0.34, r) * (1.0 - smoothstep(0.84, 1.0, r));
        float tip = smoothstep(0.86, 0.92, r) * (1.0 - smoothstep(0.95, 1.0, r));
        vec3 col = mix(uColor, uTip, tip);
        float alpha = (body * (0.08 + 0.19 * streak) + tip * (0.30 + 0.16 * uBoost)) * (1.0 + 0.35 * uBoost);
        gl_FragColor = vec4(col, alpha);
      }`
  });
  const propellerDisc = add('Propeller motion disc', new THREE.CircleGeometry(1.32, 36), propBlurMat, [0, .1, -3.69]);
  propellerDisc.castShadow = false;

  const controlSurfaces = { ailerons, elevator, rudder };
  function setControlSurfaces({ bank = 0, pitch = 0, yaw = 0, reduced = false } = {}) {
    const scale = reduced ? 0.35 : 1;
    const clampDeflect = (val, limit) => Math.max(-limit, Math.min(limit, val));
    const aileronDeflect = clampDeflect((Number(bank) || 0) * 0.72 * scale, 0.42);
    const elevatorDeflect = clampDeflect(-(Number(pitch) || 0) * 0.9 * scale, 0.36);
    const rudderDeflect = clampDeflect((Number(yaw) || 0) * 0.55 * scale, 0.34);
    ailerons.port.rotation.x = aileronDeflect;
    ailerons.starboard.rotation.x = -aileronDeflect;
    elevator.rotation.x = elevatorDeflect;
    rudder.rotation.y = rudderDeflect;
  }

  let disposed = false;
  aircraft.userData = {
    aircraft: 'airplane', forward: '-Z', propeller, propellerDisc, bladeMaterials: [propBladeDark, propBladeCream], skyhook, navigationLights,
    ailerons, elevator, rudder, controlSurfaces, setControlSurfaces,
    winchOrigin: new THREE.Vector3(0, -1.1, .5),
    dispose() {
      if (disposed) return;
      disposed = true;
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
      geometries.clear(); materials.clear(); aircraft.removeFromParent();
    },
  };
  return aircraft;
}

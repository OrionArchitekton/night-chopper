import { CatmullRomCurve3, FrontSide, Group, TubeGeometry, Vector3 } from 'three';
import { finishes } from './batched-finish.js';

// Local -Z follows the first track segment. The open deck is centered on the
// game's pickup datum. A push-pull train keeps its chassis orientation at both ends.
export function hasWorkingDeck(type, mapKind) {
  return (type === 'train' && (mapKind === 'snow' || mapKind === 'glacier'))
    || (type === 'convoy' && mapKind === 'wildfire');
}

// The east-road tender has a fixed north-facing chassis on both legs. Aim in
// its local X/Z plane so the monitor keeps hitting the drifting fire as it drives.
function fitTenderMonitor(k, steel, safety) {
  const mount = new Group();
  mount.name = 'Tender deck monitor';
  mount.position.set(-.96,.97,5.4);
  mount.rotation.y = -Math.PI/2;
  k.root.add(mount);
  k.cyl(steel,[-.96,.57,5.4],[.28,.8,.28]);
  k.beam(safety,[0,0,0],[0,.51,.91],.23,mount);

  const jet = new Group();
  jet.name = 'Monitor water jet';
  jet.position.set(0,.51,.91);
  jet.visible = false;
  mount.add(jet);
  const water = k.light('#abebff',.92), spindrift = k.light('#e0f8fd',.69);
  function strand(points, width, material) {
    const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p)));
    k.mesh(new TubeGeometry(curve,15,width,5,false),material,[0,0,0],[1,1,1],[0,0,0],jet);
  }
  // Z is scaled to the current throw. The jet separates at its crest and
  // fans out as it strikes the ground, well below the aircraft.
  strand([[0,0,0],[0,3.8,7],[0,5.1,15],[.1,2.9,23],[0,-3,30]],.36,water);
  strand([[0,5,14],[.28,4.85,18],[.76,2.38,24],[1.55,-3,29.4]],.20,spindrift);
  strand([[0,3.8,21],[-.4,2.9,23],[-.9,.5,26.2],[-1.65,-3,29.8]],.24,spindrift);

  const steam = new Group();
  steam.name = 'Cooled crossing steam';
  steam.visible = false;
  k.root.add(steam);
  const vapor = k.light('#e1f6fb',.76);
  vapor.side = FrontSide;
  // Thin the silhouettes of the billows without a texture or a particle pool.
  vapor.onBeforeCompile = shader => {
    shader.vertexShader = 'varying float vaporDensity;\n' + shader.vertexShader
      .replace('#include <project_vertex>', '#include <project_vertex>\nvaporDensity = max(0.0, dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz)));');
    shader.fragmentShader = 'varying float vaporDensity;\n' + shader.fragmentShader
      .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= smoothstep(0.03, 0.9, vaporDensity);');
  };
  // Short banks of steam frame a clear central line from the road through the burn.
  const billows = Array.from({length:8}, () => k.ball(vapor,[0,0,0],[1,1,1],[0,0,0],steam));
  const localTarget = new Vector3();
  return (rescue,time,reduced) => {
    jet.visible = Boolean(rescue.sprayTarget);
    steam.visible = Boolean(rescue.steamTarget);
    if (jet.visible) {
      const target = rescue.sprayTarget;
      localTarget.set(target.x,1.75,target.z);
      k.root.worldToLocal(localTarget);
      const dx = localTarget.x-mount.position.x, dz = localTarget.z-mount.position.z;
      mount.rotation.y = Math.atan2(dx,dz);
      jet.scale.z = (Math.hypot(dx,dz)-jet.position.z)/30;
    } else mount.rotation.y = -Math.PI/2;
    if (!steam.visible) return;
    const target = rescue.steamTarget;
    steam.position.set(target.x,1.7,target.z);
    k.root.worldToLocal(steam.position);
    for (let i=0; i<billows.length; i++) {
      const row = Math.floor(i/2), side = i%2 ? 1 : -1;
      const rise = ((reduced ? 0 : time*.32) + i*.382) % 1;
      const size = (.7+rise*1.25)*(.24+.76*Math.sin(Math.PI*rise));
      billows[i].position.set(6.2-row*4.1-rise, 1.1+rise*(row===0?5.2:3.7), side*(3.4+rise*2));
      billows[i].scale.set(3.4*size,2.1*size,2.7*size);
    }
  };
}

export function buildWorkingVehicle(k, type, mapKind) {
  const train = type === 'train', polar = mapKind === 'glacier';
  const steel = k.paint('#31434a',0,finishes.graphite), edge = k.paint('#bac2bd',0,finishes.alloy);
  const paint = k.paint(train ? (polar ? '#ca4933' : '#a62d23') : '#d69d44',0,finishes.enamel);
  const dark = k.paint('#20262b',0,finishes.rubber), glass = k.paint('#548095',.08,finishes.glass);
  const safety = k.paint('#ffc760',0,finishes.enamel), ivory = k.paint('#e8ddbf',0,finishes.enamel);

  function wheel(x, y, z, radius) {
    k.cyl(dark, [x,y,z], [radius,.30,radius], [0,0,Math.PI/2]);
    k.cyl(edge, [x+Math.sign(x)*.16,y,z], [radius*.48,.055,radius*.48], [0,0,Math.PI/2]);
  }

  // The first vehicle carries the passenger on an open bed. Leave gaps in
  // both side rails so a pilot looking across the track can pick out the legs.
  const side = train ? 1.62 : 1.46;
  k.box(steel,[0,-.22,0],[2*side,.4,5.05]);
  k.box(dark,[0,-.01,0],[2*side-.12,.10,4.85]);
  for (const s of [-1,1]) {
    const x = s*(side-.09);
    k.box(paint,[x,-.29,0],[.22,.40,5.04]);
    for (const z of [-1.85,1.85]) {
      k.box(safety,[x,.50,z],[.13,.13,1.1]);
      for (const dz of [-.48,.48]) k.box(steel,[x,.23,z+dz],[.1,.50,.10]);
    }
    k.box(ivory,[x,.055,.05],[.13,.05,2.20]);
  }
  let updateMonitor;
  if (train) {
    for (const z of [0,6.05,12.06]) {
      k.box(steel,[0,-1.22,z],[2.30,1.06,4.9]);
      for(const sign of [-1,1]) for(const dz of [-1.6,1.6]) wheel(sign*1.24,-1.78,z+dz,.48);
      if(z<12) k.box(dark,[0,-1.2,z+3],[.72,.46,1.2]);
    }
    // An enclosed survey van at Frostline and a low crate wagon on Polar's truss.
    const wagonHeight = polar ? .84 : 1.56;
    k.box(steel,[0,-.67,6.05],[3.18,.34,5.48]);
    k.box(polar?edge:ivory,[0,wagonHeight/2-.50,6.05],[2.84,wagonHeight,4.93]);
    for (const sign of [-1,1]) {
      for (const z of [4.45,5.7,6.95,8.03]) {
        k.box(polar?steel:glass,[sign*1.43,.13,z],[.055,polar?.64:.65,polar?.13:.79]);
      }
      k.box(paint,[sign*1.45,-.28,6.05],[.08,.24,4.94]);
    }
    k.box(steel,[0,-.62,12.06],[3.20,.35,5.55]);
    k.box(paint,[0,.28,11.57],[2.72,1.62,3.12]);
    k.box(steel,[0,1.14,11.52],[2.84,.20,3.20]);
    k.box(paint,[0,.70,13.42],[3.02,2.40,1.63]);
    k.box(glass,[0,1.39,14.25],[2.67,.71,.065]);
    k.box(ivory,[0,1.99,13.45],[3.20,.23,1.85]);
    for (const sign of [-1,1]) {
      k.box(glass,[sign*1.522,1.39,13.40],[.06,.72,1.21]);
      k.box(ivory,[sign*1.37,.20,11.55],[.1,.23,3.13]);
      for(const z of [10.55,10.89,11.23,11.57]) k.box(steel,[sign*1.38,.66,z],[.1,.55,.14]);
    }
  } else {
    // A short-cab brush truck pulls a pump tender. The hose reel is aft of
    // the lift and the dark bed stays clear of equipment on all four sides.
    k.box(steel,[0,-1.15,.05],[2.25,.48,5.35]);
    k.box(paint,[0,.06,-2.01],[2.88,1.85,1.18]);
    k.box(glass,[0,.57,-2.62],[2.51,.70,.08]);
    k.box(ivory,[0,1.06,-2.01],[2.97,.18,1.39]);
    k.box(dark,[0,-.56,-2.63],[2.37,.27,.10]);
    for(const sign of [-1,1]) {
      k.box(glass,[sign*1.45,.54,-2.02],[.07,.67,.83]);
      for(const z of [-1.73,1.30,2.0,5.25,7.45]) wheel(sign*1.28,-1.41,z,.67);
    }
    k.box(steel,[0,-1.15,3.42],[.54,.32,1.65]);
    k.box(steel,[0,-.69,6.22],[2.65,.42,4.51]);
    k.box(paint,[0,.02,7.05],[2.47,1.08,2.72]);
    k.box(ivory,[0,.62,7.05],[2.60,.15,2.84]);
    k.cyl(dark,[0,.12,4.78],[.59,1.83,.59],[0,0,Math.PI/2]);
    for(const sign of [-1,1]) k.cyl(safety,[sign*.96,.12,4.78],[.67,.14,.67],[0,0,Math.PI/2]);
    // The pump operator stays aft when the passenger leaves the forward bed.
    k.box(steel,[.70,.16,5.58],[.48,.93,.39]);
    k.box(ivory,[.70,.60,5.58],[.49,.14,.40]);
    k.cyl(safety,[.70,.87,5.58],[.26,.28,.26]);
    updateMonitor = fitTenderMonitor(k,steel,safety);
  }

  // A reversible work light on the following car is visible from above. Its
  // chevrons turn with the wheels' travel while the chassis stays fixed.
  const boardZ = train ? 6.04 : 7.00, boardY = train ? (polar?.40:1.12) : .73;
  k.box(dark,[0,boardY,boardZ],[2.70,.12,2.93]);
  const board = new Group();
  board.position.set(0,boardY+.085,boardZ);
  k.root.add(board);
  const lamp = k.light('#fff0ac');
  for(const z of [-.48,.61]) {
    for(const s of [-1,1]) k.box(lamp,[s*.47,.03,z],[.28,.065,1.40],[0,s*.77,0],board);
  }
  return (state,time=0,reduced=false) => {
    updateMonitor?.(state,time,reduced);
    const {vx=0,vz=0} = state;
    if (Math.abs(vx)+Math.abs(vz)<.01) return;
    const heading = k.root.userData.trackAngle ?? 0;
    const reversing = vx*Math.sin(heading)-vz*Math.cos(heading)<0;
    board.rotation.y = reversing ? Math.PI : 0;
    k.root.userData.travelDirection = Math.abs(vx)>Math.abs(vz)
      ? (vx>0?'EAST':'WEST') : (vz>0?'SOUTH':'NORTH');
  };
}

// The maintenance walk uses the existing rail and station collision volumes.
// Keep the open deck low. Upright fittings belong to the two sheltered platforms.
function maintenanceWalk(art, rail, train) {
  const [west, east] = train.path;
  const y = rail.y, z = west.z, edge = rail.width / 2;
  const walk = '#53616a', tread = '#a5a8a0', paint = '#d9aa62', steel = '#454c54';
  const inner = edge - 1.05, outer = edge - .04;
  const strip = (color, start, end, lo, hi, height, tier) =>
    art.quad(color, [start,height,z+lo], [end,height,z+lo],
      [end,height,z+hi], [start,height,z+hi], 'solid', tier);
  for (let start = west.x; start < east.x; start += 4) {
    const end = Math.min(east.x, start + 4);
    // Deck plates and tread sit on the existing solid girder. Only their
    // upper faces are exposed at this distance.
    strip(walk, start+.03, end-.03, inner, outer, y+.13);
    strip(paint, start+.06, end-.06, outer-.18, outer-.02, y+.16);
    for (const offset of [.35, 1.25, 2.15, 3.05]) {
      strip(tread, start+offset, start+offset+.16, inner+.09, outer-.20, y+.15, 'high');
    }
  }
  for (const x of rail.stations) {
    // The near station canopy is a 13 x 3.3 m collider. A wide landing,
    // ochre handrail and repair cabinet sit just inside its outer edge.
    art.box(walk, x, y+.19, z+4.9, 12.5, .18, 1.65);
    const outer = z + 5.65;
    for (const dx of [-6, -3, 0, 3, 6]) {
      art.box(steel, x+dx, y+.86, outer, .20, 1.15, .21);
    }
    art.box(paint, x, y+1.45, outer, 12.24, .23, .23);
    art.box(steel, x, y+.85, outer, 12.15, .12, .16);
    art.box('#8c553c', x-4.7, y+.86, z+4.1, 1.6, 1.12, .62);
    art.box('#c7bc9e', x-4.7, y+1.03, z+4.43, 1.27, .22, .045, 'solid', 'high');
  }
}

// A moraine over compressed blue ice. The dip at the gallery follows the
// train's west approach in x. All relief here is north of the playable limit.
function moraineFace(art, point, profile) {
  const rows = profile.map(([x, toe, height, fold], i) => {
    const bed = height*.36 + fold*1.1;
    const ice = bed + 3.2 + (i%4)*.9;
    return [
      point(x, -5, toe),
      point(x+fold, bed-3.1, toe+.6),
      point(x+fold*.6, bed, toe-.6),
      point(x+fold*.4, Math.min(ice-1.5,height-2), toe+1.1),
      point(x-fold*.4, Math.min(ice,height-.7), toe+.55),
      point(x-fold*.3, Math.min(height-.25,Math.max(ice+.55, height-4.3)), toe+2.3),
      point(x, height, toe+3.6),
      point(x, height+(i%3)*.6, toe+6.2),
      point(x, height*.70, toe+13)
    ];
  });
  const bands = [
    ['#39404b','#555258'], ['#806f64','#635f62'], ['#397184','#5c909a'],
    ['#85b5bc','#b7d2cf'], ['#666469','#887c71'], ['#7496a1','#abc2c3'],
    ['#d6e3e3','#eff3ed'], ['#b4c9d1','#d3e0e0']
  ];
  for (let i = 1; i < rows.length; i++) {
    const left = rows[i-1], right = rows[i];
    for (let j = 0; j < bands.length; j++) {
      const shades = bands[j];
      art.tri(shades[(i+j)%2], left[j], right[j], right[j+1]);
      art.tri(shades[(i+1)%2], left[j], right[j+1], left[j+1]);
    }
    // Bedrock lenses emerge through the ice. Their wedges die out between
    // sections, breaking up the long horizontal seams of the moraine.
    if (i%3 !== 1) {
      const p = left[2], q = right[2], upper = left[4];
      const tip = [p[0]*.42 + q[0]*.58, q[1]+.9, Math.max(p[2],q[2])+.33];
      art.tri(i%2 ? '#766f69' : '#526470', [p[0],p[1],p[2]+.45],
        tip, [upper[0]+.8,upper[1]-.8,upper[2]+.37]);
    }
    // Frost-filled vertical joints cross the continuous blue-ice bed.
    const a = left[2], b = left[4];
    art.tri('#abcdd1', [a[0]-.35,a[1],a[2]+.12], [a[0]+.28,a[1],a[2]+.12],
      [b[0]+.75,b[1],b[2]+.2], 'solid', 'high');
  }
}

// Open-sided concrete snow shed with a rock portal at its far end. The bore
// narrows into shade over several metres, leaving real daylight between bents.
function snowGallery(art, point) {
  const frame = '#787c78', inner = '#3a4952', snow = '#dae5e3';
  // The access line angles into the hillside, exposing the side of the shed.
  const at = (x,y,s) => point(x+s*.33, y+3.1, s-1.8);
  const quad = (color,a,b,c,d) => art.quad(color, at(...a), at(...b), at(...c), at(...d));
  const portal = [[-6.6,1],[-6.6,8.4],[-4.4,10.8],[3.7,10.8],[6.3,8.3],[6.3,1]];
  const opening = [[-4.8,1],[-4.8,7.6],[-3.4,9.0],[3.0,9.0],[4.7,7.3],[4.7,1]];
  // Plinth keys into the foot of the moraine and keeps the snowy apron
  // underneath the shed at the same grade as the rails visible inside it.
  quad('#59636a',[-7.1,-3,-.7],[6.9,-3,-.7],[6.9,1,-.7],[-7.1,1,-.7]);
  quad('#adb9b8',[-7.1,1,-.7],[6.9,1,-.7],[6.3,1,9],[-6.6,1,9]);
  for (let i=0; i<portal.length-1; i++) {
    const a=portal[i], b=portal[i+1], c=opening[i+1], d=opening[i];
    quad(i===2?snow:frame,[...a,4.8],[...b,4.8],[...c,4.8],[...d,4.8]);
    quad(inner,[...d,4.8],[...c,4.8],[...c,7.6],[...d,7.6]);
  }
  // Dark end plane sits behind the reveal; no black surface across the entrance.
  for (let i=1; i<opening.length-1; i++)
    art.tri('#0b151b',at(...opening[0],7.6),at(...opening[i],7.6),at(...opening[i+1],7.6));
  quad('#606d71',[-6.6,1,0],[6.3,1,0],[6.3,1,15],[-6.6,1,15]);
  for (const s of [0, 3.4]) {
    for (const x of [-5.65,5.4]) {
      art.beam(frame,at(x,1,s),at(x+Math.sign(x)*.36,8.2,s),.85);
      art.beam('#afb6b2',at(x,6.1,s),at(x-Math.sign(x)*1.6,8.8,s),.57);
      art.beam('#bd8856',at(x,3.1,s),at(x,4.15,s),.94);
    }
    art.beam(inner,at(-6.5,8.6,s),at(6.2,8.6,s),.72);
  }
  quad(snow,[-6.9,9.15,-.55],[6.6,9.15,-.55],[6.6,10.85,7.6],[-6.9,10.85,7.6]);
  quad(frame,[-6.9,9.15,-.55],[6.6,9.15,-.55],[6.6,8.64,-.55],[-6.9,8.64,-.55]);
  for (const x of [-1.45,1.45]) {
    art.beam('#9dabae',at(x,1.17,-.2),at(x,1.17,7.4),.18);
  }
}

export function buildGlacierApproach(art, rail, train, bounds) {
  maintenanceWalk(art, rail, train);
  const [west,east] = train.path;
  const mouth = west.x + (east.x-west.x)*.31;
  // d is measured away from the back of the flight volume. Leave room for
  // aircraft overhang even at the closest toe and the first gallery bent.
  const point = (x,y,d) => [mouth+x,y,bounds.minZ-5.5-d];
  moraineFace(art, point, [
    [-89,9,9,1],[-75,5,17,-2],[-65,4,19,1],[-48,2,15,2],[-44,1,18,1],[-38,1,25,-2],
    [-29,3,21,1],[-23,1,22,1],[-19,1,20,-2],[-11,3,15,1],[-6,8,12,-1],[-4,13,11,0]
  ]);
  moraineFace(art, point, [
    [9,12,12,0],[13,5,14,1],[21,2,22,-1],[31,1,19,2],[42,3,24,-2],
    [55,3,14,1],[69,5,18,-1],[87,8,12,1],[105,10,7,0]
  ]);
  snowGallery(art, point);

  // The west abutment is the near return of the cut. Moving east from the
  // station exposes the long truss side-on, with the north wall behind it.
  const westBank = (along,y,depth) => [bounds.minX-5-depth, y, west.z+along];
  moraineFace(art, westBank, [
    [-80,6,13,1],[-62,3,18,-1],[-49,3,21,1],[-35,2,15,1],[-21,1,19,-2],
    [-11,2,14,1],[-5,3,10,-1],[3,5,8,1],[12,8,7,0]
  ]);
}

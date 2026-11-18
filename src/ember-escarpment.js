// World-space relief for Ember Ridge. The contour is authored in metres so the
// notch, the terraced town and the western buttress line up from the flight route.
const NEAR = [
  [-300,39],[-240,51],[-204,32],[-187,41],[-161,60],[-144,57],[-124,31],[-108,24],
  [-93,40],[-84,51],[-74,47],[-60,36],[-45,65],[-32,79],[-22,66],[-10,35],
  [2,19],[13,27],[30,38],[44,47],[56,41],[76,29],[94,39],[114,64],[130,66],
  [152,54],[174,49],[203,65],[225,41],[250,60],[300,33]
];
const HORIZON = [
  [-300,43],[-267,51],[-235,58],[-219,52],[-195,60],[-173,69],[-153,68],
  [-132,49],[-104,53],[-90,67],[-68,76],[-48,72],[-39,62],[-17,46],
  [5,45],[33,58],[49,66],[67,63],[85,57],[116,73],[142,70],[159,51],
  [182,60],[201,64],[236,45],[267,58],[300,53]
];
const PALETTES = {
  near: ['#827b79','#96877b','#a6998b','#b3a28c','#c0ab90','#cbb492','#d5bda1'],
  far: ['#596e79','#667b88','#738793','#80919b','#899ba6','#93a5ac','#a3afaf']
};

function sampleContour(x, contour) {
  let i=1;
  while (i<contour.length-1 && x>contour[i][0]) i++;
  const [ax,ay]=contour[i-1], [bx,by]=contour[i];
  return ay+(by-ay)*Math.max(0,Math.min(1,(x-ax)/(bx-ax)));
}
function sampleDistantContour(x) {
  let i=1;
  while(i<HORIZON.length-1&&x>HORIZON[i][0])i++;
  const [ax,ay]=HORIZON[i-1],[bx,by]=HORIZON[i];
  const [px,py]=HORIZON[Math.max(0,i-2)],[nx,ny]=HORIZON[Math.min(HORIZON.length-1,i+1)];
  const span=bx-ax,d=(by-ay)/span;
  const before=px===ax?d:(ay-py)/(ax-px),after=nx===bx?d:(ny-by)/(nx-bx);
  // Monotone cubic shoulders keep the authored saddles and mesa caps without
  // the previous straight-sided pyramids or overshooting the height bounds.
  const tangent=(a,b)=>a*b<=0?0:2*a*b/(a+b);
  const ma=tangent(before,d)*span,mb=tangent(d,after)*span;
  const t=Math.max(0,Math.min(1,(x-ax)/span)),t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*ay+(t3-2*t2+t)*ma+(-2*t3+3*t2)*by+(t3-t2)*mb;
}
function rough(x, z) {
  return .50*Math.sin(x*.163+z*.091) + .31*Math.sin(x*.331-z*.187+.8)
    + .19*Math.cos(x*.574+z*.301);
}

// The near faces cut back at the base of hard beds. Drainage cuts fork
// downhill and stay continuous across adjacent sections of the mesh.
function benchOffset(t) {
  const phase = t - Math.floor(t);
  if (phase < .16) return phase / .16;
  return Math.pow((1 - phase) / .84, 1.6);
}
function ridgePoint(x, f, distant) {
  const base = distant ? sampleDistantContour(x) : sampleContour(x, NEAR);
  const crest = distant
    ? base + 1.1 * Math.sin(x*.083) + .65 * Math.cos(x*.187+.7)
    : base + 2.2 * Math.sin(x*.26) + 1.4 * Math.cos(x*.41+.7);
  const folds = Math.sin(x * .037 + .9) + .41 * Math.sin(x * .095);
  const channelX = x + 7.5 * Math.sin(f * 3.7 + x * .021) + 2 * Math.sin(f * 8.6 + x * .061);
  const joint = Math.pow(.5 + .5 * Math.cos(channelX * .174 + Math.sin(x * .043)), 2.8);
  const tributary = Math.pow(.5 + .5 * Math.cos(channelX * .29 + f * 2.7), 4);
  const notch = (joint + .42 * tributary) * Math.sin(Math.PI * f);
  const grit = rough(x * .71, f * 31);
  if (distant) {
    const z = -204 - folds * 13 - 82 * f - notch * 10;
    // Leave every x/z vertex where it was: the original outer footprint is
    // preserved. Terraced shoulders and branching cuts give the lower range
    // geological relief without competing with the near cliff-town skyline.
    const shoulder = .76 * f + .24 * Math.sqrt(f);
    const beds = Math.sin(f * Math.PI * 5.5 + folds * .2) * Math.sin(Math.PI * f) * .9;
    const y = -15 + (crest + 18) * shoulder + grit * (.45 + 1.15 * f)
      - notch * (3.6 + 3.3 * Math.sin(Math.PI * f)) + beds;
    return [x, y, z];
  }
  const toe = -113 - 6.4 * folds - 2 * Math.sin(x * .23);
  const shoulder = .81 * f + .19 * Math.sqrt(f);
  const ledge = benchOffset(f * 5.1 + folds * .18);
  const z = toe - 57 * f + Math.sin(Math.PI * f) * (9 * folds - 10.2 * notch + 2.7 * ledge + grit);
  const y = -14 + (crest + 14) * shoulder + 2.5 * grit * f - notch * (crest * .115);
  return [x, y, z];
}

export function buildEscarpment(art, distant) {
  const palette = distant ? PALETTES.far : PALETTES.near;
  const step = distant ? 5 : 2.5;
  const count = distant ? 10 : 22;
  let previous;
  for (let x = -300; x <= 300; x += step) {
    const row = [];
    for (let k = 0; k <= count; k++) row.push(ridgePoint(x, k / count, distant));
    const [cx, cy, cz] = row[count];
    row.push([cx, cy * .62 - 9, cz - (distant ? 54 : 36)]);
    if (previous) {
      for (let k = 0; k <= count; k++) {
        const face = previous[k], next = row[k], upper = previous[k + 1];
        const inset = (next[2] - face[2]) / step;
        const lip = (upper[2] - face[2]) / Math.max(1, upper[1] - face[1]);
        const shelf = Math.max(0, Math.min(1, -lip * .55));
        const exposure = .36 + .18 * Math.tanh(inset) + .23 * shelf
          + .11 * k / count + .055 * rough(x * .4, k * .7);
        const tone = palette[Math.max(0, Math.min(palette.length - 1, Math.floor(exposure * palette.length)))];
        art.quad(tone, face, next, row[k + 1], upper, 'sandstone');
      }
    }
    previous = row;
  }
}

// Headlands just beyond the western and eastern flight boundary give the
// canyon a side wall when the pilot banks, with broken talus running down to
// the dry bed. Their nearest toe stays outside the playable x extent.
export function buildHeadlands(art) {
  for (const side of [-1,1]){
    const rows=[];
    for(let z=-134;z<=115;z+=4){
      const center=side<0?-41:9;
      const mass=Math.max(0,1-Math.abs(z-center)/106);
      const shoulder=.40+.60*mass;
      const wave=rough(z*.7,side*12);
      const crest=(side<0?52:63)*shoulder*(.80+.17*Math.sin(z*.115)+.09*Math.sin(z*.29));
      const foot=113+7*(1-mass)+2.5*wave;
      const shelves=[[0,-13.5],[4,-7.4],[6.7,-5.5],[8.4,1.7],[10,2.35],[15,crest*.35],[16,crest*.40],
        [21,crest*.72],[21.7,crest*.76],[27,crest],[45,crest*.48]];
      rows.push(shelves.map(([offset,h],j)=>[
        side*(foot+offset+wave*Math.sin(j*.71)*2),h+.7*rough(z*.63+side,j),z+Math.sin(j*1.7+z*.20)*.6
      ]));
    }
    const bands=['#93745c','#a48466','#ad8460','#775f53','#98765a','#af8865','#8d715b','#ad896c','#a78c70','#8d7d69'];
    for(let i=1;i<rows.length;i++)for(let j=0;j<rows[i].length-1;j++){
      const a=rows[i-1],b=rows[i];
      art.quad(bands[j],a[j],a[j+1],b[j+1],b[j],'sandstone');
    }
  }
}

// World-space relief for Ember Ridge. The contour is authored in metres so the
// notch, the terraced town and the western buttress line up from the flight route.
const NEAR = [
  [-300,39],[-240,51],[-204,32],[-187,41],[-161,60],[-144,57],[-124,31],[-108,24],
  [-93,40],[-84,51],[-74,47],[-60,36],[-45,65],[-32,79],[-22,66],[-10,35],
  [2,19],[13,32],[30,57],[44,66],[56,63],[76,36],[94,52],[114,79],[130,75],
  [152,54],[174,49],[203,65],[225,41],[250,60],[300,33]
];
const HORIZON = [
  [-300,64],[-267,81],[-235,93],[-219,77],[-195,88],[-173,105],[-153,101],
  [-132,61],[-104,76],[-90,110],[-68,131],[-48,112],[-39,101],[-17,78],
  [5,71],[33,98],[49,106],[67,78],[85,84],[116,123],[142,117],[159,81],
  [182,97],[201,103],[236,69],[267,92],[300,81]
];
const STEPS = [0,.065,.13,.21,.3,.38,.46,.54,.625,.71,.78,.85,.92,1];
const PALETTES = {
  near: ['#986143','#9d714d','#ae8666','#98735b','#7e6457','#a47e5c','#b49a79'],
  far: ['#526974','#617981','#597481','#6c838a','#7d9498','#748a95','#85999c']
};

function sampleContour(x, contour) {
  let i=1;
  while (i<contour.length-1 && x>contour[i][0]) i++;
  const [ax,ay]=contour[i-1], [bx,by]=contour[i];
  return ay+(by-ay)*Math.max(0,Math.min(1,(x-ax)/(bx-ax)));
}
function rough(x, z) {
  return .50*Math.sin(x*.163+z*.091) + .31*Math.sin(x*.331-z*.187+.8)
    + .19*Math.cos(x*.574+z*.301);
}

export function buildEscarpment(art, distant) {
  const contour=distant?HORIZON:NEAR;
  const palette=distant?PALETTES.far:PALETTES.near;
  const step=distant?6:3;
  const bands=distant?[0,.12,.27,.44,.63,.77,.89,1]:STEPS;
  const start=distant?-205:-112, depth=distant?78:63;
  const rows=[];
  for(let x=-300;x<=300;x+=step){
    const crest=sampleContour(x,contour);
    // Nearer spurs dip into the valley and leave shadowed gullies between rocks.
    const front=start-(distant?6:9)*Math.sin(x*.044+.72)-(distant?3:5)*Math.cos(x*.104);
    const line=[];
    for(let k=0;k<bands.length;k++){
      const f=bands[k];
      const ribs = .5+.5*Math.cos(x*(distant?.082:.144)+f*4.8+1.5*Math.sin(x*.071+f*2));
      const gully = Math.pow(ribs,3) * Math.sin(Math.PI*f);
      const inset = distant?0:(k===5||k===8||k===11?2.7:0);
      const px=x+(k===0||k===bands.length-1?0:step*.20*rough(x,k));
      const pz=front-depth*f+gully*(distant?9:16)+inset;
      const grit=rough(x,pz);
      const py=-13+(crest+13)*Math.pow(f,distant?.93:.77)+gully*crest*.16+grit*(distant?2.2:1.65);
      line.push([px,py,pz]);
    }
    // A rear face closes the ridge when seen from high or from either side.
    line.push([x,crest*.63-9,front-depth*1.43]);
    rows.push(line);
  }
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1], b=rows[i];
    for(let k=0;k<a.length-1;k++){
      const slope=(b[k][1]-a[k][1])/step;
      const level=k/(a.length-2);
      const exposure=(distant?.42:.38)+.23*Math.tanh(-slope*.65)+.14*level
        +.12*rough(a[k][0]*.21,a[k][2]*.16);
      const color=palette[Math.min(palette.length-1, Math.max(0,Math.floor(exposure*palette.length)))];
      if((k+i)%2===0)art.quad(color,a[k],b[k],b[k+1],a[k+1],'sandstone');
      else {
        art.tri(color,a[k],b[k],a[k+1],'sandstone');
        art.tri(color,b[k],b[k+1],a[k+1],'sandstone');
      }
    }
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

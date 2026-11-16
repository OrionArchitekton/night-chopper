// Sparse and live wood form an irregular edge around Wildfire's convoy road.
// Build the whole stand from the same solid geometry as the cinder ridge.
const tau = Math.PI * 2;

function burnTerrace(art) {
  const stations = [
    [29,3.1,-102], [39,6.4,-98.1], [52,8.1,-96.0], [63,6.1,-95.2],
    [72,7.9,-96.6], [83,11.0,-95.5], [94,8.1,-98.3], [106,4.4,-101.5]
  ];
  for (let i=1; i<stations.length; i++) {
    const [xl,yl,zl]=stations[i-1], [xr,yr,zr]=stations[i];
    const a=[xl,-3,zl+2], b=[xr,-3,zr+1.9], c=[xr,yr,zr-1.8], d=[xl,yl,zl-1.8];
    art.tri(i%2?'#716356':'#7d6858',a,b,d);
    art.tri(i%2?'#88715a':'#766552',b,c,d);
    art.quad(i%3?'#675d4c':'#746951',d,c,[xr,yr+3.7,zr-15],[xl,yl+3.7,zl-15]);
  }
  return (x,z) => {
    const j = Math.max(1,stations.findIndex(s=>s[0]>=x));
    const [xl,yl,zl]=stations[j-1], [xr,yr,zr]=stations[j];
    const t=(x-xl)/(xr-xl), edge=zl+t*(zr-zl)-1.8;
    return yl+t*(yr-yl) + (edge-z)*3.7/13.2 - .35;
  };
}

function pine(art,x,y,z,height,seed,needles) {
  const phase=seed*1.271, lean=height*Math.sin(phase)*.075;
  art.beam('#55483e',[x,y,z],[x+lean,y+height*.96,z-.4],height*.048);
  // Crown whorls droop at the tips and turn between tiers. Individual tips
  // break the outline. The burned trees retain just their asymmetrical limbs.
  for(let whorl=0;whorl<4;whorl++) {
    const t=.30+whorl*.166, stemX=x+lean*t, stemY=y+height*t;
    const reach=height*(.263-whorl*.044), rotation=phase+whorl*1.76;
    const top=[stemX+lean*.19,stemY+height*(.29-whorl*.014),z-.48];
    const n=whorl===3?5:7;
    for(let k=0;k<n;k++) {
      const angle=rotation+tau*k/n;
      const r=reach*(.83+.17*Math.sin(phase+3.1*k+whorl));
      const tip=[stemX+Math.cos(angle)*r,stemY-height*(.059+.025*Math.sin(k)),z+Math.sin(angle)*r];
      if (needles) {
        const next=angle+tau/n;
        const notch=[stemX+Math.cos((angle+next)/2)*r*.69,stemY+height*.025,
          z+Math.sin((angle+next)/2)*r*.69];
        const nextR=reach*(.83+.17*Math.sin(phase+3.1*((k+1)%n)+whorl));
        const nextTip=[stemX+Math.cos(next)*nextR,stemY-height*(.059+.025*Math.sin((k+1)%n)),
          z+Math.sin(next)*nextR];
        art.tri(needles[(k+whorl)%needles.length],tip,top,notch);
        art.tri(needles[(k+whorl+1)%needles.length],notch,top,nextTip);
      } else if ((k+whorl)%2===0) {
        const elbow=[stemX+Math.cos(angle)*r*.61,stemY+height*.072,z+Math.sin(angle)*r*.61];
        art.beam('#50433a',[stemX,stemY,z-.23],elbow,height*.017);
        art.beam('#716354',elbow,[tip[0],tip[1]+height*.17,tip[2]],height*.010,'solid','high');
      }
    }
  }
}

export function buildBurnScar(art) {
  const landHeight=burnTerrace(art);
  const foliage=[
    ['#40564b','#53634c','#495c4d','#596750'],
    ['#76513e','#7e5941','#69513e','#846042'],
    ['#495648','#5a6250','#526451','#556052']
  ];
  const wood=[
    [32,-107,12,0],[39,-104,16,0],[45,-107,18,2],[51,-102,12,1],
    [58,-107,16,-1],[61,-100.5,11,-1],[65,-105,13,-1],[72,-102.5,12,-1],
    [76,-107,14,1],[80,-101,15,1],[85,-106,20,0],[90,-103,17,2],
    [95,-110,19,0],[101,-108,15,2],[42,-111.5,20,0],[54,-111.3,14,1]
  ];
  wood.forEach(([x,z,h,kind],i)=>pine(art,x,landHeight(x,z),z,h,i+1,foliage[kind]));
}

// Thick, individually leaning blocks show the translucent blue fracture face
// under dirty white neve. Fissures remain actual gaps between the seracs.
function serac(art,x,z,radius,height,seed) {
  const sides=6, twist=.16*Math.sin(seed), rings=[];
  for (const [h,r,tilt] of [[-3,1.03,0],[height*.68,.94,.5],[height*.92,.87,.85],[height,.72,1]]) {
    rings.push(Array.from({length:sides},(_,i)=>{
      const a=tau*i/sides+seed*.42+twist*tilt;
      const width=radius*r*(.89+.13*Math.sin(i*3.1+seed));
      return [x+width*Math.cos(a)+tilt*radius*.43,
        h+tilt*(Math.sin(i*.83+seed)*radius*.53+Math.cos(a)*radius*.3),
        z+width*Math.sin(a)*.76-tilt*radius*.35];
    }));
  }
  const faceSets=[['#4d93a6','#71acb5','#588d9c','#6cabb8'],
    ['#a1cdd0','#a7d1d3','#8ebbc6','#91c2ca'],['#c9dad8','#c3d5d4','#d0dedd']];
  for(let j=0;j<3;j++) {
    for(let i=0;i<sides;i++) {
      const n=(i+1)%sides,p=rings[j],q=rings[j+1],colors=faceSets[j];
      art.tri(colors[(i+seed)%colors.length],p[i],q[i],q[n]);
      art.tri(colors[(i+seed+1)%colors.length],p[i],q[n],p[n]);
    }
  }
  for(let i=0;i<sides;i++) {
    art.tri(i%3?'#e5e7dd':'#d8e3df',rings[3][i],
      [x+radius*.29,height+radius*.28,z-radius*.32],rings[3][(i+1)%sides]);
  }
}

export function buildIcefall(art) {
  // The face is in front of the existing western moraine, anchored to the
  // passenger's end of the rail crossing. A lower tongue steps into the valley.
  const ice=[
    [-98,-107,7.1,17],[-90,-109,8,22],[-82,-105,7.6,20],[-75,-106,7,17],
    [-67,-108,6.8,22],[-61,-105,6.7,19],[-54,-107,6.7,15],[-47,-106,5.8,12],
    [-89,-98.7,5.7,15],[-80.6,-98.1,4.5,13],[-73,-98.9,4.45,10.8],[-65.2,-99.4,4.5,13.9],
    [-58.3,-99.7,3.9,11.3],[-51.8,-100.1,4.3,8.4]
  ];
  ice.forEach(([x,z,r,h],i)=>serac(art,x,z,r,h,i+1));
  // A narrow raft of lake ice shows the same fracture pattern under the
  // western rail approach. Everything sits below the lagoon's flight floor.
  const outline=[[-37.5,-25],[-32.6,-22.8],[-29,-14.1],[-30.6,-7.5],
    [-27.4,-.2],[-28.0,6.9],[-32.2,2.5],[-31.8,-6.5],[-34.2,-13.8]];
  for(let i=0;i<outline.length;i++) {
    const [x,z]=outline[i],[xn,zn]=outline[(i+1)%outline.length];
    art.tri(i%2?'#b1cbcd':'#bdd4d4',[x,-3.47,z],[xn,-3.47,zn],[-31.4,-3.45,-10.6]);
  }
  const split=[[-35.5,-23.4],[-31.9,-16.8],[-32.4,-10.6],[-29.7,-4.5],[-29.6,1.6]];
  for(let i=1;i<split.length;i++) {
    const [x,z]=split[i-1],[xn,zn]=split[i];
    art.quad('#467d8e',[x-.23,-3.405,z],[x+.17,-3.405,z],[xn+.17,-3.405,zn],[xn-.23,-3.405,zn]);
  }
}

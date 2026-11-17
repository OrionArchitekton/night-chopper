// A single indexed, map-owned shell for the ordinary buildings. Face dimensions
// are in metres. Four inset texels around each tile isolate the atlas mip edges.
import * as THREE from 'three';
import { createFacadePbrMaps } from './procedural-textures.js';

const tile = {
  siding: 0, brick: 1, panels: 2, concrete: 3, zinc: 4, tar: 5, shutter: 6,
  stripe: 7, glass: 8, lit: 9, paint: 10, louver: 11, door: 12, fan: 13, hatch: 14, freight: 15
};
const floor = 1.05;
const ink = '#525d61', silver = '#e1dfc9', glass = '#e1eeed';
const finishes = {
  harbor:  ['warehouse', ['#c98463','#79a19b','#a4a898'], '#537e82'],
  canal:   ['city', ['#c28e8c','#b5aaa0','#9697a5'], '#50777f'],
  citadel: ['city', ['#e7d0a3','#d6c59e','#d1c1a2'], '#80968a'],
  islands: ['works', ['#afb8aa','#96afbc','#bd9484'], '#a85842'],
  canyon:  ['works', ['#d2aa80','#ceb79b','#c39878'], '#77918b'],
  snow:    ['works', ['#d2e2df','#a9c3cf','#d6d5c2'], '#bc6953'],
  rain:    ['works', ['#a0b7ad','#a2b8ae','#a9b0a2'], '#467f82'],
  wildfire:['works', ['#b7b594','#b09c81','#baba9d'], '#9a664a'],
  glacier: ['works', ['#c3d6db','#dbded5','#a6c3c9'], '#ab5c43'],
  volcano: ['works', ['#a3a6a1','#b7a497','#a5afb2'], '#b56746']
};

// These shells already have architecture built against all four walls.
function authoredShell(kind, x, z, site) {
  if (kind === 'harbor') return site === 1 || (z === 30 && [-60,-24,12].includes(x));
  if (kind === 'citadel') return site === 0 || site === 7 || (x === 0 && z === -30);
  return false;
}

// Other artists own just the street elevation. Face 0 looks south (+z),
// followed by east, north and west. Leave their supporting windows in place.
function authoredFace(kind, face, x, z, rescue) {
  if (face === 0) {
    if (kind === 'harbor' && rescue && x === -44 && z === 8) return true;
    if (kind === 'canyon') return true;
    if (rescue && ['islands','snow','volcano'].includes(kind)) return true;
    if (kind === 'canal' && z === 23 && [-69,-57,-36].includes(x)) return true;
  }
  return face === 3 && rescue && kind === 'volcano';
}

function facadeMesh(kind = 'harbor') {
  const positions = [], normals = [], colors = [], uvs = [], indices = [];
  const tints = new Map(), normal = new THREE.Vector3(), edge = new THREE.Vector3();
  function quad(surface, tint, a,b,c,d) {
    const start = positions.length / 3;
    normal.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
    edge.set(c[0]-a[0], c[1]-a[1], c[2]-a[2]);
    normal.cross(edge).normalize();
    if (!tints.has(tint)) tints.set(tint,new THREE.Color(tint));
    const color=tints.get(tint);
    for (const p of [a,b,c,d]) {
      positions.push(...p);
      normals.push(normal.x,normal.y,normal.z);
      const groundAo = 0.74 + 0.26 * Math.min(1, Math.max(0, (p[1] - floor) / 1.8));
      colors.push(color.r * groundAo, color.g * groundAo, color.b * groundAo);
    }
    const u=(surface%4)/4, v=1-(Math.floor(surface/4)+1)/4, lo=4.5/512, hi=.25-lo;
    uvs.push(u+lo,v+lo, u+hi,v+lo, u+hi,v+hi, u+lo,v+hi);
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  function top(surface,tint,x,z,w,d,yLeft,yRight=yLeft) {
    quad(surface,tint,[x-w/2,yLeft,z+d/2],[x+w/2,yRight,z+d/2],
      [x+w/2,yRight,z-d/2],[x-w/2,yLeft,z-d/2]);
  }
  function housing(x,z,w,d,bottom,left,right,color,roofSurface) {
    const l=x-w/2,r=x+w/2,n=z-d/2,s=z+d/2;
    quad(tile.panels,color,[l,bottom,s],[r,bottom,s],[r,right,s],[l,left,s]);
    quad(tile.panels,color,[r,bottom,n],[l,bottom,n],[l,left,n],[r,right,n]);
    quad(tile.panels,color,[l,bottom,n],[l,bottom,s],[l,left,s],[l,left,n]);
    quad(tile.louver,silver,[r,bottom,s],[r,bottom,n],[r,right,n],[r,right,s]);
    top(roofSurface,silver,x,z,w,d,left,right);
  }
  function attach(group) {
    if (!indices.length) return;
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    const night = ['harbor', 'canal', 'islands'].includes(kind);
    const dusk = ['snow', 'rain', 'volcano', 'wildfire'].includes(kind);
    const { normalMap, roughnessMap, metalnessMap, emissiveMap } = createFacadePbrMaps(kind);
    const material=new THREE.MeshStandardMaterial({
      vertexColors:true,
      roughness:1.0,
      metalness:1.0,
      metalnessMap,
      normalMap,
      normalScale: new THREE.Vector2(.7, .7),
      roughnessMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap,
      emissiveIntensity: night ? 1.18 : dusk ? 0.78 : 0.46
    });
    material.userData.authoredPhysicalFinish = true;
    if (typeof Image !== 'undefined') {
      const atlas=new THREE.TextureLoader().load(new URL('./textures/building-facades.webp',import.meta.url).href);
      atlas.colorSpace=THREE.SRGBColorSpace;
      atlas.anisotropy=4;
      material.map=atlas;
    }
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='Ordinary building facades';
    // All backing buildings already cast into the shadow map. The recesses
    // use real sloped jambs and receive live lighting on both graphic presets.
    mesh.receiveShadow=true;
    group.add(mesh);
    positions.length=normals.length=colors.length=uvs.length=indices.length=0;
    tints.clear();
  }
  return {quad,top,housing,attach};
}

// Describe an elevation in wall space. A reveal is cut from an outer plane
// back to a smaller inner opening. Sills and projecting hoods have an underside.
function elevation(mesh,b,side) {
  const dx=[0,1,0,-1][side], dz=[1,0,-1,0][side];
  const span=side%2?b.d:b.w, depth=side%2?b.w:b.d;
  const point=(u,y,out)=>[b.x+u*dz+(depth/2+out)*dx,y,b.z-u*dx+(depth/2+out)*dz];
  const panel=(tex,color,l,h,r,t,out)=>mesh.quad(tex,color,
    point(l,h,out),point(r,h,out),point(r,t,out),point(l,t,out));
  function frame(l,h,r,t,border,outer,inner) {
    const l2=l+border,r2=r-border,h2=h+border,t2=t-border;
    for(const [a,ay,c,cy,e,ey,f,fy,tint] of [
      [l,h,r,h,r2,h2,l2,h2,silver], [r,h,r,t,r2,t2,r2,h2,'#9b9b8c'],
      [r,t,l,t,l2,t2,r2,t2,ink], [l,t,l,h,l2,h2,l2,t2,'#acac9d']
    ]) mesh.quad(tile.paint,tint,point(a,ay,outer),point(c,cy,outer),point(e,ey,inner),point(f,fy,inner));
  }
  function inset(tex,tint,l,h,r,t,border=.18) {
    frame(l,h,r,t,border,.28,.047);
    panel(tex,tint,l+border,h+border,r-border,t-border,.047);
  }
  function ledge(l,r,y,drop,out,color) {
    const p=(u,v,z)=>point(u,v,z);
    mesh.quad(tile.zinc,color,p(l,y,out),p(r,y,out),p(r,y,.03),p(l,y,.03));
    panel(tile.paint,color,l,y-drop,r,y,out);
    mesh.quad(tile.paint,ink,p(l,y-drop,.03),p(r,y-drop,.03),p(r,y-drop,out),p(l,y-drop,out));
    for (const [u,dir] of [[l,-1],[r,1]]) {
      const near=dir<0?.03:out,far=dir<0?out:.03;
      mesh.quad(tile.paint,color,p(u,y-drop,near),p(u,y-drop,far),p(u,y,far),p(u,y,near));
    }
  }
  // Tile only the solid wall *around* a recessed panel. No face spans its hole.
  function opening(tex,color,l,h,r,t,ol,oh,or,ot,fill,fillColor) {
    panel(tex,color,l,h,ol,t,.28);
    panel(tex,color,or,h,r,t,.28);
    panel(tex,color,ol,h,or,oh,.28);
    panel(tex,color,ol,ot,or,t,.28);
    inset(fill,fillColor,ol,oh,or,ot);
  }
  return {span,panel,inset,ledge,opening};
}

function warehouse(s,b,side,variant) {
  const half=s.span/2, base=floor+.12, eave=b.top-.21;
  const count=side%2 ? 1 : Math.max(1,Math.floor(s.span/5)), step=s.span/count;
  const lintel=Math.min(eave-.48,base+Math.min(4.15,(eave-base)*.64));
  for (let i=0;i<count;i++) {
    const left=-half+i*step,right=left+step;
    if(side%2) {
      const sill=base+(eave-base)*.48;
      s.opening(tile.siding,b.body,left,base,right,eave,left+.14*step,sill,right-.14*step,
        sill+(eave-base)*.28,(variant+side)%3?tile.glass:tile.lit,glass);
      s.ledge(left+.10*step,right-.10*step,sill,.13,.44,silver);
      s.panel(tile.panels,b.accent,left,base,right,Math.min(sill-.16,base+.84),.30);
    } else {
      const w=step*.66,mid=(left+right)/2;
      s.opening(tile.siding,b.body,left,base,right,eave,mid-w/2,base+.09,mid+w/2,lintel,
        tile.shutter,'#d6d7bd');
      s.ledge(mid-w*.57,mid+w*.57,lintel+.26,.20,.72,b.accent);
      s.panel(tile.stripe,silver,left+.12,base+.11,mid-w/2-.10,base+.73,.30);
      if(eave-lintel>1.65) {
        s.panel(tile.glass,glass,mid-w*.48,lintel+.63,mid+w*.48,eave-.38,.302);
      }
    }
  }
  if (side%2===0 && s.span>=7) {
    s.panel(tile.freight,silver,-half+.15,lintel-.8,-half+1.18,lintel+.23,.305);
  }
  s.ledge(-half-.06,half+.06,eave+.13,.20,.35,silver);
}

// The quay elevator keeps its freight doors at street scale. A stack of
// service galleries breaks the 25 m upper shaft into floor-sized openings.
function quayElevator(s,b,side,variant) {
  const lower=8.25;
  warehouse(s,{...b,top:lower},side,variant);
  const count=Math.ceil((b.top-lower)/4.1),course=(b.top-lower)/count;
  const edge=s.span/2;
  for(let i=0;i<count;i++) {
    const sill=lower+i*course, lintel=sill+course;
    const fill=(i+side)%3===0?tile.louver:tile.glass;
    s.opening(tile.siding,b.body,-edge,sill-.09,edge,lintel,
      -edge+s.span*.15,sill+course*.27,edge-s.span*.15,lintel-.50,fill,glass);
    s.ledge(-edge-.04,edge+.04,lintel-.06,.19,.40,b.accent);
  }
}

function urban(s,b,side,variant) {
  const half=s.span/2, base=floor+.1, eave=b.top-.22;
  const floors=Math.max(1,Math.round((eave-base)/3.4));
  const columns=Math.max(2,Math.round(s.span/3.7)), step=s.span/columns, height=(eave-base)/floors;
  for(let row=0;row<floors;row++) {
    const h=base+row*height,t=h+height;
    for(let col=0;col<columns;col++) {
      const l=-half+col*step,r=l+step;
      const entry=row===0 && col===variant%columns && side%2===0;
      const sill=entry?h+.04:h+height*.24;
      const top=t-height*.14, inset=step*(entry?.21:.12);
      const surface=entry?tile.door:(row*3+col+variant+side)%4===0?tile.lit:tile.glass;
      s.opening(tile.brick,b.body,l,h,r,t,l+inset,sill,r-inset,top,surface,glass);
      if(entry) s.ledge(l+.13,r-.13,top+.18,.19,.66,b.accent);
    }
    s.ledge(-half-.045,half+.045,t,.16,.39,row===floors-1?silver:b.accent);
  }
}

function outpost(s,b,side,variant) {
  const half=s.span/2, eave=b.top-.24;
  const plinth=Math.min(2.35,floor+(eave-floor)*.22), upper=eave-plinth;
  s.panel(tile.concrete,'#aba99b',-half,floor,half,plinth,.26);
  const split=-half+s.span*(variant%2?.39:.60);
  const sections=[[-half,split],[split,half]];
  for(const [i,[l,r]] of sections.entries()) {
    const hasDoor=side%2===0&&i===variant%2, width=r-l;
    const inset=width*.11, low=hasDoor?plinth+.04:plinth+upper*.27;
    const high=hasDoor?Math.min(eave-.29,low+3.05):plinth+upper*.79;
    const type=hasDoor?tile.door:((side+i+variant)%3===0?tile.louver:tile.glass);
    s.opening(tile.panels,b.body,l,plinth,r,eave,l+inset,low,r-inset,high,type,glass);
    if(hasDoor) {
      s.panel(tile.concrete,'#979387',l+inset,floor,r-inset,plinth,.29);
      // Continuous stair from plinth height to ground on higher foundations.
      for(let k=0;k<3;k++) s.ledge(l+inset,r-inset,plinth-k*(plinth-floor)/3,
        (plinth-floor)/3,.31+k*.15,silver);
      s.ledge(l+.12,r-.12,high+.17,.19,.62,b.accent);
    }
  }
  s.panel(tile.paint,b.accent,-half,eave-.45,half,eave-.16,.30);
  s.ledge(-half-.055,half+.055,eave+.15,.19,.38,silver);
}

function roof(mesh,b,family,variant) {
  const {x,z,w,d,top}=b;
  const y=top+.038;
  mesh.top(family==='city'?tile.tar:tile.zinc,'#b9c5bb',x,z,w-.05,d-.05,y);
  const flip=variant%2?1:-1;
  if(family==='warehouse') {
    const count=w>=8 && variant%3!==0?2:1, width=w*(count===1?.60:.33);
    for(let i=0;i<count;i++) {
      const cx=x+(i-(count-1)/2)*w*.41;
      // Asymmetric monitors read in profile. The louver looks over the bays.
      mesh.housing(cx,z,width,d*.71,y,y+.19,y+1.05,b.body,tile.zinc);
    }
    if (w >= 7 && d >= 7) {
      const vent = Math.min(w * .18, d * .20);
      mesh.housing(x + flip * w * .30, z + d * .28, vent, vent, y, y + .38, y + .38, ink, tile.zinc);
      mesh.top(tile.fan, silver, x + flip * w * .30, z + d * .28, vent * .88, vent * .88, y + .39);
    }
  } else if(family==='city') {
    const cx=x+flip*w*.18,cz=z-d*.15;
    if (top >= 11 && w >= 7 && d >= 7) {
      // Architectural stepped crown setback for taller urban blocks
      mesh.housing(x, z, w * .72, d * .72, y, y + 1.35, y + 1.35, b.body, tile.tar);
      mesh.housing(cx * .5 + x * .5, cz * .5 + z * .5, w * .36, d * .38, y + 1.35, y + 2.25, y + 2.25, b.accent, tile.tar);
      mesh.top(tile.hatch, silver, cx * .5 + x * .5, cz * .5 + z * .5, w * .16, d * .20, y + 2.26);
      mesh.top(tile.fan, silver, x - flip * w * .22, z + d * .20, w * .15, w * .15, y + 1.36);
    } else {
      mesh.housing(cx,cz,w*.43,d*.48,y,y+.97,y+.97,b.body,tile.tar);
      mesh.top(tile.hatch,silver,cx,cz,w*.20,d*.26,y+.98);
      mesh.top(tile.fan,silver,x-flip*w*.23,z+d*.18,w*.18,w*.18,y+.01);
    }
  } else {
    mesh.housing(x+flip*w*.15,z,w*.52,d*.79,y,y+.37,y+.94,b.accent,tile.zinc);
    const cx=x-flip*w*.27,cz=z+d*.07,vent=Math.min(w*.23,d*.25);
    mesh.housing(cx,cz,vent,vent,y,y+.42,y+.42,ink,tile.zinc);
    mesh.top(tile.fan,silver,cx,cz,vent*.92,vent*.92,y+.43);
    if (top >= 10 && w >= 6 && d >= 6) {
      mesh.housing(x - flip * w * .22, z - d * .22, vent * .85, vent * .85, y, y + .62, y + .62, b.body, tile.zinc);
    }
  }
}

export function createBuildingFacades(kind, mission) {
  const [family,palette,accent]=finishes[kind]??finishes.harbor;
  const mesh=facadeMesh(kind);
  const draw={warehouse,city:urban,works:outpost}[family];
  return {
    add(x,z,w,d,top,rescue) {
      const site=rescue?mission.sites?.findIndex(s=>s.x===x && s.z===z):-1;
      if(authoredShell(kind,x,z,site)) return 0;
      // A spatial key is independent of building acceptance order and of the
      // map RNG that also places trees, traffic, hazards and distant scenery.
      const variant=(Math.imul(Math.round(x*10),73856093)^
        Math.imul(Math.round(z*10),19349663)^(mission.seed??47))>>>0;
      const b={x,z,w,d,top,body:palette[variant%palette.length],accent};
      const drawWall=family==='warehouse' && top>16?quayElevator:draw;
      let faces=0;
      for(let side=0;side<4;side++) {
        if(authoredFace(kind,side,x,z,rescue))continue;
        drawWall(elevation(mesh,b,side),b,side,variant);
        faces|=1<<side;
      }
      if(!rescue) roof(mesh,b,family,variant);
      return faces;
    },
    attach: mesh.attach
  };
}

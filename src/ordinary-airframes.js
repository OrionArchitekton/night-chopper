import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finishes, setPartFinish, usePartFinish } from './batched-finish.js';

// Keep immutable CPU shapes in the factory. Each flight instance owns its renderer
// registrations, including when the aircraft disappears during context recovery.
const templates = new Map();
const TAU = 2 * Math.PI, HALF = Math.PI / 2;
const colors = { steel: '#b3c2c7', ceramic: '#e0d9c1', vent: '#202c33', seam: '#3d505c',
  scout: '#848c90', rust: '#a04f3e', escort: '#5f8192', ochre: '#bd8650', red: '#b45247' };

function airframeFinish(color) {
  if (color === colors.steel) return finishes.alloy;
  if (color === colors.ceramic) return finishes.ceramic;
  if (color === colors.vent || color === colors.seam) return finishes.graphite;
  return finishes.enamel;
}

function shapeBank() {
  const groups = { hull: [], glass: [], lamps: [], moving: [] };
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3();
  const rotation = new THREE.Quaternion(), euler = new THREE.Euler(), tint = new THREE.Color();
  function part(layer, geom, color, p = [0,0,0], s = [1,1,1], r = [0,0,0]) {
    const g = geom.index ? geom.toNonIndexed() : geom;
    g.deleteAttribute('uv');
    matrix.compose(position.fromArray(p),rotation.setFromEuler(euler.set(...r)),scale.fromArray(s));
    g.applyMatrix4(matrix);
    const count = g.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    tint.set(color);
    if (layer === 'glass') {
      // A laminated canopy has a dark lower skirt and a clear blue upper pane.
      // Baking the tint against the dome normals keeps it stable at chase size.
      const skirt = new THREE.Color('#0d2938'), crown = new THREE.Color('#5391a4');
      const normal = g.attributes.normal;
      for (let i = 0; i < count; i++) {
        const height = THREE.MathUtils.smoothstep(normal.getY(i), -.12, .86);
        tint.lerpColors(skirt, crown, height).toArray(colors, i * 3);
      }
    } else {
      for (let i = 0; i < count; i++) tint.toArray(colors, i * 3);
    }
    if (layer === 'hull' || layer === 'moving') {
      setPartFinish(g, airframeFinish(color));
    }
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    groups[layer].push(g);
  }
  const box = (layer, color, p, s, r) => part(layer,new THREE.BoxGeometry(1,1,1),color,p,s,r);
  const lens = (layer,color,p,s) => part(layer,new THREE.SphereGeometry(1,12,6),color,p,s);
  const tube = (layer,color,p,s,r,n=8) => part(layer,new THREE.CylinderGeometry(1,1,1,n,1),color,p,s,r);
  function turned(layer,color,profile,p,s,segments=20) {
    part(layer,new THREE.LatheGeometry(profile.map(v=>new THREE.Vector2(...v)),segments),color,p,s);
  }
  // Beveled closed planform, with a broad top face and a separate leading-edge facet.
  function panel(color,outline,height,y=0) {
    const shape = new THREE.Shape(outline.map(([x,z])=>new THREE.Vector2(x,-z)));
    const g = new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:true,bevelSize:.048,bevelThickness:.045,bevelSegments:1,curveSegments:1});
    part('hull',g,color,[0,y,0],[1,1,1],[-HALF,0,0]);
  }
  function skin(color,vertices){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));g.computeVertexNormals();
    part('hull',g,color);
  }
  return {box,lens,tube,turned,panel,skin,finish(){
    return Object.fromEntries(Object.entries(groups).filter(([,parts])=>parts.length).map(([key,parts])=>{
      const g=mergeGeometries(parts);g.computeBoundingSphere();return [key,g];
    }));
  }};
}

function buildDuctedRotorcraft(s, escort) {
  const {box,lens,tube,turned,panel}=s;
  const paint=escort?colors.escort:colors.scout;
  const span=escort?2.18:1.68;
  const nose=escort?-2.08:-1.74;
  const tail=escort?2.12:1.78;
  // Faceted gunmetal military-SAR twin-ducted EW rotorcraft / quad-ducted UAV hull (-Z forward).
  panel(colors.seam,[[0,nose],[.66,-.82],[.64,1.18],[.36,tail],[-.36,tail],[-.64,1.18],[-.66,-.82]],.32,-.26);
  panel(paint,[[0,nose-.06],[.74,-.68],[.68,1.05],[.30,tail-.08],[-.30,tail-.08],[-.68,1.05],[-.74,-.68]],.26,.04);
  lens('glass','#536975',[0,.34,nose*.48],[escort?.48:.40,escort?.32:.26,escort?.82:.68]);
  box('hull',colors.steel,[0,.42,.18],[.18,.12,1.55]);
  lens('hull',colors.vent,[0,-.26,nose*.76],[.26,.22,.26]);
  lens('lamps','#ffd6ae',[0,-.28,nose*.86],[.15,.12,.10]);
  for(const side of [-1,1]) {
    const x=side*span;
    box('hull',colors.seam,[side*(span*.56),.08,-.06],[span*1.02,.18,.52],[0,side*-.08,0]);
    panel(paint,[[side*.54,-.48],[side*(span-.24),-.28],[side*(span-.18),.38],[side*.52,.44]],.12,.14);
    turned('hull',paint,[[.52,.18],[.52,-.16],[.64,-.24],[.78,-.12],[.79,.18],[.68,.28],[.54,.28],[.52,.18]],[x,.12,-.04],[1,1,1],12);
    for (const angle of [0,Math.PI/3,2*Math.PI/3]) box('hull',colors.vent,[x,.18,-.04],[1.06,.04,.09],[0,angle,0]);
    tube('hull',colors.steel,[x,.20,-.04],[.14,.20,.14]);
    box('lamps',escort?'#fff2cf':'#ffd8b3',[side*(span+.72),.14,-.04],[.14,.12,.28]);
    box('hull',paint,[side*.56,.58,tail-.36],[.11,escort?.78:.64,.76],[-.24,0,-side*.28]);
    box('hull',colors.ceramic,[side*.62,.22,.64],[.22,.12,.88]);
    if (!escort) {
      const ax=side*1.28;
      turned('hull',colors.seam,[[.30,.12],[.30,-.10],[.42,-.14],[.48,.12],[.36,.18],[.30,.12]],[ax,.18,1.12],[1,1,1],10);
      tube('hull',colors.steel,[ax,.20,1.12],[.09,.14,.09]);
    }
  }
  box('moving',colors.seam,[0,.62,.06],[escort?1.68:1.24,.11,.24]);
  box('moving',colors.steel,[0,.69,.06],[.32,.08,.32]);
}

function buildWinged(s, type) {
  const {box,lens,tube,panel}=s;
  const bomber=type==='bomber',interceptor=type==='interceptor';
  const span=bomber?4.13:interceptor?3.03:2.66;
  const paint=bomber?colors.ochre:interceptor?colors.red:colors.rust;
  const nose=bomber?-2.95:interceptor?-2.87:-2.67,tail=bomber?2.37:1.85;
  // Broad shoulders and armored keel leave the twin exhausts visible from behind.
  panel(colors.seam,[[0,nose],[.69,-.85],[.67,tail],[-.67,tail],[-.69,-.85]],.34,-.30);
  panel(paint,[[0,nose-.04],[.76,-.73],[.69,1.3],[.42,tail],[-.42,tail],[-.69,1.3],[-.76,-.73]],.25,.04);
  lens('glass','#7a969d',[0,.34,bomber?-.82:-.70],[bomber?.60:.45,bomber?.43:.33,bomber?.94:.85]);
  box('hull',colors.steel,[0,.65,-.63],[.075,.075,.90]);
  for(const side of [-1,1]) {
    const p=(x,z)=>[x*side,z];
    const tipZ=bomber?.30:interceptor?1.17:.77;
    panel(paint,[p(.44,-.86),p(span*.64,bomber?-.63:.12),p(span,tipZ),
      p(span*.91,tipZ+.51),p(span*.54,1.12),p(.45,1.56)],bomber?.20:.12,-.025);
    panel(colors.ceramic,[p(span*.66,bomber?-.54:.26),p(span*.96,tipZ+.01),p(span*.90,tipZ+.21),p(span*.67,tipZ*.68+.06)],.04,.16);
    const engineX=side*(bomber?2.12:.90);
    tube('hull',colors.seam,[engineX,.12,.66],[bomber?.43:.34,bomber?2.30:1.66,bomber?.43:.34],[HALF,0,0],10);
    tube('hull',colors.vent,[engineX,.12,bomber?-.50:-.20],[bomber?.32:.25,.065,bomber?.32:.25],[HALF,0,0],10);
    tube('hull',colors.steel,[engineX,.12,bomber?1.79:1.48],[bomber?.43:.33,.16,bomber?.43:.33],[HALF,0,0],10);
    tube('lamps','#ffca99',[engineX,.12,bomber?1.90:1.59],[bomber?.29:.22,.055,bomber?.29:.22],[HALF,0,0],10);
    const finX=bomber?side*2.06:side*.73;
    box('hull',paint,[finX,.61,tail-.32],[.13,bomber?.88:.73,.85],[-.34,0,-side*(interceptor?.44:.24)]);
    box('lamps','#ffd8b3',[side*(span-.21),.13,tipZ+.24],[.30,.14,.17]);
    if(bomber){
      box('hull',colors.vent,[side*.82,-.30,-.35],[.50,.48,1.23]);
      box('moving',colors.ochre,[side*.59,-.53,-.40],[.63,.11,1.45]);
      box('hull',colors.ceramic,[side*1.1,.23,.0],[.14,.09,1.14]);
    }else{
      box('hull',colors.vent,[side*.57,.32,.74],[.25,.12,.70]);
    }
  }
}

const labels={drone:'Autonomous quad-ducted UAV',shield:'Twin-ducted EW escort rotorcraft',chaser:'Pursuit dart',bomber:'Armored release carrier',interceptor:'Fork-tail interceptor'};

export function createOrdinaryAirframe(type, compatibility=false) {
  if(!labels[type]) throw new Error('Unknown ordinary airframe '+type);
  if(!templates.has(type)){
    const bank=shapeBank();
    if(type==='drone'||type==='shield') buildDuctedRotorcraft(bank,type==='shield');
    else buildWinged(bank,type);
    templates.set(type,bank.finish());
  }
  const root=new THREE.Group(), parts={};
  const surface={
    hull:{roughness:.59,metalness:.32},glass:{roughness:.16,metalness:.08},
    moving:{roughness:.66,metalness:.30}
  };
  for(const [name,template] of Object.entries(templates.get(type))){
    const mat=name==='lamps'?new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}):
      new THREE.MeshStandardMaterial({...surface[name],vertexColors:true});
    if (!compatibility && template.hasAttribute('partFinish')) usePartFinish(mat);
    // The Canvas painter has one color per material and ignores vertex colors.
    // Give each material the corresponding broad tone on that renderer.
    if(compatibility&&name!=='lamps'){
      const hullTone={drone:colors.scout,shield:colors.escort,chaser:colors.rust,bomber:colors.ochre,interceptor:colors.red};
      mat.color.set(name==='glass'?'#6f848d':name==='moving'?colors.seam:hullTone[type]);
    }
    const mesh=new THREE.Mesh(template.clone(),mat);
    mesh.name=name;mesh.castShadow=name==='hull';mesh.receiveShadow=name!=='lamps';
    root.add(mesh);parts[name]=mesh;
  }
  const plume = (type==='chaser'||type==='bomber'||type==='interceptor')
    ? new THREE.Mesh(
        new THREE.ConeGeometry(type==='bomber'?.29:.22, type==='bomber'?1.35:1.05, 10, 1, true),
        new THREE.MeshBasicMaterial({color:type==='interceptor'?'#ff8f5c':'#ffbe7a',transparent:true,opacity:.72,blending:compatibility?THREE.NormalBlending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false})
      )
    : null;
  if(plume){
    plume.geometry.rotateX(Math.PI/2);
    plume.name='exhaust-plume';
    plume.position.set(0,.12,type==='bomber'?2.55:2.15);
    root.add(plume);
  }
  const bayBeacon = type==='bomber'
    ? new THREE.Mesh(
        new THREE.SphereGeometry(.24,8,6),
        new THREE.MeshBasicMaterial({color:'#ff6e40',transparent:true,opacity:.2,toneMapped:false})
      )
    : null;
  if(bayBeacon){
    bayBeacon.name='bomb-bay-beacon';
    bayBeacon.position.set(0,-.48,-.4);
    bayBeacon.visible=false;
    root.add(bayBeacon);
  }
  root.name=labels[type];
  root.userData.enemyType=type;
  root.userData.silhouetteClass=(type==='drone'||type==='shield')?'ducted-rotorcraft':'swept-wing-uav';
  root.userData.forward='-Z';
  root.userData.update=(e,time,reduced=false,hazards=[])=>{
    let bright=false;
    if(type==='drone'||type==='shield'){
      parts.moving.rotation.y=reduced?0:time*(type==='shield'?.52:-.8);
      bright=type==='shield'&&e.shieldFlash>0;
    }else if(type==='bomber'){
      const warning=hazards.some(h=>h.kind==='bomb'&&h.sourceId===e.id&&!h.hit&&h.age<h.delay);
      parts.moving.position.y=warning?-.22:0;
      bright=warning;
    }else if(type==='interceptor'){
      bright=e.pass?.phase==='tell'||e.pass?.phase==='commit';
    }
    if(bayBeacon){
      bayBeacon.visible=bright;
      if(bright){
        const blink=reduced?1:.55+.45*Math.sin(time*14+e.id);
        bayBeacon.scale.setScalar(.85+blink*.55);
        bayBeacon.material.opacity=.45+blink*.5;
      }
    }
    if(plume){
      const pulse=reduced?1:.88+.22*Math.sin(time*26+e.id);
      const boostScale=bright?1.55:1.0;
      plume.scale.set(bright?1.2:1,bright?1.2:1,boostScale*pulse);
      plume.material.opacity=bright?.92:.58;
    }
    parts.lamps.material.color.setHex(bright?0xffffff:0xd49a76);
  };
  let disposed=false;
  root.userData.dispose=()=>{
    if(disposed)return;
    disposed=true;
    if(bayBeacon){bayBeacon.geometry.dispose();bayBeacon.material.dispose();}
    if(plume){plume.geometry.dispose();plume.material.dispose();}
    for(const mesh of Object.values(parts)){mesh.geometry.dispose();mesh.material.dispose();}
    root.removeFromParent();
  };
  return root;
}

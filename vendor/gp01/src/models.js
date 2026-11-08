import {transform,multiply,beamTransform,TAU,color} from './math.js';
export const M={paint:{color:'#e3a15e',rough:.35,metal:.45},blue:{color:'#58b9d6',rough:.32,metal:.48},white:{color:'#e6e3cd',rough:.5,metal:.18},dark:{color:'#192a34',rough:.56,metal:.65},glass:{color:'#285669',rough:.09,metal:.82,kind:5},steel:{color:'#8da4ab',rough:.24,metal:.9},rubber:{color:'#162029',rough:.94,metal:0},red:{color:'#ff5c47',rough:.3,emit:2.6},green:{color:'#63f3b5',rough:.3,emit:2.3},warm:{color:'#ffb85f',rough:.4,emit:1.8}};
export function node(name,p=[0,0,0],r=[0,0,0],s=[1,1,1]){return {name,p,r,s,children:[]};}
export function part(parent,g,mat,p=[0,0,0],s=[1,1,1],r=[0,0,0],name=g){const n={name,g,mat,p,s,r,children:[]};parent.children.push(n);return n;}
export function group(parent,name,p=[0,0,0],r=[0,0,0]){const n=node(name,p,r);parent.children.push(n);return n;}
export function beam(parent,a,b,r,mat,name='strut'){const n={name,g:'cylinder',matrix:beamTransform(a,b,r),mat,children:[]};parent.children.push(n);return n;}
export function buildAircraft(craft='helicopter',pilot='Niko'){
 const root=node(craft+'-'+pilot),paint=pilot==='Kyrie'?M.blue:M.paint,accent=M.white;
 if(craft==='helicopter'){
  // Shaped hull and armored lower keel.
  part(root,'sphere',paint,[0,0,0],[1.05,.83,1.78]);part(root,'sphere',M.dark,[0,-.40,.3],[.86,.45,1.38]);
  part(root,'sphere',M.glass,[0,.23,-1.19],[.91,.67,.93]);
  beam(root,[0,.86,-.95],[0,.15,-2.03],.035,accent,'windscreen-spine');
  for(const side of [-1,1]){
   beam(root,[side*.82,.44,-1.54],[side*.93,.15,-.55],.035,accent,'cockpit-frame');
   part(root,'box',M.glass,[side*1.015,.26,-.03],[.05,.52,.78]);
   part(root,'box',M.dark,[side*1.04,-.06,.18],[.045,.035,.25]);
   part(root,'box',accent,[side*1.045,-.20,.18],[.045,.10,1.25]);
   // Skids and diagonal supports.
   beam(root,[side*.75,-.5,-.6],[side*1.32,-1.08,-.4],.055,M.steel);
   beam(root,[side*.75,-.5,1],[side*1.32,-1.08,.92],.055,M.steel);
   beam(root,[side*1.32,-1.08,-1.7],[side*1.32,-1.08,1.45],.07,M.dark,'landing-skid');
   beam(root,[side*1.32,-1.08,-1.7],[side*1.32,-.86,-1.95],.07,M.dark);
   part(root,'sphere',M.dark,[side*.45,.72,.55],[.32,.36,.94]);
   part(root,'cylinder',M.steel,[side*.45,.73,1.25],[.23,.28,.23],[Math.PI/2,0,0],'turbine-exhaust');
   part(root,'cylinder',M.dark,[side*.45,.73,1.41],[.16,.025,.16],[Math.PI/2,0,0]);
   part(root,'sphere',side<0?M.red:M.green,[side*1.16,.1,.48],[.08,.08,.12]);
   part(root,'cylinder',M.dark,[side*.70,-.34,-1.70],[.075,.55,.075],[Math.PI/2,0,0],'cannon');
   for(let k=0;k<5;k++)part(root,'box',M.steel,[side*.85,.48,.38+k*.12],[.09,.035,.05]);
  }
  beam(root,[0,-.02,1.15],[0,.28,4.45],.22,paint,'tail-boom');
  part(root,'wing',paint,[0,.32,3.30],[1.10,.55,.65]);
  part(root,'wing',paint,[0,.94,4.35],[.90,.62,.9],[0,0,Math.PI/2],'tail-fin');
  part(root,'sphere',M.red,[0,1.75,4.35],[.07,.10,.07]);
  part(root,'cylinder',M.steel,[0,1.06,.1],[.13,.65,.13]);
  const hub=group(root,'main-rotor',[0,1.47,.1]);part(hub,'sphere',M.steel,[0,0,0],[.23,.13,.23]);
  for(let i=0;i<4;i++){
   const blade=group(hub,'blade-'+i,[0,0,0],[0,i*TAU/4,0]);
   part(blade,'box',M.dark,[1.75,0,0],[3.18,.045,.22]);part(blade,'box',accent,[3.21,0,0],[.25,.047,.22]);
  }
  const tail=group(root,'tail-rotor',[.29,.50,4.39],[0,0,Math.PI/2]);
  for(let i=0;i<3;i++)part(tail,'box',M.dark,[0,0,0],[1.06,.04,.12],[0,i*TAU/3,0]);
  part(root,'sphere',M.warm,[0,-.55,-1.30],[.15,.13,.16],[0,0,0],'searchlight');
  part(root,'box',M.steel,[1.16,-.28,.6],[.25,.23,.24], [0,0,0],'winch-housing');
 }else{
  part(root,'sphere',paint,[0,0,0],[.66,.59,2.78]);
  part(root,'sphere',M.dark,[0,-.31,.45],[.48,.29,2.0]);
  part(root,'sphere',M.glass,[0,.52,-.48],[.51,.46,1.06]);
  beam(root,[0,.96,-.4],[0,.66,-1.2],.03,accent);
  part(root,'wing',paint,[0,-.09,.15],[3.95,.85,1.60],[0,Math.PI,0],'main-wings');
  for(const side of [-1,1]){
   part(root,'wing',accent,[side*3.28,-.075,.4],[.30,.9,1.05],[0,Math.PI,0],'wing-stripe');
   part(root,'sphere',side<0?M.red:M.green,[side*3.82,-.06,.50],[.075,.065,.12]);
   part(root,'sphere',M.dark,[side*1.8,-.41,.32],[.22,.23,1.03]);
   part(root,'box',accent,[side*.62,-.08,.6],[.04,.08,2.2]);
   part(root,'cylinder',M.dark,[side*.95,-.2,-.58],[.07,.65,.07],[Math.PI/2,0,0],'wing-cannon');
  }
  part(root,'wing',paint,[0,.2,2.08],[1.55,.6,.92]);
  part(root,'wing',paint,[0,.85,2.10],[1.02,.65,.97],[0,0,Math.PI/2],'vertical-tail');
  part(root,'sphere',accent,[0,0,-2.59],[.40,.40,.43]);
  const prop=group(root,'propeller',[0,0,-2.95],[Math.PI/2,0,0]);
  for(let i=0;i<3;i++)part(prop,'box',M.dark,[0,0,0],[2.1,.055,.17],[0,i*TAU/3,0]);
  part(root,'sphere',M.steel,[0,0,-3.02],[.16,.16,.21]);
 }
 return root;
}
export function buildBoss(kind='gunship'){
 const root=node('boss-'+kind),armor={color:kind==='storm'?'#687d9e':kind==='interceptor'?'#8b4255':'#614b42',rough:.42,metal:.62};
 const hot={color:kind==='storm'?'#71daff':'#ff6e36',emit:2.8,rough:.2};
 part(root,'sphere',armor,[0,0,0],[1.35,.72,2.4]);part(root,'sphere',M.glass,[0,.35,-1.35],[.75,.46,.9]);
 const span=kind==='storm'?5.3:kind==='interceptor'?3.1:3.7;
 part(root,'wing',armor,[0,-.05,.25],[span,1.0,kind==='interceptor'?1.1:2.3],[0,Math.PI,0]);
 for(const side of [-1,1]){
  part(root,'box',armor,[side*2.6,.1,.2],[.7,.75,3.1]);
  part(root,'cylinder',M.dark,[side*2.6,.1,1.8],[.31,.28,.31],[Math.PI/2,0,0]);
  part(root,'sphere',hot,[side*2.6,.1,1.98],[.23,.23,.13]);
  for(let i=0;i<3;i++)part(root,'cylinder',M.dark,[side*(1.45+i*.25),-.3,-1],[.075,.9,.075],[Math.PI/2,0,0]);
  part(root,'box',hot,[side*2.95,.50,.20],[.035,.065,1.55]);
  part(root,'wing',armor,[side*.95,.75,1.75],[1.1,.9,1.1],[0,side*.1,side*.22+Math.PI/2]);
 }
 if(kind==='gunship')for(const side of [-1,1]){
  const rotor=group(root,'boss-rotor-'+side,[side*2.6,.72,0]);part(rotor,'cylinder',M.steel,[0,0,0],[.18,.35,.18]);
  for(let k=0;k<3;k++)part(rotor,'box',M.dark,[0,.18,0],[5.2,.055,.19],[0,k*TAU/3,0]);
 }
 if(kind==='storm')part(root,'sphere',hot,[0,.25,-2.40],[.32,.22,.23]);
 if(kind==='interceptor')part(root,'cone',armor,[0,0,-2.8],[.62,2,.62],[-Math.PI/2,0,0]);
 return root;
}
export function flatten(model,base=transform(),time=0,animate=true,out=[]){
 function walk(n,parent){let r=n.r||[0,0,0];if(animate){if(n.name==='main-rotor'||n.name.startsWith('boss-rotor'))r=[r[0],r[1]+time*23,r[2]];if(n.name==='tail-rotor'||n.name==='propeller')r=[r[0],time*35,r[2]];}
 const mat=multiply(parent,n.matrix||transform(n.p,r,n.s));
 if(n.g)out.push({g:n.g,m:mat,c:color(n.mat.color),rough:n.mat.rough??.7,metal:n.mat.metal??0,emit:n.mat.emit??0,kind:n.mat.kind??0,name:n.name});
 for(const c of n.children||[])walk(c,mat);
 }walk(model,base);return out;
}

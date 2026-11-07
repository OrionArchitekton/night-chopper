import {node,part,beam,group,flatten,M} from './models.js';
import {TAU,rng,transform,color} from './math.js';
export const THEMES={
 harbor:{name:'Harbor Lights',label:'01 / COASTAL RESCUE',desc:'Golden dock lights. Salt-blue water. A city built in layers.',sky:[.10,.24,.32],horizon:[.55,.64,.60],sun:[1.5,1.10,.67],skyLight:[.24,.43,.57],fog:[.055,.11,.14],sunDirection:[-.65,1,.35],exposure:.94,weather:'clear'},
 snow:{name:'Frostline',label:'05 / ALPINE RESEARCH',desc:'Wind-shaped snow. Warm research stations. Cold mountain light.',sky:[.20,.34,.49],horizon:[.76,.84,.87],sun:[1.35,1.50,1.75],skyLight:[.48,.63,.88],fog:[.43,.56,.68],sunDirection:[-.8,1,.25],exposure:1.0,weather:'snow'},
 rain:{name:'Neon Crossing',label:'02 / STORM AFTER DARK',desc:'Wet avenues. Reflective glass. Neon through the rainfall.',sky:[.028,.055,.12],horizon:[.12,.21,.29],sun:[.9,1.14,1.65],skyLight:[.26,.4,.7],fog:[.045,.075,.13],sunDirection:[-.5,1,.4],exposure:1.30,weather:'rain',wet:1},
 fire:{name:'Stormbreak Caldera',label:'10 / VOLCANIC FRONTIER',desc:'Basalt ridges. Moving lava crust. Smoke and rising embers.',sky:[.16,.105,.14],horizon:[.58,.29,.18],sun:[1.65,.72,.34],skyLight:[.5,.3,.33],fog:[.24,.12,.105],sunDirection:[-.6,1,.4],exposure:1.15,weather:'fire'}
};
const mat=(c,rough=.7,metal=0,emit=0,kind=0)=>({color:c,rough,metal,emit,kind});
const concrete=mat('#7b898b',.8,0,0,6),stone=mat('#526c72'),road=mat('#34424c',.8,.05,0,1),edge=mat('#b1b7a7'),water=mat('#205c6b',.16,.4,0,2),snow=mat('#d4e8ed',.85,0,0,4),basalt=mat('#39343b',.83);
const windowWarm=mat('#f4b36d',.3,.15,.8),windowCool=mat('#7fd5df',.25,.1,.6);
function block(root,p,s,m,r=[0,0,0],name){return part(root,'box',m,p,s,r,name);}
function building(parent,x,z,w,d,h,{snowy=false,neon=false,seed=0,warehouse=false}={}){
 const root=group(parent,'building-'+seed,[x,0,z]),rnd=rng(seed+391),tone=['#496b79','#687f85','#9a9380','#526b73'][seed%4],body=mat(tone,.75,.1);
 block(root,[0,h/2,0],[w,h,d],body);block(root,[0,.20,0],[w+.8,.4,d+.8],stone);
 if(warehouse){part(root,'roof',snowy?snow:mat('#61818c',.45,.45),[0,h+.65,0],[w+.65,1.7,d+.65]);}
 else{
  block(root,[0,h+.12,0],[w+.32,.26,d+.32],snowy?snow:mat('#758b8c'));
  for(const sx of [-1,1])block(root,[sx*w/2,h+.5,0],[.2,.65,d],snowy?snow:edge);
  for(const sz of [-1,1])block(root,[0,h+.5,sz*d/2],[w,.65,.2],snowy?snow:edge);
  block(root,[-w*.2,h+.65,0],[w*.27,1,d*.3],mat('#3c555f',.4,.6));
  for(let i=0;i<3;i++)part(root,'cylinder',M.steel,[w*.23,h+.4,-d*.18+i*d*.18],[.35,.45,.35]);
 }
 // Recessed facade grids, mullions and intermittent lit rooms.
 for(let yy=1.5;yy<h-.7;yy+=1.6){
  for(let xx=-w/2+.8;xx<w/2-.35;xx+=1.25){
   const lit=rnd()>.3,wm=lit?(neon&&rnd()>.5?windowCool:windowWarm):mat('#193846',.12,.55);
   for(const sz of [-1,1])block(root,[xx,yy,sz*(d/2+.025)],[.72,.70,.04],wm);
  }
  for(let zz=-d/2+.8;zz<d/2-.4;zz+=1.35)for(const sx of [-1,1])block(root,[sx*(w/2+.025),yy,zz],[.04,.7,.74],rnd()>.45?windowWarm:mat('#203e4c',.1,.7));
 }
 for(const sx of [-1,1])block(root,[sx*(w/2-.18),h/2,d/2+.07],[.18,h,.12],M.steel);
 block(root,[0,1,d/2+.12],[1.4,2,.22],M.dark);block(root,[0,1.72,d/2+.26],[1.1,.35,.06],windowWarm);
 if(neon){const neonMat=mat(seed%2?'#f079c3':'#4bd5dd',.3,.1,2.0);for(const sx of [-1,1])block(root,[sx*(w/2+.12),h*.7,d/2+.15],[.12,h*.5,.13],neonMat);block(root,[0,h+.65,0],[w+.4,.12,d+.4],neonMat);}
 if(seed%3===0){beam(root,[w*.3,h,.2],[w*.3,h+3.5,.2],.055,M.steel);part(root,'sphere',M.red,[w*.3,h+3.5,.2],[.10,.10,.10]);}
 return root;
}
function pine(root,x,z,h,snowy=false,burnt=false){const trunk=mat(burnt?'#291f22':'#60594b');part(root,'cylinder',trunk,[x,h*.22,z],[.17,h*.44,.17]);for(let k=0;k<3;k++){const size=(1-k*.23)*h*.29;part(root,'cone',burnt?mat('#302b30'):mat(k%2?'#3e645c':'#34534f'),[x,h*.45+k*h*.20,z],[size,h*.53,size]);if(snowy)part(root,'cone',snow,[x,h*.53+k*h*.20,z],[size*.85,h*.38,size*.85]);}}
function palm(root,x,z,h=5){beam(root,[x,0,z],[x+.5,h,z-.4],.16,mat('#9a8c6b'));for(let j=0;j<6;j++){const a=j/6*TAU;const leaf=part(root,'wing',mat('#477d65'),[x+.5+Math.cos(a)*1.1,h-.08,z-.4+Math.sin(a)*1.1],[1.8,.32,.55],[0,-a,.12]);}}
function container(root,x,z,c,level=0){const y=.9+level*1.9,m=mat(c,.58,.42);block(root,[x,y,z],[2.8,1.8,6.1],m);for(let i=0;i<13;i++){block(root,[x-1.42,y,z-2.8+i*.45],[.045,1.65,.055],mat(c,.48,.6));block(root,[x+1.42,y,z-2.8+i*.45],[.045,1.65,.055],mat(c,.48,.6));}for(const dx of [-.55,.55])block(root,[x+dx,y,z+3.08],[.055,1.65,.055],M.steel);}
function crane(root,x,z,angle=0){const g=group(root,'dock-crane',[x,0,z],[0,angle,0]);const ochre=mat('#b88b4c',.55,.5);for(const s of [-1,1]){beam(g,[s*2,0,0],[s*1.1,13,0],.2,ochre);for(let y=0;y<12;y+=2){beam(g,[-1.8+y*.05,y,0],[1.8-(y+2)*.05,y+2,0],.06,M.dark);beam(g,[1.8-y*.05,y,0],[-1.8+(y+2)*.05,y+2,0],.06,M.dark);}}
 beam(g,[-11,13,0],[4,13,0],.25,ochre);beam(g,[-11,14.2,0],[4,14.2,0],.12,ochre);for(let i=-11;i<4;i+=1.5)beam(g,[i,13,0],[i+1.5,14.2,0],.045,ochre);beam(g,[-1,18,0],[-9,14.2,0],.04,M.steel);beam(g,[-1,18,0],[4,14.2,0],.04,M.steel);beam(g,[-1,13,0],[-1,18,0],.12,ochre);
 block(g,[.1,12,0],[2.0,1.65,1.9],ochre);block(g,[-.85,12.2,.97],[.06,.7,1.1],M.glass);beam(g,[-8,13,0],[-8,4,0],.025,M.steel);container(g,-8,0,'#547d89',1.25);
}
function boat(root,x,z,yaw=0){const b=group(root,'rescue-boat',[x,-.1,z],[0,yaw,0]);part(b,'sphere',mat('#284759',.37,.4),[0,.18,0],[2.5,.65,6]);block(b,[0,.55,.1],[4.2,.4,9.2],M.white);block(b,[0,1.45,1.2],[2.6,1.8,3.1],mat('#e1cbb0'));for(const sx of [-1,1])block(b,[sx*1.32,1.65,1.2],[.05,.7,2.4],M.glass);block(b,[0,1.65,-.37],[2.4,.7,.06],M.glass);block(b,[0,2.4,1.2],[3.0,.2,3.5],M.white);beam(b,[0,2.4,1.3],[0,4.3,1.3],.04,M.steel);part(b,'sphere',M.warm,[0,4.3,1.3],[.12,.12,.12]);for(let zz=-3.8;zz<4;zz+=1.3)for(const sx of [-1,1])beam(b,[sx*1.96,.7,zz],[sx*1.96,1.25,zz],.025,M.steel);return b;}
function helipad(root,x,z,snowy=false){block(root,[x,.15,z],[12,.3,12],mat('#394f57',.73,.08,0,1));block(root,[x,.35,z],[10.5,.12,10.5],mat('#29494c',.8));part(root,'ring',M.white,[x,.44,z],[4.4,.08,4.4]);for(const sx of [-1,1])block(root,[x+sx*.9,.45,z],[.4,.04,3.1],M.white);block(root,[x,.45,z],[2,.04,.42],M.white);for(const xx of [-5,5])for(const zz of [-5,5])part(root,'sphere',windowCool,[x+xx,.5,z+zz],[.15,.08,.15]);}
function street(root,x,z,len,alongX=false,snowy=false){block(root,[x,.04,z],alongX?[len,.08,4.5]:[4.5,.08,len],snowy?mat('#7f949e',.85):road);for(let t=-len/2+1;t<len/2;t+=3){block(root,alongX?[x+t,.095,z]:[x,.095,z+t],alongX?[1.4,.015,.065]:[.065,.015,1.4],mat('#c2ba8b'));}}
function lamp(root,x,z){beam(root,[x,0,z],[x,4,z],.065,M.dark);beam(root,[x,4,z],[x+.7,4,z],.06,M.dark);block(root,[x+.7,3.93,z],[.6,.09,.36],M.warm);}
export function buildWorld(themeKey='harbor'){
 const theme=THEMES[themeKey]||THEMES.harbor,root=node('world-'+themeKey),rnd=rng(1009),fires=[],waterAreas=[],beacons=[];
 if(themeKey==='harbor'||themeKey==='rain'){
  block(root,[0,-1.2,0],[600,1,600],water);waterAreas.push([-22,0,-16]);
  block(root,[35,-.6,0],[85,1.2,145],mat('#50666b',.87,0,0,6));block(root,[-7.3,-.3,0],[1.2,2.3,145],stone);for(let z=-65;z<65;z+=6)block(root,[-8.05,-.2,z],[.25,.65,1.0],M.dark);
  for(const z of [-42,-12,35]){block(root,[-20,-.2,z],[26,1.0,7.5],concrete);for(let x=-31;x<-8;x+=4)part(root,'cylinder',M.dark,[x,-1,z+3],[.3,4,.3]);}
  street(root,13,0,142,false);street(root,37,15,70,true);street(root,37,-30,70,true);
  const neon=themeKey==='rain';
  for(let row=0;row<3;row++)for(let col=0;col<3;col++)building(root,26+col*16,-51+row*24,8+col*2,10,neon?12+rnd()*15:6+rnd()*9,{neon,seed:row*11+col+4,warehouse:!neon&&row===1});
  for(let i=0;i<9;i++)container(root,-1+(i%3)*3.4,-46+Math.floor(i/3)*7.0,['#b98559','#417783','#80978b'][i%3],i%4===0?1:0);
  crane(root,-8,-25,0);crane(root,-8,35,.10);
  boat(root,-26,-15,.18);boat(root,-39,32,Math.PI);
  for(let i=0;i<8;i++){lamp(root,10,-60+i*15);palm(root,18,-55+i*16,4+rnd());}
  for(let i=0;i<6;i++){const x=5+rnd()*54,z=35+rnd()*26;container(root,x,z,['#4e828a','#c4a26d','#718b84'][i%3]);}
  block(root,[35,-.6,-88],[145,1.2,30],mat('#49616a',.9));
  // A distant skyline frames the flight area without adding collision clutter.
  for(let i=0;i<12;i++){const x=-5+i*9;block(root,[x,5+rnd()*5,-88],[5,10+rnd()*15,7],mat('#547480',.7,.1));}
  beacons.push([19,0,-17],[-24,0,34],[45,0,-29]);
 }else if(themeKey==='snow'){
  block(root,[0,-1,0],[600,2,600],snow);
  block(root,[-37,-.18,0],[30,.15,155],mat('#729bab',.14,.45,0,2));
  street(root,13,0,150,false,true);street(root,10,-24,110,true,true);
  for(let i=0;i<10;i++){
   const x=32+(i%3)*21,z=-49+Math.floor(i/3)*24;building(root,x,z,8,11,5+rnd()*4,{snowy:true,seed:i,warehouse:i%2===0});
  }
  for(let i=0;i<62;i++){const x=(rnd()-.5)*180,z=(rnd()-.5)*170;if(Math.hypot(x,z-10)<13||Math.abs(x-13)<4||Math.abs(z+24)<4)continue;pine(root,x,z,3+rnd()*5,true);}
  for(let i=0;i<18;i++){const a=i/18*TAU,r=72+rnd()*25;part(root,'rock',mat(i%2?'#8ca7ba':'#c1d4df'),[Math.cos(a)*r,6,Math.sin(a)*r],[9+rnd()*9,10+rnd()*17,9+rnd()*8],[0,rnd()*TAU,0]);part(root,'rock',snow,[Math.cos(a)*r,13,Math.sin(a)*r],[6,7,6],[0,rnd()*TAU,0]);}
  // Observatory and research antenna.
  part(root,'cylinder',mat('#607d90',.55,.45),[-16,2.5,-38],[5,5,5]);part(root,'sphere',snow,[-16,5,-38],[5.1,3.9,5.1]);
  beam(root,[-16,5,-38],[-16,12,-38],.10,M.steel);part(root,'ring',M.steel,[-16,11,-38],[2,.15,2],[.7,0,.3]);
  for(let i=0;i<8;i++)lamp(root,10,-55+i*15);
  beacons.push([20,0,-16],[-17,0,-30],[41,0,25]);
 }else{
  block(root,[0,-1,0],[600,2,600],basalt);
  // Connected lava channel: shader-driven crust and moving emissive cracks.
  const lava=mat('#f77f31',.4,0,1.0,3);
  for(let i=0;i<24;i++){const z=-105+i*9,x=-28+Math.sin(i*.38)*13;part(root,'cylinder',lava,[x,-.1,z],[9,.25,7]);for(const side of [-1,1])part(root,'rock',basalt,[x+side*10,.5,z],[4,2.5,5],[0,rnd()*TAU,0]);}
  part(root,'cylinder',lava,[-36,-.05,-43],[23,.3,23]);
  for(let i=0;i<20;i++){const a=i/20*TAU;part(root,'rock',mat('#514049'),[-36+Math.cos(a)*25,3+rnd()*3,-43+Math.sin(a)*25],[6,6+rnd()*4,6],[0,a,0]);}
  street(root,13,0,150);street(root,24,-20,90,true);
  for(let i=0;i<8;i++)building(root,27+i%3*17,-45+Math.floor(i/3)*24,8,10,5+rnd()*4,{seed:i,warehouse:true});
  for(let i=0;i<45;i++){const x=(rnd()-.5)*170,z=(rnd()-.5)*170;if(Math.hypot(x,z-10)<14||Math.abs(x-13)<5||x<-15&&x>-49)continue;if(i%3===0){pine(root,x,z,3+rnd()*4,false,true);fires.push([x,0,z]);}else part(root,'rock',basalt,[x,1.2,z],[2+rnd()*3,2+rnd()*4,2+rnd()*3],[0,rnd()*TAU,0]);}
  for(let i=0;i<12;i++){const x=-60+i*12,z=-85;part(root,'rock',basalt,[x,6,z],[12,11+rnd()*10,13],[0,rnd(),0]);}
  fires.push([-31,0,-26],[-17,0,27],[-39,0,5]);beacons.push([20,0,-15],[42,0,-27],[19,0,43]);
 }
 helipad(root,4,12,themeKey==='snow');
 // Add rails, repair station and cargo near the home pad.
 block(root,[4,.2,23],[15,.4,2.5],stone);block(root,[-3,1,22],[2.2,1.6,1.3],mat('#a77e53'));for(let i=0;i<3;i++)part(root,'cylinder',mat('#6a8e97',.35,.6),[10+i,1,22],[.36,1.5,.36]);
 return {theme,key:themeKey,root,objects:flatten(root),fires,waterAreas,beacons,base:[4,0,12]};
}
export function rescueMarker(x,z,time=0,progress=0){const root=node('rescue-marker',[x,0,z]),mint={color:'#65f6bc',emit:1.35,rough:.5};part(root,'ring',mint,[0,.15,0],[2.15,.2,2.15]);part(root,'ring',mint,[0,.15,0],[2.45,.08,2.45]);part(root,'sphere',M.white,[0,1.25,0],[.20,.20,.20]);block(root,[0,.75,0],[.38,.65,.25],mat('#ee9f55'));for(const sx of [-1,1])beam(root,[sx*.15,.6,0],[sx*.18,.1,0],.075,M.dark);beam(root,[-.2,.9,0],[-.6,1.2+Math.sin(time*4)*.1,0],.065,mat('#d7a27e'));beam(root,[.2,.9,0],[.65,1.18,0],.065,mat('#d7a27e'));return flatten(root);}

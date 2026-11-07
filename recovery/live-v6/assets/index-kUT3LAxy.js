(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const s of document.querySelectorAll('link[rel="modulepreload"]'))n(s);new MutationObserver(s=>{for(const r of s)if(r.type==="childList")for(const a of r.addedNodes)a.tagName==="LINK"&&a.rel==="modulepreload"&&n(a)}).observe(document,{childList:!0,subtree:!0});function t(s){const r={};return s.integrity&&(r.integrity=s.integrity),s.referrerPolicy&&(r.referrerPolicy=s.referrerPolicy),s.crossOrigin==="use-credentials"?r.credentials="include":s.crossOrigin==="anonymous"?r.credentials="omit":r.credentials="same-origin",r}function n(s){if(s.ep)return;s.ep=!0;const r=t(s);fetch(s.href,r)}})();const id="6.0.0",Be={minX:-107,maxX:107,minZ:-91,maxZ:83},sd={x:-68,z:52,y:1.5},un={niko:{name:"Niko",callsign:"SUNBIRD",color:"#ff8856",number:"01"},kyrie:{name:"Kyrie",callsign:"BLUEJAY",color:"#7cd9e9",number:"02"}},fn={helicopter:{name:"Helicopter",model:"NC–07",tag:"HOVER + WINCH",description:"Fly in any direction. Hold steady over a beacon to rescue."},airplane:{name:"Airplane",model:"SF–12",tag:"BANK + SKYHOOK",description:"Keep flying. Bank into a green skyhook ring to rescue."}},nt=[{index:0,name:"Harbor Lights",mapKind:"harbor",tag:"THE FIRST RESPONSE",location:"SOUTH QUAY / 22:14",accent:"#ffad78",seed:47,base:sd,sites:[{x:-44,z:8,y:7},{x:36,z:-28,y:10},{x:67,z:26,y:2.3,platform:{type:"boat",speed:4.6,loop:!0,path:[{x:67,z:26},{x:84,z:38},{x:72,z:61},{x:57,z:48}]}}],mapHazards:[{id:"cargo-0",kind:"cargo",label:"SWINGING CARGO",anchor:{x:76,z:-4},arm:16,fromAngle:-.9,toAngle:1.05,r:4.4,delay:4,warning:3,active:5.6,rest:7.5,damage:22}],description:"Rescue two rooftop survivors and a passenger on a moving boat. Watch for swinging cargo above the docks.",terrain:"DOCKS + RESCUE BOAT",threat:"LIGHT",enemies:4,boss:!0,bossName:"Harbor Warden",bossHealth:320},{index:1,name:"Neon Crossing",mapKind:"canal",tag:"ACROSS THE WATER",location:"CANAL DISTRICT / 23:06",accent:"#86dcf3",seed:73,base:{x:-72,z:56,y:1.5},sites:[{x:-58,z:-47,y:10},{x:-76,z:-21,y:11.2,platform:{type:"train",speed:6,loop:!1,path:[{x:-76,z:-21},{x:76,z:-21}]}},{x:39,z:-48,y:11},{x:69,z:28,y:9}],mapHazards:[{id:"traffic-0",kind:"traffic",label:"AIR TRAFFIC",path:[{x:-98,z:-34},{x:98,z:-34}],r:4.3,delay:5,warning:2.8,active:7.6,rest:12,damage:24},{id:"traffic-1",kind:"traffic",label:"AIR TRAFFIC",path:[{x:98,z:4},{x:-98,z:4}],r:4.3,delay:12,warning:2.8,active:7.6,rest:12,damage:24}],description:"Reach three rooftop survivors and a passenger on the elevated train. Crossing air traffic and bomber patrols keep you moving.",terrain:"CANALS + RESCUE TRAIN",threat:"ELEVATED",enemies:5,boss:!0,bossName:"Crosswind",bossHealth:400},{index:2,name:"Afterlight",mapKind:"islands",tag:"BEYOND THE COAST",location:"OFFSHORE ISLANDS / 00:42",accent:"#c9adff",seed:92,base:{x:-76,z:56,y:1.5},sites:[{x:-76,z:-54,y:3.3,platform:{type:"convoy",speed:3.6,loop:!1,path:[{x:-76,z:-54},{x:-58,z:-54}]}},{x:-15,z:-52,y:10},{x:49,z:-48,y:9},{x:66,z:12,y:11},{x:13,z:44,y:8}],mapHazards:[{id:"storm-0",kind:"storm",label:"STORM CELL",center:{x:-30,z:8},drift:{x:10,z:6},driftRate:.08,r:14,delay:5,warning:2.8,active:2.2,rest:9,damage:24,wind:3.5},{id:"storm-1",kind:"storm",label:"STORM CELL",center:{x:55,z:34},drift:{x:8,z:6},driftRate:.065,r:13,delay:9,warning:2.8,active:2.2,rest:9,damage:24,wind:3.5}],description:"Find four island survivors and intercept a truck convoy. Moving storms, lightning, and enemy squadrons test your flying.",terrain:"STORMS + RESCUE CONVOY",threat:"HIGH",enemies:6,boss:!0,bossName:"Blackout",bossHealth:480},{index:3,name:"Ember Ridge",mapKind:"canyon",tag:"THROUGH THE RAVINE",location:"COPPER BASIN / 03:18",accent:"#f1ad77",seed:137,base:{x:-75,z:59,y:1.5},sites:[{x:-78,z:-33,y:3.3,platform:{type:"convoy",speed:4.2,loop:!1,path:[{x:-78,z:-33},{x:-51,z:-33}]}},{x:-66,z:-66,y:8.5},{x:0,z:-61,y:10},{x:64,z:-56,y:11.5},{x:75,z:12,y:9},{x:12,z:54,y:8}],mapHazards:[{id:"ridge-cargo",kind:"cargo",label:"QUARRY CARGO",anchor:{x:46,z:-24},arm:14,fromAngle:-.55,toAngle:1.25,r:4.5,delay:6,warning:3.2,active:5.8,rest:10,damage:24},{id:"ridge-traffic",kind:"traffic",label:"RAVINE AIR TRAFFIC",path:[{x:-94,z:26},{x:94,z:26}],r:4.4,delay:13,warning:3.2,active:7.8,rest:11,damage:24}],description:"Cross copper terraces and dry ravines to reach five outposts and a moving convoy. Clear the quarry sweep, then defeat Ridgekeeper to complete the rescue.",terrain:"CANYON + INDUSTRIAL CONVOY",threat:"HEAVY",enemies:7,boss:!0,bossName:"Ridgekeeper",bossHealth:560},{index:4,name:"Frostline",mapKind:"snow",weather:{kind:"snow",intensity:.45},tag:"OVER THE ICE",location:"GLACIER RESEARCH LINE / 04:27",accent:"#b5e6f2",seed:181,base:{x:-75,z:59,y:1.5},sites:[{x:-69,z:-49,y:9},{x:6,z:58,y:11.2,platform:{type:"train",speed:6.2,loop:!1,path:[{x:6,z:58},{x:6,z:-58}]}},{x:-54,z:8,y:8},{x:48,z:-62,y:11},{x:85,z:-15,y:9},{x:72,z:42,y:10},{x:38,z:62,y:8}],mapHazards:[{id:"frost-storm",kind:"storm",effect:"snow",label:"WHITEOUT CELL",activeLabel:"BLIZZARD GUST",center:{x:-7,z:10},drift:{x:7,z:5},driftRate:.06,r:12.5,delay:5,warning:3.4,active:2.2,rest:10,damage:24,wind:3.5},{id:"frost-traffic",kind:"traffic",label:"RESEARCH AIR TRAFFIC",path:[{x:-19,z:-78},{x:-19,z:70}],r:4.5,delay:14,warning:3.2,active:8,rest:11,damage:24}],description:"Follow the north-south research railway across an ice fjord. Recover its passenger and six station survivors, then bring down Whiteout.",terrain:"ICE FJORD + RESEARCH TRAIN",threat:"INTENSE",enemies:8,boss:!0,bossName:"Whiteout",bossHealth:640},{index:5,name:"Dawn Citadel",mapKind:"citadel",tag:"THE CROWN PASSAGE",location:"CROWN ISLAND / 05:46",accent:"#f4d69c",seed:227,base:{x:-74,z:58,y:1.5},sites:[{x:-56,z:17,y:9},{x:-48,z:-49,y:10.5},{x:0,z:-67,y:12},{x:52,z:-46,y:11},{x:72,z:0,y:10},{x:47,z:45,y:10},{x:-45,z:0,y:3.3,platform:{type:"convoy",speed:4.4,loop:!1,path:[{x:-45,z:0},{x:43,z:0}]}},{x:5,z:31,y:12}],mapHazards:[{id:"citadel-cargo",kind:"cargo",label:"GATE CARGO",anchor:{x:33,z:22},arm:14,fromAngle:-.45,toAngle:1.15,r:4.5,delay:8,warning:3.2,active:5.8,rest:11,damage:24},{id:"citadel-traffic",kind:"traffic",label:"CITADEL AIR TRAFFIC",path:[{x:-24,z:-79},{x:-24,z:72}],r:4.6,delay:14,warning:3.2,active:8,rest:12,damage:24},{id:"citadel-storm",kind:"storm",label:"DAWN STORM CELL",center:{x:-24,z:34},drift:{x:6,z:4},driftRate:.06,r:11.5,delay:6,warning:3.2,active:2.4,rest:11,damage:24,wind:3.5}],description:"Navigate radial avenues, fortress walls, and stepped rooftops as dawn breaks. Seven rooftop teams and a convoy need rescue. Defeat Daybreak to secure the citadel extraction.",terrain:"FORTIFIED ISLAND + CONVOY",threat:"ELITE",enemies:9,boss:!0,bossName:"Daybreak",bossHealth:720},{index:6,name:"Rainfall Basin",mapKind:"rain",tag:"INTO THE DOWNPOUR",location:"DELTA WORKS / 07:12",accent:"#86d9d5",seed:271,base:{x:-75,z:59,y:1.5},weather:{kind:"rain",intensity:.65},sites:[{x:-72,z:-61,y:9},{x:-67,z:-11,y:10},{x:3,z:-64,y:11},{x:73,z:-65,y:9},{x:73,z:-19,y:12},{x:5,z:-4,y:8},{x:4,z:56,y:9},{x:76,z:55,y:10},{x:-31,z:25,y:2.3,platform:{type:"boat",speed:4.8,loop:!0,path:[{x:-31,z:25},{x:-31,z:-31},{x:39,z:-31},{x:39,z:25}]}}],mapHazards:[{id:"rain-storm",kind:"storm",label:"DELTA STORM CELL",center:{x:5,z:24},drift:{x:4,z:3},driftRate:.055,r:11,delay:6,warning:3.4,active:2.4,rest:10.5,damage:24,wind:3.5},{id:"rain-traffic",kind:"traffic",label:"BASIN AIR TRAFFIC",path:[{x:-96,z:-40},{x:96,z:-40}],r:4.5,delay:15,warning:3.2,active:8,rest:13,damage:24}],description:"Follow flood channels between rain-soaked factories. Eight rooftop teams and a rescue boat need help. Time the storm warnings and bring down Downpour.",terrain:"FLOODED DELTA + RESCUE BOAT",threat:"SEVERE",enemies:10,boss:!0,bossName:"Downpour",bossHealth:800},{index:7,name:"Wildfire Reach",mapKind:"wildfire",tag:"THROUGH THE EMBERS",location:"CINDER FOREST / 09:08",accent:"#ffc285",seed:313,base:{x:-75,z:59,y:1.5},weather:{kind:"embers",intensity:.55},sites:[{x:-78,z:-64,y:8.5},{x:-28,z:-64,y:9},{x:22,z:-65,y:10},{x:83,z:-66,y:8.5},{x:-70,z:-14,y:10},{x:-70,z:27,y:9},{x:-25,z:58,y:8},{x:27,z:-8,y:11},{x:31,z:49,y:10},{x:67,z:52,y:3.3,platform:{type:"convoy",speed:4.6,loop:!1,path:[{x:67,z:52},{x:67,z:-52}]}}],mapHazards:[{id:"forest-fire-west",kind:"fire",label:"FOREST HEAT BUILDUP",activeLabel:"THERMAL BURST",center:{x:-50,z:-40},drift:{x:2,z:2},driftRate:.045,r:11,delay:6,warning:3.6,active:3,rest:11,damage:24,wind:3.2},{id:"forest-fire-east",kind:"fire",label:"FOREST HEAT BUILDUP",activeLabel:"THERMAL BURST",center:{x:40,z:23},drift:{x:3,z:3},driftRate:.05,r:10.5,delay:15,warning:3.6,active:3,rest:11,damage:24,wind:3.2}],description:"Track a supply convoy through charred forest and cinder terraces. Rescue nine lookout teams, avoid the warned thermal bursts, and defeat Firebrand.",terrain:"BURNED FOREST + CONVOY",threat:"CRITICAL",enemies:11,boss:!0,bossName:"Firebrand",bossHealth:880},{index:8,name:"Polar Crown",mapKind:"glacier",tag:"ABOVE THE WHITEOUT",location:"ARCTIC RING / 12:36",accent:"#d2f1fb",seed:359,base:{x:-75,z:59,y:1.5},weather:{kind:"snow",intensity:.75},sites:[{x:-72,z:-66,y:10},{x:-69,z:-4,y:9},{x:-23,z:-66,y:10},{x:22,z:-65,y:12},{x:72,z:-65,y:9},{x:73,z:-3,y:10},{x:72,z:48,y:11},{x:23,z:56,y:10},{x:-21,z:56,y:9},{x:0,z:1,y:12},{x:-74,z:-30,y:11.2,platform:{type:"train",speed:6.4,loop:!1,path:[{x:-74,z:-30},{x:74,z:-30}]}}],mapHazards:[{id:"polar-gust-west",kind:"storm",effect:"snow",label:"BLIZZARD BUILDUP",activeLabel:"BLIZZARD GUST",center:{x:-22,z:-27},drift:{x:5,z:3},driftRate:.055,r:11,delay:6,warning:3.6,active:2.6,rest:10.5,damage:24,wind:3.5},{id:"polar-gust-east",kind:"storm",effect:"snow",label:"BLIZZARD BUILDUP",activeLabel:"BLIZZARD GUST",center:{x:31,z:24},drift:{x:4,z:3},driftRate:.05,r:12,delay:15,warning:3.6,active:2.6,rest:11,damage:24,wind:3.5}],description:"Cross deep ice shelves and a frozen lagoon in heavy snowfall. Save ten research teams and a passenger on the arctic train, then defeat Borealis.",terrain:"ICE SHELVES + RESCUE TRAIN",threat:"EXTREME",enemies:12,boss:!0,bossName:"Borealis",bossHealth:960},{index:9,name:"Stormbreak Caldera",mapKind:"volcano",tag:"THE FINAL RESPONSE",location:"BASALT CALDERA / 17:58",accent:"#ffb47f",seed:401,base:{x:-75,z:59,y:1.5},weather:{kind:"ash",intensity:.65},sites:[{x:-72,z:-74,y:9},{x:-73,z:-26,y:10},{x:-72,z:14,y:11},{x:-22,z:-74,y:10},{x:21,z:-74,y:11},{x:72,z:-74,y:9},{x:75,z:-25,y:12},{x:76,z:14,y:10},{x:74,z:55,y:11},{x:23,z:55,y:9},{x:-24,z:55,y:10},{x:-71,z:-56,y:3.3,platform:{type:"convoy",speed:4.8,loop:!1,path:[{x:-71,z:-56},{x:75,z:-56}]}}],mapHazards:[{id:"caldera-fire",kind:"fire",label:"CALDERA HEAT BUILDUP",activeLabel:"VOLCANIC THERMAL",center:{x:0,z:-8},drift:{x:2,z:2},driftRate:.045,r:13,delay:6,warning:3.8,active:3.2,rest:10.5,damage:24,wind:3.5},{id:"caldera-vent",kind:"fire",label:"LAVA VENT BUILDUP",activeLabel:"VOLCANIC THERMAL",center:{x:56,z:39},drift:{x:2,z:3},driftRate:.05,r:10,delay:15,warning:3.8,active:3,rest:11,damage:24,wind:3.5},{id:"caldera-storm",kind:"storm",label:"ASH STORM CELL",center:{x:-31,z:-19},drift:{x:3,z:4},driftRate:.045,r:11,delay:21,warning:3.6,active:2.4,rest:13,damage:24,wind:3.5}],description:"The final mission crosses black basalt, glowing lava channels, and a volcanic crater. Recover eleven station teams and a convoy, then defeat Tempest to finish the ten-level campaign.",terrain:"LAVA CALDERA + CONVOY",threat:"FINAL",enemies:13,boss:!0,bossName:"Tempest",bossHealth:1040}],Sn={rookie:{name:"Rookie",damage:.58,enemyHealth:.8,enemyFire:1.4,lives:3,aimAssist:.24},pilot:{name:"Pilot",damage:1,enemyHealth:1,enemyFire:1,lives:2,aimAssist:.14},ace:{name:"Ace",damage:1.35,enemyHealth:1.3,enemyFire:.8,lives:2,aimAssist:.07}},Yc=[{id:"armor",name:"Guardian armor",icon:"shield",tag:"STAY IN THE FIGHT",description:"+40 maximum hull. A full repair at every extraction.",max:2},{id:"guns",name:"Twin pulse cannons",icon:"crosshair",tag:"MAKE EVERY SHOT COUNT",description:"Two-barrel fire. 35% more damage with every hit.",max:2},{id:"rotor",name:"Afterburn engine",icon:"bolt",tag:"OWN THE SKY",description:"+20% flight speed. Faster boost recharge.",max:2},{id:"rockets",name:"Rocket rack",icon:"rocket",tag:"A LITTLE EXTRA FIREPOWER",description:"Carry 4 more guided rockets. Faster reloads.",max:2}],qe=(i,e,t)=>Math.max(e,Math.min(t,i)),je=(i,e)=>Math.hypot(i.x-e.x,i.z-e.z),Is=(i,e,t)=>i+(e-i)*t;function Kc(i){return()=>{i|=0,i=i+1831565813|0;let e=Math.imul(i^i>>>15,1|i);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}const Ml=Math.PI*2,St=(i,e=0)=>Number.isFinite(i)?i:e,jc=(i,e)=>Math.atan2(i,-e),bl=(i,e)=>(i%e+e)%e;function Xo(i,e=!1){const t=(i||[]).filter(a=>Number.isFinite(a?.x)&&Number.isFinite(a?.z)),n=[];let s=0;const r=e&&t.length>1?t.length:t.length-1;for(let a=0;a<r;a++){const o=t[a],c=t[(a+1)%t.length],l=Math.hypot(c.x-o.x,c.z-o.z);l&&(n.push({a:o,b:c,distance:l,start:s}),s+=l)}return{points:t,segments:n,length:s}}function Or(i,e,t=0,n=!1){if(!i.length){const h=i.points[0]||{x:0,z:0};return{x:h.x,z:h.z,vx:0,vz:0,angle:0}}const s=qe(e,0,i.length),r=i.segments.find(h=>s<h.start+h.distance)||i.segments.at(-1),a=qe((s-r.start)/r.distance,0,1),o=(r.b.x-r.a.x)/r.distance,c=(r.b.z-r.a.z)/r.distance,l=n?-1:1;return{x:r.a.x+(r.b.x-r.a.x)*a,z:r.a.z+(r.b.z-r.a.z)*a,vx:o*t*l,vz:c*t*l,angle:jc(o*l,c*l)}}function Sl(i,e){const t=Xo(i?.path,!!i?.loop),n=Math.max(0,St(i?.speed));if(!t.length||!n)return Or(t,0);const s=Math.max(0,St(e))*n;if(i.loop)return Or(t,bl(s,t.length),n);const r=bl(s,t.length*2),a=r>=t.length;return Or(t,a?t.length*2-r:r,n,a)}function rd(i=[],e="rookie",t=0){const n=e==="rookie"?1.25:e==="ace"?.9:1,s=e==="rookie"?1.2:e==="ace"?.9:1;return i.map((r,a)=>{const o={...r,id:r.id||`map-${t}-${a}`,y:18,r:Math.max(1,St(r.r,5)),warningDuration:Math.max(1.8,St(r.warning,3)*n),activeDuration:Math.max(.5,St(r.active,3)),restDuration:Math.max(2,St(r.rest,9)*s),_noticeCycle:-2,_hitCycle:-2,_activeEventCycle:-2,_safeUntil:1/0};return Object.assign(o,Zc(o,0)),o.previousX=o.x,o.previousZ=o.z,o})}function Zc(i,e){const t=Math.max(0,St(e)),n=Math.max(0,St(i.delay)),s=i.warningDuration||Math.max(1.8,St(i.warning,3)),r=i.activeDuration||Math.max(.5,St(i.active,3)),a=i.restDuration||Math.max(2,St(i.rest,9)),o=s+r+a;let c="idle",l=n?qe(t/n,0,1):0,h=-1,f=0,d=0;if(t>=n){h=Math.floor((t-n)/o);const p=t-n-h*o;p<s?(c="warning",l=p/s,f=s-p):p<s+r?(c="active",l=(p-s)/r,d=s+r-p):l=(p-s-r)/a}const u={phase:c,phaseProgress:qe(l,0,1),warningRemaining:f,activeRemaining:d,cycle:h,y:18,vx:0,vz:0};if(i.kind==="cargo"){const p=i.anchor||{x:0,z:0},x=St(i.fromAngle,-.8),g=St(i.toAngle,.8),m=c==="active"?.5-.5*Math.cos(Ml*l):0;u.angle=x+(g-x)*m;const M=Math.max(0,St(i.arm,16));u.x=p.x+Math.sin(u.angle)*M,u.z=p.z-Math.cos(u.angle)*M;const v=c==="active"?(g-x)*Math.PI*Math.sin(Ml*l)/r:0;u.vx=Math.cos(u.angle)*M*v,u.vz=Math.sin(u.angle)*M*v}else if(i.kind==="traffic"){const p=Xo(i.path),x=c==="active"?l:c==="idle"&&h>=0?1:0;Object.assign(u,Or(p,p.length*x,c==="active"?p.length/r:0))}else{const p=i.center||{x:St(i.x),z:St(i.z)},x=i.drift||{x:0,z:0},g=St(i.driftRate,.07);u.x=p.x+Math.sin(t*g)*St(x.x),u.z=p.z+Math.sin(t*g*.73)*St(x.z),u.vx=Math.cos(t*g)*g*St(x.x),u.vz=Math.cos(t*g*.73)*g*.73*St(x.z),u.angle=jc(u.vx||1,u.vz)}return u}function El(i,e,t){const n=t.x-e.x,s=t.z-e.z,r=n*n+s*s,a=r?qe(((i.x-e.x)*n+(i.z-e.z)*s)/r,0,1):0;return Math.hypot(i.x-e.x-n*a,i.z-e.z-s*a)}function ad(i,e){if(i.kind==="traffic"){const t=Xo(i.path);return t.segments.length?Math.min(...t.segments.map(n=>El(e,n.a,n.b))):Math.hypot(e.x-i.x,e.z-i.z)}if(i.kind==="cargo"){const t=i.anchor||{x:0,z:0},n=St(i.arm,16),s=St(i.fromAngle,-.8),r=St(i.toAngle,.8);let a=1/0,o={x:t.x+Math.sin(s)*n,z:t.z-Math.cos(s)*n};for(let c=1;c<=16;c++){const l=s+(r-s)*c/16,h={x:t.x+Math.sin(l)*n,z:t.z-Math.cos(l)*n};a=Math.min(a,El(e,o,h)),o=h}return a}return Math.hypot(e.x-i.x,e.z-i.z)}const Vt=(i,e)=>Math.atan2(e.x-i.x,-(e.z-i.z)),kn=(i,e)=>Math.atan2(Math.sin(e-i),Math.cos(e-i)),Qn=(i,e,t)=>i+Math.atan2(Math.sin(e-i),Math.cos(e-i))*Math.min(1,t),cr=.55,hr=(i,e,t,n,s,r)=>{const a=s-t,o=r-n,c=a*a+o*o,l=c?qe(((i-t)*a+(e-n)*o)/c,0,1):0;return Math.hypot(i-(t+a*l),e-(n+o*l))};class Zr{constructor({pilot:e="niko",aircraft:t="helicopter",difficulty:n="rookie",stage:s=0,upgrades:r={},score:a=0,totalRescued:o=0,totalKills:c=0,perfectRescues:l=0,lives:h}={}){this.pilot=Object.hasOwn(un,e)?e:"niko",this.difficulty=Object.hasOwn(Sn,n)?n:"rookie",this.aircraft=t==="airplane"?"airplane":"helicopter",this.stage=qe(Number.isFinite(s)?Math.floor(s):0,0,nt.length-1),this.mission=nt[this.stage];const f=Sn[this.difficulty];this.rules={...f,enemyHealth:f.enemyHealth*(1+this.stage*.12),damage:f.damage*(1+this.stage*.1),enemyFire:f.enemyFire/(1+this.stage*.1)},this.upgrades={armor:0,guns:0,rotor:0,rockets:0};for(const d of Object.keys(this.upgrades)){const u=Number(r?.[d]);this.upgrades[d]=Number.isFinite(u)?qe(Math.floor(u),0,2):0}this.state="briefing",this.time=0,this.score=Number.isFinite(a)?Math.max(0,a):0,this.totalRescued=Number.isFinite(o)?Math.max(0,o):0,this.totalKills=Number.isFinite(c)?Math.max(0,c):0,this.perfectRescues=Number.isFinite(l)?Math.max(0,Math.floor(l)):0,this.missionPerfectRescues=0,this.lastDamageTime=-1/0,this.lives=Number.isFinite(h)?qe(Math.floor(h),1,3):this.rules.lives,this.kills=0,this.delivered=0,this.cargo=0,this.damageTaken=0,this.rescues=this.mission.sites.map((d,u)=>({...d,id:`rescue-${u}`,index:u,status:"waiting",progress:0,vx:0,vz:0,angle:0,attemptDamage:null,...d.platform?Sl(d.platform,0):{},previousX:d.platform?.path?.[0]?.x??d.x,previousZ:d.platform?.path?.[0]?.z??d.z})),this.mapHazards=rd(this.mission.mapHazards,this.difficulty,this.stage),this.activeWarning=null,this.wind={x:0,z:0},this.events=[],this.enemies=[],this.shots=[],this.pickups=[],this.hazards=[],this.obstacles=[],this.nextId=1,this.random=Kc(210+this.stage*73),this.spawnClock=10,this.refillClock=0,this.baseProgress=0,this.baseVisit=!1,this.bossSpawned=!1,this.bossDefeated=!1,this.bossWarning=0,this.combo=0,this.comboTime=0,this.player={...this.mission.base,y:18,vx:0,vz:this.aircraft==="airplane"?-this.speed:0,windX:0,windZ:0,angle:0,bank:0,throttle:1,hp:100+this.upgrades.armor*40,maxHp:100+this.upgrades.armor*40,energy:100,rockets:6+this.upgrades.rockets*4,fireCd:0,rocketCd:0,shieldCd:0,shield:0,invulnerable:3,hitFlash:0},this.deployEnemies()}get maxRockets(){return 6+this.upgrades.rockets*4}get speed(){return(this.aircraft==="airplane"?31:26)*(1+this.upgrades.rotor*.2)}get totalRescues(){return this.rescues.length}get rescueRadius(){return this.aircraft==="airplane"?10:7.4}get rescuedCount(){return this.rescues.filter(e=>e.status!=="waiting").length}get boss(){return this.enemies.find(e=>e.type==="boss"&&!e.dead)}get bossName(){return this.mission.bossName||"Blackout"}get finalRescueLocked(){return!!this.mission.boss&&!this.bossDefeated&&this.totalRescues-this.rescuedCount===1}isRescueLocked(e){return this.finalRescueLocked&&e?.status==="waiting"}get target(){const e=this.rescues.filter(t=>t.status==="waiting").sort((t,n)=>je(this.player,t)-je(this.player,n));return this.finalRescueLocked&&this.boss?this.boss:e[0]||this.mission.base}get hoverTarget(){return this.aircraft==="airplane"?void 0:this.rescues.find(e=>e.status==="waiting"&&!this.isRescueLocked(e)&&je(this.player,e)<this.rescueRadius)}get stats(){return{time:this.time,score:this.score,kills:this.kills,delivered:this.delivered,perfectRescues:this.missionPerfectRescues,damage:this.damageTaken,medal:this.damageTaken<45&&this.time<190?3:this.damageTaken<160?2:1}}emit(e,t={}){this.events.push({type:e,...t})}drainEvents(){const e=this.events;return this.events=[],e}start(){this.state==="briefing"&&(this.state="playing",this.emit("start"))}pause(){this.state==="playing"&&(this.state="paused")}resume(){this.state==="paused"&&(this.state="playing")}updateMovingRescues(){for(const e of this.rescues)e.previousX=e.x,e.previousZ=e.z,e.platform&&Object.assign(e,Sl(e.platform,this.time))}sheltered(e=this.player){return je(e,this.mission.base)<=20||this.rescues.some(t=>t.status==="waiting"&&je(e,t)<=12)}updateMapHazards(){this.activeWarning=null;let e=1/0;const t=this.sheltered(),n=this.difficulty==="rookie"?1.6:this.difficulty==="ace"?1.05:1.25;for(const s of this.mapHazards){s.previousX=s.x,s.previousZ=s.z,Object.assign(s,Zc(s,this.time));const r=ad(s,this.player);if(s.phase==="idle"||t||r>s.r+35)continue;const a=s.kind==="cargo"?"CLEAR THE CARGO SWEEP":s.kind==="traffic"?"WATCH THE CROSSING ROUTE":s.kind==="fire"?"CLEAR THE HEAT RING":s.effect==="snow"?"LEAVE THE WHITEOUT RING":"LEAVE THE STORM RING",o=`${s.label||s.kind.toUpperCase()} · ${a}`;if(s._noticeCycle!==s.cycle&&(s._noticeCycle=s.cycle,s._safeUntil=this.time+n,this.emit("mapWarning",{kind:s.kind,effect:s.effect,id:s.id,text:o,remaining:Math.max(s.warningRemaining,n),x:s.x,z:s.z})),s.phase==="active"&&this.time>=s._safeUntil&&s._activeEventCycle!==s.cycle&&(s._activeEventCycle=s.cycle,this.emit("mapActive",{kind:s.kind,effect:s.effect,id:s.id,x:s.x,z:s.z})),r<e){const c=s.phase==="warning"||this.time<s._safeUntil,l=!c&&s.activeLabel?`${s.activeLabel} · ${a}`:o;e=r,this.activeWarning={kind:s.kind,effect:s.effect,text:l,phase:c?"warning":"active",remaining:c?Math.max(s.warningRemaining,s._safeUntil-this.time,0):s.activeRemaining}}}this.wind=this.windAt(this.player)}windAt(e){const t={x:0,z:0};if(this.sheltered(e))return t;const n=this.difficulty==="rookie"?.6:this.difficulty==="ace"?1.15:1;for(const s of this.mapHazards){if(s.kind!=="storm"&&s.kind!=="fire"||s.phase!=="active"||s._noticeCycle!==s.cycle||this.time<s._safeUntil)continue;const r=je(e,s);if(r>s.r)continue;const a=Math.max(0,Number.isFinite(s.wind)?s.wind:0)*n;if(s.kind==="fire"){const o=r>1e-6?a/r:0;t.x+=(e.x-s.x)*o,t.z+=(e.z-s.z)*o}else t.x+=Math.sin(s.angle)*a,t.z-=Math.cos(s.angle)*a}return t}applyMapHazardImpacts(e){if(!this.sheltered())for(const t of this.mapHazards){if(t.phase!=="active"||t._noticeCycle!==t.cycle||this.time<t._safeUntil||t._hitCycle===t.cycle)continue;if((e&&je(e,this.player)<12?hr(0,0,e.x-t.previousX,e.z-t.previousZ,this.player.x-t.x,this.player.z-t.z):je(this.player,t))<t.r+1.5&&(t._hitCycle=t.cycle,this.damage(Number.isFinite(t.damage)?t.damage:22),this.emit("mapImpact",{kind:t.kind,effect:t.effect,x:this.player.x,z:this.player.z,y:18}),this.state!=="playing"))return}}spawnEnemy(e,t,n="drone"){["drone","interceptor","boss","chaser","shield","bomber"].includes(n)||(n="drone");const r=({boss:Number.isFinite(this.mission.bossHealth)?Math.max(1,this.mission.bossHealth):750,interceptor:64,chaser:40,shield:76,bomber:84}[n]||44)*this.rules.enemyHealth,a={id:this.nextId++,type:n,x:e,z:t,y:18,hp:r,maxHp:r,r:n==="boss"?6:n==="bomber"?2.8:2.1,angle:0,age:0,cd:((n==="bomber"?4:2)+this.random()*2)*this.rules.enemyFire,flash:0,dead:!1,phase:0,warning:0,homeX:e,homeZ:t,orbit:this.random()*Math.PI*2};return n==="shield"&&Object.assign(a,{shieldActive:!0,shieldAngle:Vt(a,this.player),shieldRadius:12,shieldCharge:1,shieldCooldown:0,shieldRecharge:3.5*this.rules.enemyFire,shieldFlash:0}),n==="boss"&&(a.name=this.bossName,this.bossSpawned=!0,this.bossWarning=0),this.enemies.push(a),a}deployEnemies(){const e=[[6,-21],[70,-54],[57,48],[-56,-64],[45,-5],[-17,-48],[78,7],[-36,31],[9,53],[-83,-5],[10,14],[80,-25],[-16,65]],t=this.stage===0?["drone","chaser","drone","shield"]:this.stage===1?["chaser","shield","drone","bomber","interceptor"]:["chaser","shield","bomber","chaser","interceptor","bomber","drone","interceptor","chaser","drone","interceptor","chaser","drone"];for(let n=0;n<this.mission.enemies;n++){let[s,r]=e[n%e.length];const a=t[n%t.length];if(a==="shield"&&this.enemies.length){const o=this.enemies.at(-1);s=o.x-7,r=o.z+7}this.spawnEnemy(s,r,a)}}reinforcementType(){const e=this.stage===0?["drone","chaser","shield"]:["drone","chaser","shield","bomber","interceptor"];let t=e[Math.floor(this.random()*e.length)];return t==="shield"&&this.enemies.some(n=>n.type==="shield"&&!n.dead)&&(t="chaser"),t==="bomber"&&this.enemies.filter(n=>n.type==="bomber"&&!n.dead).length>=(this.stage>1?2:1)&&(t="interceptor"),t}setObstacles(e){this.obstacles=e||[]}isBlocked(e,t,n=2.4){return this.obstacles.some(s=>s.h>this.player.y-1.8&&Math.abs(e-s.x)<s.w/2+n&&Math.abs(t-s.z)<s.d/2+n)}shoot(e,t,{enemy:n=!1,rocket:s=!1,damage:r=14,speed:a=125,homing:o=null}={}){const c=e.type==="boss"?7:3.2,l={id:this.nextId++,x:e.x+Math.sin(t)*c,z:e.z-Math.cos(t)*c,y:e.y||18,angle:t,vx:Math.sin(t)*a,vz:-Math.cos(t)*a,speed:a,life:s?3.3:n?4:1,enemy:n,rocket:s,damage:r,homing:o,dead:!1};return this.shots.push(l),l}nearestEnemy(e=75,t=!1){let n=null,s=e;for(const r of this.enemies){const a=je(this.player,r);r.dead||a>=s||t&&Math.abs(kn(this.player.angle,Vt(this.player,r)))>cr||(s=a,n=r)}return n}weapons(e,t){const n=this.player,s=this.aircraft==="airplane";let r=Number.isFinite(t.aimX)&&Number.isFinite(t.aimZ)?Vt(n,{x:t.aimX,z:t.aimZ}):n.angle;const a=t.autoAim||!(Number.isFinite(t.aimX)&&Number.isFinite(t.aimZ)),o=this.nearestEnemy(72,s);if(s&&a&&(r=n.angle),a&&o)r=Vt(n,o);else if(o){const c=Vt(n,o),l=Math.atan2(Math.sin(c-r),Math.cos(c-r));Math.abs(l)<this.rules.aimAssist&&(r=c)}if(s?r=n.angle+qe(kn(n.angle,r),-cr,cr):t.firing||t.rocket||t.aimActive?n.angle=Qn(n.angle,r,e*12):Math.hypot(n.vx,n.vz)>2&&(n.angle=Qn(n.angle,Math.atan2(n.vx,-n.vz),e*7)),t.firing&&n.fireCd<=0){n.fireCd=.13;const c=this.shoot(n,r,{damage:14*(1+.35*this.upgrades.guns)});if(this.upgrades.guns){c.x+=Math.cos(r)*.65,c.z+=Math.sin(r)*.65;const l=this.shoot(n,r,{damage:8});l.x-=Math.cos(r)*.65,l.z-=Math.sin(r)*.65}this.emit("fire",{x:n.x,z:n.z})}if(t.rocket&&n.rocketCd<=0&&n.rockets>0){n.rockets--,n.rocketCd=Math.max(.4,.8-this.upgrades.rockets*.14);let c=o;if(!a){c=null;let l=.62;for(const h of this.enemies){if(h.dead||je(n,h)>85||s&&Math.abs(kn(n.angle,Vt(n,h)))>cr)continue;const f=Math.abs(kn(r,Vt(n,h)));f<l&&(l=f,c=h)}}this.shoot(n,r,{rocket:!0,damage:95,speed:60,homing:c?.id}),this.emit("rocket",{x:n.x,z:n.z})}if(t.shield&&n.shieldCd<=0){n.shield=3.4,n.shieldCd=16,this.emit("shield");for(const c of this.shots)c.enemy&&je(c,n)<32&&(c.dead=!0)}}hitEnemy(e,t,n){if(e.dead)return;if(n){const r=this.enemies.filter(a=>!a.dead&&a.type==="shield"&&a.shieldActive&&je(a,e)<=a.shieldRadius).sort((a,o)=>je(a,e)-je(o,e)).find(a=>{const o=Number.isFinite(n.vx)&&Number.isFinite(n.vz)&&Math.hypot(n.vx,n.vz)>0?Math.atan2(-n.vx,n.vz):Number.isFinite(n.x)&&Number.isFinite(n.z)?Vt(a,n):null;return o!==null&&Math.abs(kn(a.shieldAngle,o))<=1.05});if(r){const a=t*.65;t-=a,r.shieldCharge=Math.max(0,r.shieldCharge-a/70),r.shieldFlash=.18,r.shieldCharge<=0&&(r.shieldActive=!1,r.shieldCooldown=r.shieldRecharge),this.emit("shieldBlock",{x:e.x,z:e.z,y:18,shieldId:r.id,enemyId:e.id,blocked:a,broken:!r.shieldActive})}}if(e.hp-=t,e.flash=.12,e.hp>0)return;e.dead=!0,this.kills++,this.totalKills++,this.combo++,this.comboTime=5;const s=({boss:3500,bomber:230,shield:220,chaser:175}[e.type]||150)*Math.min(4,1+Math.floor(this.combo/3));if(this.score+=s,this.emit("explosion",{x:e.x,z:e.z,y:18,big:e.type==="boss",points:s}),e.type==="boss"){const r=!!this.mission.boss&&this.totalRescues-this.rescuedCount===1;this.bossDefeated=!0,this.bossWarning=0,this.hazards=[],this.shots=this.shots.filter(a=>!a.enemy),this.emit("bossDown",{bossName:this.bossName,unlocked:r,text:`${this.bossName.toUpperCase()} DOWN. ${r?"Final rescue unlocked.":"Keep rescuing — the route is clear."}`})}else this.random()<.48&&this.pickups.push({id:this.nextId++,x:e.x,z:e.z,y:18,kind:this.random()<.55?"repair":"rocket",life:24})}damage(e){const t=this.player;if(this.state!=="playing"||t.invulnerable>0||t.shield>0)return;const n=e*this.rules.damage;if(t.hp=Math.max(0,t.hp-n),this.damageTaken+=n,this.lastDamageTime=this.time,t.invulnerable=.65,t.hitFlash=.3,this.combo=0,this.emit("hit",{x:t.x,z:t.z,y:t.y}),!(t.hp>0)){if(this.lives--,this.emit("explosion",{x:t.x,z:t.z,y:t.y,big:!0}),this.lives<=0){this.state="defeat",this.emit("lose");return}Object.assign(t,{...this.mission.base,y:18,vx:0,vz:this.aircraft==="airplane"?-this.speed:0,windX:0,windZ:0,angle:0,bank:0,throttle:1,hp:t.maxHp,energy:100,rockets:this.maxRockets,invulnerable:5,shield:0}),this.shots=this.shots.filter(s=>!s.enemy),this.hazards=[],this.emit("respawn",{text:"Replacement aircraft ready. Your rescued crew is safe."})}}updateEnemies(e){const t=this.player;for(const n of this.enemies){if(n.dead)continue;n.age+=e,n.cd-=e,n.flash=Math.max(0,n.flash-e);const s=je(n,t);if(n.type==="boss"){n.phase=n.hp<n.maxHp*.5?1:0;const r=Vt(n,t);n.angle=Qn(n.angle,r,e*2);const a=42,o=s>a?5:s<26?-4:0,c=qe(n.x+Math.sin(r)*o*e+Math.cos(r)*Math.sin(n.age*.7)*3*e,Be.minX+8,Be.maxX-8),l=qe(n.z-Math.cos(r)*o*e+Math.sin(r)*Math.sin(n.age*.7)*3*e,Be.minZ+8,Be.maxZ-8);if(this.isBlocked(c,n.z,6)||(n.x=c),this.isBlocked(n.x,l,6)||(n.z=l),n.cd<.85&&n.warning===0&&(n.warning=.85,this.emit("bossTell",{bossName:this.bossName,text:`${this.bossName.toUpperCase()}: ${n.phase?"DODGE THE CROSS-FIRE":"VOLLEY INCOMING"}`})),n.cd<=0){const h=this.stage===0?[-.2,0,.2]:this.stage===1?[-.28,-.14,0,.14,.28]:n.phase?[-.46,-.3,-.15,0,.15,.3,.46]:[-.28,-.14,0,.14,.28];for(const f of h)this.shoot(n,r+f,{enemy:!0,speed:n.phase?37:31,damage:18});n.phase&&this.stage>=2&&this.hazards.push({id:this.nextId++,kind:"boss",x:t.x+t.vx*.35,z:t.z+t.vz*.35,y:18,r:10,age:0,delay:1.7,life:2.2,hit:!1,damage:28}),n.cd=(n.phase?2.25:2.9)*this.rules.enemyFire,n.warning=0,this.emit("enemyFire")}n.x=qe(n.x,Be.minX+8,Be.maxX-8),n.z=qe(n.z,Be.minZ+8,Be.maxZ-8)}else if(n.type==="shield"){n.shieldFlash=Math.max(0,n.shieldFlash-e),n.shieldActive?n.shieldCharge=Math.min(1,n.shieldCharge+e*.04):(n.shieldCooldown=Math.max(0,n.shieldCooldown-e),n.shieldCharge=1-n.shieldCooldown/n.shieldRecharge,n.shieldCooldown<=0&&(n.shieldActive=!0,n.shieldCharge=1)),n.shieldAngle+=qe(kn(n.shieldAngle,Vt(n,t)),-e*.65,e*.65),n.angle=n.shieldAngle;const r=this.enemies.filter(l=>l!==n&&!l.dead&&l.type!=="shield"&&l.type!=="boss").sort((l,h)=>je(n,l)-je(n,h))[0],a=r?{x:r.x-Math.sin(n.shieldAngle)*6,z:r.z+Math.cos(n.shieldAngle)*6}:t,o=je(n,a)>5?6:0,c=Vt(n,a);n.x+=Math.sin(c)*o*e,n.z-=Math.cos(c)*o*e,(this.time>6||this.stage>0)&&n.cd<=0&&s<58&&je(t,this.mission.base)>20&&Math.abs(kn(n.shieldAngle,Vt(n,t)))<.7&&(this.shoot(n,n.shieldAngle,{enemy:!0,speed:25,damage:10}),n.cd=4.2*this.rules.enemyFire,this.emit("enemyFire")),n.x=qe(n.x,Be.minX+4,Be.maxX-4),n.z=qe(n.z,Be.minZ+4,Be.maxZ-4)}else if(n.type==="chaser"||n.type==="bomber"){if(s<(n.type==="bomber"?78:65)&&(this.time>6||this.stage>0)){const a=n.type==="chaser",o=a?{x:t.x+t.vx*.6,z:t.z+t.vz*.6}:t,c=Vt(n,o);n.angle=Qn(n.angle,c,e*(a?3:1.5));const l=a?s>17?14:s<10?-7:0:s>42?5:s<30?-4:0;if(n.x+=Math.sin(c)*l*e+Math.cos(c)*Math.sin(n.age*.8+n.orbit)*(a?2:4)*e,n.z-=Math.cos(c)*l*e-Math.sin(c)*Math.sin(n.age*.8+n.orbit)*(a?2:4)*e,n.cd<=0&&a&&s<58&&je(t,this.mission.base)>20)this.shoot(n,Vt(n,{x:t.x+t.vx*.2,z:t.z+t.vz*.2}),{enemy:!0,speed:36,damage:12}),n.cd=2.8*this.rules.enemyFire,this.emit("enemyFire");else if(n.cd<=0&&!a&&s<72&&!this.sheltered(t)){const h={x:qe(t.x+t.vx*.55,Be.minX+10,Be.maxX-10),z:qe(t.z+t.vz*.55,Be.minZ+10,Be.maxZ-10)};if(!this.sheltered(h)&&this.hazards.filter(f=>f.kind==="bomb"&&!f.hit).length<4){const f=this.difficulty==="rookie"?2.6:this.difficulty==="ace"?1.9:2.2;this.hazards.push({id:this.nextId++,kind:"bomb",sourceId:n.id,...h,y:18,r:9,age:0,delay:f,life:f+.55,hit:!1,damage:22}),this.emit("bombWarning",{...h,r:9,remaining:f,text:"BOMBER RUN · LEAVE THE ORANGE CIRCLE"}),n.cd=6.8*this.rules.enemyFire}else n.cd=.8}}else n.x+=Math.cos(n.age*.25+n.orbit)*e*2,n.z+=Math.sin(n.age*.25+n.orbit)*e*2,n.angle=Qn(n.angle,n.age*.25+n.orbit,e);n.x=qe(n.x,Be.minX+4,Be.maxX-4),n.z=qe(n.z,Be.minZ+4,Be.maxZ-4),s<4&&this.damage(10)}else{const r=Vt(n,t);if(s<60&&(this.time>6||this.stage>0)){n.angle=Qn(n.angle,r,e*2.5);const o=n.type==="interceptor"?11:7,c=s>29?o:s<20?-o*.65:0;n.x+=Math.sin(r)*c*e+Math.cos(r)*Math.sin(n.age+n.orbit)*3*e,n.z-=Math.cos(r)*c*e-Math.sin(r)*Math.sin(n.age+n.orbit)*3*e,n.cd<=0&&s<62&&je(t,this.mission.base)>13&&(this.shoot(n,r,{enemy:!0,speed:n.type==="interceptor"?35:28,damage:14}),n.cd=(n.type==="interceptor"?2.2:3.4)*this.rules.enemyFire,this.emit("enemyFire"))}else n.x+=Math.cos(n.age*.25+n.orbit)*e*2,n.z+=Math.sin(n.age*.25+n.orbit)*e*2,n.angle=Qn(n.angle,n.age*.25+n.orbit,e);n.x=qe(n.x,Be.minX+4,Be.maxX-4),n.z=qe(n.z,Be.minZ+4,Be.maxZ-4),s<4&&this.damage(10)}}if(this.enemies=this.enemies.filter(n=>!n.dead),this.spawnClock-=e,this.spawnClock<=0&&!this.boss&&this.time>12&&this.enemies.length<Math.max(4,this.mission.enemies)){const n=this.random()*Math.PI*2,s=70,r=qe(t.x+Math.cos(n)*s,Be.minX+10,Be.maxX-10),a=qe(t.z+Math.sin(n)*s,Be.minZ+10,Be.maxZ-10);je({x:r,z:a},t)>42&&je({x:r,z:a},this.mission.base)>25&&this.spawnEnemy(r,a,this.reinforcementType()),this.spawnClock=Math.max(5,13-this.stage*1.5)}}updateShots(e){const t=this.player;for(const n of this.shots){if(n.dead)continue;if(n.life-=e,n.life<=0){n.dead=!0;continue}if(n.rocket&&n.homing){const a=this.enemies.find(o=>o.id===n.homing&&!o.dead);a&&(n.angle=Qn(n.angle,Vt(n,a),e*5),n.vx=Math.sin(n.angle)*n.speed,n.vz=-Math.cos(n.angle)*n.speed)}const s=n.x,r=n.z;if(n.x+=n.vx*e,n.z+=n.vz*e,n.enemy)hr(t.x,t.z,s,r,n.x,n.z)<(t.shield>0?5:2.5)&&(n.dead=!0,t.shield<=0?this.damage(n.damage):this.emit("shieldHit",{x:n.x,z:n.z}));else{let a=null,o=1/0;const c=n.x-s,l=n.z-r,h=c*c+l*l;for(const f of this.enemies){if(f.dead)continue;const d=f.r+(n.rocket?1.8:.7),u=s-f.x,p=r-f.z,x=u*u+p*p-d*d;let g=1/0;if(x<=0)g=0;else if(h>0){const m=2*(u*c+p*l),M=m*m-4*h*x;if(M>=0){const v=(-m-Math.sqrt(M))/(2*h);v>=0&&v<=1&&(g=v)}}g<o&&(o=g,a=f)}if(a){n.dead=!0,n.x=s+c*o,n.z=r+l*o;const f={x:s,z:r,vx:n.vx,vz:n.vz};if(n.rocket){for(const d of this.enemies)!d.dead&&je(d,n)<13&&this.hitEnemy(d,n.damage*(d===a?1:.65),d===a?f:{x:n.x,z:n.z});this.emit("explosion",{x:n.x,z:n.z,y:18,big:!1})}else this.hitEnemy(a,n.damage,f)}}}this.shots=this.shots.filter(n=>!n.dead);for(const n of this.hazards)n.age+=e,n.age>=n.delay&&!n.hit&&(n.hit=!0,je(t,n)<n.r&&(n.kind!=="bomb"||!this.sheltered(t))&&this.damage(n.damage??28),this.emit("explosion",{x:n.x,z:n.z,y:18,big:!1,kind:n.kind}));this.hazards=this.hazards.filter(n=>n.age<n.life)}deliverCargo(){if(this.cargo<=0)return;const e=this.cargo;this.delivered+=e,this.score+=e*500,this.cargo=0,this.baseProgress=0;for(const t of this.rescues)t.status==="aboard"&&(t.status="safe");this.emit("delivery",{count:e,text:`${e} ${e===1?"PERSON":"PEOPLE"} HOME SAFE.`})}completeMission(){if(this.state!=="playing"||this.totalRescues===0||this.rescuedCount<this.totalRescues||this.mission.boss&&!this.bossDefeated)return;this.score+=this.cargo*500,this.cargo=0,this.delivered=this.totalRescues,this.baseProgress=0,this.bossWarning=0,this.activeWarning=null;for(const t of this.rescues)t.status="safe";const e=this.stage===nt.length-1;this.state=e?"victory":"complete",this.score+=Math.max(0,Math.floor(220-this.time))*8+this.lives*250,this.emit("complete",{final:e,stats:this.stats})}updateRescues(e,t=null){if(this.state!=="playing")return;this.prepareBossEncounter();const n=this.player,s=this.aircraft==="airplane";for(const o of this.rescues){if(o.status!=="waiting")continue;if(this.isRescueLocked(o)){o.progress=0,o.attemptDamage=null;continue}const c=Math.hypot(n.vx-o.vx,n.vz-o.vz),l=c<8,h=s&&t&&je(t,n)<12&&hr(0,0,t.x-(o.previousX??o.x),t.z-(o.previousZ??o.z),n.x-o.x,n.z-o.z)<this.rescueRadius;if((je(n,o)<this.rescueRadius||h)&&(s||l)){if(o.progress<=0&&(o.attemptDamage=this.damageTaken),o.progress=s?1:Math.min(1,o.progress+e/1.8),o.progress>=1){const f=n.vx-o.vx,d=n.vz-o.vz,u=f*f+d*d,p=u?qe(-((n.x-o.x)*f+(n.z-o.z)*d)/u,0,.8):0;let x=Math.hypot(n.x-o.x+f*p,n.z-o.z+d*p);t&&je(t,n)<12&&(x=Math.min(x,hr(0,0,t.x-(o.previousX??o.x),t.z-(o.previousZ??o.z),n.x-o.x,n.z-o.z)));const g=!!o.platform&&(s?x<=3.2&&this.time-this.lastDamageTime>=1.5:je(n,o)<=2.8&&c<2.2&&this.damageTaken===o.attemptDamage);if(o.status="aboard",this.cargo++,this.score+=700,this.totalRescued++,g&&(this.score+=250,this.perfectRescues++,this.missionPerfectRescues++),n.hp=Math.min(n.maxHp,n.hp+15),n.invulnerable=Math.max(n.invulnerable,1.2),this.emit("rescue",{x:o.x,z:o.z,y:o.y,perfect:g,platform:o.platform?.type,text:this.rescuedCount===this.totalRescues?`ALL ${this.totalRescues} RESCUED. Mission complete.`:`${g?"PERFECT PICKUP +250 · ":""}${this.rescuedCount} OF ${this.totalRescues} RESCUED. Next beacon marked.`}),this.rescuedCount===this.totalRescues){this.completeMission();return}this.prepareBossEncounter()}}else o.progress=Math.max(0,o.progress-e*.45),o.progress||(o.attemptDamage=null)}for(const o of this.rescues)this.isRescueLocked(o)&&(o.progress=0,o.attemptDamage=null);const r=Math.hypot(n.vx,n.vz)<8,a=je(n,this.mission.base)<(s?12:9);if(s?(a&&!this.baseVisit&&(n.hp=Math.min(n.maxHp,n.hp+30),n.energy=Math.min(100,n.energy+25),n.rockets=Math.min(this.maxRockets,n.rockets+2),this.deliverCargo()),this.baseVisit=a):a&&r?(this.refillClock+=e,n.hp=Math.min(n.maxHp,n.hp+e*12),n.energy=Math.min(100,n.energy+e*18),this.refillClock>=2&&(this.refillClock=0,n.rockets=Math.min(this.maxRockets,n.rockets+1)),this.cargo>0&&(this.baseProgress+=e/1.25,this.baseProgress>=1&&this.deliverCargo())):(this.baseProgress=0,this.refillClock=0),this.bossWarning>0&&(this.bossWarning-=e,this.bossWarning<=0)){const o=this.bossSpawnPosition();o?(this.spawnEnemy(o.x,o.z,"boss"),this.emit("bossSpawn",{bossName:this.bossName})):this.bossWarning=.5}}prepareBossEncounter(){if(!this.mission.boss||this.bossDefeated||this.bossSpawned||!this.totalRescues)return;const e=Math.min(this.totalRescues-1,Math.max(2,Math.ceil(this.totalRescues/2)));this.rescuedCount<e||(this.bossSpawned=!0,this.bossWarning=3,this.emit("bossIncoming",{bossName:this.bossName,remaining:3,text:`${this.bossName.toUpperCase()} INBOUND. Defeat the boss to unlock the final rescue.`}))}bossSpawnPosition(){const e=t=>Number.isFinite(t.x)&&Number.isFinite(t.z)&&t.x>=Be.minX+8&&t.x<=Be.maxX-8&&t.z>=Be.minZ+8&&t.z<=Be.maxZ-8&&je(t,this.player)>=28&&!this.isBlocked(t.x,t.z,6);for(let t=0;t<16;t++){const n=Math.PI/4+t*Math.PI/8,s={x:qe(this.player.x+Math.sin(n)*52,Be.minX+8,Be.maxX-8),z:qe(this.player.z-Math.cos(n)*52,Be.minZ+8,Be.maxZ-8)};if(e(s))return s}for(const t of[this.mission.base,...this.rescues])if(e(t))return{x:t.x,z:t.z};for(let t=Be.minX+8;t<=Be.maxX-8;t+=16)for(let n=Be.minZ+8;n<=Be.maxZ-8;n+=16)if(e({x:t,z:n}))return{x:t,z:n};return null}updatePickups(e){for(const t of this.pickups)t.life-=e,je(t,this.player)<7&&(t.kind==="repair"?this.player.hp=Math.min(this.player.maxHp,this.player.hp+30):this.player.rockets=Math.min(this.maxRockets,this.player.rockets+2),t.life=0,this.score+=50,this.emit("pickup",{x:t.x,z:t.z,kind:t.kind}));this.pickups=this.pickups.filter(t=>t.life>0)}updateFlight(e,t){const n=this.player,s=this.aircraft==="airplane";n.vx-=n.windX||0,n.vz-=n.windZ||0;let r=Number.isFinite(t.moveX)?qe(t.moveX,-1,1):0,a=Number.isFinite(t.moveZ)?qe(t.moveZ,-1,1):0;const o=Math.hypot(r,a);!s&&o>1&&(r/=o,a/=o);const c=s||o>.1,l=!!t.boost&&n.energy>2&&c;if(l?n.energy=Math.max(0,n.energy-e*32):n.energy=Math.min(100,n.energy+e*(18+this.upgrades.rotor*6)),n.boosting=l,s){const u=a>0?1-.42*a:1-.28*a;n.throttle+=(u-n.throttle)*(1-Math.exp(-4*e));const p=this.speed*n.throttle*(l?1.55:1),x=(Math.hypot(n.vx,n.vz)||this.speed)+(p-(Math.hypot(n.vx,n.vz)||this.speed))*(1-Math.exp(-4*e)),g=l?1.55:1.8,m=n.x+Math.sin(n.angle)*x*.85,M=n.z-Math.cos(n.angle)*x*.85,v=qe(Math.max((Be.minX+20-m)/24,(m-Be.maxX+20)/24,(Be.minZ+20-M)/24,(M-Be.maxZ+20)/24),0,1),_={x:(Be.minX+Be.maxX)/2,z:(Be.minZ+Be.maxZ)/2},R=qe(kn(n.angle,Vt(n,_))*2,-g,g),T=r*g*(1-v)+R*v;n.angle=kn(0,n.angle+T*e),n.bank+=(T/g*.58-n.bank)*(1-Math.exp(-7*e)),n.vx=Math.sin(n.angle)*x,n.vz=-Math.cos(n.angle)*x}else{const u=this.speed*(l?1.8:1),p=1-Math.exp(-9*e),x=o<=.1?this.rescues.find(M=>M.status==="waiting"&&!this.isRescueLocked(M)&&M.platform&&je(n,M)<this.rescueRadius):null;let g=r*u,m=a*u;if(n.winchAssist=!!x,x){const M=x.x-n.x,v=x.z-n.z,_=Math.hypot(M,v),R=Math.min(4,_*1.6);g=x.vx+(_?M/_*R:0),m=x.vz+(_?v/_*R:0)}n.vx+=(g-n.vx)*p,n.vz+=(m-n.vz)*p,n.bank+=(r*.18-n.bank)*p,n.throttle=1}const h=this.windAt(n);n.windX=h.x,n.windZ=h.z,n.vx+=h.x,n.vz+=h.z;const f=qe(n.x+n.vx*e,Be.minX,Be.maxX),d=qe(n.z+n.vz*e,Be.minZ,Be.maxZ);this.isBlocked(f,n.z)?(n.vx*=-.25,this.damage(12)):n.x=f,this.isBlocked(n.x,d)?(n.vz*=-.25,this.damage(12)):n.z=d}tick(e,t={}){if(this.state!=="playing"||!Number.isFinite(e)||e<=0)return;e=Math.min(e,.05),this.time+=e;const n=this.player;for(const r of["fireCd","rocketCd","shieldCd","shield","invulnerable","hitFlash"])n[r]=Math.max(0,n[r]-e);this.comboTime=Math.max(0,this.comboTime-e),this.comboTime||(this.combo=0);const s={x:n.x,z:n.z};this.updateMovingRescues(),this.updateMapHazards(),this.updateFlight(e,t),this.state==="playing"&&(this.weapons(e,t),this.updateEnemies(e),this.state==="playing"&&(this.updateShots(e),this.state==="playing"&&(this.applyMapHazardImpacts(s),this.state==="playing"&&(this.updateRescues(e,s),this.state==="playing"&&this.updatePickups(e)))))}nextMission(e){if(this.state!=="complete"||this.stage>=nt.length-1)return null;const t={...this.upgrades};if(e!=null){const n=Yc.find(s=>s.id===e);if(!n||t[e]>=n.max)return null;t[e]++}return new Zr({pilot:this.pilot,aircraft:this.aircraft,difficulty:this.difficulty,stage:this.stage+1,upgrades:t,score:this.score,totalRescued:this.totalRescued,totalKills:this.totalKills,perfectRescues:this.perfectRescues,lives:Math.max(this.lives,this.rules.lives)})}}const qo="180",od=0,wl=1,ld=2,Jc=1,Qc=2,Xn=3,Kn=0,qt=1,Nt=2,pi=0,fs=1,Tl=2,Al=3,Rl=4,cd=5,Pi=100,hd=101,dd=102,ud=103,fd=104,pd=200,md=201,gd=202,xd=203,Ya=204,Ka=205,_d=206,vd=207,yd=208,Md=209,bd=210,Sd=211,Ed=212,wd=213,Td=214,ja=0,Za=1,Ja=2,xs=3,Qa=4,eo=5,to=6,no=7,eh=0,Ad=1,Rd=2,mi=0,Cd=1,Pd=2,Ld=3,$o=4,Id=5,Dd=6,Ud=7,th=300,_s=301,vs=302,io=303,so=304,Jr=306,ro=1e3,Ii=1001,ao=1002,rn=1003,Nd=1004,dr=1005,Pn=1006,aa=1007,Di=1008,Un=1009,nh=1010,ih=1011,$s=1012,Yo=1013,Ni=1014,Ln=1015,er=1016,Ko=1017,jo=1018,Ys=1020,sh=35902,rh=35899,ah=1021,oh=1022,vn=1023,Ks=1026,js=1027,Zo=1028,Jo=1029,lh=1030,Qo=1031,el=1033,kr=33776,Br=33777,Hr=33778,Gr=33779,oo=35840,lo=35841,co=35842,ho=35843,uo=36196,fo=37492,po=37496,mo=37808,go=37809,xo=37810,_o=37811,vo=37812,yo=37813,Mo=37814,bo=37815,So=37816,Eo=37817,wo=37818,To=37819,Ao=37820,Ro=37821,Co=36492,Po=36494,Lo=36495,Io=36283,Do=36284,Uo=36285,No=36286,zd=3200,Fd=3201,ch=0,Od=1,hi="",Jt="srgb",ys="srgb-linear",Xr="linear",mt="srgb",Vi=7680,Cl=519,kd=512,Bd=513,Hd=514,hh=515,Gd=516,Vd=517,Wd=518,Xd=519,Pl=35044,Zs=35048,Ll="300 es",In=2e3,qr=2001;class Ss{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});const n=this._listeners;n[e]===void 0&&(n[e]=[]),n[e].indexOf(t)===-1&&n[e].push(t)}hasEventListener(e,t){const n=this._listeners;return n===void 0?!1:n[e]!==void 0&&n[e].indexOf(t)!==-1}removeEventListener(e,t){const n=this._listeners;if(n===void 0)return;const s=n[e];if(s!==void 0){const r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){const t=this._listeners;if(t===void 0)return;const n=t[e.type];if(n!==void 0){e.target=this;const s=n.slice(0);for(let r=0,a=s.length;r<a;r++)s[r].call(this,e);e.target=null}}}const Wt=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],oa=Math.PI/180,$r=180/Math.PI;function tr(){const i=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,n=Math.random()*4294967295|0;return(Wt[i&255]+Wt[i>>8&255]+Wt[i>>16&255]+Wt[i>>24&255]+"-"+Wt[e&255]+Wt[e>>8&255]+"-"+Wt[e>>16&15|64]+Wt[e>>24&255]+"-"+Wt[t&63|128]+Wt[t>>8&255]+"-"+Wt[t>>16&255]+Wt[t>>24&255]+Wt[n&255]+Wt[n>>8&255]+Wt[n>>16&255]+Wt[n>>24&255]).toLowerCase()}function rt(i,e,t){return Math.max(e,Math.min(t,i))}function qd(i,e){return(i%e+e)%e}function la(i,e,t){return(1-t)*i+t*e}function Ds(i,e){switch(e.constructor){case Float32Array:return i;case Uint32Array:return i/4294967295;case Uint16Array:return i/65535;case Uint8Array:return i/255;case Int32Array:return Math.max(i/2147483647,-1);case Int16Array:return Math.max(i/32767,-1);case Int8Array:return Math.max(i/127,-1);default:throw new Error("Invalid component type.")}}function Zt(i,e){switch(e.constructor){case Float32Array:return i;case Uint32Array:return Math.round(i*4294967295);case Uint16Array:return Math.round(i*65535);case Uint8Array:return Math.round(i*255);case Int32Array:return Math.round(i*2147483647);case Int16Array:return Math.round(i*32767);case Int8Array:return Math.round(i*127);default:throw new Error("Invalid component type.")}}class tt{constructor(e=0,t=0){tt.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){const t=this.x,n=this.y,s=e.elements;return this.x=s[0]*t+s[3]*n+s[6],this.y=s[1]*t+s[4]*n+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=rt(this.x,e.x,t.x),this.y=rt(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=rt(this.x,e,t),this.y=rt(this.y,e,t),this}clampLength(e,t){const n=this.length();return this.divideScalar(n||1).multiplyScalar(rt(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){const t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;const n=this.dot(e)/t;return Math.acos(rt(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){const t=this.x-e.x,n=this.y-e.y;return t*t+n*n}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){const n=Math.cos(t),s=Math.sin(t),r=this.x-e.x,a=this.y-e.y;return this.x=r*n-a*s+e.x,this.y=r*s+a*n+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}}class Es{constructor(e=0,t=0,n=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=n,this._w=s}static slerpFlat(e,t,n,s,r,a,o){let c=n[s+0],l=n[s+1],h=n[s+2],f=n[s+3];const d=r[a+0],u=r[a+1],p=r[a+2],x=r[a+3];if(o===0){e[t+0]=c,e[t+1]=l,e[t+2]=h,e[t+3]=f;return}if(o===1){e[t+0]=d,e[t+1]=u,e[t+2]=p,e[t+3]=x;return}if(f!==x||c!==d||l!==u||h!==p){let g=1-o;const m=c*d+l*u+h*p+f*x,M=m>=0?1:-1,v=1-m*m;if(v>Number.EPSILON){const R=Math.sqrt(v),T=Math.atan2(R,m*M);g=Math.sin(g*T)/R,o=Math.sin(o*T)/R}const _=o*M;if(c=c*g+d*_,l=l*g+u*_,h=h*g+p*_,f=f*g+x*_,g===1-o){const R=1/Math.sqrt(c*c+l*l+h*h+f*f);c*=R,l*=R,h*=R,f*=R}}e[t]=c,e[t+1]=l,e[t+2]=h,e[t+3]=f}static multiplyQuaternionsFlat(e,t,n,s,r,a){const o=n[s],c=n[s+1],l=n[s+2],h=n[s+3],f=r[a],d=r[a+1],u=r[a+2],p=r[a+3];return e[t]=o*p+h*f+c*u-l*d,e[t+1]=c*p+h*d+l*f-o*u,e[t+2]=l*p+h*u+o*d-c*f,e[t+3]=h*p-o*f-c*d-l*u,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,n,s){return this._x=e,this._y=t,this._z=n,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){const n=e._x,s=e._y,r=e._z,a=e._order,o=Math.cos,c=Math.sin,l=o(n/2),h=o(s/2),f=o(r/2),d=c(n/2),u=c(s/2),p=c(r/2);switch(a){case"XYZ":this._x=d*h*f+l*u*p,this._y=l*u*f-d*h*p,this._z=l*h*p+d*u*f,this._w=l*h*f-d*u*p;break;case"YXZ":this._x=d*h*f+l*u*p,this._y=l*u*f-d*h*p,this._z=l*h*p-d*u*f,this._w=l*h*f+d*u*p;break;case"ZXY":this._x=d*h*f-l*u*p,this._y=l*u*f+d*h*p,this._z=l*h*p+d*u*f,this._w=l*h*f-d*u*p;break;case"ZYX":this._x=d*h*f-l*u*p,this._y=l*u*f+d*h*p,this._z=l*h*p-d*u*f,this._w=l*h*f+d*u*p;break;case"YZX":this._x=d*h*f+l*u*p,this._y=l*u*f+d*h*p,this._z=l*h*p-d*u*f,this._w=l*h*f-d*u*p;break;case"XZY":this._x=d*h*f-l*u*p,this._y=l*u*f-d*h*p,this._z=l*h*p+d*u*f,this._w=l*h*f+d*u*p;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+a)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){const n=t/2,s=Math.sin(n);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(e){const t=e.elements,n=t[0],s=t[4],r=t[8],a=t[1],o=t[5],c=t[9],l=t[2],h=t[6],f=t[10],d=n+o+f;if(d>0){const u=.5/Math.sqrt(d+1);this._w=.25/u,this._x=(h-c)*u,this._y=(r-l)*u,this._z=(a-s)*u}else if(n>o&&n>f){const u=2*Math.sqrt(1+n-o-f);this._w=(h-c)/u,this._x=.25*u,this._y=(s+a)/u,this._z=(r+l)/u}else if(o>f){const u=2*Math.sqrt(1+o-n-f);this._w=(r-l)/u,this._x=(s+a)/u,this._y=.25*u,this._z=(c+h)/u}else{const u=2*Math.sqrt(1+f-n-o);this._w=(a-s)/u,this._x=(r+l)/u,this._y=(c+h)/u,this._z=.25*u}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let n=e.dot(t)+1;return n<1e-8?(n=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=n):(this._x=0,this._y=-e.z,this._z=e.y,this._w=n)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=n),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(rt(this.dot(e),-1,1)))}rotateTowards(e,t){const n=this.angleTo(e);if(n===0)return this;const s=Math.min(1,t/n);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){const n=e._x,s=e._y,r=e._z,a=e._w,o=t._x,c=t._y,l=t._z,h=t._w;return this._x=n*h+a*o+s*l-r*c,this._y=s*h+a*c+r*o-n*l,this._z=r*h+a*l+n*c-s*o,this._w=a*h-n*o-s*c-r*l,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);const n=this._x,s=this._y,r=this._z,a=this._w;let o=a*e._w+n*e._x+s*e._y+r*e._z;if(o<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,o=-o):this.copy(e),o>=1)return this._w=a,this._x=n,this._y=s,this._z=r,this;const c=1-o*o;if(c<=Number.EPSILON){const u=1-t;return this._w=u*a+t*this._w,this._x=u*n+t*this._x,this._y=u*s+t*this._y,this._z=u*r+t*this._z,this.normalize(),this}const l=Math.sqrt(c),h=Math.atan2(l,o),f=Math.sin((1-t)*h)/l,d=Math.sin(t*h)/l;return this._w=a*f+this._w*d,this._x=n*f+this._x*d,this._y=s*f+this._y*d,this._z=r*f+this._z*d,this._onChangeCallback(),this}slerpQuaternions(e,t,n){return this.copy(e).slerp(t,n)}random(){const e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),n=Math.random(),s=Math.sqrt(1-n),r=Math.sqrt(n);return this.set(s*Math.sin(e),s*Math.cos(e),r*Math.sin(t),r*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}}class N{constructor(e=0,t=0,n=0){N.prototype.isVector3=!0,this.x=e,this.y=t,this.z=n}set(e,t,n){return n===void 0&&(n=this.z),this.x=e,this.y=t,this.z=n,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(Il.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(Il.setFromAxisAngle(e,t))}applyMatrix3(e){const t=this.x,n=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*n+r[6]*s,this.y=r[1]*t+r[4]*n+r[7]*s,this.z=r[2]*t+r[5]*n+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){const t=this.x,n=this.y,s=this.z,r=e.elements,a=1/(r[3]*t+r[7]*n+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*n+r[8]*s+r[12])*a,this.y=(r[1]*t+r[5]*n+r[9]*s+r[13])*a,this.z=(r[2]*t+r[6]*n+r[10]*s+r[14])*a,this}applyQuaternion(e){const t=this.x,n=this.y,s=this.z,r=e.x,a=e.y,o=e.z,c=e.w,l=2*(a*s-o*n),h=2*(o*t-r*s),f=2*(r*n-a*t);return this.x=t+c*l+a*f-o*h,this.y=n+c*h+o*l-r*f,this.z=s+c*f+r*h-a*l,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){const t=this.x,n=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*n+r[8]*s,this.y=r[1]*t+r[5]*n+r[9]*s,this.z=r[2]*t+r[6]*n+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=rt(this.x,e.x,t.x),this.y=rt(this.y,e.y,t.y),this.z=rt(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=rt(this.x,e,t),this.y=rt(this.y,e,t),this.z=rt(this.z,e,t),this}clampLength(e,t){const n=this.length();return this.divideScalar(n||1).multiplyScalar(rt(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){const n=e.x,s=e.y,r=e.z,a=t.x,o=t.y,c=t.z;return this.x=s*c-r*o,this.y=r*a-n*c,this.z=n*o-s*a,this}projectOnVector(e){const t=e.lengthSq();if(t===0)return this.set(0,0,0);const n=e.dot(this)/t;return this.copy(e).multiplyScalar(n)}projectOnPlane(e){return ca.copy(this).projectOnVector(e),this.sub(ca)}reflect(e){return this.sub(ca.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){const t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;const n=this.dot(e)/t;return Math.acos(rt(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){const t=this.x-e.x,n=this.y-e.y,s=this.z-e.z;return t*t+n*n+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,n){const s=Math.sin(t)*e;return this.x=s*Math.sin(n),this.y=Math.cos(t)*e,this.z=s*Math.cos(n),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,n){return this.x=e*Math.sin(t),this.y=n,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){const t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){const t=this.setFromMatrixColumn(e,0).length(),n=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=n,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){const e=Math.random()*Math.PI*2,t=Math.random()*2-1,n=Math.sqrt(1-t*t);return this.x=n*Math.cos(e),this.y=t,this.z=n*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}}const ca=new N,Il=new Es;class Ze{constructor(e,t,n,s,r,a,o,c,l){Ze.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,n,s,r,a,o,c,l)}set(e,t,n,s,r,a,o,c,l){const h=this.elements;return h[0]=e,h[1]=s,h[2]=o,h[3]=t,h[4]=r,h[5]=c,h[6]=n,h[7]=a,h[8]=l,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){const t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],this}extractBasis(e,t,n){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(e){const t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){const n=e.elements,s=t.elements,r=this.elements,a=n[0],o=n[3],c=n[6],l=n[1],h=n[4],f=n[7],d=n[2],u=n[5],p=n[8],x=s[0],g=s[3],m=s[6],M=s[1],v=s[4],_=s[7],R=s[2],T=s[5],C=s[8];return r[0]=a*x+o*M+c*R,r[3]=a*g+o*v+c*T,r[6]=a*m+o*_+c*C,r[1]=l*x+h*M+f*R,r[4]=l*g+h*v+f*T,r[7]=l*m+h*_+f*C,r[2]=d*x+u*M+p*R,r[5]=d*g+u*v+p*T,r[8]=d*m+u*_+p*C,this}multiplyScalar(e){const t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){const e=this.elements,t=e[0],n=e[1],s=e[2],r=e[3],a=e[4],o=e[5],c=e[6],l=e[7],h=e[8];return t*a*h-t*o*l-n*r*h+n*o*c+s*r*l-s*a*c}invert(){const e=this.elements,t=e[0],n=e[1],s=e[2],r=e[3],a=e[4],o=e[5],c=e[6],l=e[7],h=e[8],f=h*a-o*l,d=o*c-h*r,u=l*r-a*c,p=t*f+n*d+s*u;if(p===0)return this.set(0,0,0,0,0,0,0,0,0);const x=1/p;return e[0]=f*x,e[1]=(s*l-h*n)*x,e[2]=(o*n-s*a)*x,e[3]=d*x,e[4]=(h*t-s*c)*x,e[5]=(s*r-o*t)*x,e[6]=u*x,e[7]=(n*c-l*t)*x,e[8]=(a*t-n*r)*x,this}transpose(){let e;const t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){const t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,n,s,r,a,o){const c=Math.cos(r),l=Math.sin(r);return this.set(n*c,n*l,-n*(c*a+l*o)+a+e,-s*l,s*c,-s*(-l*a+c*o)+o+t,0,0,1),this}scale(e,t){return this.premultiply(ha.makeScale(e,t)),this}rotate(e){return this.premultiply(ha.makeRotation(-e)),this}translate(e,t){return this.premultiply(ha.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){const t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,n,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){const t=this.elements,n=e.elements;for(let s=0;s<9;s++)if(t[s]!==n[s])return!1;return!0}fromArray(e,t=0){for(let n=0;n<9;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){const n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e}clone(){return new this.constructor().fromArray(this.elements)}}const ha=new Ze;function dh(i){for(let e=i.length-1;e>=0;--e)if(i[e]>=65535)return!0;return!1}function Yr(i){return document.createElementNS("http://www.w3.org/1999/xhtml",i)}function $d(){const i=Yr("canvas");return i.style.display="block",i}const Dl={};function Js(i){i in Dl||(Dl[i]=!0,console.warn(i))}function Yd(i,e,t){return new Promise(function(n,s){function r(){switch(i.clientWaitSync(e,i.SYNC_FLUSH_COMMANDS_BIT,0)){case i.WAIT_FAILED:s();break;case i.TIMEOUT_EXPIRED:setTimeout(r,t);break;default:n()}}setTimeout(r,t)})}const Ul=new Ze().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),Nl=new Ze().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function Kd(){const i={enabled:!0,workingColorSpace:ys,spaces:{},convert:function(s,r,a){return this.enabled===!1||r===a||!r||!a||(this.spaces[r].transfer===mt&&(s.r=Yn(s.r),s.g=Yn(s.g),s.b=Yn(s.b)),this.spaces[r].primaries!==this.spaces[a].primaries&&(s.applyMatrix3(this.spaces[r].toXYZ),s.applyMatrix3(this.spaces[a].fromXYZ)),this.spaces[a].transfer===mt&&(s.r=ps(s.r),s.g=ps(s.g),s.b=ps(s.b))),s},workingToColorSpace:function(s,r){return this.convert(s,this.workingColorSpace,r)},colorSpaceToWorking:function(s,r){return this.convert(s,r,this.workingColorSpace)},getPrimaries:function(s){return this.spaces[s].primaries},getTransfer:function(s){return s===hi?Xr:this.spaces[s].transfer},getToneMappingMode:function(s){return this.spaces[s].outputColorSpaceConfig.toneMappingMode||"standard"},getLuminanceCoefficients:function(s,r=this.workingColorSpace){return s.fromArray(this.spaces[r].luminanceCoefficients)},define:function(s){Object.assign(this.spaces,s)},_getMatrix:function(s,r,a){return s.copy(this.spaces[r].toXYZ).multiply(this.spaces[a].fromXYZ)},_getDrawingBufferColorSpace:function(s){return this.spaces[s].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(s=this.workingColorSpace){return this.spaces[s].workingColorSpaceConfig.unpackColorSpace},fromWorkingColorSpace:function(s,r){return Js("THREE.ColorManagement: .fromWorkingColorSpace() has been renamed to .workingToColorSpace()."),i.workingToColorSpace(s,r)},toWorkingColorSpace:function(s,r){return Js("THREE.ColorManagement: .toWorkingColorSpace() has been renamed to .colorSpaceToWorking()."),i.colorSpaceToWorking(s,r)}},e=[.64,.33,.3,.6,.15,.06],t=[.2126,.7152,.0722],n=[.3127,.329];return i.define({[ys]:{primaries:e,whitePoint:n,transfer:Xr,toXYZ:Ul,fromXYZ:Nl,luminanceCoefficients:t,workingColorSpaceConfig:{unpackColorSpace:Jt},outputColorSpaceConfig:{drawingBufferColorSpace:Jt}},[Jt]:{primaries:e,whitePoint:n,transfer:mt,toXYZ:Ul,fromXYZ:Nl,luminanceCoefficients:t,outputColorSpaceConfig:{drawingBufferColorSpace:Jt}}}),i}const ct=Kd();function Yn(i){return i<.04045?i*.0773993808:Math.pow(i*.9478672986+.0521327014,2.4)}function ps(i){return i<.0031308?i*12.92:1.055*Math.pow(i,.41666)-.055}let Wi;class jd{static getDataURL(e,t="image/png"){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let n;if(e instanceof HTMLCanvasElement)n=e;else{Wi===void 0&&(Wi=Yr("canvas")),Wi.width=e.width,Wi.height=e.height;const s=Wi.getContext("2d");e instanceof ImageData?s.putImageData(e,0,0):s.drawImage(e,0,0,e.width,e.height),n=Wi}return n.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){const t=Yr("canvas");t.width=e.width,t.height=e.height;const n=t.getContext("2d");n.drawImage(e,0,0,e.width,e.height);const s=n.getImageData(0,0,e.width,e.height),r=s.data;for(let a=0;a<r.length;a++)r[a]=Yn(r[a]/255)*255;return n.putImageData(s,0,0),t}else if(e.data){const t=e.data.slice(0);for(let n=0;n<t.length;n++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[n]=Math.floor(Yn(t[n]/255)*255):t[n]=Yn(t[n]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}}let Zd=0;class tl{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:Zd++}),this.uuid=tr(),this.data=e,this.dataReady=!0,this.version=0}getSize(e){const t=this.data;return typeof HTMLVideoElement<"u"&&t instanceof HTMLVideoElement?e.set(t.videoWidth,t.videoHeight,0):t instanceof VideoFrame?e.set(t.displayHeight,t.displayWidth,0):t!==null?e.set(t.width,t.height,t.depth||0):e.set(0,0,0),e}set needsUpdate(e){e===!0&&this.version++}toJSON(e){const t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];const n={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let a=0,o=s.length;a<o;a++)s[a].isDataTexture?r.push(da(s[a].image)):r.push(da(s[a]))}else r=da(s);n.url=r}return t||(e.images[this.uuid]=n),n}}function da(i){return typeof HTMLImageElement<"u"&&i instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&i instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&i instanceof ImageBitmap?jd.getDataURL(i):i.data?{data:Array.from(i.data),width:i.width,height:i.height,type:i.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}let Jd=0;const ua=new N;class Kt extends Ss{constructor(e=Kt.DEFAULT_IMAGE,t=Kt.DEFAULT_MAPPING,n=Ii,s=Ii,r=Pn,a=Di,o=vn,c=Un,l=Kt.DEFAULT_ANISOTROPY,h=hi){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Jd++}),this.uuid=tr(),this.name="",this.source=new tl(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=n,this.wrapT=s,this.magFilter=r,this.minFilter=a,this.anisotropy=l,this.format=o,this.internalFormat=null,this.type=c,this.offset=new tt(0,0),this.repeat=new tt(1,1),this.center=new tt(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new Ze,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=h,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(e&&e.depth&&e.depth>1),this.pmremVersion=0}get width(){return this.source.getSize(ua).x}get height(){return this.source.getSize(ua).y}get depth(){return this.source.getSize(ua).z}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.isArrayTexture=e.isArrayTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}setValues(e){for(const t in e){const n=e[t];if(n===void 0){console.warn(`THREE.Texture.setValues(): parameter '${t}' has value of undefined.`);continue}const s=this[t];if(s===void 0){console.warn(`THREE.Texture.setValues(): property '${t}' does not exist.`);continue}s&&n&&s.isVector2&&n.isVector2||s&&n&&s.isVector3&&n.isVector3||s&&n&&s.isMatrix3&&n.isMatrix3?s.copy(n):this[t]=n}}toJSON(e){const t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];const n={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(n.userData=this.userData),t||(e.textures[this.uuid]=n),n}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==th)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case ro:e.x=e.x-Math.floor(e.x);break;case Ii:e.x=e.x<0?0:1;break;case ao:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case ro:e.y=e.y-Math.floor(e.y);break;case Ii:e.y=e.y<0?0:1;break;case ao:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}}Kt.DEFAULT_IMAGE=null;Kt.DEFAULT_MAPPING=th;Kt.DEFAULT_ANISOTROPY=1;class Ct{constructor(e=0,t=0,n=0,s=1){Ct.prototype.isVector4=!0,this.x=e,this.y=t,this.z=n,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,n,s){return this.x=e,this.y=t,this.z=n,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){const t=this.x,n=this.y,s=this.z,r=this.w,a=e.elements;return this.x=a[0]*t+a[4]*n+a[8]*s+a[12]*r,this.y=a[1]*t+a[5]*n+a[9]*s+a[13]*r,this.z=a[2]*t+a[6]*n+a[10]*s+a[14]*r,this.w=a[3]*t+a[7]*n+a[11]*s+a[15]*r,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);const t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,n,s,r;const c=e.elements,l=c[0],h=c[4],f=c[8],d=c[1],u=c[5],p=c[9],x=c[2],g=c[6],m=c[10];if(Math.abs(h-d)<.01&&Math.abs(f-x)<.01&&Math.abs(p-g)<.01){if(Math.abs(h+d)<.1&&Math.abs(f+x)<.1&&Math.abs(p+g)<.1&&Math.abs(l+u+m-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;const v=(l+1)/2,_=(u+1)/2,R=(m+1)/2,T=(h+d)/4,C=(f+x)/4,L=(p+g)/4;return v>_&&v>R?v<.01?(n=0,s=.707106781,r=.707106781):(n=Math.sqrt(v),s=T/n,r=C/n):_>R?_<.01?(n=.707106781,s=0,r=.707106781):(s=Math.sqrt(_),n=T/s,r=L/s):R<.01?(n=.707106781,s=.707106781,r=0):(r=Math.sqrt(R),n=C/r,s=L/r),this.set(n,s,r,t),this}let M=Math.sqrt((g-p)*(g-p)+(f-x)*(f-x)+(d-h)*(d-h));return Math.abs(M)<.001&&(M=1),this.x=(g-p)/M,this.y=(f-x)/M,this.z=(d-h)/M,this.w=Math.acos((l+u+m-1)/2),this}setFromMatrixPosition(e){const t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=rt(this.x,e.x,t.x),this.y=rt(this.y,e.y,t.y),this.z=rt(this.z,e.z,t.z),this.w=rt(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=rt(this.x,e,t),this.y=rt(this.y,e,t),this.z=rt(this.z,e,t),this.w=rt(this.w,e,t),this}clampLength(e,t){const n=this.length();return this.divideScalar(n||1).multiplyScalar(rt(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this.w=e.w+(t.w-e.w)*n,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}}class Qd extends Ss{constructor(e=1,t=1,n={}){super(),n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:Pn,depthBuffer:!0,stencilBuffer:!1,resolveDepthBuffer:!0,resolveStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1},n),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=n.depth,this.scissor=new Ct(0,0,e,t),this.scissorTest=!1,this.viewport=new Ct(0,0,e,t);const s={width:e,height:t,depth:n.depth},r=new Kt(s);this.textures=[];const a=n.count;for(let o=0;o<a;o++)this.textures[o]=r.clone(),this.textures[o].isRenderTargetTexture=!0,this.textures[o].renderTarget=this;this._setTextureOptions(n),this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples,this.multiview=n.multiview}_setTextureOptions(e={}){const t={minFilter:Pn,generateMipmaps:!1,flipY:!1,internalFormat:null};e.mapping!==void 0&&(t.mapping=e.mapping),e.wrapS!==void 0&&(t.wrapS=e.wrapS),e.wrapT!==void 0&&(t.wrapT=e.wrapT),e.wrapR!==void 0&&(t.wrapR=e.wrapR),e.magFilter!==void 0&&(t.magFilter=e.magFilter),e.minFilter!==void 0&&(t.minFilter=e.minFilter),e.format!==void 0&&(t.format=e.format),e.type!==void 0&&(t.type=e.type),e.anisotropy!==void 0&&(t.anisotropy=e.anisotropy),e.colorSpace!==void 0&&(t.colorSpace=e.colorSpace),e.flipY!==void 0&&(t.flipY=e.flipY),e.generateMipmaps!==void 0&&(t.generateMipmaps=e.generateMipmaps),e.internalFormat!==void 0&&(t.internalFormat=e.internalFormat);for(let n=0;n<this.textures.length;n++)this.textures[n].setValues(t)}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&(this._depthTexture.renderTarget=null),e!==null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,n=1){if(this.width!==e||this.height!==t||this.depth!==n){this.width=e,this.height=t,this.depth=n;for(let s=0,r=this.textures.length;s<r;s++)this.textures[s].image.width=e,this.textures[s].image.height=t,this.textures[s].image.depth=n,this.textures[s].isArrayTexture=this.textures[s].image.depth>1;this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,n=e.textures.length;t<n;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;const s=Object.assign({},e.textures[t].image);this.textures[t].source=new tl(s)}return this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}}class zi extends Qd{constructor(e=1,t=1,n={}){super(e,t,n),this.isWebGLRenderTarget=!0}}class uh extends Kt{constructor(e=null,t=1,n=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:n,depth:s},this.magFilter=rn,this.minFilter=rn,this.wrapR=Ii,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}}class eu extends Kt{constructor(e=null,t=1,n=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:n,depth:s},this.magFilter=rn,this.minFilter=rn,this.wrapR=Ii,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}}class ki{constructor(e=new N(1/0,1/0,1/0),t=new N(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t+=3)this.expandByPoint(pn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,n=e.count;t<n;t++)this.expandByPoint(pn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){const n=pn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(n),this.max.copy(e).add(n),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);const n=e.geometry;if(n!==void 0){const r=n.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0)for(let a=0,o=r.count;a<o;a++)e.isMesh===!0?e.getVertexPosition(a,pn):pn.fromBufferAttribute(r,a),pn.applyMatrix4(e.matrixWorld),this.expandByPoint(pn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),ur.copy(e.boundingBox)):(n.boundingBox===null&&n.computeBoundingBox(),ur.copy(n.boundingBox)),ur.applyMatrix4(e.matrixWorld),this.union(ur)}const s=e.children;for(let r=0,a=s.length;r<a;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return this.clampPoint(e.center,pn),pn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,n;return e.normal.x>0?(t=e.normal.x*this.min.x,n=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,n=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,n+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,n+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,n+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,n+=e.normal.z*this.min.z),t<=-e.constant&&n>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(Us),fr.subVectors(this.max,Us),Xi.subVectors(e.a,Us),qi.subVectors(e.b,Us),$i.subVectors(e.c,Us),ei.subVectors(qi,Xi),ti.subVectors($i,qi),Mi.subVectors(Xi,$i);let t=[0,-ei.z,ei.y,0,-ti.z,ti.y,0,-Mi.z,Mi.y,ei.z,0,-ei.x,ti.z,0,-ti.x,Mi.z,0,-Mi.x,-ei.y,ei.x,0,-ti.y,ti.x,0,-Mi.y,Mi.x,0];return!fa(t,Xi,qi,$i,fr)||(t=[1,0,0,0,1,0,0,0,1],!fa(t,Xi,qi,$i,fr))?!1:(pr.crossVectors(ei,ti),t=[pr.x,pr.y,pr.z],fa(t,Xi,qi,$i,fr))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,pn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(pn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(Bn[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),Bn[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),Bn[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),Bn[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),Bn[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),Bn[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),Bn[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),Bn[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(Bn),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(e){return this.min.fromArray(e.min),this.max.fromArray(e.max),this}}const Bn=[new N,new N,new N,new N,new N,new N,new N,new N],pn=new N,ur=new ki,Xi=new N,qi=new N,$i=new N,ei=new N,ti=new N,Mi=new N,Us=new N,fr=new N,pr=new N,bi=new N;function fa(i,e,t,n,s){for(let r=0,a=i.length-3;r<=a;r+=3){bi.fromArray(i,r);const o=s.x*Math.abs(bi.x)+s.y*Math.abs(bi.y)+s.z*Math.abs(bi.z),c=e.dot(bi),l=t.dot(bi),h=n.dot(bi);if(Math.max(-Math.max(c,l,h),Math.min(c,l,h))>o)return!1}return!0}const tu=new ki,Ns=new N,pa=new N;class Bi{constructor(e=new N,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){const n=this.center;t!==void 0?n.copy(t):tu.setFromPoints(e).getCenter(n);let s=0;for(let r=0,a=e.length;r<a;r++)s=Math.max(s,n.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){const t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){const n=this.center.distanceToSquared(e);return t.copy(e),n>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;Ns.subVectors(e,this.center);const t=Ns.lengthSq();if(t>this.radius*this.radius){const n=Math.sqrt(t),s=(n-this.radius)*.5;this.center.addScaledVector(Ns,s/n),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(pa.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(Ns.copy(e.center).add(pa)),this.expandByPoint(Ns.copy(e.center).sub(pa))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(e){return this.radius=e.radius,this.center.fromArray(e.center),this}}const Hn=new N,ma=new N,mr=new N,ni=new N,ga=new N,gr=new N,xa=new N;class nl{constructor(e=new N,t=new N(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,Hn)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);const n=t.dot(this.direction);return n<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){const t=Hn.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(Hn.copy(this.origin).addScaledVector(this.direction,t),Hn.distanceToSquared(e))}distanceSqToSegment(e,t,n,s){ma.copy(e).add(t).multiplyScalar(.5),mr.copy(t).sub(e).normalize(),ni.copy(this.origin).sub(ma);const r=e.distanceTo(t)*.5,a=-this.direction.dot(mr),o=ni.dot(this.direction),c=-ni.dot(mr),l=ni.lengthSq(),h=Math.abs(1-a*a);let f,d,u,p;if(h>0)if(f=a*c-o,d=a*o-c,p=r*h,f>=0)if(d>=-p)if(d<=p){const x=1/h;f*=x,d*=x,u=f*(f+a*d+2*o)+d*(a*f+d+2*c)+l}else d=r,f=Math.max(0,-(a*d+o)),u=-f*f+d*(d+2*c)+l;else d=-r,f=Math.max(0,-(a*d+o)),u=-f*f+d*(d+2*c)+l;else d<=-p?(f=Math.max(0,-(-a*r+o)),d=f>0?-r:Math.min(Math.max(-r,-c),r),u=-f*f+d*(d+2*c)+l):d<=p?(f=0,d=Math.min(Math.max(-r,-c),r),u=d*(d+2*c)+l):(f=Math.max(0,-(a*r+o)),d=f>0?r:Math.min(Math.max(-r,-c),r),u=-f*f+d*(d+2*c)+l);else d=a>0?-r:r,f=Math.max(0,-(a*d+o)),u=-f*f+d*(d+2*c)+l;return n&&n.copy(this.origin).addScaledVector(this.direction,f),s&&s.copy(ma).addScaledVector(mr,d),u}intersectSphere(e,t){Hn.subVectors(e.center,this.origin);const n=Hn.dot(this.direction),s=Hn.dot(Hn)-n*n,r=e.radius*e.radius;if(s>r)return null;const a=Math.sqrt(r-s),o=n-a,c=n+a;return c<0?null:o<0?this.at(c,t):this.at(o,t)}intersectsSphere(e){return e.radius<0?!1:this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){const t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;const n=-(this.origin.dot(e.normal)+e.constant)/t;return n>=0?n:null}intersectPlane(e,t){const n=this.distanceToPlane(e);return n===null?null:this.at(n,t)}intersectsPlane(e){const t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let n,s,r,a,o,c;const l=1/this.direction.x,h=1/this.direction.y,f=1/this.direction.z,d=this.origin;return l>=0?(n=(e.min.x-d.x)*l,s=(e.max.x-d.x)*l):(n=(e.max.x-d.x)*l,s=(e.min.x-d.x)*l),h>=0?(r=(e.min.y-d.y)*h,a=(e.max.y-d.y)*h):(r=(e.max.y-d.y)*h,a=(e.min.y-d.y)*h),n>a||r>s||((r>n||isNaN(n))&&(n=r),(a<s||isNaN(s))&&(s=a),f>=0?(o=(e.min.z-d.z)*f,c=(e.max.z-d.z)*f):(o=(e.max.z-d.z)*f,c=(e.min.z-d.z)*f),n>c||o>s)||((o>n||n!==n)&&(n=o),(c<s||s!==s)&&(s=c),s<0)?null:this.at(n>=0?n:s,t)}intersectsBox(e){return this.intersectBox(e,Hn)!==null}intersectTriangle(e,t,n,s,r){ga.subVectors(t,e),gr.subVectors(n,e),xa.crossVectors(ga,gr);let a=this.direction.dot(xa),o;if(a>0){if(s)return null;o=1}else if(a<0)o=-1,a=-a;else return null;ni.subVectors(this.origin,e);const c=o*this.direction.dot(gr.crossVectors(ni,gr));if(c<0)return null;const l=o*this.direction.dot(ga.cross(ni));if(l<0||c+l>a)return null;const h=-o*ni.dot(xa);return h<0?null:this.at(h/a,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}}class ut{constructor(e,t,n,s,r,a,o,c,l,h,f,d,u,p,x,g){ut.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,n,s,r,a,o,c,l,h,f,d,u,p,x,g)}set(e,t,n,s,r,a,o,c,l,h,f,d,u,p,x,g){const m=this.elements;return m[0]=e,m[4]=t,m[8]=n,m[12]=s,m[1]=r,m[5]=a,m[9]=o,m[13]=c,m[2]=l,m[6]=h,m[10]=f,m[14]=d,m[3]=u,m[7]=p,m[11]=x,m[15]=g,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new ut().fromArray(this.elements)}copy(e){const t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],t[9]=n[9],t[10]=n[10],t[11]=n[11],t[12]=n[12],t[13]=n[13],t[14]=n[14],t[15]=n[15],this}copyPosition(e){const t=this.elements,n=e.elements;return t[12]=n[12],t[13]=n[13],t[14]=n[14],this}setFromMatrix3(e){const t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,n){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this}makeBasis(e,t,n){return this.set(e.x,t.x,n.x,0,e.y,t.y,n.y,0,e.z,t.z,n.z,0,0,0,0,1),this}extractRotation(e){const t=this.elements,n=e.elements,s=1/Yi.setFromMatrixColumn(e,0).length(),r=1/Yi.setFromMatrixColumn(e,1).length(),a=1/Yi.setFromMatrixColumn(e,2).length();return t[0]=n[0]*s,t[1]=n[1]*s,t[2]=n[2]*s,t[3]=0,t[4]=n[4]*r,t[5]=n[5]*r,t[6]=n[6]*r,t[7]=0,t[8]=n[8]*a,t[9]=n[9]*a,t[10]=n[10]*a,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){const t=this.elements,n=e.x,s=e.y,r=e.z,a=Math.cos(n),o=Math.sin(n),c=Math.cos(s),l=Math.sin(s),h=Math.cos(r),f=Math.sin(r);if(e.order==="XYZ"){const d=a*h,u=a*f,p=o*h,x=o*f;t[0]=c*h,t[4]=-c*f,t[8]=l,t[1]=u+p*l,t[5]=d-x*l,t[9]=-o*c,t[2]=x-d*l,t[6]=p+u*l,t[10]=a*c}else if(e.order==="YXZ"){const d=c*h,u=c*f,p=l*h,x=l*f;t[0]=d+x*o,t[4]=p*o-u,t[8]=a*l,t[1]=a*f,t[5]=a*h,t[9]=-o,t[2]=u*o-p,t[6]=x+d*o,t[10]=a*c}else if(e.order==="ZXY"){const d=c*h,u=c*f,p=l*h,x=l*f;t[0]=d-x*o,t[4]=-a*f,t[8]=p+u*o,t[1]=u+p*o,t[5]=a*h,t[9]=x-d*o,t[2]=-a*l,t[6]=o,t[10]=a*c}else if(e.order==="ZYX"){const d=a*h,u=a*f,p=o*h,x=o*f;t[0]=c*h,t[4]=p*l-u,t[8]=d*l+x,t[1]=c*f,t[5]=x*l+d,t[9]=u*l-p,t[2]=-l,t[6]=o*c,t[10]=a*c}else if(e.order==="YZX"){const d=a*c,u=a*l,p=o*c,x=o*l;t[0]=c*h,t[4]=x-d*f,t[8]=p*f+u,t[1]=f,t[5]=a*h,t[9]=-o*h,t[2]=-l*h,t[6]=u*f+p,t[10]=d-x*f}else if(e.order==="XZY"){const d=a*c,u=a*l,p=o*c,x=o*l;t[0]=c*h,t[4]=-f,t[8]=l*h,t[1]=d*f+x,t[5]=a*h,t[9]=u*f-p,t[2]=p*f-u,t[6]=o*h,t[10]=x*f+d}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(nu,e,iu)}lookAt(e,t,n){const s=this.elements;return tn.subVectors(e,t),tn.lengthSq()===0&&(tn.z=1),tn.normalize(),ii.crossVectors(n,tn),ii.lengthSq()===0&&(Math.abs(n.z)===1?tn.x+=1e-4:tn.z+=1e-4,tn.normalize(),ii.crossVectors(n,tn)),ii.normalize(),xr.crossVectors(tn,ii),s[0]=ii.x,s[4]=xr.x,s[8]=tn.x,s[1]=ii.y,s[5]=xr.y,s[9]=tn.y,s[2]=ii.z,s[6]=xr.z,s[10]=tn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){const n=e.elements,s=t.elements,r=this.elements,a=n[0],o=n[4],c=n[8],l=n[12],h=n[1],f=n[5],d=n[9],u=n[13],p=n[2],x=n[6],g=n[10],m=n[14],M=n[3],v=n[7],_=n[11],R=n[15],T=s[0],C=s[4],L=s[8],S=s[12],w=s[1],D=s[5],B=s[9],O=s[13],V=s[2],X=s[6],j=s[10],K=s[14],k=s[3],ie=s[7],le=s[11],z=s[15];return r[0]=a*T+o*w+c*V+l*k,r[4]=a*C+o*D+c*X+l*ie,r[8]=a*L+o*B+c*j+l*le,r[12]=a*S+o*O+c*K+l*z,r[1]=h*T+f*w+d*V+u*k,r[5]=h*C+f*D+d*X+u*ie,r[9]=h*L+f*B+d*j+u*le,r[13]=h*S+f*O+d*K+u*z,r[2]=p*T+x*w+g*V+m*k,r[6]=p*C+x*D+g*X+m*ie,r[10]=p*L+x*B+g*j+m*le,r[14]=p*S+x*O+g*K+m*z,r[3]=M*T+v*w+_*V+R*k,r[7]=M*C+v*D+_*X+R*ie,r[11]=M*L+v*B+_*j+R*le,r[15]=M*S+v*O+_*K+R*z,this}multiplyScalar(e){const t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){const e=this.elements,t=e[0],n=e[4],s=e[8],r=e[12],a=e[1],o=e[5],c=e[9],l=e[13],h=e[2],f=e[6],d=e[10],u=e[14],p=e[3],x=e[7],g=e[11],m=e[15];return p*(+r*c*f-s*l*f-r*o*d+n*l*d+s*o*u-n*c*u)+x*(+t*c*u-t*l*d+r*a*d-s*a*u+s*l*h-r*c*h)+g*(+t*l*f-t*o*u-r*a*f+n*a*u+r*o*h-n*l*h)+m*(-s*o*h-t*c*f+t*o*d+s*a*f-n*a*d+n*c*h)}transpose(){const e=this.elements;let t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,n){const s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=n),this}invert(){const e=this.elements,t=e[0],n=e[1],s=e[2],r=e[3],a=e[4],o=e[5],c=e[6],l=e[7],h=e[8],f=e[9],d=e[10],u=e[11],p=e[12],x=e[13],g=e[14],m=e[15],M=f*g*l-x*d*l+x*c*u-o*g*u-f*c*m+o*d*m,v=p*d*l-h*g*l-p*c*u+a*g*u+h*c*m-a*d*m,_=h*x*l-p*f*l+p*o*u-a*x*u-h*o*m+a*f*m,R=p*f*c-h*x*c-p*o*d+a*x*d+h*o*g-a*f*g,T=t*M+n*v+s*_+r*R;if(T===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);const C=1/T;return e[0]=M*C,e[1]=(x*d*r-f*g*r-x*s*u+n*g*u+f*s*m-n*d*m)*C,e[2]=(o*g*r-x*c*r+x*s*l-n*g*l-o*s*m+n*c*m)*C,e[3]=(f*c*r-o*d*r-f*s*l+n*d*l+o*s*u-n*c*u)*C,e[4]=v*C,e[5]=(h*g*r-p*d*r+p*s*u-t*g*u-h*s*m+t*d*m)*C,e[6]=(p*c*r-a*g*r-p*s*l+t*g*l+a*s*m-t*c*m)*C,e[7]=(a*d*r-h*c*r+h*s*l-t*d*l-a*s*u+t*c*u)*C,e[8]=_*C,e[9]=(p*f*r-h*x*r-p*n*u+t*x*u+h*n*m-t*f*m)*C,e[10]=(a*x*r-p*o*r+p*n*l-t*x*l-a*n*m+t*o*m)*C,e[11]=(h*o*r-a*f*r-h*n*l+t*f*l+a*n*u-t*o*u)*C,e[12]=R*C,e[13]=(h*x*s-p*f*s+p*n*d-t*x*d-h*n*g+t*f*g)*C,e[14]=(p*o*s-a*x*s-p*n*c+t*x*c+a*n*g-t*o*g)*C,e[15]=(a*f*s-h*o*s+h*n*c-t*f*c-a*n*d+t*o*d)*C,this}scale(e){const t=this.elements,n=e.x,s=e.y,r=e.z;return t[0]*=n,t[4]*=s,t[8]*=r,t[1]*=n,t[5]*=s,t[9]*=r,t[2]*=n,t[6]*=s,t[10]*=r,t[3]*=n,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){const e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],n=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,n,s))}makeTranslation(e,t,n){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,n,0,0,0,1),this}makeRotationX(e){const t=Math.cos(e),n=Math.sin(e);return this.set(1,0,0,0,0,t,-n,0,0,n,t,0,0,0,0,1),this}makeRotationY(e){const t=Math.cos(e),n=Math.sin(e);return this.set(t,0,n,0,0,1,0,0,-n,0,t,0,0,0,0,1),this}makeRotationZ(e){const t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,0,n,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){const n=Math.cos(t),s=Math.sin(t),r=1-n,a=e.x,o=e.y,c=e.z,l=r*a,h=r*o;return this.set(l*a+n,l*o-s*c,l*c+s*o,0,l*o+s*c,h*o+n,h*c-s*a,0,l*c-s*o,h*c+s*a,r*c*c+n,0,0,0,0,1),this}makeScale(e,t,n){return this.set(e,0,0,0,0,t,0,0,0,0,n,0,0,0,0,1),this}makeShear(e,t,n,s,r,a){return this.set(1,n,r,0,e,1,a,0,t,s,1,0,0,0,0,1),this}compose(e,t,n){const s=this.elements,r=t._x,a=t._y,o=t._z,c=t._w,l=r+r,h=a+a,f=o+o,d=r*l,u=r*h,p=r*f,x=a*h,g=a*f,m=o*f,M=c*l,v=c*h,_=c*f,R=n.x,T=n.y,C=n.z;return s[0]=(1-(x+m))*R,s[1]=(u+_)*R,s[2]=(p-v)*R,s[3]=0,s[4]=(u-_)*T,s[5]=(1-(d+m))*T,s[6]=(g+M)*T,s[7]=0,s[8]=(p+v)*C,s[9]=(g-M)*C,s[10]=(1-(d+x))*C,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,n){const s=this.elements;let r=Yi.set(s[0],s[1],s[2]).length();const a=Yi.set(s[4],s[5],s[6]).length(),o=Yi.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),e.x=s[12],e.y=s[13],e.z=s[14],mn.copy(this);const l=1/r,h=1/a,f=1/o;return mn.elements[0]*=l,mn.elements[1]*=l,mn.elements[2]*=l,mn.elements[4]*=h,mn.elements[5]*=h,mn.elements[6]*=h,mn.elements[8]*=f,mn.elements[9]*=f,mn.elements[10]*=f,t.setFromRotationMatrix(mn),n.x=r,n.y=a,n.z=o,this}makePerspective(e,t,n,s,r,a,o=In,c=!1){const l=this.elements,h=2*r/(t-e),f=2*r/(n-s),d=(t+e)/(t-e),u=(n+s)/(n-s);let p,x;if(c)p=r/(a-r),x=a*r/(a-r);else if(o===In)p=-(a+r)/(a-r),x=-2*a*r/(a-r);else if(o===qr)p=-a/(a-r),x=-a*r/(a-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+o);return l[0]=h,l[4]=0,l[8]=d,l[12]=0,l[1]=0,l[5]=f,l[9]=u,l[13]=0,l[2]=0,l[6]=0,l[10]=p,l[14]=x,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,n,s,r,a,o=In,c=!1){const l=this.elements,h=2/(t-e),f=2/(n-s),d=-(t+e)/(t-e),u=-(n+s)/(n-s);let p,x;if(c)p=1/(a-r),x=a/(a-r);else if(o===In)p=-2/(a-r),x=-(a+r)/(a-r);else if(o===qr)p=-1/(a-r),x=-r/(a-r);else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+o);return l[0]=h,l[4]=0,l[8]=0,l[12]=d,l[1]=0,l[5]=f,l[9]=0,l[13]=u,l[2]=0,l[6]=0,l[10]=p,l[14]=x,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){const t=this.elements,n=e.elements;for(let s=0;s<16;s++)if(t[s]!==n[s])return!1;return!0}fromArray(e,t=0){for(let n=0;n<16;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){const n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e[t+9]=n[9],e[t+10]=n[10],e[t+11]=n[11],e[t+12]=n[12],e[t+13]=n[13],e[t+14]=n[14],e[t+15]=n[15],e}}const Yi=new N,mn=new ut,nu=new N(0,0,0),iu=new N(1,1,1),ii=new N,xr=new N,tn=new N,zl=new ut,Fl=new Es;class Nn{constructor(e=0,t=0,n=0,s=Nn.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=n,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,n,s=this._order){return this._x=e,this._y=t,this._z=n,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,n=!0){const s=e.elements,r=s[0],a=s[4],o=s[8],c=s[1],l=s[5],h=s[9],f=s[2],d=s[6],u=s[10];switch(t){case"XYZ":this._y=Math.asin(rt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(-h,u),this._z=Math.atan2(-a,r)):(this._x=Math.atan2(d,l),this._z=0);break;case"YXZ":this._x=Math.asin(-rt(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(o,u),this._z=Math.atan2(c,l)):(this._y=Math.atan2(-f,r),this._z=0);break;case"ZXY":this._x=Math.asin(rt(d,-1,1)),Math.abs(d)<.9999999?(this._y=Math.atan2(-f,u),this._z=Math.atan2(-a,l)):(this._y=0,this._z=Math.atan2(c,r));break;case"ZYX":this._y=Math.asin(-rt(f,-1,1)),Math.abs(f)<.9999999?(this._x=Math.atan2(d,u),this._z=Math.atan2(c,r)):(this._x=0,this._z=Math.atan2(-a,l));break;case"YZX":this._z=Math.asin(rt(c,-1,1)),Math.abs(c)<.9999999?(this._x=Math.atan2(-h,l),this._y=Math.atan2(-f,r)):(this._x=0,this._y=Math.atan2(o,u));break;case"XZY":this._z=Math.asin(-rt(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(d,l),this._y=Math.atan2(o,r)):(this._x=Math.atan2(-h,u),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,n===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,n){return zl.makeRotationFromQuaternion(e),this.setFromRotationMatrix(zl,t,n)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return Fl.setFromEuler(this),this.setFromQuaternion(Fl,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}}Nn.DEFAULT_ORDER="XYZ";class il{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}}let su=0;const Ol=new N,Ki=new Es,Gn=new ut,_r=new N,zs=new N,ru=new N,au=new Es,kl=new N(1,0,0),Bl=new N(0,1,0),Hl=new N(0,0,1),Gl={type:"added"},ou={type:"removed"},ji={type:"childadded",child:null},_a={type:"childremoved",child:null};class Et extends Ss{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:su++}),this.uuid=tr(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=Et.DEFAULT_UP.clone();const e=new N,t=new Nn,n=new Es,s=new N(1,1,1);function r(){n.setFromEuler(t,!1)}function a(){t.setFromQuaternion(n,void 0,!1)}t._onChange(r),n._onChange(a),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:n},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new ut},normalMatrix:{value:new Ze}}),this.matrix=new ut,this.matrixWorld=new ut,this.matrixAutoUpdate=Et.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=Et.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new il,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Ki.setFromAxisAngle(e,t),this.quaternion.multiply(Ki),this}rotateOnWorldAxis(e,t){return Ki.setFromAxisAngle(e,t),this.quaternion.premultiply(Ki),this}rotateX(e){return this.rotateOnAxis(kl,e)}rotateY(e){return this.rotateOnAxis(Bl,e)}rotateZ(e){return this.rotateOnAxis(Hl,e)}translateOnAxis(e,t){return Ol.copy(e).applyQuaternion(this.quaternion),this.position.add(Ol.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(kl,e)}translateY(e){return this.translateOnAxis(Bl,e)}translateZ(e){return this.translateOnAxis(Hl,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(Gn.copy(this.matrixWorld).invert())}lookAt(e,t,n){e.isVector3?_r.copy(e):_r.set(e,t,n);const s=this.parent;this.updateWorldMatrix(!0,!1),zs.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?Gn.lookAt(zs,_r,this.up):Gn.lookAt(_r,zs,this.up),this.quaternion.setFromRotationMatrix(Gn),s&&(Gn.extractRotation(s.matrixWorld),Ki.setFromRotationMatrix(Gn),this.quaternion.premultiply(Ki.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(Gl),ji.child=e,this.dispatchEvent(ji),ji.child=null):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let n=0;n<arguments.length;n++)this.remove(arguments[n]);return this}const t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(ou),_a.child=e,this.dispatchEvent(_a),_a.child=null),this}removeFromParent(){const e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),Gn.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),Gn.multiply(e.parent.matrixWorld)),e.applyMatrix4(Gn),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(Gl),ji.child=e,this.dispatchEvent(ji),ji.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let n=0,s=this.children.length;n<s;n++){const a=this.children[n].getObjectByProperty(e,t);if(a!==void 0)return a}}getObjectsByProperty(e,t,n=[]){this[e]===t&&n.push(this);const s=this.children;for(let r=0,a=s.length;r<a;r++)s[r].getObjectsByProperty(e,t,n);return n}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(zs,e,ru),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(zs,au,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);const t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);const t=this.children;for(let n=0,s=t.length;n<s;n++)t[n].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);const t=this.children;for(let n=0,s=t.length;n<s;n++)t[n].traverseVisible(e)}traverseAncestors(e){const t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);const t=this.children;for(let n=0,s=t.length;n<s;n++)t[n].updateMatrixWorld(e)}updateWorldMatrix(e,t){const n=this.parent;if(e===!0&&n!==null&&n.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),t===!0){const s=this.children;for(let r=0,a=s.length;r<a;r++)s[r].updateWorldMatrix(!1,!0)}}toJSON(e){const t=e===void 0||typeof e=="string",n={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"});const s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.geometryInfo=this._geometryInfo.map(o=>({...o,boundingBox:o.boundingBox?o.boundingBox.toJSON():void 0,boundingSphere:o.boundingSphere?o.boundingSphere.toJSON():void 0})),s.instanceInfo=this._instanceInfo.map(o=>({...o})),s.availableInstanceIds=this._availableInstanceIds.slice(),s.availableGeometryIds=this._availableGeometryIds.slice(),s.nextIndexStart=this._nextIndexStart,s.nextVertexStart=this._nextVertexStart,s.geometryCount=this._geometryCount,s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.matricesTexture=this._matricesTexture.toJSON(e),s.indirectTexture=this._indirectTexture.toJSON(e),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(s.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(s.boundingBox=this.boundingBox.toJSON()));function r(o,c){return o[c.uuid]===void 0&&(o[c.uuid]=c.toJSON(e)),c.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);const o=this.geometry.parameters;if(o!==void 0&&o.shapes!==void 0){const c=o.shapes;if(Array.isArray(c))for(let l=0,h=c.length;l<h;l++){const f=c[l];r(e.shapes,f)}else r(e.shapes,c)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){const o=[];for(let c=0,l=this.material.length;c<l;c++)o.push(r(e.materials,this.material[c]));s.material=o}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let o=0;o<this.children.length;o++)s.children.push(this.children[o].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let o=0;o<this.animations.length;o++){const c=this.animations[o];s.animations.push(r(e.animations,c))}}if(t){const o=a(e.geometries),c=a(e.materials),l=a(e.textures),h=a(e.images),f=a(e.shapes),d=a(e.skeletons),u=a(e.animations),p=a(e.nodes);o.length>0&&(n.geometries=o),c.length>0&&(n.materials=c),l.length>0&&(n.textures=l),h.length>0&&(n.images=h),f.length>0&&(n.shapes=f),d.length>0&&(n.skeletons=d),u.length>0&&(n.animations=u),p.length>0&&(n.nodes=p)}return n.object=s,n;function a(o){const c=[];for(const l in o){const h=o[l];delete h.metadata,c.push(h)}return c}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let n=0;n<e.children.length;n++){const s=e.children[n];this.add(s.clone())}return this}}Et.DEFAULT_UP=new N(0,1,0);Et.DEFAULT_MATRIX_AUTO_UPDATE=!0;Et.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;const gn=new N,Vn=new N,va=new N,Wn=new N,Zi=new N,Ji=new N,Vl=new N,ya=new N,Ma=new N,ba=new N,Sa=new Ct,Ea=new Ct,wa=new Ct;class _n{constructor(e=new N,t=new N,n=new N){this.a=e,this.b=t,this.c=n}static getNormal(e,t,n,s){s.subVectors(n,t),gn.subVectors(e,t),s.cross(gn);const r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,n,s,r){gn.subVectors(s,t),Vn.subVectors(n,t),va.subVectors(e,t);const a=gn.dot(gn),o=gn.dot(Vn),c=gn.dot(va),l=Vn.dot(Vn),h=Vn.dot(va),f=a*l-o*o;if(f===0)return r.set(0,0,0),null;const d=1/f,u=(l*c-o*h)*d,p=(a*h-o*c)*d;return r.set(1-u-p,p,u)}static containsPoint(e,t,n,s){return this.getBarycoord(e,t,n,s,Wn)===null?!1:Wn.x>=0&&Wn.y>=0&&Wn.x+Wn.y<=1}static getInterpolation(e,t,n,s,r,a,o,c){return this.getBarycoord(e,t,n,s,Wn)===null?(c.x=0,c.y=0,"z"in c&&(c.z=0),"w"in c&&(c.w=0),null):(c.setScalar(0),c.addScaledVector(r,Wn.x),c.addScaledVector(a,Wn.y),c.addScaledVector(o,Wn.z),c)}static getInterpolatedAttribute(e,t,n,s,r,a){return Sa.setScalar(0),Ea.setScalar(0),wa.setScalar(0),Sa.fromBufferAttribute(e,t),Ea.fromBufferAttribute(e,n),wa.fromBufferAttribute(e,s),a.setScalar(0),a.addScaledVector(Sa,r.x),a.addScaledVector(Ea,r.y),a.addScaledVector(wa,r.z),a}static isFrontFacing(e,t,n,s){return gn.subVectors(n,t),Vn.subVectors(e,t),gn.cross(Vn).dot(s)<0}set(e,t,n){return this.a.copy(e),this.b.copy(t),this.c.copy(n),this}setFromPointsAndIndices(e,t,n,s){return this.a.copy(e[t]),this.b.copy(e[n]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,n,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,n),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return gn.subVectors(this.c,this.b),Vn.subVectors(this.a,this.b),gn.cross(Vn).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return _n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return _n.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,n,s,r){return _n.getInterpolation(e,this.a,this.b,this.c,t,n,s,r)}containsPoint(e){return _n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return _n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){const n=this.a,s=this.b,r=this.c;let a,o;Zi.subVectors(s,n),Ji.subVectors(r,n),ya.subVectors(e,n);const c=Zi.dot(ya),l=Ji.dot(ya);if(c<=0&&l<=0)return t.copy(n);Ma.subVectors(e,s);const h=Zi.dot(Ma),f=Ji.dot(Ma);if(h>=0&&f<=h)return t.copy(s);const d=c*f-h*l;if(d<=0&&c>=0&&h<=0)return a=c/(c-h),t.copy(n).addScaledVector(Zi,a);ba.subVectors(e,r);const u=Zi.dot(ba),p=Ji.dot(ba);if(p>=0&&u<=p)return t.copy(r);const x=u*l-c*p;if(x<=0&&l>=0&&p<=0)return o=l/(l-p),t.copy(n).addScaledVector(Ji,o);const g=h*p-u*f;if(g<=0&&f-h>=0&&u-p>=0)return Vl.subVectors(r,s),o=(f-h)/(f-h+(u-p)),t.copy(s).addScaledVector(Vl,o);const m=1/(g+x+d);return a=x*m,o=d*m,t.copy(n).addScaledVector(Zi,a).addScaledVector(Ji,o)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}}const fh={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},si={h:0,s:0,l:0},vr={h:0,s:0,l:0};function Ta(i,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?i+(e-i)*6*t:t<1/2?e:t<2/3?i+(e-i)*6*(2/3-t):i}class Fe{constructor(e,t,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,n)}set(e,t,n){if(t===void 0&&n===void 0){const s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,n);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Jt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,ct.colorSpaceToWorking(this,t),this}setRGB(e,t,n,s=ct.workingColorSpace){return this.r=e,this.g=t,this.b=n,ct.colorSpaceToWorking(this,s),this}setHSL(e,t,n,s=ct.workingColorSpace){if(e=qd(e,1),t=rt(t,0,1),n=rt(n,0,1),t===0)this.r=this.g=this.b=n;else{const r=n<=.5?n*(1+t):n+t-n*t,a=2*n-r;this.r=Ta(a,r,e+1/3),this.g=Ta(a,r,e),this.b=Ta(a,r,e-1/3)}return ct.colorSpaceToWorking(this,s),this}setStyle(e,t=Jt){function n(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r;const a=s[1],o=s[2];switch(a){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(o))return n(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(o))return n(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,t);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(o))return n(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){const r=s[1],a=r.length;if(a===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(a===6)return this.setHex(parseInt(r,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Jt){const n=fh[e.toLowerCase()];return n!==void 0?this.setHex(n,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=Yn(e.r),this.g=Yn(e.g),this.b=Yn(e.b),this}copyLinearToSRGB(e){return this.r=ps(e.r),this.g=ps(e.g),this.b=ps(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Jt){return ct.workingToColorSpace(Xt.copy(this),e),Math.round(rt(Xt.r*255,0,255))*65536+Math.round(rt(Xt.g*255,0,255))*256+Math.round(rt(Xt.b*255,0,255))}getHexString(e=Jt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=ct.workingColorSpace){ct.workingToColorSpace(Xt.copy(this),t);const n=Xt.r,s=Xt.g,r=Xt.b,a=Math.max(n,s,r),o=Math.min(n,s,r);let c,l;const h=(o+a)/2;if(o===a)c=0,l=0;else{const f=a-o;switch(l=h<=.5?f/(a+o):f/(2-a-o),a){case n:c=(s-r)/f+(s<r?6:0);break;case s:c=(r-n)/f+2;break;case r:c=(n-s)/f+4;break}c/=6}return e.h=c,e.s=l,e.l=h,e}getRGB(e,t=ct.workingColorSpace){return ct.workingToColorSpace(Xt.copy(this),t),e.r=Xt.r,e.g=Xt.g,e.b=Xt.b,e}getStyle(e=Jt){ct.workingToColorSpace(Xt.copy(this),e);const t=Xt.r,n=Xt.g,s=Xt.b;return e!==Jt?`color(${e} ${t.toFixed(3)} ${n.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(n*255)},${Math.round(s*255)})`}offsetHSL(e,t,n){return this.getHSL(si),this.setHSL(si.h+e,si.s+t,si.l+n)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,n){return this.r=e.r+(t.r-e.r)*n,this.g=e.g+(t.g-e.g)*n,this.b=e.b+(t.b-e.b)*n,this}lerpHSL(e,t){this.getHSL(si),e.getHSL(vr);const n=la(si.h,vr.h,t),s=la(si.s,vr.s,t),r=la(si.l,vr.l,t);return this.setHSL(n,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){const t=this.r,n=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*n+r[6]*s,this.g=r[1]*t+r[4]*n+r[7]*s,this.b=r[2]*t+r[5]*n+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}}const Xt=new Fe;Fe.NAMES=fh;let lu=0;class ws extends Ss{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:lu++}),this.uuid=tr(),this.name="",this.type="Material",this.blending=fs,this.side=Kn,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Ya,this.blendDst=Ka,this.blendEquation=Pi,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new Fe(0,0,0),this.blendAlpha=0,this.depthFunc=xs,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Cl,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=Vi,this.stencilZFail=Vi,this.stencilZPass=Vi,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(const t in e){const n=e[t];if(n===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}const s=this[t];if(s===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(n):s&&s.isVector3&&n&&n.isVector3?s.copy(n):this[t]=n}}toJSON(e){const t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});const n={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};n.uuid=this.uuid,n.type=this.type,this.name!==""&&(n.name=this.name),this.color&&this.color.isColor&&(n.color=this.color.getHex()),this.roughness!==void 0&&(n.roughness=this.roughness),this.metalness!==void 0&&(n.metalness=this.metalness),this.sheen!==void 0&&(n.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(n.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(n.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(n.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&this.emissiveIntensity!==1&&(n.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(n.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(n.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(n.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(n.shininess=this.shininess),this.clearcoat!==void 0&&(n.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(n.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(n.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(n.sheenColorMap=this.sheenColorMap.toJSON(e).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(n.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(e).uuid),this.dispersion!==void 0&&(n.dispersion=this.dispersion),this.iridescence!==void 0&&(n.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(n.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(n.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(n.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(n.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(n.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(n.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(n.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(n.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(n.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(n.lightMap=this.lightMap.toJSON(e).uuid,n.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(n.aoMap=this.aoMap.toJSON(e).uuid,n.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(n.bumpMap=this.bumpMap.toJSON(e).uuid,n.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(n.normalMap=this.normalMap.toJSON(e).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(n.displacementMap=this.displacementMap.toJSON(e).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(n.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(n.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(n.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(n.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(n.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(n.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(n.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(n.combine=this.combine)),this.envMapRotation!==void 0&&(n.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(n.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(n.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(n.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(n.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(n.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(n.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(n.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(n.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(n.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(n.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(n.size=this.size),this.shadowSide!==null&&(n.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(n.sizeAttenuation=this.sizeAttenuation),this.blending!==fs&&(n.blending=this.blending),this.side!==Kn&&(n.side=this.side),this.vertexColors===!0&&(n.vertexColors=!0),this.opacity<1&&(n.opacity=this.opacity),this.transparent===!0&&(n.transparent=!0),this.blendSrc!==Ya&&(n.blendSrc=this.blendSrc),this.blendDst!==Ka&&(n.blendDst=this.blendDst),this.blendEquation!==Pi&&(n.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(n.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(n.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(n.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(n.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(n.blendAlpha=this.blendAlpha),this.depthFunc!==xs&&(n.depthFunc=this.depthFunc),this.depthTest===!1&&(n.depthTest=this.depthTest),this.depthWrite===!1&&(n.depthWrite=this.depthWrite),this.colorWrite===!1&&(n.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(n.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==Cl&&(n.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(n.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(n.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==Vi&&(n.stencilFail=this.stencilFail),this.stencilZFail!==Vi&&(n.stencilZFail=this.stencilZFail),this.stencilZPass!==Vi&&(n.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(n.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(n.rotation=this.rotation),this.polygonOffset===!0&&(n.polygonOffset=!0),this.polygonOffsetFactor!==0&&(n.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(n.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(n.linewidth=this.linewidth),this.dashSize!==void 0&&(n.dashSize=this.dashSize),this.gapSize!==void 0&&(n.gapSize=this.gapSize),this.scale!==void 0&&(n.scale=this.scale),this.dithering===!0&&(n.dithering=!0),this.alphaTest>0&&(n.alphaTest=this.alphaTest),this.alphaHash===!0&&(n.alphaHash=!0),this.alphaToCoverage===!0&&(n.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(n.premultipliedAlpha=!0),this.forceSinglePass===!0&&(n.forceSinglePass=!0),this.wireframe===!0&&(n.wireframe=!0),this.wireframeLinewidth>1&&(n.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(n.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(n.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(n.flatShading=!0),this.visible===!1&&(n.visible=!1),this.toneMapped===!1&&(n.toneMapped=!1),this.fog===!1&&(n.fog=!1),Object.keys(this.userData).length>0&&(n.userData=this.userData);function s(r){const a=[];for(const o in r){const c=r[o];delete c.metadata,a.push(c)}return a}if(t){const r=s(e.textures),a=s(e.images);r.length>0&&(n.textures=r),a.length>0&&(n.images=a)}return n}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;const t=e.clippingPlanes;let n=null;if(t!==null){const s=t.length;n=new Array(s);for(let r=0;r!==s;++r)n[r]=t[r].clone()}return this.clippingPlanes=n,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}}class yt extends ws{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new Fe(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Nn,this.combine=eh,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}}const It=new N,yr=new tt;let cu=0;class Mn{constructor(e,t,n=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:cu++}),this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=n,this.usage=Pl,this.updateRanges=[],this.gpuType=Ln,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,n){e*=this.itemSize,n*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[n+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,n=this.count;t<n;t++)yr.fromBufferAttribute(this,t),yr.applyMatrix3(e),this.setXY(t,yr.x,yr.y);else if(this.itemSize===3)for(let t=0,n=this.count;t<n;t++)It.fromBufferAttribute(this,t),It.applyMatrix3(e),this.setXYZ(t,It.x,It.y,It.z);return this}applyMatrix4(e){for(let t=0,n=this.count;t<n;t++)It.fromBufferAttribute(this,t),It.applyMatrix4(e),this.setXYZ(t,It.x,It.y,It.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)It.fromBufferAttribute(this,t),It.applyNormalMatrix(e),this.setXYZ(t,It.x,It.y,It.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)It.fromBufferAttribute(this,t),It.transformDirection(e),this.setXYZ(t,It.x,It.y,It.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let n=this.array[e*this.itemSize+t];return this.normalized&&(n=Ds(n,this.array)),n}setComponent(e,t,n){return this.normalized&&(n=Zt(n,this.array)),this.array[e*this.itemSize+t]=n,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=Ds(t,this.array)),t}setX(e,t){return this.normalized&&(t=Zt(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=Ds(t,this.array)),t}setY(e,t){return this.normalized&&(t=Zt(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=Ds(t,this.array)),t}setZ(e,t){return this.normalized&&(t=Zt(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=Ds(t,this.array)),t}setW(e,t){return this.normalized&&(t=Zt(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,n){return e*=this.itemSize,this.normalized&&(t=Zt(t,this.array),n=Zt(n,this.array)),this.array[e+0]=t,this.array[e+1]=n,this}setXYZ(e,t,n,s){return e*=this.itemSize,this.normalized&&(t=Zt(t,this.array),n=Zt(n,this.array),s=Zt(s,this.array)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=s,this}setXYZW(e,t,n,s,r){return e*=this.itemSize,this.normalized&&(t=Zt(t,this.array),n=Zt(n,this.array),s=Zt(s,this.array),r=Zt(r,this.array)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){const e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==Pl&&(e.usage=this.usage),e}}class ph extends Mn{constructor(e,t,n){super(new Uint16Array(e),t,n)}}class mh extends Mn{constructor(e,t,n){super(new Uint32Array(e),t,n)}}class ot extends Mn{constructor(e,t,n){super(new Float32Array(e),t,n)}}let hu=0;const cn=new ut,Aa=new Et,Qi=new N,nn=new ki,Fs=new ki,kt=new N;class Lt extends Ss{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:hu++}),this.uuid=tr(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(dh(e)?mh:ph)(e,1):this.index=e,this}setIndirect(e){return this.indirect=e,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,n=0){this.groups.push({start:e,count:t,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){const t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);const n=this.attributes.normal;if(n!==void 0){const r=new Ze().getNormalMatrix(e);n.applyNormalMatrix(r),n.needsUpdate=!0}const s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return cn.makeRotationFromQuaternion(e),this.applyMatrix4(cn),this}rotateX(e){return cn.makeRotationX(e),this.applyMatrix4(cn),this}rotateY(e){return cn.makeRotationY(e),this.applyMatrix4(cn),this}rotateZ(e){return cn.makeRotationZ(e),this.applyMatrix4(cn),this}translate(e,t,n){return cn.makeTranslation(e,t,n),this.applyMatrix4(cn),this}scale(e,t,n){return cn.makeScale(e,t,n),this.applyMatrix4(cn),this}lookAt(e){return Aa.lookAt(e),Aa.updateMatrix(),this.applyMatrix4(Aa.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Qi).negate(),this.translate(Qi.x,Qi.y,Qi.z),this}setFromPoints(e){const t=this.getAttribute("position");if(t===void 0){const n=[];for(let s=0,r=e.length;s<r;s++){const a=e[s];n.push(a.x,a.y,a.z||0)}this.setAttribute("position",new ot(n,3))}else{const n=Math.min(e.length,t.count);for(let s=0;s<n;s++){const r=e[s];t.setXYZ(s,r.x,r.y,r.z||0)}e.length>t.count&&console.warn("THREE.BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new ki);const e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new N(-1/0,-1/0,-1/0),new N(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let n=0,s=t.length;n<s;n++){const r=t[n];nn.setFromBufferAttribute(r),this.morphTargetsRelative?(kt.addVectors(this.boundingBox.min,nn.min),this.boundingBox.expandByPoint(kt),kt.addVectors(this.boundingBox.max,nn.max),this.boundingBox.expandByPoint(kt)):(this.boundingBox.expandByPoint(nn.min),this.boundingBox.expandByPoint(nn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Bi);const e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new N,1/0);return}if(e){const n=this.boundingSphere.center;if(nn.setFromBufferAttribute(e),t)for(let r=0,a=t.length;r<a;r++){const o=t[r];Fs.setFromBufferAttribute(o),this.morphTargetsRelative?(kt.addVectors(nn.min,Fs.min),nn.expandByPoint(kt),kt.addVectors(nn.max,Fs.max),nn.expandByPoint(kt)):(nn.expandByPoint(Fs.min),nn.expandByPoint(Fs.max))}nn.getCenter(n);let s=0;for(let r=0,a=e.count;r<a;r++)kt.fromBufferAttribute(e,r),s=Math.max(s,n.distanceToSquared(kt));if(t)for(let r=0,a=t.length;r<a;r++){const o=t[r],c=this.morphTargetsRelative;for(let l=0,h=o.count;l<h;l++)kt.fromBufferAttribute(o,l),c&&(Qi.fromBufferAttribute(e,l),kt.add(Qi)),s=Math.max(s,n.distanceToSquared(kt))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){const e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}const n=t.position,s=t.normal,r=t.uv;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new Mn(new Float32Array(4*n.count),4));const a=this.getAttribute("tangent"),o=[],c=[];for(let L=0;L<n.count;L++)o[L]=new N,c[L]=new N;const l=new N,h=new N,f=new N,d=new tt,u=new tt,p=new tt,x=new N,g=new N;function m(L,S,w){l.fromBufferAttribute(n,L),h.fromBufferAttribute(n,S),f.fromBufferAttribute(n,w),d.fromBufferAttribute(r,L),u.fromBufferAttribute(r,S),p.fromBufferAttribute(r,w),h.sub(l),f.sub(l),u.sub(d),p.sub(d);const D=1/(u.x*p.y-p.x*u.y);isFinite(D)&&(x.copy(h).multiplyScalar(p.y).addScaledVector(f,-u.y).multiplyScalar(D),g.copy(f).multiplyScalar(u.x).addScaledVector(h,-p.x).multiplyScalar(D),o[L].add(x),o[S].add(x),o[w].add(x),c[L].add(g),c[S].add(g),c[w].add(g))}let M=this.groups;M.length===0&&(M=[{start:0,count:e.count}]);for(let L=0,S=M.length;L<S;++L){const w=M[L],D=w.start,B=w.count;for(let O=D,V=D+B;O<V;O+=3)m(e.getX(O+0),e.getX(O+1),e.getX(O+2))}const v=new N,_=new N,R=new N,T=new N;function C(L){R.fromBufferAttribute(s,L),T.copy(R);const S=o[L];v.copy(S),v.sub(R.multiplyScalar(R.dot(S))).normalize(),_.crossVectors(T,S);const D=_.dot(c[L])<0?-1:1;a.setXYZW(L,v.x,v.y,v.z,D)}for(let L=0,S=M.length;L<S;++L){const w=M[L],D=w.start,B=w.count;for(let O=D,V=D+B;O<V;O+=3)C(e.getX(O+0)),C(e.getX(O+1)),C(e.getX(O+2))}}computeVertexNormals(){const e=this.index,t=this.getAttribute("position");if(t!==void 0){let n=this.getAttribute("normal");if(n===void 0)n=new Mn(new Float32Array(t.count*3),3),this.setAttribute("normal",n);else for(let d=0,u=n.count;d<u;d++)n.setXYZ(d,0,0,0);const s=new N,r=new N,a=new N,o=new N,c=new N,l=new N,h=new N,f=new N;if(e)for(let d=0,u=e.count;d<u;d+=3){const p=e.getX(d+0),x=e.getX(d+1),g=e.getX(d+2);s.fromBufferAttribute(t,p),r.fromBufferAttribute(t,x),a.fromBufferAttribute(t,g),h.subVectors(a,r),f.subVectors(s,r),h.cross(f),o.fromBufferAttribute(n,p),c.fromBufferAttribute(n,x),l.fromBufferAttribute(n,g),o.add(h),c.add(h),l.add(h),n.setXYZ(p,o.x,o.y,o.z),n.setXYZ(x,c.x,c.y,c.z),n.setXYZ(g,l.x,l.y,l.z)}else for(let d=0,u=t.count;d<u;d+=3)s.fromBufferAttribute(t,d+0),r.fromBufferAttribute(t,d+1),a.fromBufferAttribute(t,d+2),h.subVectors(a,r),f.subVectors(s,r),h.cross(f),n.setXYZ(d+0,h.x,h.y,h.z),n.setXYZ(d+1,h.x,h.y,h.z),n.setXYZ(d+2,h.x,h.y,h.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){const e=this.attributes.normal;for(let t=0,n=e.count;t<n;t++)kt.fromBufferAttribute(e,t),kt.normalize(),e.setXYZ(t,kt.x,kt.y,kt.z)}toNonIndexed(){function e(o,c){const l=o.array,h=o.itemSize,f=o.normalized,d=new l.constructor(c.length*h);let u=0,p=0;for(let x=0,g=c.length;x<g;x++){o.isInterleavedBufferAttribute?u=c[x]*o.data.stride+o.offset:u=c[x]*h;for(let m=0;m<h;m++)d[p++]=l[u++]}return new Mn(d,h,f)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;const t=new Lt,n=this.index.array,s=this.attributes;for(const o in s){const c=s[o],l=e(c,n);t.setAttribute(o,l)}const r=this.morphAttributes;for(const o in r){const c=[],l=r[o];for(let h=0,f=l.length;h<f;h++){const d=l[h],u=e(d,n);c.push(u)}t.morphAttributes[o]=c}t.morphTargetsRelative=this.morphTargetsRelative;const a=this.groups;for(let o=0,c=a.length;o<c;o++){const l=a[o];t.addGroup(l.start,l.count,l.materialIndex)}return t}toJSON(){const e={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){const c=this.parameters;for(const l in c)c[l]!==void 0&&(e[l]=c[l]);return e}e.data={attributes:{}};const t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});const n=this.attributes;for(const c in n){const l=n[c];e.data.attributes[c]=l.toJSON(e.data)}const s={};let r=!1;for(const c in this.morphAttributes){const l=this.morphAttributes[c],h=[];for(let f=0,d=l.length;f<d;f++){const u=l[f];h.push(u.toJSON(e.data))}h.length>0&&(s[c]=h,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);const a=this.groups;a.length>0&&(e.data.groups=JSON.parse(JSON.stringify(a)));const o=this.boundingSphere;return o!==null&&(e.data.boundingSphere=o.toJSON()),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;const t={};this.name=e.name;const n=e.index;n!==null&&this.setIndex(n.clone());const s=e.attributes;for(const l in s){const h=s[l];this.setAttribute(l,h.clone(t))}const r=e.morphAttributes;for(const l in r){const h=[],f=r[l];for(let d=0,u=f.length;d<u;d++)h.push(f[d].clone(t));this.morphAttributes[l]=h}this.morphTargetsRelative=e.morphTargetsRelative;const a=e.groups;for(let l=0,h=a.length;l<h;l++){const f=a[l];this.addGroup(f.start,f.count,f.materialIndex)}const o=e.boundingBox;o!==null&&(this.boundingBox=o.clone());const c=e.boundingSphere;return c!==null&&(this.boundingSphere=c.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}}const Wl=new ut,Si=new nl,Mr=new Bi,Xl=new N,br=new N,Sr=new N,Er=new N,Ra=new N,wr=new N,ql=new N,Tr=new N;class at extends Et{constructor(e=new Lt,t=new yt){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){const t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){const s=t[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,a=s.length;r<a;r++){const o=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[o]=r}}}}getVertexPosition(e,t){const n=this.geometry,s=n.attributes.position,r=n.morphAttributes.position,a=n.morphTargetsRelative;t.fromBufferAttribute(s,e);const o=this.morphTargetInfluences;if(r&&o){wr.set(0,0,0);for(let c=0,l=r.length;c<l;c++){const h=o[c],f=r[c];h!==0&&(Ra.fromBufferAttribute(f,e),a?wr.addScaledVector(Ra,h):wr.addScaledVector(Ra.sub(t),h))}t.add(wr)}return t}raycast(e,t){const n=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(n.boundingSphere===null&&n.computeBoundingSphere(),Mr.copy(n.boundingSphere),Mr.applyMatrix4(r),Si.copy(e.ray).recast(e.near),!(Mr.containsPoint(Si.origin)===!1&&(Si.intersectSphere(Mr,Xl)===null||Si.origin.distanceToSquared(Xl)>(e.far-e.near)**2))&&(Wl.copy(r).invert(),Si.copy(e.ray).applyMatrix4(Wl),!(n.boundingBox!==null&&Si.intersectsBox(n.boundingBox)===!1)&&this._computeIntersections(e,t,Si)))}_computeIntersections(e,t,n){let s;const r=this.geometry,a=this.material,o=r.index,c=r.attributes.position,l=r.attributes.uv,h=r.attributes.uv1,f=r.attributes.normal,d=r.groups,u=r.drawRange;if(o!==null)if(Array.isArray(a))for(let p=0,x=d.length;p<x;p++){const g=d[p],m=a[g.materialIndex],M=Math.max(g.start,u.start),v=Math.min(o.count,Math.min(g.start+g.count,u.start+u.count));for(let _=M,R=v;_<R;_+=3){const T=o.getX(_),C=o.getX(_+1),L=o.getX(_+2);s=Ar(this,m,e,n,l,h,f,T,C,L),s&&(s.faceIndex=Math.floor(_/3),s.face.materialIndex=g.materialIndex,t.push(s))}}else{const p=Math.max(0,u.start),x=Math.min(o.count,u.start+u.count);for(let g=p,m=x;g<m;g+=3){const M=o.getX(g),v=o.getX(g+1),_=o.getX(g+2);s=Ar(this,a,e,n,l,h,f,M,v,_),s&&(s.faceIndex=Math.floor(g/3),t.push(s))}}else if(c!==void 0)if(Array.isArray(a))for(let p=0,x=d.length;p<x;p++){const g=d[p],m=a[g.materialIndex],M=Math.max(g.start,u.start),v=Math.min(c.count,Math.min(g.start+g.count,u.start+u.count));for(let _=M,R=v;_<R;_+=3){const T=_,C=_+1,L=_+2;s=Ar(this,m,e,n,l,h,f,T,C,L),s&&(s.faceIndex=Math.floor(_/3),s.face.materialIndex=g.materialIndex,t.push(s))}}else{const p=Math.max(0,u.start),x=Math.min(c.count,u.start+u.count);for(let g=p,m=x;g<m;g+=3){const M=g,v=g+1,_=g+2;s=Ar(this,a,e,n,l,h,f,M,v,_),s&&(s.faceIndex=Math.floor(g/3),t.push(s))}}}}function du(i,e,t,n,s,r,a,o){let c;if(e.side===qt?c=n.intersectTriangle(a,r,s,!0,o):c=n.intersectTriangle(s,r,a,e.side===Kn,o),c===null)return null;Tr.copy(o),Tr.applyMatrix4(i.matrixWorld);const l=t.ray.origin.distanceTo(Tr);return l<t.near||l>t.far?null:{distance:l,point:Tr.clone(),object:i}}function Ar(i,e,t,n,s,r,a,o,c,l){i.getVertexPosition(o,br),i.getVertexPosition(c,Sr),i.getVertexPosition(l,Er);const h=du(i,e,t,n,br,Sr,Er,ql);if(h){const f=new N;_n.getBarycoord(ql,br,Sr,Er,f),s&&(h.uv=_n.getInterpolatedAttribute(s,o,c,l,f,new tt)),r&&(h.uv1=_n.getInterpolatedAttribute(r,o,c,l,f,new tt)),a&&(h.normal=_n.getInterpolatedAttribute(a,o,c,l,f,new N),h.normal.dot(n.direction)>0&&h.normal.multiplyScalar(-1));const d={a:o,b:c,c:l,normal:new N,materialIndex:0};_n.getNormal(br,Sr,Er,d.normal),h.face=d,h.barycoord=f}return h}class Gt extends Lt{constructor(e=1,t=1,n=1,s=1,r=1,a=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:n,widthSegments:s,heightSegments:r,depthSegments:a};const o=this;s=Math.floor(s),r=Math.floor(r),a=Math.floor(a);const c=[],l=[],h=[],f=[];let d=0,u=0;p("z","y","x",-1,-1,n,t,e,a,r,0),p("z","y","x",1,-1,n,t,-e,a,r,1),p("x","z","y",1,1,e,n,t,s,a,2),p("x","z","y",1,-1,e,n,-t,s,a,3),p("x","y","z",1,-1,e,t,n,s,r,4),p("x","y","z",-1,-1,e,t,-n,s,r,5),this.setIndex(c),this.setAttribute("position",new ot(l,3)),this.setAttribute("normal",new ot(h,3)),this.setAttribute("uv",new ot(f,2));function p(x,g,m,M,v,_,R,T,C,L,S){const w=_/C,D=R/L,B=_/2,O=R/2,V=T/2,X=C+1,j=L+1;let K=0,k=0;const ie=new N;for(let le=0;le<j;le++){const z=le*D-O;for(let re=0;re<X;re++){const Ee=re*w-B;ie[x]=Ee*M,ie[g]=z*v,ie[m]=V,l.push(ie.x,ie.y,ie.z),ie[x]=0,ie[g]=0,ie[m]=T>0?1:-1,h.push(ie.x,ie.y,ie.z),f.push(re/C),f.push(1-le/L),K+=1}}for(let le=0;le<L;le++)for(let z=0;z<C;z++){const re=d+z+X*le,Ee=d+z+X*(le+1),ze=d+(z+1)+X*(le+1),Oe=d+(z+1)+X*le;c.push(re,Ee,Oe),c.push(Ee,ze,Oe),k+=6}o.addGroup(u,k,S),u+=k,d+=K}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new Gt(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}}function Ms(i){const e={};for(const t in i){e[t]={};for(const n in i[t]){const s=i[t][n];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][n]=null):e[t][n]=s.clone():Array.isArray(s)?e[t][n]=s.slice():e[t][n]=s}}return e}function Yt(i){const e={};for(let t=0;t<i.length;t++){const n=Ms(i[t]);for(const s in n)e[s]=n[s]}return e}function uu(i){const e=[];for(let t=0;t<i.length;t++)e.push(i[t].clone());return e}function gh(i){const e=i.getRenderTarget();return e===null?i.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:ct.workingColorSpace}const fu={clone:Ms,merge:Yt};var pu=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,mu=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`;class zn extends ws{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=pu,this.fragmentShader=mu,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=Ms(e.uniforms),this.uniformsGroups=uu(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){const t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(const s in this.uniforms){const a=this.uniforms[s].value;a&&a.isTexture?t.uniforms[s]={type:"t",value:a.toJSON(e).uuid}:a&&a.isColor?t.uniforms[s]={type:"c",value:a.getHex()}:a&&a.isVector2?t.uniforms[s]={type:"v2",value:a.toArray()}:a&&a.isVector3?t.uniforms[s]={type:"v3",value:a.toArray()}:a&&a.isVector4?t.uniforms[s]={type:"v4",value:a.toArray()}:a&&a.isMatrix3?t.uniforms[s]={type:"m3",value:a.toArray()}:a&&a.isMatrix4?t.uniforms[s]={type:"m4",value:a.toArray()}:t.uniforms[s]={value:a}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;const n={};for(const s in this.extensions)this.extensions[s]===!0&&(n[s]=!0);return Object.keys(n).length>0&&(t.extensions=n),t}}class xh extends Et{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new ut,this.projectionMatrix=new ut,this.projectionMatrixInverse=new ut,this.coordinateSystem=In,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}}const ri=new N,$l=new tt,Yl=new tt;class sn extends xh{constructor(e=50,t=1,n=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=n,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){const t=.5*this.getFilmHeight()/e;this.fov=$r*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){const e=Math.tan(oa*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return $r*2*Math.atan(Math.tan(oa*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,n){ri.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(ri.x,ri.y).multiplyScalar(-e/ri.z),ri.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set(ri.x,ri.y).multiplyScalar(-e/ri.z)}getViewSize(e,t){return this.getViewBounds(e,$l,Yl),t.subVectors(Yl,$l)}setViewOffset(e,t,n,s,r,a){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){const e=this.near;let t=e*Math.tan(oa*.5*this.fov)/this.zoom,n=2*t,s=this.aspect*n,r=-.5*s;const a=this.view;if(this.view!==null&&this.view.enabled){const c=a.fullWidth,l=a.fullHeight;r+=a.offsetX*s/c,t-=a.offsetY*n/l,s*=a.width/c,n*=a.height/l}const o=this.filmOffset;o!==0&&(r+=e*o/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-n,e,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){const t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}}const es=-90,ts=1;class gu extends Et{constructor(e,t,n){super(),this.type="CubeCamera",this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;const s=new sn(es,ts,e,t);s.layers=this.layers,this.add(s);const r=new sn(es,ts,e,t);r.layers=this.layers,this.add(r);const a=new sn(es,ts,e,t);a.layers=this.layers,this.add(a);const o=new sn(es,ts,e,t);o.layers=this.layers,this.add(o);const c=new sn(es,ts,e,t);c.layers=this.layers,this.add(c);const l=new sn(es,ts,e,t);l.layers=this.layers,this.add(l)}updateCoordinateSystem(){const e=this.coordinateSystem,t=this.children.concat(),[n,s,r,a,o,c]=t;for(const l of t)this.remove(l);if(e===In)n.up.set(0,1,0),n.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),a.up.set(0,0,1),a.lookAt(0,-1,0),o.up.set(0,1,0),o.lookAt(0,0,1),c.up.set(0,1,0),c.lookAt(0,0,-1);else if(e===qr)n.up.set(0,-1,0),n.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),a.up.set(0,0,-1),a.lookAt(0,-1,0),o.up.set(0,-1,0),o.lookAt(0,0,1),c.up.set(0,-1,0),c.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(const l of t)this.add(l),l.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();const{renderTarget:n,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());const[r,a,o,c,l,h]=this.children,f=e.getRenderTarget(),d=e.getActiveCubeFace(),u=e.getActiveMipmapLevel(),p=e.xr.enabled;e.xr.enabled=!1;const x=n.texture.generateMipmaps;n.texture.generateMipmaps=!1,e.setRenderTarget(n,0,s),e.render(t,r),e.setRenderTarget(n,1,s),e.render(t,a),e.setRenderTarget(n,2,s),e.render(t,o),e.setRenderTarget(n,3,s),e.render(t,c),e.setRenderTarget(n,4,s),e.render(t,l),n.texture.generateMipmaps=x,e.setRenderTarget(n,5,s),e.render(t,h),e.setRenderTarget(f,d,u),e.xr.enabled=p,n.texture.needsPMREMUpdate=!0}}class _h extends Kt{constructor(e=[],t=_s,n,s,r,a,o,c,l,h){super(e,t,n,s,r,a,o,c,l,h),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}}class xu extends zi{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;const n={width:e,height:e,depth:1},s=[n,n,n,n,n,n];this.texture=new _h(s),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;const n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},s=new Gt(5,5,5),r=new zn({name:"CubemapFromEquirect",uniforms:Ms(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:qt,blending:pi});r.uniforms.tEquirect.value=t;const a=new at(s,r),o=t.minFilter;return t.minFilter===Di&&(t.minFilter=Pn),new gu(1,10,this).update(e,a),t.minFilter=o,a.geometry.dispose(),a.material.dispose(),this}clear(e,t=!0,n=!0,s=!0){const r=e.getRenderTarget();for(let a=0;a<6;a++)e.setRenderTarget(this,a),e.clear(t,n,s);e.setRenderTarget(r)}}class Je extends Et{constructor(){super(),this.isGroup=!0,this.type="Group"}}const _u={type:"move"};class Ca{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Je,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Je,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new N,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new N),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Je,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new N,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new N),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){const t=this._hand;if(t)for(const n of e.hand.values())this._getHandJoint(t,n)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,n){let s=null,r=null,a=null;const o=this._targetRay,c=this._grip,l=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(l&&e.hand){a=!0;for(const x of e.hand.values()){const g=t.getJointPose(x,n),m=this._getHandJoint(l,x);g!==null&&(m.matrix.fromArray(g.transform.matrix),m.matrix.decompose(m.position,m.rotation,m.scale),m.matrixWorldNeedsUpdate=!0,m.jointRadius=g.radius),m.visible=g!==null}const h=l.joints["index-finger-tip"],f=l.joints["thumb-tip"],d=h.position.distanceTo(f.position),u=.02,p=.005;l.inputState.pinching&&d>u+p?(l.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!l.inputState.pinching&&d<=u-p&&(l.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else c!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,n),r!==null&&(c.matrix.fromArray(r.transform.matrix),c.matrix.decompose(c.position,c.rotation,c.scale),c.matrixWorldNeedsUpdate=!0,r.linearVelocity?(c.hasLinearVelocity=!0,c.linearVelocity.copy(r.linearVelocity)):c.hasLinearVelocity=!1,r.angularVelocity?(c.hasAngularVelocity=!0,c.angularVelocity.copy(r.angularVelocity)):c.hasAngularVelocity=!1));o!==null&&(s=t.getPose(e.targetRaySpace,n),s===null&&r!==null&&(s=r),s!==null&&(o.matrix.fromArray(s.transform.matrix),o.matrix.decompose(o.position,o.rotation,o.scale),o.matrixWorldNeedsUpdate=!0,s.linearVelocity?(o.hasLinearVelocity=!0,o.linearVelocity.copy(s.linearVelocity)):o.hasLinearVelocity=!1,s.angularVelocity?(o.hasAngularVelocity=!0,o.angularVelocity.copy(s.angularVelocity)):o.hasAngularVelocity=!1,this.dispatchEvent(_u)))}return o!==null&&(o.visible=s!==null),c!==null&&(c.visible=r!==null),l!==null&&(l.visible=a!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){const n=new Je;n.matrixAutoUpdate=!1,n.visible=!1,e.joints[t.jointName]=n,e.add(n)}return e.joints[t.jointName]}}class sl{constructor(e,t=25e-5){this.isFogExp2=!0,this.name="",this.color=new Fe(e),this.density=t}clone(){return new sl(this.color,this.density)}toJSON(){return{type:"FogExp2",name:this.name,color:this.color.getHex(),density:this.density}}}class vu extends Et{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new Nn,this.environmentIntensity=1,this.environmentRotation=new Nn,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){const t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t.object.backgroundRotation=this.backgroundRotation.toArray(),this.environmentIntensity!==1&&(t.object.environmentIntensity=this.environmentIntensity),t.object.environmentRotation=this.environmentRotation.toArray(),t}}class yu extends Kt{constructor(e=null,t=1,n=1,s,r,a,o,c,l=rn,h=rn,f,d){super(null,a,o,c,l,h,s,r,f,d),this.isDataTexture=!0,this.image={data:e,width:t,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}}class Kl extends Mn{constructor(e,t,n,s=1){super(e,t,n),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=s}copy(e){return super.copy(e),this.meshPerAttribute=e.meshPerAttribute,this}toJSON(){const e=super.toJSON();return e.meshPerAttribute=this.meshPerAttribute,e.isInstancedBufferAttribute=!0,e}}const ns=new ut,jl=new ut,Rr=[],Zl=new ki,Mu=new ut,Os=new at,ks=new Bi;class gi extends at{constructor(e,t,n){super(e,t),this.isInstancedMesh=!0,this.instanceMatrix=new Kl(new Float32Array(n*16),16),this.instanceColor=null,this.morphTexture=null,this.count=n,this.boundingBox=null,this.boundingSphere=null;for(let s=0;s<n;s++)this.setMatrixAt(s,Mu)}computeBoundingBox(){const e=this.geometry,t=this.count;this.boundingBox===null&&(this.boundingBox=new ki),e.boundingBox===null&&e.computeBoundingBox(),this.boundingBox.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,ns),Zl.copy(e.boundingBox).applyMatrix4(ns),this.boundingBox.union(Zl)}computeBoundingSphere(){const e=this.geometry,t=this.count;this.boundingSphere===null&&(this.boundingSphere=new Bi),e.boundingSphere===null&&e.computeBoundingSphere(),this.boundingSphere.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,ns),ks.copy(e.boundingSphere).applyMatrix4(ns),this.boundingSphere.union(ks)}copy(e,t){return super.copy(e,t),this.instanceMatrix.copy(e.instanceMatrix),e.morphTexture!==null&&(this.morphTexture=e.morphTexture.clone()),e.instanceColor!==null&&(this.instanceColor=e.instanceColor.clone()),this.count=e.count,e.boundingBox!==null&&(this.boundingBox=e.boundingBox.clone()),e.boundingSphere!==null&&(this.boundingSphere=e.boundingSphere.clone()),this}getColorAt(e,t){t.fromArray(this.instanceColor.array,e*3)}getMatrixAt(e,t){t.fromArray(this.instanceMatrix.array,e*16)}getMorphAt(e,t){const n=t.morphTargetInfluences,s=this.morphTexture.source.data.data,r=n.length+1,a=e*r+1;for(let o=0;o<n.length;o++)n[o]=s[a+o]}raycast(e,t){const n=this.matrixWorld,s=this.count;if(Os.geometry=this.geometry,Os.material=this.material,Os.material!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),ks.copy(this.boundingSphere),ks.applyMatrix4(n),e.ray.intersectsSphere(ks)!==!1))for(let r=0;r<s;r++){this.getMatrixAt(r,ns),jl.multiplyMatrices(n,ns),Os.matrixWorld=jl,Os.raycast(e,Rr);for(let a=0,o=Rr.length;a<o;a++){const c=Rr[a];c.instanceId=r,c.object=this,t.push(c)}Rr.length=0}}setColorAt(e,t){this.instanceColor===null&&(this.instanceColor=new Kl(new Float32Array(this.instanceMatrix.count*3).fill(1),3)),t.toArray(this.instanceColor.array,e*3)}setMatrixAt(e,t){t.toArray(this.instanceMatrix.array,e*16)}setMorphAt(e,t){const n=t.morphTargetInfluences,s=n.length+1;this.morphTexture===null&&(this.morphTexture=new yu(new Float32Array(s*this.count),s,this.count,Zo,Ln));const r=this.morphTexture.source.data.data;let a=0;for(let l=0;l<n.length;l++)a+=n[l];const o=this.geometry.morphTargetsRelative?1:1-a,c=s*e;r[c]=o,r.set(n,c+1)}updateMorphTargets(){}dispose(){this.dispatchEvent({type:"dispose"}),this.morphTexture!==null&&(this.morphTexture.dispose(),this.morphTexture=null)}}const Pa=new N,bu=new N,Su=new Ze;class ci{constructor(e=new N(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,n,s){return this.normal.set(e,t,n),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,n){const s=Pa.subVectors(n,t).cross(bu.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){const e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){const n=e.delta(Pa),s=this.normal.dot(n);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;const r=-(e.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:t.copy(e.start).addScaledVector(n,r)}intersectsLine(e){const t=this.distanceToPoint(e.start),n=this.distanceToPoint(e.end);return t<0&&n>0||n<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){const n=t||Su.getNormalMatrix(e),s=this.coplanarPoint(Pa).applyMatrix4(e),r=this.normal.applyMatrix3(n).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}}const Ei=new Bi,Eu=new tt(.5,.5),Cr=new N;class Qr{constructor(e=new ci,t=new ci,n=new ci,s=new ci,r=new ci,a=new ci){this.planes=[e,t,n,s,r,a]}set(e,t,n,s,r,a){const o=this.planes;return o[0].copy(e),o[1].copy(t),o[2].copy(n),o[3].copy(s),o[4].copy(r),o[5].copy(a),this}copy(e){const t=this.planes;for(let n=0;n<6;n++)t[n].copy(e.planes[n]);return this}setFromProjectionMatrix(e,t=In,n=!1){const s=this.planes,r=e.elements,a=r[0],o=r[1],c=r[2],l=r[3],h=r[4],f=r[5],d=r[6],u=r[7],p=r[8],x=r[9],g=r[10],m=r[11],M=r[12],v=r[13],_=r[14],R=r[15];if(s[0].setComponents(l-a,u-h,m-p,R-M).normalize(),s[1].setComponents(l+a,u+h,m+p,R+M).normalize(),s[2].setComponents(l+o,u+f,m+x,R+v).normalize(),s[3].setComponents(l-o,u-f,m-x,R-v).normalize(),n)s[4].setComponents(c,d,g,_).normalize(),s[5].setComponents(l-c,u-d,m-g,R-_).normalize();else if(s[4].setComponents(l-c,u-d,m-g,R-_).normalize(),t===In)s[5].setComponents(l+c,u+d,m+g,R+_).normalize();else if(t===qr)s[5].setComponents(c,d,g,_).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),Ei.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{const t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),Ei.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(Ei)}intersectsSprite(e){Ei.center.set(0,0,0);const t=Eu.distanceTo(e.center);return Ei.radius=.7071067811865476+t,Ei.applyMatrix4(e.matrixWorld),this.intersectsSphere(Ei)}intersectsSphere(e){const t=this.planes,n=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(n)<s)return!1;return!0}intersectsBox(e){const t=this.planes;for(let n=0;n<6;n++){const s=t[n];if(Cr.x=s.normal.x>0?e.max.x:e.min.x,Cr.y=s.normal.y>0?e.max.y:e.min.y,Cr.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(Cr)<0)return!1}return!0}containsPoint(e){const t=this.planes;for(let n=0;n<6;n++)if(t[n].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}}class vh extends ws{constructor(e){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new Fe(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.size=e.size,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}}const Jl=new ut,zo=new nl,Pr=new Bi,Lr=new N;class wu extends Et{constructor(e=new Lt,t=new vh){super(),this.isPoints=!0,this.type="Points",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}raycast(e,t){const n=this.geometry,s=this.matrixWorld,r=e.params.Points.threshold,a=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),Pr.copy(n.boundingSphere),Pr.applyMatrix4(s),Pr.radius+=r,e.ray.intersectsSphere(Pr)===!1)return;Jl.copy(s).invert(),zo.copy(e.ray).applyMatrix4(Jl);const o=r/((this.scale.x+this.scale.y+this.scale.z)/3),c=o*o,l=n.index,f=n.attributes.position;if(l!==null){const d=Math.max(0,a.start),u=Math.min(l.count,a.start+a.count);for(let p=d,x=u;p<x;p++){const g=l.getX(p);Lr.fromBufferAttribute(f,g),Ql(Lr,g,c,s,e,t,this)}}else{const d=Math.max(0,a.start),u=Math.min(f.count,a.start+a.count);for(let p=d,x=u;p<x;p++)Lr.fromBufferAttribute(f,p),Ql(Lr,p,c,s,e,t,this)}}updateMorphTargets(){const t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){const s=t[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,a=s.length;r<a;r++){const o=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[o]=r}}}}}function Ql(i,e,t,n,s,r,a){const o=zo.distanceSqToPoint(i);if(o<t){const c=new N;zo.closestPointToPoint(i,c),c.applyMatrix4(n);const l=s.ray.origin.distanceTo(c);if(l<s.near||l>s.far)return;r.push({distance:l,distanceToRay:Math.sqrt(o),point:c,index:e,face:null,faceIndex:null,barycoord:null,object:a})}}class yh extends Kt{constructor(e,t,n=Ni,s,r,a,o=rn,c=rn,l,h=Ks,f=1){if(h!==Ks&&h!==js)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");const d={width:e,height:t,depth:f};super(d,s,r,a,o,c,h,n,l),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new tl(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){const t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}}class Mh extends Kt{constructor(e=null){super(),this.sourceTexture=e,this.isExternalTexture=!0}copy(e){return super.copy(e),this.sourceTexture=e.sourceTexture,this}}class Ts extends Lt{constructor(e=1,t=32,n=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:n,thetaLength:s},t=Math.max(3,t);const r=[],a=[],o=[],c=[],l=new N,h=new tt;a.push(0,0,0),o.push(0,0,1),c.push(.5,.5);for(let f=0,d=3;f<=t;f++,d+=3){const u=n+f/t*s;l.x=e*Math.cos(u),l.y=e*Math.sin(u),a.push(l.x,l.y,l.z),o.push(0,0,1),h.x=(a[d]/e+1)/2,h.y=(a[d+1]/e+1)/2,c.push(h.x,h.y)}for(let f=1;f<=t;f++)r.push(f,f+1,0);this.setIndex(r),this.setAttribute("position",new ot(a,3)),this.setAttribute("normal",new ot(o,3)),this.setAttribute("uv",new ot(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new Ts(e.radius,e.segments,e.thetaStart,e.thetaLength)}}class xt extends Lt{constructor(e=1,t=1,n=1,s=32,r=1,a=!1,o=0,c=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:n,radialSegments:s,heightSegments:r,openEnded:a,thetaStart:o,thetaLength:c};const l=this;s=Math.floor(s),r=Math.floor(r);const h=[],f=[],d=[],u=[];let p=0;const x=[],g=n/2;let m=0;M(),a===!1&&(e>0&&v(!0),t>0&&v(!1)),this.setIndex(h),this.setAttribute("position",new ot(f,3)),this.setAttribute("normal",new ot(d,3)),this.setAttribute("uv",new ot(u,2));function M(){const _=new N,R=new N;let T=0;const C=(t-e)/n;for(let L=0;L<=r;L++){const S=[],w=L/r,D=w*(t-e)+e;for(let B=0;B<=s;B++){const O=B/s,V=O*c+o,X=Math.sin(V),j=Math.cos(V);R.x=D*X,R.y=-w*n+g,R.z=D*j,f.push(R.x,R.y,R.z),_.set(X,C,j).normalize(),d.push(_.x,_.y,_.z),u.push(O,1-w),S.push(p++)}x.push(S)}for(let L=0;L<s;L++)for(let S=0;S<r;S++){const w=x[S][L],D=x[S+1][L],B=x[S+1][L+1],O=x[S][L+1];(e>0||S!==0)&&(h.push(w,D,O),T+=3),(t>0||S!==r-1)&&(h.push(D,B,O),T+=3)}l.addGroup(m,T,0),m+=T}function v(_){const R=p,T=new tt,C=new N;let L=0;const S=_===!0?e:t,w=_===!0?1:-1;for(let B=1;B<=s;B++)f.push(0,g*w,0),d.push(0,w,0),u.push(.5,.5),p++;const D=p;for(let B=0;B<=s;B++){const V=B/s*c+o,X=Math.cos(V),j=Math.sin(V);C.x=S*j,C.y=g*w,C.z=S*X,f.push(C.x,C.y,C.z),d.push(0,w,0),T.x=X*.5+.5,T.y=j*.5*w+.5,u.push(T.x,T.y),p++}for(let B=0;B<s;B++){const O=R+B,V=D+B;_===!0?h.push(V,V+1,O):h.push(V+1,V,O),L+=3}l.addGroup(m,L,_===!0?1:2),m+=L}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new xt(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}}class nr extends xt{constructor(e=1,t=1,n=32,s=1,r=!1,a=0,o=Math.PI*2){super(0,e,t,n,s,r,a,o),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:n,heightSegments:s,openEnded:r,thetaStart:a,thetaLength:o}}static fromJSON(e){return new nr(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}}class ea extends Lt{constructor(e=[],t=[],n=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:n,detail:s};const r=[],a=[];o(s),l(n),h(),this.setAttribute("position",new ot(r,3)),this.setAttribute("normal",new ot(r.slice(),3)),this.setAttribute("uv",new ot(a,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function o(M){const v=new N,_=new N,R=new N;for(let T=0;T<t.length;T+=3)u(t[T+0],v),u(t[T+1],_),u(t[T+2],R),c(v,_,R,M)}function c(M,v,_,R){const T=R+1,C=[];for(let L=0;L<=T;L++){C[L]=[];const S=M.clone().lerp(_,L/T),w=v.clone().lerp(_,L/T),D=T-L;for(let B=0;B<=D;B++)B===0&&L===T?C[L][B]=S:C[L][B]=S.clone().lerp(w,B/D)}for(let L=0;L<T;L++)for(let S=0;S<2*(T-L)-1;S++){const w=Math.floor(S/2);S%2===0?(d(C[L][w+1]),d(C[L+1][w]),d(C[L][w])):(d(C[L][w+1]),d(C[L+1][w+1]),d(C[L+1][w]))}}function l(M){const v=new N;for(let _=0;_<r.length;_+=3)v.x=r[_+0],v.y=r[_+1],v.z=r[_+2],v.normalize().multiplyScalar(M),r[_+0]=v.x,r[_+1]=v.y,r[_+2]=v.z}function h(){const M=new N;for(let v=0;v<r.length;v+=3){M.x=r[v+0],M.y=r[v+1],M.z=r[v+2];const _=g(M)/2/Math.PI+.5,R=m(M)/Math.PI+.5;a.push(_,1-R)}p(),f()}function f(){for(let M=0;M<a.length;M+=6){const v=a[M+0],_=a[M+2],R=a[M+4],T=Math.max(v,_,R),C=Math.min(v,_,R);T>.9&&C<.1&&(v<.2&&(a[M+0]+=1),_<.2&&(a[M+2]+=1),R<.2&&(a[M+4]+=1))}}function d(M){r.push(M.x,M.y,M.z)}function u(M,v){const _=M*3;v.x=e[_+0],v.y=e[_+1],v.z=e[_+2]}function p(){const M=new N,v=new N,_=new N,R=new N,T=new tt,C=new tt,L=new tt;for(let S=0,w=0;S<r.length;S+=9,w+=6){M.set(r[S+0],r[S+1],r[S+2]),v.set(r[S+3],r[S+4],r[S+5]),_.set(r[S+6],r[S+7],r[S+8]),T.set(a[w+0],a[w+1]),C.set(a[w+2],a[w+3]),L.set(a[w+4],a[w+5]),R.copy(M).add(v).add(_).divideScalar(3);const D=g(R);x(T,w+0,M,D),x(C,w+2,v,D),x(L,w+4,_,D)}}function x(M,v,_,R){R<0&&M.x===1&&(a[v]=M.x-1),_.x===0&&_.z===0&&(a[v]=R/2/Math.PI+.5)}function g(M){return Math.atan2(M.z,-M.x)}function m(M){return Math.atan2(-M.y,Math.sqrt(M.x*M.x+M.z*M.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new ea(e.vertices,e.indices,e.radius,e.details)}}class As extends ea{constructor(e=1,t=0){const n=(1+Math.sqrt(5))/2,s=[-1,n,0,1,n,0,-1,-n,0,1,-n,0,0,-1,n,0,1,n,0,-1,-n,0,1,-n,n,0,-1,n,0,1,-n,0,-1,-n,0,1],r=[0,11,5,0,5,1,0,1,7,0,7,10,0,10,11,1,5,9,5,11,4,11,10,2,10,7,6,7,1,8,3,9,4,3,4,2,3,2,6,3,6,8,3,8,9,4,9,5,2,4,11,6,2,10,8,6,7,9,8,1];super(s,r,e,t),this.type="IcosahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new As(e.radius,e.detail)}}class bs extends ea{constructor(e=1,t=0){const n=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(n,s,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new bs(e.radius,e.detail)}}class Hi extends Lt{constructor(e=1,t=1,n=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:n,heightSegments:s};const r=e/2,a=t/2,o=Math.floor(n),c=Math.floor(s),l=o+1,h=c+1,f=e/o,d=t/c,u=[],p=[],x=[],g=[];for(let m=0;m<h;m++){const M=m*d-a;for(let v=0;v<l;v++){const _=v*f-r;p.push(_,-M,0),x.push(0,0,1),g.push(v/o),g.push(1-m/c)}}for(let m=0;m<c;m++)for(let M=0;M<o;M++){const v=M+l*m,_=M+l*(m+1),R=M+1+l*(m+1),T=M+1+l*m;u.push(v,_,T),u.push(_,R,T)}this.setIndex(u),this.setAttribute("position",new ot(p,3)),this.setAttribute("normal",new ot(x,3)),this.setAttribute("uv",new ot(g,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new Hi(e.width,e.height,e.widthSegments,e.heightSegments)}}class ir extends Lt{constructor(e=.5,t=1,n=32,s=1,r=0,a=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:n,phiSegments:s,thetaStart:r,thetaLength:a},n=Math.max(3,n),s=Math.max(1,s);const o=[],c=[],l=[],h=[];let f=e;const d=(t-e)/s,u=new N,p=new tt;for(let x=0;x<=s;x++){for(let g=0;g<=n;g++){const m=r+g/n*a;u.x=f*Math.cos(m),u.y=f*Math.sin(m),c.push(u.x,u.y,u.z),l.push(0,0,1),p.x=(u.x/t+1)/2,p.y=(u.y/t+1)/2,h.push(p.x,p.y)}f+=d}for(let x=0;x<s;x++){const g=x*(n+1);for(let m=0;m<n;m++){const M=m+g,v=M,_=M+n+1,R=M+n+2,T=M+1;o.push(v,_,T),o.push(_,R,T)}}this.setIndex(o),this.setAttribute("position",new ot(c,3)),this.setAttribute("normal",new ot(l,3)),this.setAttribute("uv",new ot(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new ir(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}}class an extends Lt{constructor(e=1,t=32,n=16,s=0,r=Math.PI*2,a=0,o=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:n,phiStart:s,phiLength:r,thetaStart:a,thetaLength:o},t=Math.max(3,Math.floor(t)),n=Math.max(2,Math.floor(n));const c=Math.min(a+o,Math.PI);let l=0;const h=[],f=new N,d=new N,u=[],p=[],x=[],g=[];for(let m=0;m<=n;m++){const M=[],v=m/n;let _=0;m===0&&a===0?_=.5/t:m===n&&c===Math.PI&&(_=-.5/t);for(let R=0;R<=t;R++){const T=R/t;f.x=-e*Math.cos(s+T*r)*Math.sin(a+v*o),f.y=e*Math.cos(a+v*o),f.z=e*Math.sin(s+T*r)*Math.sin(a+v*o),p.push(f.x,f.y,f.z),d.copy(f).normalize(),x.push(d.x,d.y,d.z),g.push(T+_,1-v),M.push(l++)}h.push(M)}for(let m=0;m<n;m++)for(let M=0;M<t;M++){const v=h[m][M+1],_=h[m][M],R=h[m+1][M],T=h[m+1][M+1];(m!==0||a>0)&&u.push(v,_,T),(m!==n-1||c<Math.PI)&&u.push(_,R,T)}this.setIndex(u),this.setAttribute("position",new ot(p,3)),this.setAttribute("normal",new ot(x,3)),this.setAttribute("uv",new ot(g,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new an(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}}class Fn extends Lt{constructor(e=1,t=.4,n=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:n,tubularSegments:s,arc:r},n=Math.floor(n),s=Math.floor(s);const a=[],o=[],c=[],l=[],h=new N,f=new N,d=new N;for(let u=0;u<=n;u++)for(let p=0;p<=s;p++){const x=p/s*r,g=u/n*Math.PI*2;f.x=(e+t*Math.cos(g))*Math.cos(x),f.y=(e+t*Math.cos(g))*Math.sin(x),f.z=t*Math.sin(g),o.push(f.x,f.y,f.z),h.x=e*Math.cos(x),h.y=e*Math.sin(x),d.subVectors(f,h).normalize(),c.push(d.x,d.y,d.z),l.push(p/s),l.push(u/n)}for(let u=1;u<=n;u++)for(let p=1;p<=s;p++){const x=(s+1)*u+p-1,g=(s+1)*(u-1)+p-1,m=(s+1)*(u-1)+p,M=(s+1)*u+p;a.push(x,g,M),a.push(g,m,M)}this.setIndex(a),this.setAttribute("position",new ot(o,3)),this.setAttribute("normal",new ot(c,3)),this.setAttribute("uv",new ot(l,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new Fn(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}}class bn extends ws{constructor(e){super(),this.isMeshStandardMaterial=!0,this.type="MeshStandardMaterial",this.defines={STANDARD:""},this.color=new Fe(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new Fe(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=ch,this.normalScale=new tt(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Nn,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}}class Tu extends ws{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=zd,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}}class Au extends ws{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}}class rl extends Et{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new Fe(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){const t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),this.target!==void 0&&(t.object.target=this.target.uuid),t}}class Ru extends rl{constructor(e,t,n){super(e,n),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(Et.DEFAULT_UP),this.updateMatrix(),this.groundColor=new Fe(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}}const La=new ut,ec=new N,tc=new N;class bh{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new tt(512,512),this.mapType=Un,this.map=null,this.mapPass=null,this.matrix=new ut,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Qr,this._frameExtents=new tt(1,1),this._viewportCount=1,this._viewports=[new Ct(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){const t=this.camera,n=this.matrix;ec.setFromMatrixPosition(e.matrixWorld),t.position.copy(ec),tc.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(tc),t.updateMatrixWorld(),La.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(La,t.coordinateSystem,t.reversedDepth),t.reversedDepth?n.set(.5,0,0,.5,0,.5,0,.5,0,0,1,0,0,0,0,1):n.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),n.multiply(La)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.autoUpdate=e.autoUpdate,this.needsUpdate=e.needsUpdate,this.normalBias=e.normalBias,this.blurSamples=e.blurSamples,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){const e={};return this.intensity!==1&&(e.intensity=this.intensity),this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}}class Cu extends bh{constructor(){super(new sn(50,1,.5,500)),this.isSpotLightShadow=!0,this.focus=1,this.aspect=1}updateMatrices(e){const t=this.camera,n=$r*2*e.angle*this.focus,s=this.mapSize.width/this.mapSize.height*this.aspect,r=e.distance||t.far;(n!==t.fov||s!==t.aspect||r!==t.far)&&(t.fov=n,t.aspect=s,t.far=r,t.updateProjectionMatrix()),super.updateMatrices(e)}copy(e){return super.copy(e),this.focus=e.focus,this}}class Pu extends rl{constructor(e,t,n=0,s=Math.PI/3,r=0,a=2){super(e,t),this.isSpotLight=!0,this.type="SpotLight",this.position.copy(Et.DEFAULT_UP),this.updateMatrix(),this.target=new Et,this.distance=n,this.angle=s,this.penumbra=r,this.decay=a,this.map=null,this.shadow=new Cu}get power(){return this.intensity*Math.PI}set power(e){this.intensity=e/Math.PI}dispose(){this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.angle=e.angle,this.penumbra=e.penumbra,this.decay=e.decay,this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}}class Sh extends xh{constructor(e=-1,t=1,n=1,s=-1,r=.1,a=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=n,this.bottom=s,this.near=r,this.far=a,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,n,s,r,a){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){const e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,s=(this.top+this.bottom)/2;let r=n-e,a=n+e,o=s+t,c=s-t;if(this.view!==null&&this.view.enabled){const l=(this.right-this.left)/this.view.fullWidth/this.zoom,h=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=l*this.view.offsetX,a=r+l*this.view.width,o-=h*this.view.offsetY,c=o-h*this.view.height}this.projectionMatrix.makeOrthographic(r,a,o,c,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){const t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}}class Lu extends bh{constructor(){super(new Sh(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}}class nc extends rl{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(Et.DEFAULT_UP),this.updateMatrix(),this.target=new Et,this.shadow=new Lu}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}}class Iu extends sn{constructor(e=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=e}}const ic=new ut;class Du{constructor(e,t,n=0,s=1/0){this.ray=new nl(e,t),this.near=n,this.far=s,this.camera=null,this.layers=new il,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,(t.near+t.far)/(t.near-t.far)).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):console.error("THREE.Raycaster: Unsupported camera type: "+t.type)}setFromXRController(e){return ic.identity().extractRotation(e.matrixWorld),this.ray.origin.setFromMatrixPosition(e.matrixWorld),this.ray.direction.set(0,0,-1).applyMatrix4(ic),this}intersectObject(e,t=!0,n=[]){return Fo(e,this,n,t),n.sort(sc),n}intersectObjects(e,t=!0,n=[]){for(let s=0,r=e.length;s<r;s++)Fo(e[s],this,n,t);return n.sort(sc),n}}function sc(i,e){return i.distance-e.distance}function Fo(i,e,t,n){let s=!0;if(i.layers.test(e.layers)&&i.raycast(e,t)===!1&&(s=!1),s===!0&&n===!0){const r=i.children;for(let a=0,o=r.length;a<o;a++)Fo(r[a],e,t,!0)}}function rc(i,e,t,n){const s=Uu(n);switch(t){case ah:return i*e;case Zo:return i*e/s.components*s.byteLength;case Jo:return i*e/s.components*s.byteLength;case lh:return i*e*2/s.components*s.byteLength;case Qo:return i*e*2/s.components*s.byteLength;case oh:return i*e*3/s.components*s.byteLength;case vn:return i*e*4/s.components*s.byteLength;case el:return i*e*4/s.components*s.byteLength;case kr:case Br:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*8;case Hr:case Gr:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case lo:case ho:return Math.max(i,16)*Math.max(e,8)/4;case oo:case co:return Math.max(i,8)*Math.max(e,8)/2;case uo:case fo:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*8;case po:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case mo:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case go:return Math.floor((i+4)/5)*Math.floor((e+3)/4)*16;case xo:return Math.floor((i+4)/5)*Math.floor((e+4)/5)*16;case _o:return Math.floor((i+5)/6)*Math.floor((e+4)/5)*16;case vo:return Math.floor((i+5)/6)*Math.floor((e+5)/6)*16;case yo:return Math.floor((i+7)/8)*Math.floor((e+4)/5)*16;case Mo:return Math.floor((i+7)/8)*Math.floor((e+5)/6)*16;case bo:return Math.floor((i+7)/8)*Math.floor((e+7)/8)*16;case So:return Math.floor((i+9)/10)*Math.floor((e+4)/5)*16;case Eo:return Math.floor((i+9)/10)*Math.floor((e+5)/6)*16;case wo:return Math.floor((i+9)/10)*Math.floor((e+7)/8)*16;case To:return Math.floor((i+9)/10)*Math.floor((e+9)/10)*16;case Ao:return Math.floor((i+11)/12)*Math.floor((e+9)/10)*16;case Ro:return Math.floor((i+11)/12)*Math.floor((e+11)/12)*16;case Co:case Po:case Lo:return Math.ceil(i/4)*Math.ceil(e/4)*16;case Io:case Do:return Math.ceil(i/4)*Math.ceil(e/4)*8;case Uo:case No:return Math.ceil(i/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function Uu(i){switch(i){case Un:case nh:return{byteLength:1,components:1};case $s:case ih:case er:return{byteLength:2,components:1};case Ko:case jo:return{byteLength:2,components:4};case Ni:case Yo:case Ln:return{byteLength:4,components:1};case sh:case rh:return{byteLength:4,components:3}}throw new Error(`Unknown texture type ${i}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:qo}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=qo);function Eh(){let i=null,e=!1,t=null,n=null;function s(r,a){t(r,a),n=i.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&(n=i.requestAnimationFrame(s),e=!0)},stop:function(){i.cancelAnimationFrame(n),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){i=r}}}function Nu(i){const e=new WeakMap;function t(o,c){const l=o.array,h=o.usage,f=l.byteLength,d=i.createBuffer();i.bindBuffer(c,d),i.bufferData(c,l,h),o.onUploadCallback();let u;if(l instanceof Float32Array)u=i.FLOAT;else if(typeof Float16Array<"u"&&l instanceof Float16Array)u=i.HALF_FLOAT;else if(l instanceof Uint16Array)o.isFloat16BufferAttribute?u=i.HALF_FLOAT:u=i.UNSIGNED_SHORT;else if(l instanceof Int16Array)u=i.SHORT;else if(l instanceof Uint32Array)u=i.UNSIGNED_INT;else if(l instanceof Int32Array)u=i.INT;else if(l instanceof Int8Array)u=i.BYTE;else if(l instanceof Uint8Array)u=i.UNSIGNED_BYTE;else if(l instanceof Uint8ClampedArray)u=i.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+l);return{buffer:d,type:u,bytesPerElement:l.BYTES_PER_ELEMENT,version:o.version,size:f}}function n(o,c,l){const h=c.array,f=c.updateRanges;if(i.bindBuffer(l,o),f.length===0)i.bufferSubData(l,0,h);else{f.sort((u,p)=>u.start-p.start);let d=0;for(let u=1;u<f.length;u++){const p=f[d],x=f[u];x.start<=p.start+p.count+1?p.count=Math.max(p.count,x.start+x.count-p.start):(++d,f[d]=x)}f.length=d+1;for(let u=0,p=f.length;u<p;u++){const x=f[u];i.bufferSubData(l,x.start*h.BYTES_PER_ELEMENT,h,x.start,x.count)}c.clearUpdateRanges()}c.onUploadCallback()}function s(o){return o.isInterleavedBufferAttribute&&(o=o.data),e.get(o)}function r(o){o.isInterleavedBufferAttribute&&(o=o.data);const c=e.get(o);c&&(i.deleteBuffer(c.buffer),e.delete(o))}function a(o,c){if(o.isInterleavedBufferAttribute&&(o=o.data),o.isGLBufferAttribute){const h=e.get(o);(!h||h.version<o.version)&&e.set(o,{buffer:o.buffer,type:o.type,bytesPerElement:o.elementSize,version:o.version});return}const l=e.get(o);if(l===void 0)e.set(o,t(o,c));else if(l.version<o.version){if(l.size!==o.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");n(l.buffer,o,c),l.version=o.version}}return{get:s,remove:r,update:a}}var zu=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Fu=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,Ou=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,ku=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Bu=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,Hu=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,Gu=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,Vu=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,Wu=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec3 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 ).rgb;
	}
#endif`,Xu=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,qu=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,$u=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,Yu=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,Ku=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,ju=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,Zu=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,Ju=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Qu=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,ef=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,tf=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,nf=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,sf=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec3 vColor;
#endif`,rf=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif
#ifdef USE_BATCHING_COLOR
	vec3 batchingColor = getBatchingColor( getIndirectIndex( gl_DrawID ) );
	vColor.xyz *= batchingColor.xyz;
#endif`,af=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
vec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );
}
mat3 transposeMat3( const in mat3 m ) {
	mat3 tmp;
	tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );
	tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );
	tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );
	return tmp;
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,of=`#ifdef ENVMAP_TYPE_CUBE_UV
	#define cubeUV_minMipLevel 4.0
	#define cubeUV_minTileSize 16.0
	float getFace( vec3 direction ) {
		vec3 absDirection = abs( direction );
		float face = - 1.0;
		if ( absDirection.x > absDirection.z ) {
			if ( absDirection.x > absDirection.y )
				face = direction.x > 0.0 ? 0.0 : 3.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		} else {
			if ( absDirection.z > absDirection.y )
				face = direction.z > 0.0 ? 2.0 : 5.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		}
		return face;
	}
	vec2 getUV( vec3 direction, float face ) {
		vec2 uv;
		if ( face == 0.0 ) {
			uv = vec2( direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 1.0 ) {
			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );
		} else if ( face == 2.0 ) {
			uv = vec2( - direction.x, direction.y ) / abs( direction.z );
		} else if ( face == 3.0 ) {
			uv = vec2( - direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 4.0 ) {
			uv = vec2( - direction.x, direction.z ) / abs( direction.y );
		} else {
			uv = vec2( direction.x, direction.y ) / abs( direction.z );
		}
		return 0.5 * ( uv + 1.0 );
	}
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {
		float face = getFace( direction );
		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );
		mipInt = max( mipInt, cubeUV_minMipLevel );
		float faceSize = exp2( mipInt );
		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;
		if ( face > 2.0 ) {
			uv.y += faceSize;
			face -= 3.0;
		}
		uv.x += face * faceSize;
		uv.x += filterInt * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		uv.x *= CUBEUV_TEXEL_WIDTH;
		uv.y *= CUBEUV_TEXEL_HEIGHT;
		#ifdef texture2DGradEXT
			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;
		#else
			return texture2D( envMap, uv ).rgb;
		#endif
	}
	#define cubeUV_r0 1.0
	#define cubeUV_m0 - 2.0
	#define cubeUV_r1 0.8
	#define cubeUV_m1 - 1.0
	#define cubeUV_r4 0.4
	#define cubeUV_m4 2.0
	#define cubeUV_r5 0.305
	#define cubeUV_m5 3.0
	#define cubeUV_r6 0.21
	#define cubeUV_m6 4.0
	float roughnessToMip( float roughness ) {
		float mip = 0.0;
		if ( roughness >= cubeUV_r1 ) {
			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;
		} else if ( roughness >= cubeUV_r4 ) {
			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;
		} else if ( roughness >= cubeUV_r5 ) {
			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;
		} else if ( roughness >= cubeUV_r6 ) {
			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;
		} else {
			mip = - 2.0 * log2( 1.16 * roughness );		}
		return mip;
	}
	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {
		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );
		float mipF = fract( mip );
		float mipInt = floor( mip );
		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );
		if ( mipF == 0.0 ) {
			return vec4( color0, 1.0 );
		} else {
			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );
			return vec4( mix( color0, color1, mipF ), 1.0 );
		}
	}
#endif`,lf=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
	#ifdef FLIP_SIDED
		transformedTangent = - transformedTangent;
	#endif
#endif`,cf=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,hf=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,df=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,uf=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,ff="gl_FragColor = linearToOutputTexel( gl_FragColor );",pf=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,mf=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * vec3( flipEnvMap * reflectVec.x, reflectVec.yz ) );
	#else
		vec4 envColor = vec4( 0.0 );
	#endif
	#ifdef ENVMAP_BLENDING_MULTIPLY
		outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_MIX )
		outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_ADD )
		outgoingLight += envColor.xyz * specularStrength * reflectivity;
	#endif
#endif`,gf=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,xf=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,_f=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,vf=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,yf=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Mf=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,bf=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,Sf=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Ef=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,wf=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,Tf=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Af=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,Rf=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif`,Cf=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, roughness * roughness) );
			reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
#endif`,Pf=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Lf=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,If=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Df=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,Uf=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = mix( min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.07, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,Nf=`struct PhysicalMaterial {
	vec3 diffuseColor;
	float roughness;
	vec3 specularColor;
	float specularF90;
	float dispersion;
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		float v = 0.5 / ( gv + gl );
		return saturate(v);
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = material.clearcoatRoughness;
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColor;
	float f90 = material.specularF90;
	float roughness = material.roughness;
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transposeMat3( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float a = roughness < 0.25 ? -339.2 * r2 + 161.4 * roughness - 25.9 : -8.48 * r2 + 14.3 * roughness - 9.95;
	float b = roughness < 0.25 ? 44.0 * r2 - 23.7 * roughness + 3.26 : 1.97 * r2 - 3.27 * roughness + 0.72;
	float DG = exp( a * dotNV + b ) + ( roughness < 0.25 ? 0.0 : 0.1 * ( roughness - 0.25 ) );
	return saturate( DG * RECIPROCAL_PI );
}
vec2 DFGApprox( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	const vec4 c0 = vec4( - 1, - 0.0275, - 0.572, 0.022 );
	const vec4 c1 = vec4( 1, 0.0425, 1.04, - 0.04 );
	vec4 r = roughness * c0 + c1;
	float a004 = min( r.x * r.x, exp2( - 9.28 * dotNV ) ) * r.x + r.y;
	vec2 fab = vec2( - 1.04, 1.04 ) * a004 + r.zw;
	return fab;
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColor * t2.x + ( vec3( 1.0 ) - material.specularColor ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseColor * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
	#endif
	reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
	#endif
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.iridescence, material.iridescenceFresnel, material.roughness, singleScattering, multiScattering );
	#else
		computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, singleScattering, multiScattering );
	#endif
	vec3 totalScattering = singleScattering + multiScattering;
	vec3 diffuse = material.diffuseColor * ( 1.0 - max( max( totalScattering.r, totalScattering.g ), totalScattering.b ) );
	reflectedLight.indirectSpecular += radiance * singleScattering;
	reflectedLight.indirectSpecular += multiScattering * cosineWeightedIrradiance;
	reflectedLight.indirectDiffuse += diffuse * cosineWeightedIrradiance;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,zf=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		material.iridescenceFresnel = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		material.iridescenceF0 = Schlick_to_F0( material.iridescenceFresnel, 1.0, dotNVi );
	}
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,Ff=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
		iblIrradiance += getIBLIrradiance( geometryNormal );
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		radiance += getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,Of=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,kf=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,Bf=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Hf=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Gf=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,Vf=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Wf=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,Xf=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,qf=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,$f=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,Yf=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,Kf=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,jf=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,Zf=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,Jf=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,Qf=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,ep=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,tp=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,np=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,ip=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,sp=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,rp=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,ap=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,op=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,lp=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,cp=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,hp=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,dp=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return depth * ( near - far ) - near;
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return ( near * far ) / ( ( far - near ) * depth - far );
}`,up=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,fp=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,pp=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,mp=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,gp=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,xp=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,_p=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform sampler2D pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	float texture2DCompare( sampler2D depths, vec2 uv, float compare ) {
		float depth = unpackRGBAToDepth( texture2D( depths, uv ) );
		#ifdef USE_REVERSED_DEPTH_BUFFER
			return step( depth, compare );
		#else
			return step( compare, depth );
		#endif
	}
	vec2 texture2DDistribution( sampler2D shadow, vec2 uv ) {
		return unpackRGBATo2Half( texture2D( shadow, uv ) );
	}
	float VSMShadow( sampler2D shadow, vec2 uv, float compare ) {
		float occlusion = 1.0;
		vec2 distribution = texture2DDistribution( shadow, uv );
		#ifdef USE_REVERSED_DEPTH_BUFFER
			float hard_shadow = step( distribution.x, compare );
		#else
			float hard_shadow = step( compare, distribution.x );
		#endif
		if ( hard_shadow != 1.0 ) {
			float distance = compare - distribution.x;
			float variance = max( 0.00000, distribution.y * distribution.y );
			float softness_probability = variance / (variance + distance * distance );			softness_probability = clamp( ( softness_probability - 0.3 ) / ( 0.95 - 0.3 ), 0.0, 1.0 );			occlusion = clamp( max( hard_shadow, softness_probability ), 0.0, 1.0 );
		}
		return occlusion;
	}
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		float shadow = 1.0;
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
		bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
		if ( frustumTest ) {
		#if defined( SHADOWMAP_TYPE_PCF )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx0 = - texelSize.x * shadowRadius;
			float dy0 = - texelSize.y * shadowRadius;
			float dx1 = + texelSize.x * shadowRadius;
			float dy1 = + texelSize.y * shadowRadius;
			float dx2 = dx0 / 2.0;
			float dy2 = dy0 / 2.0;
			float dx3 = dx1 / 2.0;
			float dy3 = dy1 / 2.0;
			shadow = (
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy1 ), shadowCoord.z )
			) * ( 1.0 / 17.0 );
		#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx = texelSize.x;
			float dy = texelSize.y;
			vec2 uv = shadowCoord.xy;
			vec2 f = fract( uv * shadowMapSize + 0.5 );
			uv -= f * texelSize;
			shadow = (
				texture2DCompare( shadowMap, uv, shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( dx, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( 0.0, dy ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, 0.0 ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 0.0 ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, dy ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 0.0, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( texture2DCompare( shadowMap, uv + vec2( dx, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( dx, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( mix( texture2DCompare( shadowMap, uv + vec2( -dx, -dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, -dy ), shadowCoord.z ),
						  f.x ),
					 mix( texture2DCompare( shadowMap, uv + vec2( -dx, 2.0 * dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 2.0 * dy ), shadowCoord.z ),
						  f.x ),
					 f.y )
			) * ( 1.0 / 9.0 );
		#elif defined( SHADOWMAP_TYPE_VSM )
			shadow = VSMShadow( shadowMap, shadowCoord.xy, shadowCoord.z );
		#else
			shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );
		#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	vec2 cubeToUV( vec3 v, float texelSizeY ) {
		vec3 absV = abs( v );
		float scaleToCube = 1.0 / max( absV.x, max( absV.y, absV.z ) );
		absV *= scaleToCube;
		v *= scaleToCube * ( 1.0 - 2.0 * texelSizeY );
		vec2 planar = v.xy;
		float almostATexel = 1.5 * texelSizeY;
		float almostOne = 1.0 - almostATexel;
		if ( absV.z >= almostOne ) {
			if ( v.z > 0.0 )
				planar.x = 4.0 - v.x;
		} else if ( absV.x >= almostOne ) {
			float signX = sign( v.x );
			planar.x = v.z * signX + 2.0 * signX;
		} else if ( absV.y >= almostOne ) {
			float signY = sign( v.y );
			planar.x = v.x + 2.0 * signY + 2.0;
			planar.y = v.z * signY - 2.0;
		}
		return vec2( 0.125, 0.25 ) * planar + vec2( 0.375, 0.75 );
	}
	float getPointShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		
		float lightToPositionLength = length( lightToPosition );
		if ( lightToPositionLength - shadowCameraFar <= 0.0 && lightToPositionLength - shadowCameraNear >= 0.0 ) {
			float dp = ( lightToPositionLength - shadowCameraNear ) / ( shadowCameraFar - shadowCameraNear );			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			vec2 texelSize = vec2( 1.0 ) / ( shadowMapSize * vec2( 4.0, 2.0 ) );
			#if defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_PCF_SOFT ) || defined( SHADOWMAP_TYPE_VSM )
				vec2 offset = vec2( - 1, 1 ) * shadowRadius * texelSize.y;
				shadow = (
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxx, texelSize.y ), dp )
				) * ( 1.0 / 9.0 );
			#else
				shadow = texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp );
			#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
#endif`,vp=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,yp=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	vec3 shadowWorldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,Mp=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,bp=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,Sp=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,Ep=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,wp=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,Tp=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,Ap=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,Rp=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,Cp=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,Pp=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = inverseTransformDirection( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseColor, material.specularColor, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,Lp=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,Ip=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,Dp=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,Up=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,Np=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`;const zp=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,Fp=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Op=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,kp=`#ifdef ENVMAP_TYPE_CUBE
	uniform samplerCube envMap;
#elif defined( ENVMAP_TYPE_CUBE_UV )
	uniform sampler2D envMap;
#endif
uniform float flipEnvMap;
uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <cube_uv_reflection_fragment>
void main() {
	#ifdef ENVMAP_TYPE_CUBE
		vec4 texColor = textureCube( envMap, backgroundRotation * vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) );
	#elif defined( ENVMAP_TYPE_CUBE_UV )
		vec4 texColor = textureCubeUV( envMap, backgroundRotation * vWorldDirection, backgroundBlurriness );
	#else
		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Bp=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Hp=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Gp=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,Vp=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,Wp=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,Xp=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main () {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = packDepthToRGBA( dist );
}`,qp=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,$p=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Yp=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,Kp=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,jp=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,Zp=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Jp=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Qp=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,em=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,tm=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,nm=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,im=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <packing>
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( packNormalToRGB( normal ), diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,sm=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,rm=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,am=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,om=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
		float sheenEnergyComp = 1.0 - 0.157 * max3( material.sheenColor );
		outgoingLight = outgoingLight * sheenEnergyComp + sheenSpecularDirect + sheenSpecularIndirect;
	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,lm=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,cm=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,hm=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,dm=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,um=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,fm=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,pm=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,mm=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,et={alphahash_fragment:zu,alphahash_pars_fragment:Fu,alphamap_fragment:Ou,alphamap_pars_fragment:ku,alphatest_fragment:Bu,alphatest_pars_fragment:Hu,aomap_fragment:Gu,aomap_pars_fragment:Vu,batching_pars_vertex:Wu,batching_vertex:Xu,begin_vertex:qu,beginnormal_vertex:$u,bsdfs:Yu,iridescence_fragment:Ku,bumpmap_pars_fragment:ju,clipping_planes_fragment:Zu,clipping_planes_pars_fragment:Ju,clipping_planes_pars_vertex:Qu,clipping_planes_vertex:ef,color_fragment:tf,color_pars_fragment:nf,color_pars_vertex:sf,color_vertex:rf,common:af,cube_uv_reflection_fragment:of,defaultnormal_vertex:lf,displacementmap_pars_vertex:cf,displacementmap_vertex:hf,emissivemap_fragment:df,emissivemap_pars_fragment:uf,colorspace_fragment:ff,colorspace_pars_fragment:pf,envmap_fragment:mf,envmap_common_pars_fragment:gf,envmap_pars_fragment:xf,envmap_pars_vertex:_f,envmap_physical_pars_fragment:Cf,envmap_vertex:vf,fog_vertex:yf,fog_pars_vertex:Mf,fog_fragment:bf,fog_pars_fragment:Sf,gradientmap_pars_fragment:Ef,lightmap_pars_fragment:wf,lights_lambert_fragment:Tf,lights_lambert_pars_fragment:Af,lights_pars_begin:Rf,lights_toon_fragment:Pf,lights_toon_pars_fragment:Lf,lights_phong_fragment:If,lights_phong_pars_fragment:Df,lights_physical_fragment:Uf,lights_physical_pars_fragment:Nf,lights_fragment_begin:zf,lights_fragment_maps:Ff,lights_fragment_end:Of,logdepthbuf_fragment:kf,logdepthbuf_pars_fragment:Bf,logdepthbuf_pars_vertex:Hf,logdepthbuf_vertex:Gf,map_fragment:Vf,map_pars_fragment:Wf,map_particle_fragment:Xf,map_particle_pars_fragment:qf,metalnessmap_fragment:$f,metalnessmap_pars_fragment:Yf,morphinstance_vertex:Kf,morphcolor_vertex:jf,morphnormal_vertex:Zf,morphtarget_pars_vertex:Jf,morphtarget_vertex:Qf,normal_fragment_begin:ep,normal_fragment_maps:tp,normal_pars_fragment:np,normal_pars_vertex:ip,normal_vertex:sp,normalmap_pars_fragment:rp,clearcoat_normal_fragment_begin:ap,clearcoat_normal_fragment_maps:op,clearcoat_pars_fragment:lp,iridescence_pars_fragment:cp,opaque_fragment:hp,packing:dp,premultiplied_alpha_fragment:up,project_vertex:fp,dithering_fragment:pp,dithering_pars_fragment:mp,roughnessmap_fragment:gp,roughnessmap_pars_fragment:xp,shadowmap_pars_fragment:_p,shadowmap_pars_vertex:vp,shadowmap_vertex:yp,shadowmask_pars_fragment:Mp,skinbase_vertex:bp,skinning_pars_vertex:Sp,skinning_vertex:Ep,skinnormal_vertex:wp,specularmap_fragment:Tp,specularmap_pars_fragment:Ap,tonemapping_fragment:Rp,tonemapping_pars_fragment:Cp,transmission_fragment:Pp,transmission_pars_fragment:Lp,uv_pars_fragment:Ip,uv_pars_vertex:Dp,uv_vertex:Up,worldpos_vertex:Np,background_vert:zp,background_frag:Fp,backgroundCube_vert:Op,backgroundCube_frag:kp,cube_vert:Bp,cube_frag:Hp,depth_vert:Gp,depth_frag:Vp,distanceRGBA_vert:Wp,distanceRGBA_frag:Xp,equirect_vert:qp,equirect_frag:$p,linedashed_vert:Yp,linedashed_frag:Kp,meshbasic_vert:jp,meshbasic_frag:Zp,meshlambert_vert:Jp,meshlambert_frag:Qp,meshmatcap_vert:em,meshmatcap_frag:tm,meshnormal_vert:nm,meshnormal_frag:im,meshphong_vert:sm,meshphong_frag:rm,meshphysical_vert:am,meshphysical_frag:om,meshtoon_vert:lm,meshtoon_frag:cm,points_vert:hm,points_frag:dm,shadow_vert:um,shadow_frag:fm,sprite_vert:pm,sprite_frag:mm},_e={common:{diffuse:{value:new Fe(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new Ze},alphaMap:{value:null},alphaMapTransform:{value:new Ze},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new Ze}},envmap:{envMap:{value:null},envMapRotation:{value:new Ze},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new Ze}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new Ze}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new Ze},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new Ze},normalScale:{value:new tt(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new Ze},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new Ze}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new Ze}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new Ze}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new Fe(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new Fe(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new Ze},alphaTest:{value:0},uvTransform:{value:new Ze}},sprite:{diffuse:{value:new Fe(16777215)},opacity:{value:1},center:{value:new tt(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new Ze},alphaMap:{value:null},alphaMapTransform:{value:new Ze},alphaTest:{value:0}}},Rn={basic:{uniforms:Yt([_e.common,_e.specularmap,_e.envmap,_e.aomap,_e.lightmap,_e.fog]),vertexShader:et.meshbasic_vert,fragmentShader:et.meshbasic_frag},lambert:{uniforms:Yt([_e.common,_e.specularmap,_e.envmap,_e.aomap,_e.lightmap,_e.emissivemap,_e.bumpmap,_e.normalmap,_e.displacementmap,_e.fog,_e.lights,{emissive:{value:new Fe(0)}}]),vertexShader:et.meshlambert_vert,fragmentShader:et.meshlambert_frag},phong:{uniforms:Yt([_e.common,_e.specularmap,_e.envmap,_e.aomap,_e.lightmap,_e.emissivemap,_e.bumpmap,_e.normalmap,_e.displacementmap,_e.fog,_e.lights,{emissive:{value:new Fe(0)},specular:{value:new Fe(1118481)},shininess:{value:30}}]),vertexShader:et.meshphong_vert,fragmentShader:et.meshphong_frag},standard:{uniforms:Yt([_e.common,_e.envmap,_e.aomap,_e.lightmap,_e.emissivemap,_e.bumpmap,_e.normalmap,_e.displacementmap,_e.roughnessmap,_e.metalnessmap,_e.fog,_e.lights,{emissive:{value:new Fe(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:et.meshphysical_vert,fragmentShader:et.meshphysical_frag},toon:{uniforms:Yt([_e.common,_e.aomap,_e.lightmap,_e.emissivemap,_e.bumpmap,_e.normalmap,_e.displacementmap,_e.gradientmap,_e.fog,_e.lights,{emissive:{value:new Fe(0)}}]),vertexShader:et.meshtoon_vert,fragmentShader:et.meshtoon_frag},matcap:{uniforms:Yt([_e.common,_e.bumpmap,_e.normalmap,_e.displacementmap,_e.fog,{matcap:{value:null}}]),vertexShader:et.meshmatcap_vert,fragmentShader:et.meshmatcap_frag},points:{uniforms:Yt([_e.points,_e.fog]),vertexShader:et.points_vert,fragmentShader:et.points_frag},dashed:{uniforms:Yt([_e.common,_e.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:et.linedashed_vert,fragmentShader:et.linedashed_frag},depth:{uniforms:Yt([_e.common,_e.displacementmap]),vertexShader:et.depth_vert,fragmentShader:et.depth_frag},normal:{uniforms:Yt([_e.common,_e.bumpmap,_e.normalmap,_e.displacementmap,{opacity:{value:1}}]),vertexShader:et.meshnormal_vert,fragmentShader:et.meshnormal_frag},sprite:{uniforms:Yt([_e.sprite,_e.fog]),vertexShader:et.sprite_vert,fragmentShader:et.sprite_frag},background:{uniforms:{uvTransform:{value:new Ze},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:et.background_vert,fragmentShader:et.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new Ze}},vertexShader:et.backgroundCube_vert,fragmentShader:et.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:et.cube_vert,fragmentShader:et.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:et.equirect_vert,fragmentShader:et.equirect_frag},distanceRGBA:{uniforms:Yt([_e.common,_e.displacementmap,{referencePosition:{value:new N},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:et.distanceRGBA_vert,fragmentShader:et.distanceRGBA_frag},shadow:{uniforms:Yt([_e.lights,_e.fog,{color:{value:new Fe(0)},opacity:{value:1}}]),vertexShader:et.shadow_vert,fragmentShader:et.shadow_frag}};Rn.physical={uniforms:Yt([Rn.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new Ze},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new Ze},clearcoatNormalScale:{value:new tt(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new Ze},dispersion:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new Ze},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new Ze},sheen:{value:0},sheenColor:{value:new Fe(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new Ze},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new Ze},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new Ze},transmissionSamplerSize:{value:new tt},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new Ze},attenuationDistance:{value:0},attenuationColor:{value:new Fe(0)},specularColor:{value:new Fe(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new Ze},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new Ze},anisotropyVector:{value:new tt},anisotropyMap:{value:null},anisotropyMapTransform:{value:new Ze}}]),vertexShader:et.meshphysical_vert,fragmentShader:et.meshphysical_frag};const Ir={r:0,b:0,g:0},wi=new Nn,gm=new ut;function xm(i,e,t,n,s,r,a){const o=new Fe(0);let c=r===!0?0:1,l,h,f=null,d=0,u=null;function p(v){let _=v.isScene===!0?v.background:null;return _&&_.isTexture&&(_=(v.backgroundBlurriness>0?t:e).get(_)),_}function x(v){let _=!1;const R=p(v);R===null?m(o,c):R&&R.isColor&&(m(R,1),_=!0);const T=i.xr.getEnvironmentBlendMode();T==="additive"?n.buffers.color.setClear(0,0,0,1,a):T==="alpha-blend"&&n.buffers.color.setClear(0,0,0,0,a),(i.autoClear||_)&&(n.buffers.depth.setTest(!0),n.buffers.depth.setMask(!0),n.buffers.color.setMask(!0),i.clear(i.autoClearColor,i.autoClearDepth,i.autoClearStencil))}function g(v,_){const R=p(_);R&&(R.isCubeTexture||R.mapping===Jr)?(h===void 0&&(h=new at(new Gt(1,1,1),new zn({name:"BackgroundCubeMaterial",uniforms:Ms(Rn.backgroundCube.uniforms),vertexShader:Rn.backgroundCube.vertexShader,fragmentShader:Rn.backgroundCube.fragmentShader,side:qt,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),h.geometry.deleteAttribute("normal"),h.geometry.deleteAttribute("uv"),h.onBeforeRender=function(T,C,L){this.matrixWorld.copyPosition(L.matrixWorld)},Object.defineProperty(h.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(h)),wi.copy(_.backgroundRotation),wi.x*=-1,wi.y*=-1,wi.z*=-1,R.isCubeTexture&&R.isRenderTargetTexture===!1&&(wi.y*=-1,wi.z*=-1),h.material.uniforms.envMap.value=R,h.material.uniforms.flipEnvMap.value=R.isCubeTexture&&R.isRenderTargetTexture===!1?-1:1,h.material.uniforms.backgroundBlurriness.value=_.backgroundBlurriness,h.material.uniforms.backgroundIntensity.value=_.backgroundIntensity,h.material.uniforms.backgroundRotation.value.setFromMatrix4(gm.makeRotationFromEuler(wi)),h.material.toneMapped=ct.getTransfer(R.colorSpace)!==mt,(f!==R||d!==R.version||u!==i.toneMapping)&&(h.material.needsUpdate=!0,f=R,d=R.version,u=i.toneMapping),h.layers.enableAll(),v.unshift(h,h.geometry,h.material,0,0,null)):R&&R.isTexture&&(l===void 0&&(l=new at(new Hi(2,2),new zn({name:"BackgroundMaterial",uniforms:Ms(Rn.background.uniforms),vertexShader:Rn.background.vertexShader,fragmentShader:Rn.background.fragmentShader,side:Kn,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute("normal"),Object.defineProperty(l.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(l)),l.material.uniforms.t2D.value=R,l.material.uniforms.backgroundIntensity.value=_.backgroundIntensity,l.material.toneMapped=ct.getTransfer(R.colorSpace)!==mt,R.matrixAutoUpdate===!0&&R.updateMatrix(),l.material.uniforms.uvTransform.value.copy(R.matrix),(f!==R||d!==R.version||u!==i.toneMapping)&&(l.material.needsUpdate=!0,f=R,d=R.version,u=i.toneMapping),l.layers.enableAll(),v.unshift(l,l.geometry,l.material,0,0,null))}function m(v,_){v.getRGB(Ir,gh(i)),n.buffers.color.setClear(Ir.r,Ir.g,Ir.b,_,a)}function M(){h!==void 0&&(h.geometry.dispose(),h.material.dispose(),h=void 0),l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0)}return{getClearColor:function(){return o},setClearColor:function(v,_=1){o.set(v),c=_,m(o,c)},getClearAlpha:function(){return c},setClearAlpha:function(v){c=v,m(o,c)},render:x,addToRenderList:g,dispose:M}}function _m(i,e){const t=i.getParameter(i.MAX_VERTEX_ATTRIBS),n={},s=d(null);let r=s,a=!1;function o(w,D,B,O,V){let X=!1;const j=f(O,B,D);r!==j&&(r=j,l(r.object)),X=u(w,O,B,V),X&&p(w,O,B,V),V!==null&&e.update(V,i.ELEMENT_ARRAY_BUFFER),(X||a)&&(a=!1,_(w,D,B,O),V!==null&&i.bindBuffer(i.ELEMENT_ARRAY_BUFFER,e.get(V).buffer))}function c(){return i.createVertexArray()}function l(w){return i.bindVertexArray(w)}function h(w){return i.deleteVertexArray(w)}function f(w,D,B){const O=B.wireframe===!0;let V=n[w.id];V===void 0&&(V={},n[w.id]=V);let X=V[D.id];X===void 0&&(X={},V[D.id]=X);let j=X[O];return j===void 0&&(j=d(c()),X[O]=j),j}function d(w){const D=[],B=[],O=[];for(let V=0;V<t;V++)D[V]=0,B[V]=0,O[V]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:D,enabledAttributes:B,attributeDivisors:O,object:w,attributes:{},index:null}}function u(w,D,B,O){const V=r.attributes,X=D.attributes;let j=0;const K=B.getAttributes();for(const k in K)if(K[k].location>=0){const le=V[k];let z=X[k];if(z===void 0&&(k==="instanceMatrix"&&w.instanceMatrix&&(z=w.instanceMatrix),k==="instanceColor"&&w.instanceColor&&(z=w.instanceColor)),le===void 0||le.attribute!==z||z&&le.data!==z.data)return!0;j++}return r.attributesNum!==j||r.index!==O}function p(w,D,B,O){const V={},X=D.attributes;let j=0;const K=B.getAttributes();for(const k in K)if(K[k].location>=0){let le=X[k];le===void 0&&(k==="instanceMatrix"&&w.instanceMatrix&&(le=w.instanceMatrix),k==="instanceColor"&&w.instanceColor&&(le=w.instanceColor));const z={};z.attribute=le,le&&le.data&&(z.data=le.data),V[k]=z,j++}r.attributes=V,r.attributesNum=j,r.index=O}function x(){const w=r.newAttributes;for(let D=0,B=w.length;D<B;D++)w[D]=0}function g(w){m(w,0)}function m(w,D){const B=r.newAttributes,O=r.enabledAttributes,V=r.attributeDivisors;B[w]=1,O[w]===0&&(i.enableVertexAttribArray(w),O[w]=1),V[w]!==D&&(i.vertexAttribDivisor(w,D),V[w]=D)}function M(){const w=r.newAttributes,D=r.enabledAttributes;for(let B=0,O=D.length;B<O;B++)D[B]!==w[B]&&(i.disableVertexAttribArray(B),D[B]=0)}function v(w,D,B,O,V,X,j){j===!0?i.vertexAttribIPointer(w,D,B,V,X):i.vertexAttribPointer(w,D,B,O,V,X)}function _(w,D,B,O){x();const V=O.attributes,X=B.getAttributes(),j=D.defaultAttributeValues;for(const K in X){const k=X[K];if(k.location>=0){let ie=V[K];if(ie===void 0&&(K==="instanceMatrix"&&w.instanceMatrix&&(ie=w.instanceMatrix),K==="instanceColor"&&w.instanceColor&&(ie=w.instanceColor)),ie!==void 0){const le=ie.normalized,z=ie.itemSize,re=e.get(ie);if(re===void 0)continue;const Ee=re.buffer,ze=re.type,Oe=re.bytesPerElement,ee=ze===i.INT||ze===i.UNSIGNED_INT||ie.gpuType===Yo;if(ie.isInterleavedBufferAttribute){const se=ie.data,me=se.stride,Ue=ie.offset;if(se.isInstancedInterleavedBuffer){for(let Se=0;Se<k.locationSize;Se++)m(k.location+Se,se.meshPerAttribute);w.isInstancedMesh!==!0&&O._maxInstanceCount===void 0&&(O._maxInstanceCount=se.meshPerAttribute*se.count)}else for(let Se=0;Se<k.locationSize;Se++)g(k.location+Se);i.bindBuffer(i.ARRAY_BUFFER,Ee);for(let Se=0;Se<k.locationSize;Se++)v(k.location+Se,z/k.locationSize,ze,le,me*Oe,(Ue+z/k.locationSize*Se)*Oe,ee)}else{if(ie.isInstancedBufferAttribute){for(let se=0;se<k.locationSize;se++)m(k.location+se,ie.meshPerAttribute);w.isInstancedMesh!==!0&&O._maxInstanceCount===void 0&&(O._maxInstanceCount=ie.meshPerAttribute*ie.count)}else for(let se=0;se<k.locationSize;se++)g(k.location+se);i.bindBuffer(i.ARRAY_BUFFER,Ee);for(let se=0;se<k.locationSize;se++)v(k.location+se,z/k.locationSize,ze,le,z*Oe,z/k.locationSize*se*Oe,ee)}}else if(j!==void 0){const le=j[K];if(le!==void 0)switch(le.length){case 2:i.vertexAttrib2fv(k.location,le);break;case 3:i.vertexAttrib3fv(k.location,le);break;case 4:i.vertexAttrib4fv(k.location,le);break;default:i.vertexAttrib1fv(k.location,le)}}}}M()}function R(){L();for(const w in n){const D=n[w];for(const B in D){const O=D[B];for(const V in O)h(O[V].object),delete O[V];delete D[B]}delete n[w]}}function T(w){if(n[w.id]===void 0)return;const D=n[w.id];for(const B in D){const O=D[B];for(const V in O)h(O[V].object),delete O[V];delete D[B]}delete n[w.id]}function C(w){for(const D in n){const B=n[D];if(B[w.id]===void 0)continue;const O=B[w.id];for(const V in O)h(O[V].object),delete O[V];delete B[w.id]}}function L(){S(),a=!0,r!==s&&(r=s,l(r.object))}function S(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:o,reset:L,resetDefaultState:S,dispose:R,releaseStatesOfGeometry:T,releaseStatesOfProgram:C,initAttributes:x,enableAttribute:g,disableUnusedAttributes:M}}function vm(i,e,t){let n;function s(l){n=l}function r(l,h){i.drawArrays(n,l,h),t.update(h,n,1)}function a(l,h,f){f!==0&&(i.drawArraysInstanced(n,l,h,f),t.update(h,n,f))}function o(l,h,f){if(f===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(n,l,0,h,0,f);let u=0;for(let p=0;p<f;p++)u+=h[p];t.update(u,n,1)}function c(l,h,f,d){if(f===0)return;const u=e.get("WEBGL_multi_draw");if(u===null)for(let p=0;p<l.length;p++)a(l[p],h[p],d[p]);else{u.multiDrawArraysInstancedWEBGL(n,l,0,h,0,d,0,f);let p=0;for(let x=0;x<f;x++)p+=h[x]*d[x];t.update(p,n,1)}}this.setMode=s,this.render=r,this.renderInstances=a,this.renderMultiDraw=o,this.renderMultiDrawInstances=c}function ym(i,e,t,n){let s;function r(){if(s!==void 0)return s;if(e.has("EXT_texture_filter_anisotropic")===!0){const C=e.get("EXT_texture_filter_anisotropic");s=i.getParameter(C.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function a(C){return!(C!==vn&&n.convert(C)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_FORMAT))}function o(C){const L=C===er&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(C!==Un&&n.convert(C)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_TYPE)&&C!==Ln&&!L)}function c(C){if(C==="highp"){if(i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.HIGH_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.HIGH_FLOAT).precision>0)return"highp";C="mediump"}return C==="mediump"&&i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.MEDIUM_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let l=t.precision!==void 0?t.precision:"highp";const h=c(l);h!==l&&(console.warn("THREE.WebGLRenderer:",l,"not supported, using",h,"instead."),l=h);const f=t.logarithmicDepthBuffer===!0,d=t.reversedDepthBuffer===!0&&e.has("EXT_clip_control"),u=i.getParameter(i.MAX_TEXTURE_IMAGE_UNITS),p=i.getParameter(i.MAX_VERTEX_TEXTURE_IMAGE_UNITS),x=i.getParameter(i.MAX_TEXTURE_SIZE),g=i.getParameter(i.MAX_CUBE_MAP_TEXTURE_SIZE),m=i.getParameter(i.MAX_VERTEX_ATTRIBS),M=i.getParameter(i.MAX_VERTEX_UNIFORM_VECTORS),v=i.getParameter(i.MAX_VARYING_VECTORS),_=i.getParameter(i.MAX_FRAGMENT_UNIFORM_VECTORS),R=p>0,T=i.getParameter(i.MAX_SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:c,textureFormatReadable:a,textureTypeReadable:o,precision:l,logarithmicDepthBuffer:f,reversedDepthBuffer:d,maxTextures:u,maxVertexTextures:p,maxTextureSize:x,maxCubemapSize:g,maxAttributes:m,maxVertexUniforms:M,maxVaryings:v,maxFragmentUniforms:_,vertexTextures:R,maxSamples:T}}function Mm(i){const e=this;let t=null,n=0,s=!1,r=!1;const a=new ci,o=new Ze,c={value:null,needsUpdate:!1};this.uniform=c,this.numPlanes=0,this.numIntersection=0,this.init=function(f,d){const u=f.length!==0||d||n!==0||s;return s=d,n=f.length,u},this.beginShadows=function(){r=!0,h(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(f,d){t=h(f,d,0)},this.setState=function(f,d,u){const p=f.clippingPlanes,x=f.clipIntersection,g=f.clipShadows,m=i.get(f);if(!s||p===null||p.length===0||r&&!g)r?h(null):l();else{const M=r?0:n,v=M*4;let _=m.clippingState||null;c.value=_,_=h(p,d,v,u);for(let R=0;R!==v;++R)_[R]=t[R];m.clippingState=_,this.numIntersection=x?this.numPlanes:0,this.numPlanes+=M}};function l(){c.value!==t&&(c.value=t,c.needsUpdate=n>0),e.numPlanes=n,e.numIntersection=0}function h(f,d,u,p){const x=f!==null?f.length:0;let g=null;if(x!==0){if(g=c.value,p!==!0||g===null){const m=u+x*4,M=d.matrixWorldInverse;o.getNormalMatrix(M),(g===null||g.length<m)&&(g=new Float32Array(m));for(let v=0,_=u;v!==x;++v,_+=4)a.copy(f[v]).applyMatrix4(M,o),a.normal.toArray(g,_),g[_+3]=a.constant}c.value=g,c.needsUpdate=!0}return e.numPlanes=x,e.numIntersection=0,g}}function bm(i){let e=new WeakMap;function t(a,o){return o===io?a.mapping=_s:o===so&&(a.mapping=vs),a}function n(a){if(a&&a.isTexture){const o=a.mapping;if(o===io||o===so)if(e.has(a)){const c=e.get(a).texture;return t(c,a.mapping)}else{const c=a.image;if(c&&c.height>0){const l=new xu(c.height);return l.fromEquirectangularTexture(i,a),e.set(a,l),a.addEventListener("dispose",s),t(l.texture,a.mapping)}else return null}}return a}function s(a){const o=a.target;o.removeEventListener("dispose",s);const c=e.get(o);c!==void 0&&(e.delete(o),c.dispose())}function r(){e=new WeakMap}return{get:n,dispose:r}}const cs=4,ac=[.125,.215,.35,.446,.526,.582],Li=20,Ia=new Sh,oc=new Fe;let Da=null,Ua=0,Na=0,za=!1;const Ci=(1+Math.sqrt(5))/2,is=1/Ci,lc=[new N(-Ci,is,0),new N(Ci,is,0),new N(-is,0,Ci),new N(is,0,Ci),new N(0,Ci,-is),new N(0,Ci,is),new N(-1,1,-1),new N(1,1,-1),new N(-1,1,1),new N(1,1,1)],Sm=new N;class cc{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,n=.1,s=100,r={}){const{size:a=256,position:o=Sm}=r;Da=this._renderer.getRenderTarget(),Ua=this._renderer.getActiveCubeFace(),Na=this._renderer.getActiveMipmapLevel(),za=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(a);const c=this._allocateTargets();return c.depthBuffer=!0,this._sceneToCubeUV(e,n,s,c,o),t>0&&this._blur(c,0,0,t),this._applyPMREM(c),this._cleanup(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=uc(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=dc(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(Da,Ua,Na),this._renderer.xr.enabled=za,e.scissorTest=!1,Dr(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===_s||e.mapping===vs?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),Da=this._renderer.getRenderTarget(),Ua=this._renderer.getActiveCubeFace(),Na=this._renderer.getActiveMipmapLevel(),za=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;const n=t||this._allocateTargets();return this._textureToCubeUV(e,n),this._applyPMREM(n),this._cleanup(n),n}_allocateTargets(){const e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,n={magFilter:Pn,minFilter:Pn,generateMipmaps:!1,type:er,format:vn,colorSpace:ys,depthBuffer:!1},s=hc(e,t,n);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=hc(e,t,n);const{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=Em(r)),this._blurMaterial=wm(r,e,t)}return s}_compileMaterial(e){const t=new at(this._lodPlanes[0],e);this._renderer.compile(t,Ia)}_sceneToCubeUV(e,t,n,s,r){const c=new sn(90,1,t,n),l=[1,-1,1,1,1,1],h=[1,1,1,-1,-1,-1],f=this._renderer,d=f.autoClear,u=f.toneMapping;f.getClearColor(oc),f.toneMapping=mi,f.autoClear=!1,f.state.buffers.depth.getReversed()&&(f.setRenderTarget(s),f.clearDepth(),f.setRenderTarget(null));const x=new yt({name:"PMREM.Background",side:qt,depthWrite:!1,depthTest:!1}),g=new at(new Gt,x);let m=!1;const M=e.background;M?M.isColor&&(x.color.copy(M),e.background=null,m=!0):(x.color.copy(oc),m=!0);for(let v=0;v<6;v++){const _=v%3;_===0?(c.up.set(0,l[v],0),c.position.set(r.x,r.y,r.z),c.lookAt(r.x+h[v],r.y,r.z)):_===1?(c.up.set(0,0,l[v]),c.position.set(r.x,r.y,r.z),c.lookAt(r.x,r.y+h[v],r.z)):(c.up.set(0,l[v],0),c.position.set(r.x,r.y,r.z),c.lookAt(r.x,r.y,r.z+h[v]));const R=this._cubeSize;Dr(s,_*R,v>2?R:0,R,R),f.setRenderTarget(s),m&&f.render(g,c),f.render(e,c)}g.geometry.dispose(),g.material.dispose(),f.toneMapping=u,f.autoClear=d,e.background=M}_textureToCubeUV(e,t){const n=this._renderer,s=e.mapping===_s||e.mapping===vs;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=uc()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=dc());const r=s?this._cubemapMaterial:this._equirectMaterial,a=new at(this._lodPlanes[0],r),o=r.uniforms;o.envMap.value=e;const c=this._cubeSize;Dr(t,0,0,3*c,2*c),n.setRenderTarget(t),n.render(a,Ia)}_applyPMREM(e){const t=this._renderer,n=t.autoClear;t.autoClear=!1;const s=this._lodPlanes.length;for(let r=1;r<s;r++){const a=Math.sqrt(this._sigmas[r]*this._sigmas[r]-this._sigmas[r-1]*this._sigmas[r-1]),o=lc[(s-r-1)%lc.length];this._blur(e,r-1,r,a,o)}t.autoClear=n}_blur(e,t,n,s,r){const a=this._pingPongRenderTarget;this._halfBlur(e,a,t,n,s,"latitudinal",r),this._halfBlur(a,e,n,n,s,"longitudinal",r)}_halfBlur(e,t,n,s,r,a,o){const c=this._renderer,l=this._blurMaterial;a!=="latitudinal"&&a!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");const h=3,f=new at(this._lodPlanes[s],l),d=l.uniforms,u=this._sizeLods[n]-1,p=isFinite(r)?Math.PI/(2*u):2*Math.PI/(2*Li-1),x=r/p,g=isFinite(r)?1+Math.floor(h*x):Li;g>Li&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${g} samples when the maximum is set to ${Li}`);const m=[];let M=0;for(let C=0;C<Li;++C){const L=C/x,S=Math.exp(-L*L/2);m.push(S),C===0?M+=S:C<g&&(M+=2*S)}for(let C=0;C<m.length;C++)m[C]=m[C]/M;d.envMap.value=e.texture,d.samples.value=g,d.weights.value=m,d.latitudinal.value=a==="latitudinal",o&&(d.poleAxis.value=o);const{_lodMax:v}=this;d.dTheta.value=p,d.mipInt.value=v-n;const _=this._sizeLods[s],R=3*_*(s>v-cs?s-v+cs:0),T=4*(this._cubeSize-_);Dr(t,R,T,3*_,2*_),c.setRenderTarget(t),c.render(f,Ia)}}function Em(i){const e=[],t=[],n=[];let s=i;const r=i-cs+1+ac.length;for(let a=0;a<r;a++){const o=Math.pow(2,s);t.push(o);let c=1/o;a>i-cs?c=ac[a-i+cs-1]:a===0&&(c=0),n.push(c);const l=1/(o-2),h=-l,f=1+l,d=[h,h,f,h,f,f,h,h,f,f,h,f],u=6,p=6,x=3,g=2,m=1,M=new Float32Array(x*p*u),v=new Float32Array(g*p*u),_=new Float32Array(m*p*u);for(let T=0;T<u;T++){const C=T%3*2/3-1,L=T>2?0:-1,S=[C,L,0,C+2/3,L,0,C+2/3,L+1,0,C,L,0,C+2/3,L+1,0,C,L+1,0];M.set(S,x*p*T),v.set(d,g*p*T);const w=[T,T,T,T,T,T];_.set(w,m*p*T)}const R=new Lt;R.setAttribute("position",new Mn(M,x)),R.setAttribute("uv",new Mn(v,g)),R.setAttribute("faceIndex",new Mn(_,m)),e.push(R),s>cs&&s--}return{lodPlanes:e,sizeLods:t,sigmas:n}}function hc(i,e,t){const n=new zi(i,e,t);return n.texture.mapping=Jr,n.texture.name="PMREM.cubeUv",n.scissorTest=!0,n}function Dr(i,e,t,n,s){i.viewport.set(e,t,n,s),i.scissor.set(e,t,n,s)}function wm(i,e,t){const n=new Float32Array(Li),s=new N(0,1,0);return new zn({name:"SphericalGaussianBlur",defines:{n:Li,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${i}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:n},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:al(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform int samples;
			uniform float weights[ n ];
			uniform bool latitudinal;
			uniform float dTheta;
			uniform float mipInt;
			uniform vec3 poleAxis;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			vec3 getSample( float theta, vec3 axis ) {

				float cosTheta = cos( theta );
				// Rodrigues' axis-angle rotation
				vec3 sampleDirection = vOutputDirection * cosTheta
					+ cross( axis, vOutputDirection ) * sin( theta )
					+ axis * dot( axis, vOutputDirection ) * ( 1.0 - cosTheta );

				return bilinearCubeUV( envMap, sampleDirection, mipInt );

			}

			void main() {

				vec3 axis = latitudinal ? poleAxis : cross( poleAxis, vOutputDirection );

				if ( all( equal( axis, vec3( 0.0 ) ) ) ) {

					axis = vec3( vOutputDirection.z, 0.0, - vOutputDirection.x );

				}

				axis = normalize( axis );

				gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );
				gl_FragColor.rgb += weights[ 0 ] * getSample( 0.0, axis );

				for ( int i = 1; i < n; i++ ) {

					if ( i >= samples ) {

						break;

					}

					float theta = dTheta * float( i );
					gl_FragColor.rgb += weights[ i ] * getSample( -1.0 * theta, axis );
					gl_FragColor.rgb += weights[ i ] * getSample( theta, axis );

				}

			}
		`,blending:pi,depthTest:!1,depthWrite:!1})}function dc(){return new zn({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:al(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;

			#include <common>

			void main() {

				vec3 outputDirection = normalize( vOutputDirection );
				vec2 uv = equirectUv( outputDirection );

				gl_FragColor = vec4( texture2D ( envMap, uv ).rgb, 1.0 );

			}
		`,blending:pi,depthTest:!1,depthWrite:!1})}function uc(){return new zn({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:al(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:pi,depthTest:!1,depthWrite:!1})}function al(){return`

		precision mediump float;
		precision mediump int;

		attribute float faceIndex;

		varying vec3 vOutputDirection;

		// RH coordinate system; PMREM face-indexing convention
		vec3 getDirection( vec2 uv, float face ) {

			uv = 2.0 * uv - 1.0;

			vec3 direction = vec3( uv, 1.0 );

			if ( face == 0.0 ) {

				direction = direction.zyx; // ( 1, v, u ) pos x

			} else if ( face == 1.0 ) {

				direction = direction.xzy;
				direction.xz *= -1.0; // ( -u, 1, -v ) pos y

			} else if ( face == 2.0 ) {

				direction.x *= -1.0; // ( -u, v, 1 ) pos z

			} else if ( face == 3.0 ) {

				direction = direction.zyx;
				direction.xz *= -1.0; // ( -1, v, -u ) neg x

			} else if ( face == 4.0 ) {

				direction = direction.xzy;
				direction.xy *= -1.0; // ( -u, -1, v ) neg y

			} else if ( face == 5.0 ) {

				direction.z *= -1.0; // ( u, v, -1 ) neg z

			}

			return direction;

		}

		void main() {

			vOutputDirection = getDirection( uv, faceIndex );
			gl_Position = vec4( position, 1.0 );

		}
	`}function Tm(i){let e=new WeakMap,t=null;function n(o){if(o&&o.isTexture){const c=o.mapping,l=c===io||c===so,h=c===_s||c===vs;if(l||h){let f=e.get(o);const d=f!==void 0?f.texture.pmremVersion:0;if(o.isRenderTargetTexture&&o.pmremVersion!==d)return t===null&&(t=new cc(i)),f=l?t.fromEquirectangular(o,f):t.fromCubemap(o,f),f.texture.pmremVersion=o.pmremVersion,e.set(o,f),f.texture;if(f!==void 0)return f.texture;{const u=o.image;return l&&u&&u.height>0||h&&u&&s(u)?(t===null&&(t=new cc(i)),f=l?t.fromEquirectangular(o):t.fromCubemap(o),f.texture.pmremVersion=o.pmremVersion,e.set(o,f),o.addEventListener("dispose",r),f.texture):null}}}return o}function s(o){let c=0;const l=6;for(let h=0;h<l;h++)o[h]!==void 0&&c++;return c===l}function r(o){const c=o.target;c.removeEventListener("dispose",r);const l=e.get(c);l!==void 0&&(e.delete(c),l.dispose())}function a(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:n,dispose:a}}function Am(i){const e={};function t(n){if(e[n]!==void 0)return e[n];let s;switch(n){case"WEBGL_depth_texture":s=i.getExtension("WEBGL_depth_texture")||i.getExtension("MOZ_WEBGL_depth_texture")||i.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=i.getExtension("EXT_texture_filter_anisotropic")||i.getExtension("MOZ_EXT_texture_filter_anisotropic")||i.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=i.getExtension("WEBGL_compressed_texture_s3tc")||i.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||i.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=i.getExtension("WEBGL_compressed_texture_pvrtc")||i.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=i.getExtension(n)}return e[n]=s,s}return{has:function(n){return t(n)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(n){const s=t(n);return s===null&&Js("THREE.WebGLRenderer: "+n+" extension not supported."),s}}}function Rm(i,e,t,n){const s={},r=new WeakMap;function a(f){const d=f.target;d.index!==null&&e.remove(d.index);for(const p in d.attributes)e.remove(d.attributes[p]);d.removeEventListener("dispose",a),delete s[d.id];const u=r.get(d);u&&(e.remove(u),r.delete(d)),n.releaseStatesOfGeometry(d),d.isInstancedBufferGeometry===!0&&delete d._maxInstanceCount,t.memory.geometries--}function o(f,d){return s[d.id]===!0||(d.addEventListener("dispose",a),s[d.id]=!0,t.memory.geometries++),d}function c(f){const d=f.attributes;for(const u in d)e.update(d[u],i.ARRAY_BUFFER)}function l(f){const d=[],u=f.index,p=f.attributes.position;let x=0;if(u!==null){const M=u.array;x=u.version;for(let v=0,_=M.length;v<_;v+=3){const R=M[v+0],T=M[v+1],C=M[v+2];d.push(R,T,T,C,C,R)}}else if(p!==void 0){const M=p.array;x=p.version;for(let v=0,_=M.length/3-1;v<_;v+=3){const R=v+0,T=v+1,C=v+2;d.push(R,T,T,C,C,R)}}else return;const g=new(dh(d)?mh:ph)(d,1);g.version=x;const m=r.get(f);m&&e.remove(m),r.set(f,g)}function h(f){const d=r.get(f);if(d){const u=f.index;u!==null&&d.version<u.version&&l(f)}else l(f);return r.get(f)}return{get:o,update:c,getWireframeAttribute:h}}function Cm(i,e,t){let n;function s(d){n=d}let r,a;function o(d){r=d.type,a=d.bytesPerElement}function c(d,u){i.drawElements(n,u,r,d*a),t.update(u,n,1)}function l(d,u,p){p!==0&&(i.drawElementsInstanced(n,u,r,d*a,p),t.update(u,n,p))}function h(d,u,p){if(p===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(n,u,0,r,d,0,p);let g=0;for(let m=0;m<p;m++)g+=u[m];t.update(g,n,1)}function f(d,u,p,x){if(p===0)return;const g=e.get("WEBGL_multi_draw");if(g===null)for(let m=0;m<d.length;m++)l(d[m]/a,u[m],x[m]);else{g.multiDrawElementsInstancedWEBGL(n,u,0,r,d,0,x,0,p);let m=0;for(let M=0;M<p;M++)m+=u[M]*x[M];t.update(m,n,1)}}this.setMode=s,this.setIndex=o,this.render=c,this.renderInstances=l,this.renderMultiDraw=h,this.renderMultiDrawInstances=f}function Pm(i){const e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function n(r,a,o){switch(t.calls++,a){case i.TRIANGLES:t.triangles+=o*(r/3);break;case i.LINES:t.lines+=o*(r/2);break;case i.LINE_STRIP:t.lines+=o*(r-1);break;case i.LINE_LOOP:t.lines+=o*r;break;case i.POINTS:t.points+=o*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",a);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:n}}function Lm(i,e,t){const n=new WeakMap,s=new Ct;function r(a,o,c){const l=a.morphTargetInfluences,h=o.morphAttributes.position||o.morphAttributes.normal||o.morphAttributes.color,f=h!==void 0?h.length:0;let d=n.get(o);if(d===void 0||d.count!==f){let w=function(){L.dispose(),n.delete(o),o.removeEventListener("dispose",w)};var u=w;d!==void 0&&d.texture.dispose();const p=o.morphAttributes.position!==void 0,x=o.morphAttributes.normal!==void 0,g=o.morphAttributes.color!==void 0,m=o.morphAttributes.position||[],M=o.morphAttributes.normal||[],v=o.morphAttributes.color||[];let _=0;p===!0&&(_=1),x===!0&&(_=2),g===!0&&(_=3);let R=o.attributes.position.count*_,T=1;R>e.maxTextureSize&&(T=Math.ceil(R/e.maxTextureSize),R=e.maxTextureSize);const C=new Float32Array(R*T*4*f),L=new uh(C,R,T,f);L.type=Ln,L.needsUpdate=!0;const S=_*4;for(let D=0;D<f;D++){const B=m[D],O=M[D],V=v[D],X=R*T*4*D;for(let j=0;j<B.count;j++){const K=j*S;p===!0&&(s.fromBufferAttribute(B,j),C[X+K+0]=s.x,C[X+K+1]=s.y,C[X+K+2]=s.z,C[X+K+3]=0),x===!0&&(s.fromBufferAttribute(O,j),C[X+K+4]=s.x,C[X+K+5]=s.y,C[X+K+6]=s.z,C[X+K+7]=0),g===!0&&(s.fromBufferAttribute(V,j),C[X+K+8]=s.x,C[X+K+9]=s.y,C[X+K+10]=s.z,C[X+K+11]=V.itemSize===4?s.w:1)}}d={count:f,texture:L,size:new tt(R,T)},n.set(o,d),o.addEventListener("dispose",w)}if(a.isInstancedMesh===!0&&a.morphTexture!==null)c.getUniforms().setValue(i,"morphTexture",a.morphTexture,t);else{let p=0;for(let g=0;g<l.length;g++)p+=l[g];const x=o.morphTargetsRelative?1:1-p;c.getUniforms().setValue(i,"morphTargetBaseInfluence",x),c.getUniforms().setValue(i,"morphTargetInfluences",l)}c.getUniforms().setValue(i,"morphTargetsTexture",d.texture,t),c.getUniforms().setValue(i,"morphTargetsTextureSize",d.size)}return{update:r}}function Im(i,e,t,n){let s=new WeakMap;function r(c){const l=n.render.frame,h=c.geometry,f=e.get(c,h);if(s.get(f)!==l&&(e.update(f),s.set(f,l)),c.isInstancedMesh&&(c.hasEventListener("dispose",o)===!1&&c.addEventListener("dispose",o),s.get(c)!==l&&(t.update(c.instanceMatrix,i.ARRAY_BUFFER),c.instanceColor!==null&&t.update(c.instanceColor,i.ARRAY_BUFFER),s.set(c,l))),c.isSkinnedMesh){const d=c.skeleton;s.get(d)!==l&&(d.update(),s.set(d,l))}return f}function a(){s=new WeakMap}function o(c){const l=c.target;l.removeEventListener("dispose",o),t.remove(l.instanceMatrix),l.instanceColor!==null&&t.remove(l.instanceColor)}return{update:r,dispose:a}}const wh=new Kt,fc=new yh(1,1),Th=new uh,Ah=new eu,Rh=new _h,pc=[],mc=[],gc=new Float32Array(16),xc=new Float32Array(9),_c=new Float32Array(4);function Rs(i,e,t){const n=i[0];if(n<=0||n>0)return i;const s=e*t;let r=pc[s];if(r===void 0&&(r=new Float32Array(s),pc[s]=r),e!==0){n.toArray(r,0);for(let a=1,o=0;a!==e;++a)o+=t,i[a].toArray(r,o)}return r}function Ft(i,e){if(i.length!==e.length)return!1;for(let t=0,n=i.length;t<n;t++)if(i[t]!==e[t])return!1;return!0}function Ot(i,e){for(let t=0,n=e.length;t<n;t++)i[t]=e[t]}function ta(i,e){let t=mc[e];t===void 0&&(t=new Int32Array(e),mc[e]=t);for(let n=0;n!==e;++n)t[n]=i.allocateTextureUnit();return t}function Dm(i,e){const t=this.cache;t[0]!==e&&(i.uniform1f(this.addr,e),t[0]=e)}function Um(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Ft(t,e))return;i.uniform2fv(this.addr,e),Ot(t,e)}}function Nm(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(i.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Ft(t,e))return;i.uniform3fv(this.addr,e),Ot(t,e)}}function zm(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Ft(t,e))return;i.uniform4fv(this.addr,e),Ot(t,e)}}function Fm(i,e){const t=this.cache,n=e.elements;if(n===void 0){if(Ft(t,e))return;i.uniformMatrix2fv(this.addr,!1,e),Ot(t,e)}else{if(Ft(t,n))return;_c.set(n),i.uniformMatrix2fv(this.addr,!1,_c),Ot(t,n)}}function Om(i,e){const t=this.cache,n=e.elements;if(n===void 0){if(Ft(t,e))return;i.uniformMatrix3fv(this.addr,!1,e),Ot(t,e)}else{if(Ft(t,n))return;xc.set(n),i.uniformMatrix3fv(this.addr,!1,xc),Ot(t,n)}}function km(i,e){const t=this.cache,n=e.elements;if(n===void 0){if(Ft(t,e))return;i.uniformMatrix4fv(this.addr,!1,e),Ot(t,e)}else{if(Ft(t,n))return;gc.set(n),i.uniformMatrix4fv(this.addr,!1,gc),Ot(t,n)}}function Bm(i,e){const t=this.cache;t[0]!==e&&(i.uniform1i(this.addr,e),t[0]=e)}function Hm(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Ft(t,e))return;i.uniform2iv(this.addr,e),Ot(t,e)}}function Gm(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Ft(t,e))return;i.uniform3iv(this.addr,e),Ot(t,e)}}function Vm(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Ft(t,e))return;i.uniform4iv(this.addr,e),Ot(t,e)}}function Wm(i,e){const t=this.cache;t[0]!==e&&(i.uniform1ui(this.addr,e),t[0]=e)}function Xm(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Ft(t,e))return;i.uniform2uiv(this.addr,e),Ot(t,e)}}function qm(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Ft(t,e))return;i.uniform3uiv(this.addr,e),Ot(t,e)}}function $m(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Ft(t,e))return;i.uniform4uiv(this.addr,e),Ot(t,e)}}function Ym(i,e,t){const n=this.cache,s=t.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s);let r;this.type===i.SAMPLER_2D_SHADOW?(fc.compareFunction=hh,r=fc):r=wh,t.setTexture2D(e||r,s)}function Km(i,e,t){const n=this.cache,s=t.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),t.setTexture3D(e||Ah,s)}function jm(i,e,t){const n=this.cache,s=t.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),t.setTextureCube(e||Rh,s)}function Zm(i,e,t){const n=this.cache,s=t.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),t.setTexture2DArray(e||Th,s)}function Jm(i){switch(i){case 5126:return Dm;case 35664:return Um;case 35665:return Nm;case 35666:return zm;case 35674:return Fm;case 35675:return Om;case 35676:return km;case 5124:case 35670:return Bm;case 35667:case 35671:return Hm;case 35668:case 35672:return Gm;case 35669:case 35673:return Vm;case 5125:return Wm;case 36294:return Xm;case 36295:return qm;case 36296:return $m;case 35678:case 36198:case 36298:case 36306:case 35682:return Ym;case 35679:case 36299:case 36307:return Km;case 35680:case 36300:case 36308:case 36293:return jm;case 36289:case 36303:case 36311:case 36292:return Zm}}function Qm(i,e){i.uniform1fv(this.addr,e)}function e0(i,e){const t=Rs(e,this.size,2);i.uniform2fv(this.addr,t)}function t0(i,e){const t=Rs(e,this.size,3);i.uniform3fv(this.addr,t)}function n0(i,e){const t=Rs(e,this.size,4);i.uniform4fv(this.addr,t)}function i0(i,e){const t=Rs(e,this.size,4);i.uniformMatrix2fv(this.addr,!1,t)}function s0(i,e){const t=Rs(e,this.size,9);i.uniformMatrix3fv(this.addr,!1,t)}function r0(i,e){const t=Rs(e,this.size,16);i.uniformMatrix4fv(this.addr,!1,t)}function a0(i,e){i.uniform1iv(this.addr,e)}function o0(i,e){i.uniform2iv(this.addr,e)}function l0(i,e){i.uniform3iv(this.addr,e)}function c0(i,e){i.uniform4iv(this.addr,e)}function h0(i,e){i.uniform1uiv(this.addr,e)}function d0(i,e){i.uniform2uiv(this.addr,e)}function u0(i,e){i.uniform3uiv(this.addr,e)}function f0(i,e){i.uniform4uiv(this.addr,e)}function p0(i,e,t){const n=this.cache,s=e.length,r=ta(t,s);Ft(n,r)||(i.uniform1iv(this.addr,r),Ot(n,r));for(let a=0;a!==s;++a)t.setTexture2D(e[a]||wh,r[a])}function m0(i,e,t){const n=this.cache,s=e.length,r=ta(t,s);Ft(n,r)||(i.uniform1iv(this.addr,r),Ot(n,r));for(let a=0;a!==s;++a)t.setTexture3D(e[a]||Ah,r[a])}function g0(i,e,t){const n=this.cache,s=e.length,r=ta(t,s);Ft(n,r)||(i.uniform1iv(this.addr,r),Ot(n,r));for(let a=0;a!==s;++a)t.setTextureCube(e[a]||Rh,r[a])}function x0(i,e,t){const n=this.cache,s=e.length,r=ta(t,s);Ft(n,r)||(i.uniform1iv(this.addr,r),Ot(n,r));for(let a=0;a!==s;++a)t.setTexture2DArray(e[a]||Th,r[a])}function _0(i){switch(i){case 5126:return Qm;case 35664:return e0;case 35665:return t0;case 35666:return n0;case 35674:return i0;case 35675:return s0;case 35676:return r0;case 5124:case 35670:return a0;case 35667:case 35671:return o0;case 35668:case 35672:return l0;case 35669:case 35673:return c0;case 5125:return h0;case 36294:return d0;case 36295:return u0;case 36296:return f0;case 35678:case 36198:case 36298:case 36306:case 35682:return p0;case 35679:case 36299:case 36307:return m0;case 35680:case 36300:case 36308:case 36293:return g0;case 36289:case 36303:case 36311:case 36292:return x0}}class v0{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.setValue=Jm(t.type)}}class y0{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=_0(t.type)}}class M0{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,n){const s=this.seq;for(let r=0,a=s.length;r!==a;++r){const o=s[r];o.setValue(e,t[o.id],n)}}}const Fa=/(\w+)(\])?(\[|\.)?/g;function vc(i,e){i.seq.push(e),i.map[e.id]=e}function b0(i,e,t){const n=i.name,s=n.length;for(Fa.lastIndex=0;;){const r=Fa.exec(n),a=Fa.lastIndex;let o=r[1];const c=r[2]==="]",l=r[3];if(c&&(o=o|0),l===void 0||l==="["&&a+2===s){vc(t,l===void 0?new v0(o,i,e):new y0(o,i,e));break}else{let f=t.map[o];f===void 0&&(f=new M0(o),vc(t,f)),t=f}}}class Vr{constructor(e,t){this.seq=[],this.map={};const n=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let s=0;s<n;++s){const r=e.getActiveUniform(t,s),a=e.getUniformLocation(t,r.name);b0(r,a,this)}}setValue(e,t,n,s){const r=this.map[t];r!==void 0&&r.setValue(e,n,s)}setOptional(e,t,n){const s=t[n];s!==void 0&&this.setValue(e,n,s)}static upload(e,t,n,s){for(let r=0,a=t.length;r!==a;++r){const o=t[r],c=n[o.id];c.needsUpdate!==!1&&o.setValue(e,c.value,s)}}static seqWithValue(e,t){const n=[];for(let s=0,r=e.length;s!==r;++s){const a=e[s];a.id in t&&n.push(a)}return n}}function yc(i,e,t){const n=i.createShader(e);return i.shaderSource(n,t),i.compileShader(n),n}const S0=37297;let E0=0;function w0(i,e){const t=i.split(`
`),n=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let a=s;a<r;a++){const o=a+1;n.push(`${o===e?">":" "} ${o}: ${t[a]}`)}return n.join(`
`)}const Mc=new Ze;function T0(i){ct._getMatrix(Mc,ct.workingColorSpace,i);const e=`mat3( ${Mc.elements.map(t=>t.toFixed(4))} )`;switch(ct.getTransfer(i)){case Xr:return[e,"LinearTransferOETF"];case mt:return[e,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space: ",i),[e,"LinearTransferOETF"]}}function bc(i,e,t){const n=i.getShaderParameter(e,i.COMPILE_STATUS),r=(i.getShaderInfoLog(e)||"").trim();if(n&&r==="")return"";const a=/ERROR: 0:(\d+)/.exec(r);if(a){const o=parseInt(a[1]);return t.toUpperCase()+`

`+r+`

`+w0(i.getShaderSource(e),o)}else return r}function A0(i,e){const t=T0(e);return[`vec4 ${i}( vec4 value ) {`,`	return ${t[1]}( vec4( value.rgb * ${t[0]}, value.a ) );`,"}"].join(`
`)}function R0(i,e){let t;switch(e){case Cd:t="Linear";break;case Pd:t="Reinhard";break;case Ld:t="Cineon";break;case $o:t="ACESFilmic";break;case Dd:t="AgX";break;case Ud:t="Neutral";break;case Id:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+i+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}const Ur=new N;function C0(){ct.getLuminanceCoefficients(Ur);const i=Ur.x.toFixed(4),e=Ur.y.toFixed(4),t=Ur.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${i}, ${e}, ${t} );`,"	return dot( weights, rgb );","}"].join(`
`)}function P0(i){return[i.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",i.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(Ws).join(`
`)}function L0(i){const e=[];for(const t in i){const n=i[t];n!==!1&&e.push("#define "+t+" "+n)}return e.join(`
`)}function I0(i,e){const t={},n=i.getProgramParameter(e,i.ACTIVE_ATTRIBUTES);for(let s=0;s<n;s++){const r=i.getActiveAttrib(e,s),a=r.name;let o=1;r.type===i.FLOAT_MAT2&&(o=2),r.type===i.FLOAT_MAT3&&(o=3),r.type===i.FLOAT_MAT4&&(o=4),t[a]={type:r.type,location:i.getAttribLocation(e,a),locationSize:o}}return t}function Ws(i){return i!==""}function Sc(i,e){const t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return i.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function Ec(i,e){return i.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}const D0=/^[ \t]*#include +<([\w\d./]+)>/gm;function Oo(i){return i.replace(D0,N0)}const U0=new Map;function N0(i,e){let t=et[e];if(t===void 0){const n=U0.get(e);if(n!==void 0)t=et[n],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,n);else throw new Error("Can not resolve #include <"+e+">")}return Oo(t)}const z0=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function wc(i){return i.replace(z0,F0)}function F0(i,e,t,n){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=n.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function Tc(i){let e=`precision ${i.precision} float;
	precision ${i.precision} int;
	precision ${i.precision} sampler2D;
	precision ${i.precision} samplerCube;
	precision ${i.precision} sampler3D;
	precision ${i.precision} sampler2DArray;
	precision ${i.precision} sampler2DShadow;
	precision ${i.precision} samplerCubeShadow;
	precision ${i.precision} sampler2DArrayShadow;
	precision ${i.precision} isampler2D;
	precision ${i.precision} isampler3D;
	precision ${i.precision} isamplerCube;
	precision ${i.precision} isampler2DArray;
	precision ${i.precision} usampler2D;
	precision ${i.precision} usampler3D;
	precision ${i.precision} usamplerCube;
	precision ${i.precision} usampler2DArray;
	`;return i.precision==="highp"?e+=`
#define HIGH_PRECISION`:i.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:i.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function O0(i){let e="SHADOWMAP_TYPE_BASIC";return i.shadowMapType===Jc?e="SHADOWMAP_TYPE_PCF":i.shadowMapType===Qc?e="SHADOWMAP_TYPE_PCF_SOFT":i.shadowMapType===Xn&&(e="SHADOWMAP_TYPE_VSM"),e}function k0(i){let e="ENVMAP_TYPE_CUBE";if(i.envMap)switch(i.envMapMode){case _s:case vs:e="ENVMAP_TYPE_CUBE";break;case Jr:e="ENVMAP_TYPE_CUBE_UV";break}return e}function B0(i){let e="ENVMAP_MODE_REFLECTION";return i.envMap&&i.envMapMode===vs&&(e="ENVMAP_MODE_REFRACTION"),e}function H0(i){let e="ENVMAP_BLENDING_NONE";if(i.envMap)switch(i.combine){case eh:e="ENVMAP_BLENDING_MULTIPLY";break;case Ad:e="ENVMAP_BLENDING_MIX";break;case Rd:e="ENVMAP_BLENDING_ADD";break}return e}function G0(i){const e=i.envMapCubeUVHeight;if(e===null)return null;const t=Math.log2(e)-2,n=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),112)),texelHeight:n,maxMip:t}}function V0(i,e,t,n){const s=i.getContext(),r=t.defines;let a=t.vertexShader,o=t.fragmentShader;const c=O0(t),l=k0(t),h=B0(t),f=H0(t),d=G0(t),u=P0(t),p=L0(r),x=s.createProgram();let g,m,M=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(g=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,p].filter(Ws).join(`
`),g.length>0&&(g+=`
`),m=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,p].filter(Ws).join(`
`),m.length>0&&(m+=`
`)):(g=[Tc(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,p,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+h:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+c:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Ws).join(`
`),m=[Tc(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,p,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+l:"",t.envMap?"#define "+h:"",t.envMap?"#define "+f:"",d?"#define CUBEUV_TEXEL_WIDTH "+d.texelWidth:"",d?"#define CUBEUV_TEXEL_HEIGHT "+d.texelHeight:"",d?"#define CUBEUV_MAX_MIP "+d.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor||t.batchingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+c:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==mi?"#define TONE_MAPPING":"",t.toneMapping!==mi?et.tonemapping_pars_fragment:"",t.toneMapping!==mi?R0("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",et.colorspace_pars_fragment,A0("linearToOutputTexel",t.outputColorSpace),C0(),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(Ws).join(`
`)),a=Oo(a),a=Sc(a,t),a=Ec(a,t),o=Oo(o),o=Sc(o,t),o=Ec(o,t),a=wc(a),o=wc(o),t.isRawShaderMaterial!==!0&&(M=`#version 300 es
`,g=[u,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+g,m=["#define varying in",t.glslVersion===Ll?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===Ll?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+m);const v=M+g+a,_=M+m+o,R=yc(s,s.VERTEX_SHADER,v),T=yc(s,s.FRAGMENT_SHADER,_);s.attachShader(x,R),s.attachShader(x,T),t.index0AttributeName!==void 0?s.bindAttribLocation(x,0,t.index0AttributeName):t.morphTargets===!0&&s.bindAttribLocation(x,0,"position"),s.linkProgram(x);function C(D){if(i.debug.checkShaderErrors){const B=s.getProgramInfoLog(x)||"",O=s.getShaderInfoLog(R)||"",V=s.getShaderInfoLog(T)||"",X=B.trim(),j=O.trim(),K=V.trim();let k=!0,ie=!0;if(s.getProgramParameter(x,s.LINK_STATUS)===!1)if(k=!1,typeof i.debug.onShaderError=="function")i.debug.onShaderError(s,x,R,T);else{const le=bc(s,R,"vertex"),z=bc(s,T,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(x,s.VALIDATE_STATUS)+`

Material Name: `+D.name+`
Material Type: `+D.type+`

Program Info Log: `+X+`
`+le+`
`+z)}else X!==""?console.warn("THREE.WebGLProgram: Program Info Log:",X):(j===""||K==="")&&(ie=!1);ie&&(D.diagnostics={runnable:k,programLog:X,vertexShader:{log:j,prefix:g},fragmentShader:{log:K,prefix:m}})}s.deleteShader(R),s.deleteShader(T),L=new Vr(s,x),S=I0(s,x)}let L;this.getUniforms=function(){return L===void 0&&C(this),L};let S;this.getAttributes=function(){return S===void 0&&C(this),S};let w=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return w===!1&&(w=s.getProgramParameter(x,S0)),w},this.destroy=function(){n.releaseStatesOfProgram(this),s.deleteProgram(x),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=E0++,this.cacheKey=e,this.usedTimes=1,this.program=x,this.vertexShader=R,this.fragmentShader=T,this}let W0=0;class X0{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){const t=e.vertexShader,n=e.fragmentShader,s=this._getShaderStage(t),r=this._getShaderStage(n),a=this._getShaderCacheForMaterial(e);return a.has(s)===!1&&(a.add(s),s.usedTimes++),a.has(r)===!1&&(a.add(r),r.usedTimes++),this}remove(e){const t=this.materialCache.get(e);for(const n of t)n.usedTimes--,n.usedTimes===0&&this.shaderCache.delete(n.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){const t=this.materialCache;let n=t.get(e);return n===void 0&&(n=new Set,t.set(e,n)),n}_getShaderStage(e){const t=this.shaderCache;let n=t.get(e);return n===void 0&&(n=new q0(e),t.set(e,n)),n}}class q0{constructor(e){this.id=W0++,this.code=e,this.usedTimes=0}}function $0(i,e,t,n,s,r,a){const o=new il,c=new X0,l=new Set,h=[],f=s.logarithmicDepthBuffer,d=s.vertexTextures;let u=s.precision;const p={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function x(S){return l.add(S),S===0?"uv":`uv${S}`}function g(S,w,D,B,O){const V=B.fog,X=O.geometry,j=S.isMeshStandardMaterial?B.environment:null,K=(S.isMeshStandardMaterial?t:e).get(S.envMap||j),k=K&&K.mapping===Jr?K.image.height:null,ie=p[S.type];S.precision!==null&&(u=s.getMaxPrecision(S.precision),u!==S.precision&&console.warn("THREE.WebGLProgram.getParameters:",S.precision,"not supported, using",u,"instead."));const le=X.morphAttributes.position||X.morphAttributes.normal||X.morphAttributes.color,z=le!==void 0?le.length:0;let re=0;X.morphAttributes.position!==void 0&&(re=1),X.morphAttributes.normal!==void 0&&(re=2),X.morphAttributes.color!==void 0&&(re=3);let Ee,ze,Oe,ee;if(ie){const ht=Rn[ie];Ee=ht.vertexShader,ze=ht.fragmentShader}else Ee=S.vertexShader,ze=S.fragmentShader,c.update(S),Oe=c.getVertexShaderID(S),ee=c.getFragmentShaderID(S);const se=i.getRenderTarget(),me=i.state.buffers.depth.getReversed(),Ue=O.isInstancedMesh===!0,Se=O.isBatchedMesh===!0,$e=!!S.map,b=!!S.matcap,y=!!K,I=!!S.aoMap,U=!!S.lightMap,$=!!S.bumpMap,Z=!!S.normalMap,we=!!S.displacementMap,ce=!!S.emissiveMap,be=!!S.metalnessMap,_t=!!S.roughnessMap,ft=S.anisotropy>0,P=S.clearcoat>0,E=S.dispersion>0,W=S.iridescence>0,ne=S.sheen>0,oe=S.transmission>0,te=ft&&!!S.anisotropyMap,Ce=P&&!!S.clearcoatMap,ue=P&&!!S.clearcoatNormalMap,Re=P&&!!S.clearcoatRoughnessMap,Le=W&&!!S.iridescenceMap,fe=W&&!!S.iridescenceThicknessMap,Me=ne&&!!S.sheenColorMap,We=ne&&!!S.sheenRoughnessMap,Ne=!!S.specularMap,ve=!!S.specularColorMap,Qe=!!S.specularIntensityMap,F=oe&&!!S.transmissionMap,pe=oe&&!!S.thicknessMap,xe=!!S.gradientMap,Ae=!!S.alphaMap,he=S.alphaTest>0,ae=!!S.alphaHash,Ie=!!S.extensions;let Ye=mi;S.toneMapped&&(se===null||se.isXRRenderTarget===!0)&&(Ye=i.toneMapping);const Mt={shaderID:ie,shaderType:S.type,shaderName:S.name,vertexShader:Ee,fragmentShader:ze,defines:S.defines,customVertexShaderID:Oe,customFragmentShaderID:ee,isRawShaderMaterial:S.isRawShaderMaterial===!0,glslVersion:S.glslVersion,precision:u,batching:Se,batchingColor:Se&&O._colorsTexture!==null,instancing:Ue,instancingColor:Ue&&O.instanceColor!==null,instancingMorph:Ue&&O.morphTexture!==null,supportsVertexTextures:d,outputColorSpace:se===null?i.outputColorSpace:se.isXRRenderTarget===!0?se.texture.colorSpace:ys,alphaToCoverage:!!S.alphaToCoverage,map:$e,matcap:b,envMap:y,envMapMode:y&&K.mapping,envMapCubeUVHeight:k,aoMap:I,lightMap:U,bumpMap:$,normalMap:Z,displacementMap:d&&we,emissiveMap:ce,normalMapObjectSpace:Z&&S.normalMapType===Od,normalMapTangentSpace:Z&&S.normalMapType===ch,metalnessMap:be,roughnessMap:_t,anisotropy:ft,anisotropyMap:te,clearcoat:P,clearcoatMap:Ce,clearcoatNormalMap:ue,clearcoatRoughnessMap:Re,dispersion:E,iridescence:W,iridescenceMap:Le,iridescenceThicknessMap:fe,sheen:ne,sheenColorMap:Me,sheenRoughnessMap:We,specularMap:Ne,specularColorMap:ve,specularIntensityMap:Qe,transmission:oe,transmissionMap:F,thicknessMap:pe,gradientMap:xe,opaque:S.transparent===!1&&S.blending===fs&&S.alphaToCoverage===!1,alphaMap:Ae,alphaTest:he,alphaHash:ae,combine:S.combine,mapUv:$e&&x(S.map.channel),aoMapUv:I&&x(S.aoMap.channel),lightMapUv:U&&x(S.lightMap.channel),bumpMapUv:$&&x(S.bumpMap.channel),normalMapUv:Z&&x(S.normalMap.channel),displacementMapUv:we&&x(S.displacementMap.channel),emissiveMapUv:ce&&x(S.emissiveMap.channel),metalnessMapUv:be&&x(S.metalnessMap.channel),roughnessMapUv:_t&&x(S.roughnessMap.channel),anisotropyMapUv:te&&x(S.anisotropyMap.channel),clearcoatMapUv:Ce&&x(S.clearcoatMap.channel),clearcoatNormalMapUv:ue&&x(S.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:Re&&x(S.clearcoatRoughnessMap.channel),iridescenceMapUv:Le&&x(S.iridescenceMap.channel),iridescenceThicknessMapUv:fe&&x(S.iridescenceThicknessMap.channel),sheenColorMapUv:Me&&x(S.sheenColorMap.channel),sheenRoughnessMapUv:We&&x(S.sheenRoughnessMap.channel),specularMapUv:Ne&&x(S.specularMap.channel),specularColorMapUv:ve&&x(S.specularColorMap.channel),specularIntensityMapUv:Qe&&x(S.specularIntensityMap.channel),transmissionMapUv:F&&x(S.transmissionMap.channel),thicknessMapUv:pe&&x(S.thicknessMap.channel),alphaMapUv:Ae&&x(S.alphaMap.channel),vertexTangents:!!X.attributes.tangent&&(Z||ft),vertexColors:S.vertexColors,vertexAlphas:S.vertexColors===!0&&!!X.attributes.color&&X.attributes.color.itemSize===4,pointsUvs:O.isPoints===!0&&!!X.attributes.uv&&($e||Ae),fog:!!V,useFog:S.fog===!0,fogExp2:!!V&&V.isFogExp2,flatShading:S.flatShading===!0&&S.wireframe===!1,sizeAttenuation:S.sizeAttenuation===!0,logarithmicDepthBuffer:f,reversedDepthBuffer:me,skinning:O.isSkinnedMesh===!0,morphTargets:X.morphAttributes.position!==void 0,morphNormals:X.morphAttributes.normal!==void 0,morphColors:X.morphAttributes.color!==void 0,morphTargetsCount:z,morphTextureStride:re,numDirLights:w.directional.length,numPointLights:w.point.length,numSpotLights:w.spot.length,numSpotLightMaps:w.spotLightMap.length,numRectAreaLights:w.rectArea.length,numHemiLights:w.hemi.length,numDirLightShadows:w.directionalShadowMap.length,numPointLightShadows:w.pointShadowMap.length,numSpotLightShadows:w.spotShadowMap.length,numSpotLightShadowsWithMaps:w.numSpotLightShadowsWithMaps,numLightProbes:w.numLightProbes,numClippingPlanes:a.numPlanes,numClipIntersection:a.numIntersection,dithering:S.dithering,shadowMapEnabled:i.shadowMap.enabled&&D.length>0,shadowMapType:i.shadowMap.type,toneMapping:Ye,decodeVideoTexture:$e&&S.map.isVideoTexture===!0&&ct.getTransfer(S.map.colorSpace)===mt,decodeVideoTextureEmissive:ce&&S.emissiveMap.isVideoTexture===!0&&ct.getTransfer(S.emissiveMap.colorSpace)===mt,premultipliedAlpha:S.premultipliedAlpha,doubleSided:S.side===Nt,flipSided:S.side===qt,useDepthPacking:S.depthPacking>=0,depthPacking:S.depthPacking||0,index0AttributeName:S.index0AttributeName,extensionClipCullDistance:Ie&&S.extensions.clipCullDistance===!0&&n.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(Ie&&S.extensions.multiDraw===!0||Se)&&n.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:n.has("KHR_parallel_shader_compile"),customProgramCacheKey:S.customProgramCacheKey()};return Mt.vertexUv1s=l.has(1),Mt.vertexUv2s=l.has(2),Mt.vertexUv3s=l.has(3),l.clear(),Mt}function m(S){const w=[];if(S.shaderID?w.push(S.shaderID):(w.push(S.customVertexShaderID),w.push(S.customFragmentShaderID)),S.defines!==void 0)for(const D in S.defines)w.push(D),w.push(S.defines[D]);return S.isRawShaderMaterial===!1&&(M(w,S),v(w,S),w.push(i.outputColorSpace)),w.push(S.customProgramCacheKey),w.join()}function M(S,w){S.push(w.precision),S.push(w.outputColorSpace),S.push(w.envMapMode),S.push(w.envMapCubeUVHeight),S.push(w.mapUv),S.push(w.alphaMapUv),S.push(w.lightMapUv),S.push(w.aoMapUv),S.push(w.bumpMapUv),S.push(w.normalMapUv),S.push(w.displacementMapUv),S.push(w.emissiveMapUv),S.push(w.metalnessMapUv),S.push(w.roughnessMapUv),S.push(w.anisotropyMapUv),S.push(w.clearcoatMapUv),S.push(w.clearcoatNormalMapUv),S.push(w.clearcoatRoughnessMapUv),S.push(w.iridescenceMapUv),S.push(w.iridescenceThicknessMapUv),S.push(w.sheenColorMapUv),S.push(w.sheenRoughnessMapUv),S.push(w.specularMapUv),S.push(w.specularColorMapUv),S.push(w.specularIntensityMapUv),S.push(w.transmissionMapUv),S.push(w.thicknessMapUv),S.push(w.combine),S.push(w.fogExp2),S.push(w.sizeAttenuation),S.push(w.morphTargetsCount),S.push(w.morphAttributeCount),S.push(w.numDirLights),S.push(w.numPointLights),S.push(w.numSpotLights),S.push(w.numSpotLightMaps),S.push(w.numHemiLights),S.push(w.numRectAreaLights),S.push(w.numDirLightShadows),S.push(w.numPointLightShadows),S.push(w.numSpotLightShadows),S.push(w.numSpotLightShadowsWithMaps),S.push(w.numLightProbes),S.push(w.shadowMapType),S.push(w.toneMapping),S.push(w.numClippingPlanes),S.push(w.numClipIntersection),S.push(w.depthPacking)}function v(S,w){o.disableAll(),w.supportsVertexTextures&&o.enable(0),w.instancing&&o.enable(1),w.instancingColor&&o.enable(2),w.instancingMorph&&o.enable(3),w.matcap&&o.enable(4),w.envMap&&o.enable(5),w.normalMapObjectSpace&&o.enable(6),w.normalMapTangentSpace&&o.enable(7),w.clearcoat&&o.enable(8),w.iridescence&&o.enable(9),w.alphaTest&&o.enable(10),w.vertexColors&&o.enable(11),w.vertexAlphas&&o.enable(12),w.vertexUv1s&&o.enable(13),w.vertexUv2s&&o.enable(14),w.vertexUv3s&&o.enable(15),w.vertexTangents&&o.enable(16),w.anisotropy&&o.enable(17),w.alphaHash&&o.enable(18),w.batching&&o.enable(19),w.dispersion&&o.enable(20),w.batchingColor&&o.enable(21),w.gradientMap&&o.enable(22),S.push(o.mask),o.disableAll(),w.fog&&o.enable(0),w.useFog&&o.enable(1),w.flatShading&&o.enable(2),w.logarithmicDepthBuffer&&o.enable(3),w.reversedDepthBuffer&&o.enable(4),w.skinning&&o.enable(5),w.morphTargets&&o.enable(6),w.morphNormals&&o.enable(7),w.morphColors&&o.enable(8),w.premultipliedAlpha&&o.enable(9),w.shadowMapEnabled&&o.enable(10),w.doubleSided&&o.enable(11),w.flipSided&&o.enable(12),w.useDepthPacking&&o.enable(13),w.dithering&&o.enable(14),w.transmission&&o.enable(15),w.sheen&&o.enable(16),w.opaque&&o.enable(17),w.pointsUvs&&o.enable(18),w.decodeVideoTexture&&o.enable(19),w.decodeVideoTextureEmissive&&o.enable(20),w.alphaToCoverage&&o.enable(21),S.push(o.mask)}function _(S){const w=p[S.type];let D;if(w){const B=Rn[w];D=fu.clone(B.uniforms)}else D=S.uniforms;return D}function R(S,w){let D;for(let B=0,O=h.length;B<O;B++){const V=h[B];if(V.cacheKey===w){D=V,++D.usedTimes;break}}return D===void 0&&(D=new V0(i,w,S,r),h.push(D)),D}function T(S){if(--S.usedTimes===0){const w=h.indexOf(S);h[w]=h[h.length-1],h.pop(),S.destroy()}}function C(S){c.remove(S)}function L(){c.dispose()}return{getParameters:g,getProgramCacheKey:m,getUniforms:_,acquireProgram:R,releaseProgram:T,releaseShaderCache:C,programs:h,dispose:L}}function Y0(){let i=new WeakMap;function e(a){return i.has(a)}function t(a){let o=i.get(a);return o===void 0&&(o={},i.set(a,o)),o}function n(a){i.delete(a)}function s(a,o,c){i.get(a)[o]=c}function r(){i=new WeakMap}return{has:e,get:t,remove:n,update:s,dispose:r}}function K0(i,e){return i.groupOrder!==e.groupOrder?i.groupOrder-e.groupOrder:i.renderOrder!==e.renderOrder?i.renderOrder-e.renderOrder:i.material.id!==e.material.id?i.material.id-e.material.id:i.z!==e.z?i.z-e.z:i.id-e.id}function Ac(i,e){return i.groupOrder!==e.groupOrder?i.groupOrder-e.groupOrder:i.renderOrder!==e.renderOrder?i.renderOrder-e.renderOrder:i.z!==e.z?e.z-i.z:i.id-e.id}function Rc(){const i=[];let e=0;const t=[],n=[],s=[];function r(){e=0,t.length=0,n.length=0,s.length=0}function a(f,d,u,p,x,g){let m=i[e];return m===void 0?(m={id:f.id,object:f,geometry:d,material:u,groupOrder:p,renderOrder:f.renderOrder,z:x,group:g},i[e]=m):(m.id=f.id,m.object=f,m.geometry=d,m.material=u,m.groupOrder=p,m.renderOrder=f.renderOrder,m.z=x,m.group=g),e++,m}function o(f,d,u,p,x,g){const m=a(f,d,u,p,x,g);u.transmission>0?n.push(m):u.transparent===!0?s.push(m):t.push(m)}function c(f,d,u,p,x,g){const m=a(f,d,u,p,x,g);u.transmission>0?n.unshift(m):u.transparent===!0?s.unshift(m):t.unshift(m)}function l(f,d){t.length>1&&t.sort(f||K0),n.length>1&&n.sort(d||Ac),s.length>1&&s.sort(d||Ac)}function h(){for(let f=e,d=i.length;f<d;f++){const u=i[f];if(u.id===null)break;u.id=null,u.object=null,u.geometry=null,u.material=null,u.group=null}}return{opaque:t,transmissive:n,transparent:s,init:r,push:o,unshift:c,finish:h,sort:l}}function j0(){let i=new WeakMap;function e(n,s){const r=i.get(n);let a;return r===void 0?(a=new Rc,i.set(n,[a])):s>=r.length?(a=new Rc,r.push(a)):a=r[s],a}function t(){i=new WeakMap}return{get:e,dispose:t}}function Z0(){const i={};return{get:function(e){if(i[e.id]!==void 0)return i[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new N,color:new Fe};break;case"SpotLight":t={position:new N,direction:new N,color:new Fe,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new N,color:new Fe,distance:0,decay:0};break;case"HemisphereLight":t={direction:new N,skyColor:new Fe,groundColor:new Fe};break;case"RectAreaLight":t={color:new Fe,position:new N,halfWidth:new N,halfHeight:new N};break}return i[e.id]=t,t}}}function J0(){const i={};return{get:function(e){if(i[e.id]!==void 0)return i[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new tt};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new tt};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new tt,shadowCameraNear:1,shadowCameraFar:1e3};break}return i[e.id]=t,t}}}let Q0=0;function eg(i,e){return(e.castShadow?2:0)-(i.castShadow?2:0)+(e.map?1:0)-(i.map?1:0)}function tg(i){const e=new Z0,t=J0(),n={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let l=0;l<9;l++)n.probe.push(new N);const s=new N,r=new ut,a=new ut;function o(l){let h=0,f=0,d=0;for(let S=0;S<9;S++)n.probe[S].set(0,0,0);let u=0,p=0,x=0,g=0,m=0,M=0,v=0,_=0,R=0,T=0,C=0;l.sort(eg);for(let S=0,w=l.length;S<w;S++){const D=l[S],B=D.color,O=D.intensity,V=D.distance,X=D.shadow&&D.shadow.map?D.shadow.map.texture:null;if(D.isAmbientLight)h+=B.r*O,f+=B.g*O,d+=B.b*O;else if(D.isLightProbe){for(let j=0;j<9;j++)n.probe[j].addScaledVector(D.sh.coefficients[j],O);C++}else if(D.isDirectionalLight){const j=e.get(D);if(j.color.copy(D.color).multiplyScalar(D.intensity),D.castShadow){const K=D.shadow,k=t.get(D);k.shadowIntensity=K.intensity,k.shadowBias=K.bias,k.shadowNormalBias=K.normalBias,k.shadowRadius=K.radius,k.shadowMapSize=K.mapSize,n.directionalShadow[u]=k,n.directionalShadowMap[u]=X,n.directionalShadowMatrix[u]=D.shadow.matrix,M++}n.directional[u]=j,u++}else if(D.isSpotLight){const j=e.get(D);j.position.setFromMatrixPosition(D.matrixWorld),j.color.copy(B).multiplyScalar(O),j.distance=V,j.coneCos=Math.cos(D.angle),j.penumbraCos=Math.cos(D.angle*(1-D.penumbra)),j.decay=D.decay,n.spot[x]=j;const K=D.shadow;if(D.map&&(n.spotLightMap[R]=D.map,R++,K.updateMatrices(D),D.castShadow&&T++),n.spotLightMatrix[x]=K.matrix,D.castShadow){const k=t.get(D);k.shadowIntensity=K.intensity,k.shadowBias=K.bias,k.shadowNormalBias=K.normalBias,k.shadowRadius=K.radius,k.shadowMapSize=K.mapSize,n.spotShadow[x]=k,n.spotShadowMap[x]=X,_++}x++}else if(D.isRectAreaLight){const j=e.get(D);j.color.copy(B).multiplyScalar(O),j.halfWidth.set(D.width*.5,0,0),j.halfHeight.set(0,D.height*.5,0),n.rectArea[g]=j,g++}else if(D.isPointLight){const j=e.get(D);if(j.color.copy(D.color).multiplyScalar(D.intensity),j.distance=D.distance,j.decay=D.decay,D.castShadow){const K=D.shadow,k=t.get(D);k.shadowIntensity=K.intensity,k.shadowBias=K.bias,k.shadowNormalBias=K.normalBias,k.shadowRadius=K.radius,k.shadowMapSize=K.mapSize,k.shadowCameraNear=K.camera.near,k.shadowCameraFar=K.camera.far,n.pointShadow[p]=k,n.pointShadowMap[p]=X,n.pointShadowMatrix[p]=D.shadow.matrix,v++}n.point[p]=j,p++}else if(D.isHemisphereLight){const j=e.get(D);j.skyColor.copy(D.color).multiplyScalar(O),j.groundColor.copy(D.groundColor).multiplyScalar(O),n.hemi[m]=j,m++}}g>0&&(i.has("OES_texture_float_linear")===!0?(n.rectAreaLTC1=_e.LTC_FLOAT_1,n.rectAreaLTC2=_e.LTC_FLOAT_2):(n.rectAreaLTC1=_e.LTC_HALF_1,n.rectAreaLTC2=_e.LTC_HALF_2)),n.ambient[0]=h,n.ambient[1]=f,n.ambient[2]=d;const L=n.hash;(L.directionalLength!==u||L.pointLength!==p||L.spotLength!==x||L.rectAreaLength!==g||L.hemiLength!==m||L.numDirectionalShadows!==M||L.numPointShadows!==v||L.numSpotShadows!==_||L.numSpotMaps!==R||L.numLightProbes!==C)&&(n.directional.length=u,n.spot.length=x,n.rectArea.length=g,n.point.length=p,n.hemi.length=m,n.directionalShadow.length=M,n.directionalShadowMap.length=M,n.pointShadow.length=v,n.pointShadowMap.length=v,n.spotShadow.length=_,n.spotShadowMap.length=_,n.directionalShadowMatrix.length=M,n.pointShadowMatrix.length=v,n.spotLightMatrix.length=_+R-T,n.spotLightMap.length=R,n.numSpotLightShadowsWithMaps=T,n.numLightProbes=C,L.directionalLength=u,L.pointLength=p,L.spotLength=x,L.rectAreaLength=g,L.hemiLength=m,L.numDirectionalShadows=M,L.numPointShadows=v,L.numSpotShadows=_,L.numSpotMaps=R,L.numLightProbes=C,n.version=Q0++)}function c(l,h){let f=0,d=0,u=0,p=0,x=0;const g=h.matrixWorldInverse;for(let m=0,M=l.length;m<M;m++){const v=l[m];if(v.isDirectionalLight){const _=n.directional[f];_.direction.setFromMatrixPosition(v.matrixWorld),s.setFromMatrixPosition(v.target.matrixWorld),_.direction.sub(s),_.direction.transformDirection(g),f++}else if(v.isSpotLight){const _=n.spot[u];_.position.setFromMatrixPosition(v.matrixWorld),_.position.applyMatrix4(g),_.direction.setFromMatrixPosition(v.matrixWorld),s.setFromMatrixPosition(v.target.matrixWorld),_.direction.sub(s),_.direction.transformDirection(g),u++}else if(v.isRectAreaLight){const _=n.rectArea[p];_.position.setFromMatrixPosition(v.matrixWorld),_.position.applyMatrix4(g),a.identity(),r.copy(v.matrixWorld),r.premultiply(g),a.extractRotation(r),_.halfWidth.set(v.width*.5,0,0),_.halfHeight.set(0,v.height*.5,0),_.halfWidth.applyMatrix4(a),_.halfHeight.applyMatrix4(a),p++}else if(v.isPointLight){const _=n.point[d];_.position.setFromMatrixPosition(v.matrixWorld),_.position.applyMatrix4(g),d++}else if(v.isHemisphereLight){const _=n.hemi[x];_.direction.setFromMatrixPosition(v.matrixWorld),_.direction.transformDirection(g),x++}}}return{setup:o,setupView:c,state:n}}function Cc(i){const e=new tg(i),t=[],n=[];function s(h){l.camera=h,t.length=0,n.length=0}function r(h){t.push(h)}function a(h){n.push(h)}function o(){e.setup(t)}function c(h){e.setupView(t,h)}const l={lightsArray:t,shadowsArray:n,camera:null,lights:e,transmissionRenderTarget:{}};return{init:s,state:l,setupLights:o,setupLightsView:c,pushLight:r,pushShadow:a}}function ng(i){let e=new WeakMap;function t(s,r=0){const a=e.get(s);let o;return a===void 0?(o=new Cc(i),e.set(s,[o])):r>=a.length?(o=new Cc(i),a.push(o)):o=a[r],o}function n(){e=new WeakMap}return{get:t,dispose:n}}const ig=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,sg=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
#include <packing>
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = unpackRGBATo2Half( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ) );
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = unpackRGBAToDepth( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ) );
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( squared_mean - mean * mean );
	gl_FragColor = pack2HalfToRGBA( vec2( mean, std_dev ) );
}`;function rg(i,e,t){let n=new Qr;const s=new tt,r=new tt,a=new Ct,o=new Tu({depthPacking:Fd}),c=new Au,l={},h=t.maxTextureSize,f={[Kn]:qt,[qt]:Kn,[Nt]:Nt},d=new zn({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new tt},radius:{value:4}},vertexShader:ig,fragmentShader:sg}),u=d.clone();u.defines.HORIZONTAL_PASS=1;const p=new Lt;p.setAttribute("position",new Mn(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));const x=new at(p,d),g=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Jc;let m=this.type;this.render=function(T,C,L){if(g.enabled===!1||g.autoUpdate===!1&&g.needsUpdate===!1||T.length===0)return;const S=i.getRenderTarget(),w=i.getActiveCubeFace(),D=i.getActiveMipmapLevel(),B=i.state;B.setBlending(pi),B.buffers.depth.getReversed()===!0?B.buffers.color.setClear(0,0,0,0):B.buffers.color.setClear(1,1,1,1),B.buffers.depth.setTest(!0),B.setScissorTest(!1);const O=m!==Xn&&this.type===Xn,V=m===Xn&&this.type!==Xn;for(let X=0,j=T.length;X<j;X++){const K=T[X],k=K.shadow;if(k===void 0){console.warn("THREE.WebGLShadowMap:",K,"has no shadow.");continue}if(k.autoUpdate===!1&&k.needsUpdate===!1)continue;s.copy(k.mapSize);const ie=k.getFrameExtents();if(s.multiply(ie),r.copy(k.mapSize),(s.x>h||s.y>h)&&(s.x>h&&(r.x=Math.floor(h/ie.x),s.x=r.x*ie.x,k.mapSize.x=r.x),s.y>h&&(r.y=Math.floor(h/ie.y),s.y=r.y*ie.y,k.mapSize.y=r.y)),k.map===null||O===!0||V===!0){const z=this.type!==Xn?{minFilter:rn,magFilter:rn}:{};k.map!==null&&k.map.dispose(),k.map=new zi(s.x,s.y,z),k.map.texture.name=K.name+".shadowMap",k.camera.updateProjectionMatrix()}i.setRenderTarget(k.map),i.clear();const le=k.getViewportCount();for(let z=0;z<le;z++){const re=k.getViewport(z);a.set(r.x*re.x,r.y*re.y,r.x*re.z,r.y*re.w),B.viewport(a),k.updateMatrices(K,z),n=k.getFrustum(),_(C,L,k.camera,K,this.type)}k.isPointLightShadow!==!0&&this.type===Xn&&M(k,L),k.needsUpdate=!1}m=this.type,g.needsUpdate=!1,i.setRenderTarget(S,w,D)};function M(T,C){const L=e.update(x);d.defines.VSM_SAMPLES!==T.blurSamples&&(d.defines.VSM_SAMPLES=T.blurSamples,u.defines.VSM_SAMPLES=T.blurSamples,d.needsUpdate=!0,u.needsUpdate=!0),T.mapPass===null&&(T.mapPass=new zi(s.x,s.y)),d.uniforms.shadow_pass.value=T.map.texture,d.uniforms.resolution.value=T.mapSize,d.uniforms.radius.value=T.radius,i.setRenderTarget(T.mapPass),i.clear(),i.renderBufferDirect(C,null,L,d,x,null),u.uniforms.shadow_pass.value=T.mapPass.texture,u.uniforms.resolution.value=T.mapSize,u.uniforms.radius.value=T.radius,i.setRenderTarget(T.map),i.clear(),i.renderBufferDirect(C,null,L,u,x,null)}function v(T,C,L,S){let w=null;const D=L.isPointLight===!0?T.customDistanceMaterial:T.customDepthMaterial;if(D!==void 0)w=D;else if(w=L.isPointLight===!0?c:o,i.localClippingEnabled&&C.clipShadows===!0&&Array.isArray(C.clippingPlanes)&&C.clippingPlanes.length!==0||C.displacementMap&&C.displacementScale!==0||C.alphaMap&&C.alphaTest>0||C.map&&C.alphaTest>0||C.alphaToCoverage===!0){const B=w.uuid,O=C.uuid;let V=l[B];V===void 0&&(V={},l[B]=V);let X=V[O];X===void 0&&(X=w.clone(),V[O]=X,C.addEventListener("dispose",R)),w=X}if(w.visible=C.visible,w.wireframe=C.wireframe,S===Xn?w.side=C.shadowSide!==null?C.shadowSide:C.side:w.side=C.shadowSide!==null?C.shadowSide:f[C.side],w.alphaMap=C.alphaMap,w.alphaTest=C.alphaToCoverage===!0?.5:C.alphaTest,w.map=C.map,w.clipShadows=C.clipShadows,w.clippingPlanes=C.clippingPlanes,w.clipIntersection=C.clipIntersection,w.displacementMap=C.displacementMap,w.displacementScale=C.displacementScale,w.displacementBias=C.displacementBias,w.wireframeLinewidth=C.wireframeLinewidth,w.linewidth=C.linewidth,L.isPointLight===!0&&w.isMeshDistanceMaterial===!0){const B=i.properties.get(w);B.light=L}return w}function _(T,C,L,S,w){if(T.visible===!1)return;if(T.layers.test(C.layers)&&(T.isMesh||T.isLine||T.isPoints)&&(T.castShadow||T.receiveShadow&&w===Xn)&&(!T.frustumCulled||n.intersectsObject(T))){T.modelViewMatrix.multiplyMatrices(L.matrixWorldInverse,T.matrixWorld);const O=e.update(T),V=T.material;if(Array.isArray(V)){const X=O.groups;for(let j=0,K=X.length;j<K;j++){const k=X[j],ie=V[k.materialIndex];if(ie&&ie.visible){const le=v(T,ie,S,w);T.onBeforeShadow(i,T,C,L,O,le,k),i.renderBufferDirect(L,null,O,le,T,k),T.onAfterShadow(i,T,C,L,O,le,k)}}}else if(V.visible){const X=v(T,V,S,w);T.onBeforeShadow(i,T,C,L,O,X,null),i.renderBufferDirect(L,null,O,X,T,null),T.onAfterShadow(i,T,C,L,O,X,null)}}const B=T.children;for(let O=0,V=B.length;O<V;O++)_(B[O],C,L,S,w)}function R(T){T.target.removeEventListener("dispose",R);for(const L in l){const S=l[L],w=T.target.uuid;w in S&&(S[w].dispose(),delete S[w])}}}const ag={[ja]:Za,[Ja]:to,[Qa]:no,[xs]:eo,[Za]:ja,[to]:Ja,[no]:Qa,[eo]:xs};function og(i,e){function t(){let F=!1;const pe=new Ct;let xe=null;const Ae=new Ct(0,0,0,0);return{setMask:function(he){xe!==he&&!F&&(i.colorMask(he,he,he,he),xe=he)},setLocked:function(he){F=he},setClear:function(he,ae,Ie,Ye,Mt){Mt===!0&&(he*=Ye,ae*=Ye,Ie*=Ye),pe.set(he,ae,Ie,Ye),Ae.equals(pe)===!1&&(i.clearColor(he,ae,Ie,Ye),Ae.copy(pe))},reset:function(){F=!1,xe=null,Ae.set(-1,0,0,0)}}}function n(){let F=!1,pe=!1,xe=null,Ae=null,he=null;return{setReversed:function(ae){if(pe!==ae){const Ie=e.get("EXT_clip_control");ae?Ie.clipControlEXT(Ie.LOWER_LEFT_EXT,Ie.ZERO_TO_ONE_EXT):Ie.clipControlEXT(Ie.LOWER_LEFT_EXT,Ie.NEGATIVE_ONE_TO_ONE_EXT),pe=ae;const Ye=he;he=null,this.setClear(Ye)}},getReversed:function(){return pe},setTest:function(ae){ae?se(i.DEPTH_TEST):me(i.DEPTH_TEST)},setMask:function(ae){xe!==ae&&!F&&(i.depthMask(ae),xe=ae)},setFunc:function(ae){if(pe&&(ae=ag[ae]),Ae!==ae){switch(ae){case ja:i.depthFunc(i.NEVER);break;case Za:i.depthFunc(i.ALWAYS);break;case Ja:i.depthFunc(i.LESS);break;case xs:i.depthFunc(i.LEQUAL);break;case Qa:i.depthFunc(i.EQUAL);break;case eo:i.depthFunc(i.GEQUAL);break;case to:i.depthFunc(i.GREATER);break;case no:i.depthFunc(i.NOTEQUAL);break;default:i.depthFunc(i.LEQUAL)}Ae=ae}},setLocked:function(ae){F=ae},setClear:function(ae){he!==ae&&(pe&&(ae=1-ae),i.clearDepth(ae),he=ae)},reset:function(){F=!1,xe=null,Ae=null,he=null,pe=!1}}}function s(){let F=!1,pe=null,xe=null,Ae=null,he=null,ae=null,Ie=null,Ye=null,Mt=null;return{setTest:function(ht){F||(ht?se(i.STENCIL_TEST):me(i.STENCIL_TEST))},setMask:function(ht){pe!==ht&&!F&&(i.stencilMask(ht),pe=ht)},setFunc:function(ht,On,En){(xe!==ht||Ae!==On||he!==En)&&(i.stencilFunc(ht,On,En),xe=ht,Ae=On,he=En)},setOp:function(ht,On,En){(ae!==ht||Ie!==On||Ye!==En)&&(i.stencilOp(ht,On,En),ae=ht,Ie=On,Ye=En)},setLocked:function(ht){F=ht},setClear:function(ht){Mt!==ht&&(i.clearStencil(ht),Mt=ht)},reset:function(){F=!1,pe=null,xe=null,Ae=null,he=null,ae=null,Ie=null,Ye=null,Mt=null}}}const r=new t,a=new n,o=new s,c=new WeakMap,l=new WeakMap;let h={},f={},d=new WeakMap,u=[],p=null,x=!1,g=null,m=null,M=null,v=null,_=null,R=null,T=null,C=new Fe(0,0,0),L=0,S=!1,w=null,D=null,B=null,O=null,V=null;const X=i.getParameter(i.MAX_COMBINED_TEXTURE_IMAGE_UNITS);let j=!1,K=0;const k=i.getParameter(i.VERSION);k.indexOf("WebGL")!==-1?(K=parseFloat(/^WebGL (\d)/.exec(k)[1]),j=K>=1):k.indexOf("OpenGL ES")!==-1&&(K=parseFloat(/^OpenGL ES (\d)/.exec(k)[1]),j=K>=2);let ie=null,le={};const z=i.getParameter(i.SCISSOR_BOX),re=i.getParameter(i.VIEWPORT),Ee=new Ct().fromArray(z),ze=new Ct().fromArray(re);function Oe(F,pe,xe,Ae){const he=new Uint8Array(4),ae=i.createTexture();i.bindTexture(F,ae),i.texParameteri(F,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(F,i.TEXTURE_MAG_FILTER,i.NEAREST);for(let Ie=0;Ie<xe;Ie++)F===i.TEXTURE_3D||F===i.TEXTURE_2D_ARRAY?i.texImage3D(pe,0,i.RGBA,1,1,Ae,0,i.RGBA,i.UNSIGNED_BYTE,he):i.texImage2D(pe+Ie,0,i.RGBA,1,1,0,i.RGBA,i.UNSIGNED_BYTE,he);return ae}const ee={};ee[i.TEXTURE_2D]=Oe(i.TEXTURE_2D,i.TEXTURE_2D,1),ee[i.TEXTURE_CUBE_MAP]=Oe(i.TEXTURE_CUBE_MAP,i.TEXTURE_CUBE_MAP_POSITIVE_X,6),ee[i.TEXTURE_2D_ARRAY]=Oe(i.TEXTURE_2D_ARRAY,i.TEXTURE_2D_ARRAY,1,1),ee[i.TEXTURE_3D]=Oe(i.TEXTURE_3D,i.TEXTURE_3D,1,1),r.setClear(0,0,0,1),a.setClear(1),o.setClear(0),se(i.DEPTH_TEST),a.setFunc(xs),$(!1),Z(wl),se(i.CULL_FACE),I(pi);function se(F){h[F]!==!0&&(i.enable(F),h[F]=!0)}function me(F){h[F]!==!1&&(i.disable(F),h[F]=!1)}function Ue(F,pe){return f[F]!==pe?(i.bindFramebuffer(F,pe),f[F]=pe,F===i.DRAW_FRAMEBUFFER&&(f[i.FRAMEBUFFER]=pe),F===i.FRAMEBUFFER&&(f[i.DRAW_FRAMEBUFFER]=pe),!0):!1}function Se(F,pe){let xe=u,Ae=!1;if(F){xe=d.get(pe),xe===void 0&&(xe=[],d.set(pe,xe));const he=F.textures;if(xe.length!==he.length||xe[0]!==i.COLOR_ATTACHMENT0){for(let ae=0,Ie=he.length;ae<Ie;ae++)xe[ae]=i.COLOR_ATTACHMENT0+ae;xe.length=he.length,Ae=!0}}else xe[0]!==i.BACK&&(xe[0]=i.BACK,Ae=!0);Ae&&i.drawBuffers(xe)}function $e(F){return p!==F?(i.useProgram(F),p=F,!0):!1}const b={[Pi]:i.FUNC_ADD,[hd]:i.FUNC_SUBTRACT,[dd]:i.FUNC_REVERSE_SUBTRACT};b[ud]=i.MIN,b[fd]=i.MAX;const y={[pd]:i.ZERO,[md]:i.ONE,[gd]:i.SRC_COLOR,[Ya]:i.SRC_ALPHA,[bd]:i.SRC_ALPHA_SATURATE,[yd]:i.DST_COLOR,[_d]:i.DST_ALPHA,[xd]:i.ONE_MINUS_SRC_COLOR,[Ka]:i.ONE_MINUS_SRC_ALPHA,[Md]:i.ONE_MINUS_DST_COLOR,[vd]:i.ONE_MINUS_DST_ALPHA,[Sd]:i.CONSTANT_COLOR,[Ed]:i.ONE_MINUS_CONSTANT_COLOR,[wd]:i.CONSTANT_ALPHA,[Td]:i.ONE_MINUS_CONSTANT_ALPHA};function I(F,pe,xe,Ae,he,ae,Ie,Ye,Mt,ht){if(F===pi){x===!0&&(me(i.BLEND),x=!1);return}if(x===!1&&(se(i.BLEND),x=!0),F!==cd){if(F!==g||ht!==S){if((m!==Pi||_!==Pi)&&(i.blendEquation(i.FUNC_ADD),m=Pi,_=Pi),ht)switch(F){case fs:i.blendFuncSeparate(i.ONE,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case Tl:i.blendFunc(i.ONE,i.ONE);break;case Al:i.blendFuncSeparate(i.ZERO,i.ONE_MINUS_SRC_COLOR,i.ZERO,i.ONE);break;case Rl:i.blendFuncSeparate(i.DST_COLOR,i.ONE_MINUS_SRC_ALPHA,i.ZERO,i.ONE);break;default:console.error("THREE.WebGLState: Invalid blending: ",F);break}else switch(F){case fs:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case Tl:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE,i.ONE,i.ONE);break;case Al:console.error("THREE.WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case Rl:console.error("THREE.WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:console.error("THREE.WebGLState: Invalid blending: ",F);break}M=null,v=null,R=null,T=null,C.set(0,0,0),L=0,g=F,S=ht}return}he=he||pe,ae=ae||xe,Ie=Ie||Ae,(pe!==m||he!==_)&&(i.blendEquationSeparate(b[pe],b[he]),m=pe,_=he),(xe!==M||Ae!==v||ae!==R||Ie!==T)&&(i.blendFuncSeparate(y[xe],y[Ae],y[ae],y[Ie]),M=xe,v=Ae,R=ae,T=Ie),(Ye.equals(C)===!1||Mt!==L)&&(i.blendColor(Ye.r,Ye.g,Ye.b,Mt),C.copy(Ye),L=Mt),g=F,S=!1}function U(F,pe){F.side===Nt?me(i.CULL_FACE):se(i.CULL_FACE);let xe=F.side===qt;pe&&(xe=!xe),$(xe),F.blending===fs&&F.transparent===!1?I(pi):I(F.blending,F.blendEquation,F.blendSrc,F.blendDst,F.blendEquationAlpha,F.blendSrcAlpha,F.blendDstAlpha,F.blendColor,F.blendAlpha,F.premultipliedAlpha),a.setFunc(F.depthFunc),a.setTest(F.depthTest),a.setMask(F.depthWrite),r.setMask(F.colorWrite);const Ae=F.stencilWrite;o.setTest(Ae),Ae&&(o.setMask(F.stencilWriteMask),o.setFunc(F.stencilFunc,F.stencilRef,F.stencilFuncMask),o.setOp(F.stencilFail,F.stencilZFail,F.stencilZPass)),ce(F.polygonOffset,F.polygonOffsetFactor,F.polygonOffsetUnits),F.alphaToCoverage===!0?se(i.SAMPLE_ALPHA_TO_COVERAGE):me(i.SAMPLE_ALPHA_TO_COVERAGE)}function $(F){w!==F&&(F?i.frontFace(i.CW):i.frontFace(i.CCW),w=F)}function Z(F){F!==od?(se(i.CULL_FACE),F!==D&&(F===wl?i.cullFace(i.BACK):F===ld?i.cullFace(i.FRONT):i.cullFace(i.FRONT_AND_BACK))):me(i.CULL_FACE),D=F}function we(F){F!==B&&(j&&i.lineWidth(F),B=F)}function ce(F,pe,xe){F?(se(i.POLYGON_OFFSET_FILL),(O!==pe||V!==xe)&&(i.polygonOffset(pe,xe),O=pe,V=xe)):me(i.POLYGON_OFFSET_FILL)}function be(F){F?se(i.SCISSOR_TEST):me(i.SCISSOR_TEST)}function _t(F){F===void 0&&(F=i.TEXTURE0+X-1),ie!==F&&(i.activeTexture(F),ie=F)}function ft(F,pe,xe){xe===void 0&&(ie===null?xe=i.TEXTURE0+X-1:xe=ie);let Ae=le[xe];Ae===void 0&&(Ae={type:void 0,texture:void 0},le[xe]=Ae),(Ae.type!==F||Ae.texture!==pe)&&(ie!==xe&&(i.activeTexture(xe),ie=xe),i.bindTexture(F,pe||ee[F]),Ae.type=F,Ae.texture=pe)}function P(){const F=le[ie];F!==void 0&&F.type!==void 0&&(i.bindTexture(F.type,null),F.type=void 0,F.texture=void 0)}function E(){try{i.compressedTexImage2D(...arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function W(){try{i.compressedTexImage3D(...arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function ne(){try{i.texSubImage2D(...arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function oe(){try{i.texSubImage3D(...arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function te(){try{i.compressedTexSubImage2D(...arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function Ce(){try{i.compressedTexSubImage3D(...arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function ue(){try{i.texStorage2D(...arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function Re(){try{i.texStorage3D(...arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function Le(){try{i.texImage2D(...arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function fe(){try{i.texImage3D(...arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function Me(F){Ee.equals(F)===!1&&(i.scissor(F.x,F.y,F.z,F.w),Ee.copy(F))}function We(F){ze.equals(F)===!1&&(i.viewport(F.x,F.y,F.z,F.w),ze.copy(F))}function Ne(F,pe){let xe=l.get(pe);xe===void 0&&(xe=new WeakMap,l.set(pe,xe));let Ae=xe.get(F);Ae===void 0&&(Ae=i.getUniformBlockIndex(pe,F.name),xe.set(F,Ae))}function ve(F,pe){const Ae=l.get(pe).get(F);c.get(pe)!==Ae&&(i.uniformBlockBinding(pe,Ae,F.__bindingPointIndex),c.set(pe,Ae))}function Qe(){i.disable(i.BLEND),i.disable(i.CULL_FACE),i.disable(i.DEPTH_TEST),i.disable(i.POLYGON_OFFSET_FILL),i.disable(i.SCISSOR_TEST),i.disable(i.STENCIL_TEST),i.disable(i.SAMPLE_ALPHA_TO_COVERAGE),i.blendEquation(i.FUNC_ADD),i.blendFunc(i.ONE,i.ZERO),i.blendFuncSeparate(i.ONE,i.ZERO,i.ONE,i.ZERO),i.blendColor(0,0,0,0),i.colorMask(!0,!0,!0,!0),i.clearColor(0,0,0,0),i.depthMask(!0),i.depthFunc(i.LESS),a.setReversed(!1),i.clearDepth(1),i.stencilMask(4294967295),i.stencilFunc(i.ALWAYS,0,4294967295),i.stencilOp(i.KEEP,i.KEEP,i.KEEP),i.clearStencil(0),i.cullFace(i.BACK),i.frontFace(i.CCW),i.polygonOffset(0,0),i.activeTexture(i.TEXTURE0),i.bindFramebuffer(i.FRAMEBUFFER,null),i.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),i.bindFramebuffer(i.READ_FRAMEBUFFER,null),i.useProgram(null),i.lineWidth(1),i.scissor(0,0,i.canvas.width,i.canvas.height),i.viewport(0,0,i.canvas.width,i.canvas.height),h={},ie=null,le={},f={},d=new WeakMap,u=[],p=null,x=!1,g=null,m=null,M=null,v=null,_=null,R=null,T=null,C=new Fe(0,0,0),L=0,S=!1,w=null,D=null,B=null,O=null,V=null,Ee.set(0,0,i.canvas.width,i.canvas.height),ze.set(0,0,i.canvas.width,i.canvas.height),r.reset(),a.reset(),o.reset()}return{buffers:{color:r,depth:a,stencil:o},enable:se,disable:me,bindFramebuffer:Ue,drawBuffers:Se,useProgram:$e,setBlending:I,setMaterial:U,setFlipSided:$,setCullFace:Z,setLineWidth:we,setPolygonOffset:ce,setScissorTest:be,activeTexture:_t,bindTexture:ft,unbindTexture:P,compressedTexImage2D:E,compressedTexImage3D:W,texImage2D:Le,texImage3D:fe,updateUBOMapping:Ne,uniformBlockBinding:ve,texStorage2D:ue,texStorage3D:Re,texSubImage2D:ne,texSubImage3D:oe,compressedTexSubImage2D:te,compressedTexSubImage3D:Ce,scissor:Me,viewport:We,reset:Qe}}function lg(i,e,t,n,s,r,a){const o=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),l=new tt,h=new WeakMap;let f;const d=new WeakMap;let u=!1;try{u=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function p(P,E){return u?new OffscreenCanvas(P,E):Yr("canvas")}function x(P,E,W){let ne=1;const oe=ft(P);if((oe.width>W||oe.height>W)&&(ne=W/Math.max(oe.width,oe.height)),ne<1)if(typeof HTMLImageElement<"u"&&P instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&P instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&P instanceof ImageBitmap||typeof VideoFrame<"u"&&P instanceof VideoFrame){const te=Math.floor(ne*oe.width),Ce=Math.floor(ne*oe.height);f===void 0&&(f=p(te,Ce));const ue=E?p(te,Ce):f;return ue.width=te,ue.height=Ce,ue.getContext("2d").drawImage(P,0,0,te,Ce),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+oe.width+"x"+oe.height+") to ("+te+"x"+Ce+")."),ue}else return"data"in P&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+oe.width+"x"+oe.height+")."),P;return P}function g(P){return P.generateMipmaps}function m(P){i.generateMipmap(P)}function M(P){return P.isWebGLCubeRenderTarget?i.TEXTURE_CUBE_MAP:P.isWebGL3DRenderTarget?i.TEXTURE_3D:P.isWebGLArrayRenderTarget||P.isCompressedArrayTexture?i.TEXTURE_2D_ARRAY:i.TEXTURE_2D}function v(P,E,W,ne,oe=!1){if(P!==null){if(i[P]!==void 0)return i[P];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+P+"'")}let te=E;if(E===i.RED&&(W===i.FLOAT&&(te=i.R32F),W===i.HALF_FLOAT&&(te=i.R16F),W===i.UNSIGNED_BYTE&&(te=i.R8)),E===i.RED_INTEGER&&(W===i.UNSIGNED_BYTE&&(te=i.R8UI),W===i.UNSIGNED_SHORT&&(te=i.R16UI),W===i.UNSIGNED_INT&&(te=i.R32UI),W===i.BYTE&&(te=i.R8I),W===i.SHORT&&(te=i.R16I),W===i.INT&&(te=i.R32I)),E===i.RG&&(W===i.FLOAT&&(te=i.RG32F),W===i.HALF_FLOAT&&(te=i.RG16F),W===i.UNSIGNED_BYTE&&(te=i.RG8)),E===i.RG_INTEGER&&(W===i.UNSIGNED_BYTE&&(te=i.RG8UI),W===i.UNSIGNED_SHORT&&(te=i.RG16UI),W===i.UNSIGNED_INT&&(te=i.RG32UI),W===i.BYTE&&(te=i.RG8I),W===i.SHORT&&(te=i.RG16I),W===i.INT&&(te=i.RG32I)),E===i.RGB_INTEGER&&(W===i.UNSIGNED_BYTE&&(te=i.RGB8UI),W===i.UNSIGNED_SHORT&&(te=i.RGB16UI),W===i.UNSIGNED_INT&&(te=i.RGB32UI),W===i.BYTE&&(te=i.RGB8I),W===i.SHORT&&(te=i.RGB16I),W===i.INT&&(te=i.RGB32I)),E===i.RGBA_INTEGER&&(W===i.UNSIGNED_BYTE&&(te=i.RGBA8UI),W===i.UNSIGNED_SHORT&&(te=i.RGBA16UI),W===i.UNSIGNED_INT&&(te=i.RGBA32UI),W===i.BYTE&&(te=i.RGBA8I),W===i.SHORT&&(te=i.RGBA16I),W===i.INT&&(te=i.RGBA32I)),E===i.RGB&&(W===i.UNSIGNED_INT_5_9_9_9_REV&&(te=i.RGB9_E5),W===i.UNSIGNED_INT_10F_11F_11F_REV&&(te=i.R11F_G11F_B10F)),E===i.RGBA){const Ce=oe?Xr:ct.getTransfer(ne);W===i.FLOAT&&(te=i.RGBA32F),W===i.HALF_FLOAT&&(te=i.RGBA16F),W===i.UNSIGNED_BYTE&&(te=Ce===mt?i.SRGB8_ALPHA8:i.RGBA8),W===i.UNSIGNED_SHORT_4_4_4_4&&(te=i.RGBA4),W===i.UNSIGNED_SHORT_5_5_5_1&&(te=i.RGB5_A1)}return(te===i.R16F||te===i.R32F||te===i.RG16F||te===i.RG32F||te===i.RGBA16F||te===i.RGBA32F)&&e.get("EXT_color_buffer_float"),te}function _(P,E){let W;return P?E===null||E===Ni||E===Ys?W=i.DEPTH24_STENCIL8:E===Ln?W=i.DEPTH32F_STENCIL8:E===$s&&(W=i.DEPTH24_STENCIL8,console.warn("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):E===null||E===Ni||E===Ys?W=i.DEPTH_COMPONENT24:E===Ln?W=i.DEPTH_COMPONENT32F:E===$s&&(W=i.DEPTH_COMPONENT16),W}function R(P,E){return g(P)===!0||P.isFramebufferTexture&&P.minFilter!==rn&&P.minFilter!==Pn?Math.log2(Math.max(E.width,E.height))+1:P.mipmaps!==void 0&&P.mipmaps.length>0?P.mipmaps.length:P.isCompressedTexture&&Array.isArray(P.image)?E.mipmaps.length:1}function T(P){const E=P.target;E.removeEventListener("dispose",T),L(E),E.isVideoTexture&&h.delete(E)}function C(P){const E=P.target;E.removeEventListener("dispose",C),w(E)}function L(P){const E=n.get(P);if(E.__webglInit===void 0)return;const W=P.source,ne=d.get(W);if(ne){const oe=ne[E.__cacheKey];oe.usedTimes--,oe.usedTimes===0&&S(P),Object.keys(ne).length===0&&d.delete(W)}n.remove(P)}function S(P){const E=n.get(P);i.deleteTexture(E.__webglTexture);const W=P.source,ne=d.get(W);delete ne[E.__cacheKey],a.memory.textures--}function w(P){const E=n.get(P);if(P.depthTexture&&(P.depthTexture.dispose(),n.remove(P.depthTexture)),P.isWebGLCubeRenderTarget)for(let ne=0;ne<6;ne++){if(Array.isArray(E.__webglFramebuffer[ne]))for(let oe=0;oe<E.__webglFramebuffer[ne].length;oe++)i.deleteFramebuffer(E.__webglFramebuffer[ne][oe]);else i.deleteFramebuffer(E.__webglFramebuffer[ne]);E.__webglDepthbuffer&&i.deleteRenderbuffer(E.__webglDepthbuffer[ne])}else{if(Array.isArray(E.__webglFramebuffer))for(let ne=0;ne<E.__webglFramebuffer.length;ne++)i.deleteFramebuffer(E.__webglFramebuffer[ne]);else i.deleteFramebuffer(E.__webglFramebuffer);if(E.__webglDepthbuffer&&i.deleteRenderbuffer(E.__webglDepthbuffer),E.__webglMultisampledFramebuffer&&i.deleteFramebuffer(E.__webglMultisampledFramebuffer),E.__webglColorRenderbuffer)for(let ne=0;ne<E.__webglColorRenderbuffer.length;ne++)E.__webglColorRenderbuffer[ne]&&i.deleteRenderbuffer(E.__webglColorRenderbuffer[ne]);E.__webglDepthRenderbuffer&&i.deleteRenderbuffer(E.__webglDepthRenderbuffer)}const W=P.textures;for(let ne=0,oe=W.length;ne<oe;ne++){const te=n.get(W[ne]);te.__webglTexture&&(i.deleteTexture(te.__webglTexture),a.memory.textures--),n.remove(W[ne])}n.remove(P)}let D=0;function B(){D=0}function O(){const P=D;return P>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+P+" texture units while this GPU supports only "+s.maxTextures),D+=1,P}function V(P){const E=[];return E.push(P.wrapS),E.push(P.wrapT),E.push(P.wrapR||0),E.push(P.magFilter),E.push(P.minFilter),E.push(P.anisotropy),E.push(P.internalFormat),E.push(P.format),E.push(P.type),E.push(P.generateMipmaps),E.push(P.premultiplyAlpha),E.push(P.flipY),E.push(P.unpackAlignment),E.push(P.colorSpace),E.join()}function X(P,E){const W=n.get(P);if(P.isVideoTexture&&be(P),P.isRenderTargetTexture===!1&&P.isExternalTexture!==!0&&P.version>0&&W.__version!==P.version){const ne=P.image;if(ne===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(ne.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{ee(W,P,E);return}}else P.isExternalTexture&&(W.__webglTexture=P.sourceTexture?P.sourceTexture:null);t.bindTexture(i.TEXTURE_2D,W.__webglTexture,i.TEXTURE0+E)}function j(P,E){const W=n.get(P);if(P.isRenderTargetTexture===!1&&P.version>0&&W.__version!==P.version){ee(W,P,E);return}t.bindTexture(i.TEXTURE_2D_ARRAY,W.__webglTexture,i.TEXTURE0+E)}function K(P,E){const W=n.get(P);if(P.isRenderTargetTexture===!1&&P.version>0&&W.__version!==P.version){ee(W,P,E);return}t.bindTexture(i.TEXTURE_3D,W.__webglTexture,i.TEXTURE0+E)}function k(P,E){const W=n.get(P);if(P.version>0&&W.__version!==P.version){se(W,P,E);return}t.bindTexture(i.TEXTURE_CUBE_MAP,W.__webglTexture,i.TEXTURE0+E)}const ie={[ro]:i.REPEAT,[Ii]:i.CLAMP_TO_EDGE,[ao]:i.MIRRORED_REPEAT},le={[rn]:i.NEAREST,[Nd]:i.NEAREST_MIPMAP_NEAREST,[dr]:i.NEAREST_MIPMAP_LINEAR,[Pn]:i.LINEAR,[aa]:i.LINEAR_MIPMAP_NEAREST,[Di]:i.LINEAR_MIPMAP_LINEAR},z={[kd]:i.NEVER,[Xd]:i.ALWAYS,[Bd]:i.LESS,[hh]:i.LEQUAL,[Hd]:i.EQUAL,[Wd]:i.GEQUAL,[Gd]:i.GREATER,[Vd]:i.NOTEQUAL};function re(P,E){if(E.type===Ln&&e.has("OES_texture_float_linear")===!1&&(E.magFilter===Pn||E.magFilter===aa||E.magFilter===dr||E.magFilter===Di||E.minFilter===Pn||E.minFilter===aa||E.minFilter===dr||E.minFilter===Di)&&console.warn("THREE.WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),i.texParameteri(P,i.TEXTURE_WRAP_S,ie[E.wrapS]),i.texParameteri(P,i.TEXTURE_WRAP_T,ie[E.wrapT]),(P===i.TEXTURE_3D||P===i.TEXTURE_2D_ARRAY)&&i.texParameteri(P,i.TEXTURE_WRAP_R,ie[E.wrapR]),i.texParameteri(P,i.TEXTURE_MAG_FILTER,le[E.magFilter]),i.texParameteri(P,i.TEXTURE_MIN_FILTER,le[E.minFilter]),E.compareFunction&&(i.texParameteri(P,i.TEXTURE_COMPARE_MODE,i.COMPARE_REF_TO_TEXTURE),i.texParameteri(P,i.TEXTURE_COMPARE_FUNC,z[E.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(E.magFilter===rn||E.minFilter!==dr&&E.minFilter!==Di||E.type===Ln&&e.has("OES_texture_float_linear")===!1)return;if(E.anisotropy>1||n.get(E).__currentAnisotropy){const W=e.get("EXT_texture_filter_anisotropic");i.texParameterf(P,W.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(E.anisotropy,s.getMaxAnisotropy())),n.get(E).__currentAnisotropy=E.anisotropy}}}function Ee(P,E){let W=!1;P.__webglInit===void 0&&(P.__webglInit=!0,E.addEventListener("dispose",T));const ne=E.source;let oe=d.get(ne);oe===void 0&&(oe={},d.set(ne,oe));const te=V(E);if(te!==P.__cacheKey){oe[te]===void 0&&(oe[te]={texture:i.createTexture(),usedTimes:0},a.memory.textures++,W=!0),oe[te].usedTimes++;const Ce=oe[P.__cacheKey];Ce!==void 0&&(oe[P.__cacheKey].usedTimes--,Ce.usedTimes===0&&S(E)),P.__cacheKey=te,P.__webglTexture=oe[te].texture}return W}function ze(P,E,W){return Math.floor(Math.floor(P/W)/E)}function Oe(P,E,W,ne){const te=P.updateRanges;if(te.length===0)t.texSubImage2D(i.TEXTURE_2D,0,0,0,E.width,E.height,W,ne,E.data);else{te.sort((fe,Me)=>fe.start-Me.start);let Ce=0;for(let fe=1;fe<te.length;fe++){const Me=te[Ce],We=te[fe],Ne=Me.start+Me.count,ve=ze(We.start,E.width,4),Qe=ze(Me.start,E.width,4);We.start<=Ne+1&&ve===Qe&&ze(We.start+We.count-1,E.width,4)===ve?Me.count=Math.max(Me.count,We.start+We.count-Me.start):(++Ce,te[Ce]=We)}te.length=Ce+1;const ue=i.getParameter(i.UNPACK_ROW_LENGTH),Re=i.getParameter(i.UNPACK_SKIP_PIXELS),Le=i.getParameter(i.UNPACK_SKIP_ROWS);i.pixelStorei(i.UNPACK_ROW_LENGTH,E.width);for(let fe=0,Me=te.length;fe<Me;fe++){const We=te[fe],Ne=Math.floor(We.start/4),ve=Math.ceil(We.count/4),Qe=Ne%E.width,F=Math.floor(Ne/E.width),pe=ve,xe=1;i.pixelStorei(i.UNPACK_SKIP_PIXELS,Qe),i.pixelStorei(i.UNPACK_SKIP_ROWS,F),t.texSubImage2D(i.TEXTURE_2D,0,Qe,F,pe,xe,W,ne,E.data)}P.clearUpdateRanges(),i.pixelStorei(i.UNPACK_ROW_LENGTH,ue),i.pixelStorei(i.UNPACK_SKIP_PIXELS,Re),i.pixelStorei(i.UNPACK_SKIP_ROWS,Le)}}function ee(P,E,W){let ne=i.TEXTURE_2D;(E.isDataArrayTexture||E.isCompressedArrayTexture)&&(ne=i.TEXTURE_2D_ARRAY),E.isData3DTexture&&(ne=i.TEXTURE_3D);const oe=Ee(P,E),te=E.source;t.bindTexture(ne,P.__webglTexture,i.TEXTURE0+W);const Ce=n.get(te);if(te.version!==Ce.__version||oe===!0){t.activeTexture(i.TEXTURE0+W);const ue=ct.getPrimaries(ct.workingColorSpace),Re=E.colorSpace===hi?null:ct.getPrimaries(E.colorSpace),Le=E.colorSpace===hi||ue===Re?i.NONE:i.BROWSER_DEFAULT_WEBGL;i.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,E.flipY),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,E.premultiplyAlpha),i.pixelStorei(i.UNPACK_ALIGNMENT,E.unpackAlignment),i.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,Le);let fe=x(E.image,!1,s.maxTextureSize);fe=_t(E,fe);const Me=r.convert(E.format,E.colorSpace),We=r.convert(E.type);let Ne=v(E.internalFormat,Me,We,E.colorSpace,E.isVideoTexture);re(ne,E);let ve;const Qe=E.mipmaps,F=E.isVideoTexture!==!0,pe=Ce.__version===void 0||oe===!0,xe=te.dataReady,Ae=R(E,fe);if(E.isDepthTexture)Ne=_(E.format===js,E.type),pe&&(F?t.texStorage2D(i.TEXTURE_2D,1,Ne,fe.width,fe.height):t.texImage2D(i.TEXTURE_2D,0,Ne,fe.width,fe.height,0,Me,We,null));else if(E.isDataTexture)if(Qe.length>0){F&&pe&&t.texStorage2D(i.TEXTURE_2D,Ae,Ne,Qe[0].width,Qe[0].height);for(let he=0,ae=Qe.length;he<ae;he++)ve=Qe[he],F?xe&&t.texSubImage2D(i.TEXTURE_2D,he,0,0,ve.width,ve.height,Me,We,ve.data):t.texImage2D(i.TEXTURE_2D,he,Ne,ve.width,ve.height,0,Me,We,ve.data);E.generateMipmaps=!1}else F?(pe&&t.texStorage2D(i.TEXTURE_2D,Ae,Ne,fe.width,fe.height),xe&&Oe(E,fe,Me,We)):t.texImage2D(i.TEXTURE_2D,0,Ne,fe.width,fe.height,0,Me,We,fe.data);else if(E.isCompressedTexture)if(E.isCompressedArrayTexture){F&&pe&&t.texStorage3D(i.TEXTURE_2D_ARRAY,Ae,Ne,Qe[0].width,Qe[0].height,fe.depth);for(let he=0,ae=Qe.length;he<ae;he++)if(ve=Qe[he],E.format!==vn)if(Me!==null)if(F){if(xe)if(E.layerUpdates.size>0){const Ie=rc(ve.width,ve.height,E.format,E.type);for(const Ye of E.layerUpdates){const Mt=ve.data.subarray(Ye*Ie/ve.data.BYTES_PER_ELEMENT,(Ye+1)*Ie/ve.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,he,0,0,Ye,ve.width,ve.height,1,Me,Mt)}E.clearLayerUpdates()}else t.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,he,0,0,0,ve.width,ve.height,fe.depth,Me,ve.data)}else t.compressedTexImage3D(i.TEXTURE_2D_ARRAY,he,Ne,ve.width,ve.height,fe.depth,0,ve.data,0,0);else console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else F?xe&&t.texSubImage3D(i.TEXTURE_2D_ARRAY,he,0,0,0,ve.width,ve.height,fe.depth,Me,We,ve.data):t.texImage3D(i.TEXTURE_2D_ARRAY,he,Ne,ve.width,ve.height,fe.depth,0,Me,We,ve.data)}else{F&&pe&&t.texStorage2D(i.TEXTURE_2D,Ae,Ne,Qe[0].width,Qe[0].height);for(let he=0,ae=Qe.length;he<ae;he++)ve=Qe[he],E.format!==vn?Me!==null?F?xe&&t.compressedTexSubImage2D(i.TEXTURE_2D,he,0,0,ve.width,ve.height,Me,ve.data):t.compressedTexImage2D(i.TEXTURE_2D,he,Ne,ve.width,ve.height,0,ve.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):F?xe&&t.texSubImage2D(i.TEXTURE_2D,he,0,0,ve.width,ve.height,Me,We,ve.data):t.texImage2D(i.TEXTURE_2D,he,Ne,ve.width,ve.height,0,Me,We,ve.data)}else if(E.isDataArrayTexture)if(F){if(pe&&t.texStorage3D(i.TEXTURE_2D_ARRAY,Ae,Ne,fe.width,fe.height,fe.depth),xe)if(E.layerUpdates.size>0){const he=rc(fe.width,fe.height,E.format,E.type);for(const ae of E.layerUpdates){const Ie=fe.data.subarray(ae*he/fe.data.BYTES_PER_ELEMENT,(ae+1)*he/fe.data.BYTES_PER_ELEMENT);t.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,ae,fe.width,fe.height,1,Me,We,Ie)}E.clearLayerUpdates()}else t.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,0,fe.width,fe.height,fe.depth,Me,We,fe.data)}else t.texImage3D(i.TEXTURE_2D_ARRAY,0,Ne,fe.width,fe.height,fe.depth,0,Me,We,fe.data);else if(E.isData3DTexture)F?(pe&&t.texStorage3D(i.TEXTURE_3D,Ae,Ne,fe.width,fe.height,fe.depth),xe&&t.texSubImage3D(i.TEXTURE_3D,0,0,0,0,fe.width,fe.height,fe.depth,Me,We,fe.data)):t.texImage3D(i.TEXTURE_3D,0,Ne,fe.width,fe.height,fe.depth,0,Me,We,fe.data);else if(E.isFramebufferTexture){if(pe)if(F)t.texStorage2D(i.TEXTURE_2D,Ae,Ne,fe.width,fe.height);else{let he=fe.width,ae=fe.height;for(let Ie=0;Ie<Ae;Ie++)t.texImage2D(i.TEXTURE_2D,Ie,Ne,he,ae,0,Me,We,null),he>>=1,ae>>=1}}else if(Qe.length>0){if(F&&pe){const he=ft(Qe[0]);t.texStorage2D(i.TEXTURE_2D,Ae,Ne,he.width,he.height)}for(let he=0,ae=Qe.length;he<ae;he++)ve=Qe[he],F?xe&&t.texSubImage2D(i.TEXTURE_2D,he,0,0,Me,We,ve):t.texImage2D(i.TEXTURE_2D,he,Ne,Me,We,ve);E.generateMipmaps=!1}else if(F){if(pe){const he=ft(fe);t.texStorage2D(i.TEXTURE_2D,Ae,Ne,he.width,he.height)}xe&&t.texSubImage2D(i.TEXTURE_2D,0,0,0,Me,We,fe)}else t.texImage2D(i.TEXTURE_2D,0,Ne,Me,We,fe);g(E)&&m(ne),Ce.__version=te.version,E.onUpdate&&E.onUpdate(E)}P.__version=E.version}function se(P,E,W){if(E.image.length!==6)return;const ne=Ee(P,E),oe=E.source;t.bindTexture(i.TEXTURE_CUBE_MAP,P.__webglTexture,i.TEXTURE0+W);const te=n.get(oe);if(oe.version!==te.__version||ne===!0){t.activeTexture(i.TEXTURE0+W);const Ce=ct.getPrimaries(ct.workingColorSpace),ue=E.colorSpace===hi?null:ct.getPrimaries(E.colorSpace),Re=E.colorSpace===hi||Ce===ue?i.NONE:i.BROWSER_DEFAULT_WEBGL;i.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,E.flipY),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,E.premultiplyAlpha),i.pixelStorei(i.UNPACK_ALIGNMENT,E.unpackAlignment),i.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,Re);const Le=E.isCompressedTexture||E.image[0].isCompressedTexture,fe=E.image[0]&&E.image[0].isDataTexture,Me=[];for(let ae=0;ae<6;ae++)!Le&&!fe?Me[ae]=x(E.image[ae],!0,s.maxCubemapSize):Me[ae]=fe?E.image[ae].image:E.image[ae],Me[ae]=_t(E,Me[ae]);const We=Me[0],Ne=r.convert(E.format,E.colorSpace),ve=r.convert(E.type),Qe=v(E.internalFormat,Ne,ve,E.colorSpace),F=E.isVideoTexture!==!0,pe=te.__version===void 0||ne===!0,xe=oe.dataReady;let Ae=R(E,We);re(i.TEXTURE_CUBE_MAP,E);let he;if(Le){F&&pe&&t.texStorage2D(i.TEXTURE_CUBE_MAP,Ae,Qe,We.width,We.height);for(let ae=0;ae<6;ae++){he=Me[ae].mipmaps;for(let Ie=0;Ie<he.length;Ie++){const Ye=he[Ie];E.format!==vn?Ne!==null?F?xe&&t.compressedTexSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,Ie,0,0,Ye.width,Ye.height,Ne,Ye.data):t.compressedTexImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,Ie,Qe,Ye.width,Ye.height,0,Ye.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):F?xe&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,Ie,0,0,Ye.width,Ye.height,Ne,ve,Ye.data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,Ie,Qe,Ye.width,Ye.height,0,Ne,ve,Ye.data)}}}else{if(he=E.mipmaps,F&&pe){he.length>0&&Ae++;const ae=ft(Me[0]);t.texStorage2D(i.TEXTURE_CUBE_MAP,Ae,Qe,ae.width,ae.height)}for(let ae=0;ae<6;ae++)if(fe){F?xe&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,0,0,Me[ae].width,Me[ae].height,Ne,ve,Me[ae].data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,Qe,Me[ae].width,Me[ae].height,0,Ne,ve,Me[ae].data);for(let Ie=0;Ie<he.length;Ie++){const Mt=he[Ie].image[ae].image;F?xe&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,Ie+1,0,0,Mt.width,Mt.height,Ne,ve,Mt.data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,Ie+1,Qe,Mt.width,Mt.height,0,Ne,ve,Mt.data)}}else{F?xe&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,0,0,Ne,ve,Me[ae]):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,Qe,Ne,ve,Me[ae]);for(let Ie=0;Ie<he.length;Ie++){const Ye=he[Ie];F?xe&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,Ie+1,0,0,Ne,ve,Ye.image[ae]):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,Ie+1,Qe,Ne,ve,Ye.image[ae])}}}g(E)&&m(i.TEXTURE_CUBE_MAP),te.__version=oe.version,E.onUpdate&&E.onUpdate(E)}P.__version=E.version}function me(P,E,W,ne,oe,te){const Ce=r.convert(W.format,W.colorSpace),ue=r.convert(W.type),Re=v(W.internalFormat,Ce,ue,W.colorSpace),Le=n.get(E),fe=n.get(W);if(fe.__renderTarget=E,!Le.__hasExternalTextures){const Me=Math.max(1,E.width>>te),We=Math.max(1,E.height>>te);oe===i.TEXTURE_3D||oe===i.TEXTURE_2D_ARRAY?t.texImage3D(oe,te,Re,Me,We,E.depth,0,Ce,ue,null):t.texImage2D(oe,te,Re,Me,We,0,Ce,ue,null)}t.bindFramebuffer(i.FRAMEBUFFER,P),ce(E)?o.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,ne,oe,fe.__webglTexture,0,we(E)):(oe===i.TEXTURE_2D||oe>=i.TEXTURE_CUBE_MAP_POSITIVE_X&&oe<=i.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&i.framebufferTexture2D(i.FRAMEBUFFER,ne,oe,fe.__webglTexture,te),t.bindFramebuffer(i.FRAMEBUFFER,null)}function Ue(P,E,W){if(i.bindRenderbuffer(i.RENDERBUFFER,P),E.depthBuffer){const ne=E.depthTexture,oe=ne&&ne.isDepthTexture?ne.type:null,te=_(E.stencilBuffer,oe),Ce=E.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,ue=we(E);ce(E)?o.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,ue,te,E.width,E.height):W?i.renderbufferStorageMultisample(i.RENDERBUFFER,ue,te,E.width,E.height):i.renderbufferStorage(i.RENDERBUFFER,te,E.width,E.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,Ce,i.RENDERBUFFER,P)}else{const ne=E.textures;for(let oe=0;oe<ne.length;oe++){const te=ne[oe],Ce=r.convert(te.format,te.colorSpace),ue=r.convert(te.type),Re=v(te.internalFormat,Ce,ue,te.colorSpace),Le=we(E);W&&ce(E)===!1?i.renderbufferStorageMultisample(i.RENDERBUFFER,Le,Re,E.width,E.height):ce(E)?o.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,Le,Re,E.width,E.height):i.renderbufferStorage(i.RENDERBUFFER,Re,E.width,E.height)}}i.bindRenderbuffer(i.RENDERBUFFER,null)}function Se(P,E){if(E&&E.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(i.FRAMEBUFFER,P),!(E.depthTexture&&E.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");const ne=n.get(E.depthTexture);ne.__renderTarget=E,(!ne.__webglTexture||E.depthTexture.image.width!==E.width||E.depthTexture.image.height!==E.height)&&(E.depthTexture.image.width=E.width,E.depthTexture.image.height=E.height,E.depthTexture.needsUpdate=!0),X(E.depthTexture,0);const oe=ne.__webglTexture,te=we(E);if(E.depthTexture.format===Ks)ce(E)?o.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,i.DEPTH_ATTACHMENT,i.TEXTURE_2D,oe,0,te):i.framebufferTexture2D(i.FRAMEBUFFER,i.DEPTH_ATTACHMENT,i.TEXTURE_2D,oe,0);else if(E.depthTexture.format===js)ce(E)?o.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,i.DEPTH_STENCIL_ATTACHMENT,i.TEXTURE_2D,oe,0,te):i.framebufferTexture2D(i.FRAMEBUFFER,i.DEPTH_STENCIL_ATTACHMENT,i.TEXTURE_2D,oe,0);else throw new Error("Unknown depthTexture format")}function $e(P){const E=n.get(P),W=P.isWebGLCubeRenderTarget===!0;if(E.__boundDepthTexture!==P.depthTexture){const ne=P.depthTexture;if(E.__depthDisposeCallback&&E.__depthDisposeCallback(),ne){const oe=()=>{delete E.__boundDepthTexture,delete E.__depthDisposeCallback,ne.removeEventListener("dispose",oe)};ne.addEventListener("dispose",oe),E.__depthDisposeCallback=oe}E.__boundDepthTexture=ne}if(P.depthTexture&&!E.__autoAllocateDepthBuffer){if(W)throw new Error("target.depthTexture not supported in Cube render targets");const ne=P.texture.mipmaps;ne&&ne.length>0?Se(E.__webglFramebuffer[0],P):Se(E.__webglFramebuffer,P)}else if(W){E.__webglDepthbuffer=[];for(let ne=0;ne<6;ne++)if(t.bindFramebuffer(i.FRAMEBUFFER,E.__webglFramebuffer[ne]),E.__webglDepthbuffer[ne]===void 0)E.__webglDepthbuffer[ne]=i.createRenderbuffer(),Ue(E.__webglDepthbuffer[ne],P,!1);else{const oe=P.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,te=E.__webglDepthbuffer[ne];i.bindRenderbuffer(i.RENDERBUFFER,te),i.framebufferRenderbuffer(i.FRAMEBUFFER,oe,i.RENDERBUFFER,te)}}else{const ne=P.texture.mipmaps;if(ne&&ne.length>0?t.bindFramebuffer(i.FRAMEBUFFER,E.__webglFramebuffer[0]):t.bindFramebuffer(i.FRAMEBUFFER,E.__webglFramebuffer),E.__webglDepthbuffer===void 0)E.__webglDepthbuffer=i.createRenderbuffer(),Ue(E.__webglDepthbuffer,P,!1);else{const oe=P.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,te=E.__webglDepthbuffer;i.bindRenderbuffer(i.RENDERBUFFER,te),i.framebufferRenderbuffer(i.FRAMEBUFFER,oe,i.RENDERBUFFER,te)}}t.bindFramebuffer(i.FRAMEBUFFER,null)}function b(P,E,W){const ne=n.get(P);E!==void 0&&me(ne.__webglFramebuffer,P,P.texture,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,0),W!==void 0&&$e(P)}function y(P){const E=P.texture,W=n.get(P),ne=n.get(E);P.addEventListener("dispose",C);const oe=P.textures,te=P.isWebGLCubeRenderTarget===!0,Ce=oe.length>1;if(Ce||(ne.__webglTexture===void 0&&(ne.__webglTexture=i.createTexture()),ne.__version=E.version,a.memory.textures++),te){W.__webglFramebuffer=[];for(let ue=0;ue<6;ue++)if(E.mipmaps&&E.mipmaps.length>0){W.__webglFramebuffer[ue]=[];for(let Re=0;Re<E.mipmaps.length;Re++)W.__webglFramebuffer[ue][Re]=i.createFramebuffer()}else W.__webglFramebuffer[ue]=i.createFramebuffer()}else{if(E.mipmaps&&E.mipmaps.length>0){W.__webglFramebuffer=[];for(let ue=0;ue<E.mipmaps.length;ue++)W.__webglFramebuffer[ue]=i.createFramebuffer()}else W.__webglFramebuffer=i.createFramebuffer();if(Ce)for(let ue=0,Re=oe.length;ue<Re;ue++){const Le=n.get(oe[ue]);Le.__webglTexture===void 0&&(Le.__webglTexture=i.createTexture(),a.memory.textures++)}if(P.samples>0&&ce(P)===!1){W.__webglMultisampledFramebuffer=i.createFramebuffer(),W.__webglColorRenderbuffer=[],t.bindFramebuffer(i.FRAMEBUFFER,W.__webglMultisampledFramebuffer);for(let ue=0;ue<oe.length;ue++){const Re=oe[ue];W.__webglColorRenderbuffer[ue]=i.createRenderbuffer(),i.bindRenderbuffer(i.RENDERBUFFER,W.__webglColorRenderbuffer[ue]);const Le=r.convert(Re.format,Re.colorSpace),fe=r.convert(Re.type),Me=v(Re.internalFormat,Le,fe,Re.colorSpace,P.isXRRenderTarget===!0),We=we(P);i.renderbufferStorageMultisample(i.RENDERBUFFER,We,Me,P.width,P.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+ue,i.RENDERBUFFER,W.__webglColorRenderbuffer[ue])}i.bindRenderbuffer(i.RENDERBUFFER,null),P.depthBuffer&&(W.__webglDepthRenderbuffer=i.createRenderbuffer(),Ue(W.__webglDepthRenderbuffer,P,!0)),t.bindFramebuffer(i.FRAMEBUFFER,null)}}if(te){t.bindTexture(i.TEXTURE_CUBE_MAP,ne.__webglTexture),re(i.TEXTURE_CUBE_MAP,E);for(let ue=0;ue<6;ue++)if(E.mipmaps&&E.mipmaps.length>0)for(let Re=0;Re<E.mipmaps.length;Re++)me(W.__webglFramebuffer[ue][Re],P,E,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+ue,Re);else me(W.__webglFramebuffer[ue],P,E,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+ue,0);g(E)&&m(i.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(Ce){for(let ue=0,Re=oe.length;ue<Re;ue++){const Le=oe[ue],fe=n.get(Le);let Me=i.TEXTURE_2D;(P.isWebGL3DRenderTarget||P.isWebGLArrayRenderTarget)&&(Me=P.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),t.bindTexture(Me,fe.__webglTexture),re(Me,Le),me(W.__webglFramebuffer,P,Le,i.COLOR_ATTACHMENT0+ue,Me,0),g(Le)&&m(Me)}t.unbindTexture()}else{let ue=i.TEXTURE_2D;if((P.isWebGL3DRenderTarget||P.isWebGLArrayRenderTarget)&&(ue=P.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),t.bindTexture(ue,ne.__webglTexture),re(ue,E),E.mipmaps&&E.mipmaps.length>0)for(let Re=0;Re<E.mipmaps.length;Re++)me(W.__webglFramebuffer[Re],P,E,i.COLOR_ATTACHMENT0,ue,Re);else me(W.__webglFramebuffer,P,E,i.COLOR_ATTACHMENT0,ue,0);g(E)&&m(ue),t.unbindTexture()}P.depthBuffer&&$e(P)}function I(P){const E=P.textures;for(let W=0,ne=E.length;W<ne;W++){const oe=E[W];if(g(oe)){const te=M(P),Ce=n.get(oe).__webglTexture;t.bindTexture(te,Ce),m(te),t.unbindTexture()}}}const U=[],$=[];function Z(P){if(P.samples>0){if(ce(P)===!1){const E=P.textures,W=P.width,ne=P.height;let oe=i.COLOR_BUFFER_BIT;const te=P.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,Ce=n.get(P),ue=E.length>1;if(ue)for(let Le=0;Le<E.length;Le++)t.bindFramebuffer(i.FRAMEBUFFER,Ce.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+Le,i.RENDERBUFFER,null),t.bindFramebuffer(i.FRAMEBUFFER,Ce.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+Le,i.TEXTURE_2D,null,0);t.bindFramebuffer(i.READ_FRAMEBUFFER,Ce.__webglMultisampledFramebuffer);const Re=P.texture.mipmaps;Re&&Re.length>0?t.bindFramebuffer(i.DRAW_FRAMEBUFFER,Ce.__webglFramebuffer[0]):t.bindFramebuffer(i.DRAW_FRAMEBUFFER,Ce.__webglFramebuffer);for(let Le=0;Le<E.length;Le++){if(P.resolveDepthBuffer&&(P.depthBuffer&&(oe|=i.DEPTH_BUFFER_BIT),P.stencilBuffer&&P.resolveStencilBuffer&&(oe|=i.STENCIL_BUFFER_BIT)),ue){i.framebufferRenderbuffer(i.READ_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.RENDERBUFFER,Ce.__webglColorRenderbuffer[Le]);const fe=n.get(E[Le]).__webglTexture;i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,fe,0)}i.blitFramebuffer(0,0,W,ne,0,0,W,ne,oe,i.NEAREST),c===!0&&(U.length=0,$.length=0,U.push(i.COLOR_ATTACHMENT0+Le),P.depthBuffer&&P.resolveDepthBuffer===!1&&(U.push(te),$.push(te),i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,$)),i.invalidateFramebuffer(i.READ_FRAMEBUFFER,U))}if(t.bindFramebuffer(i.READ_FRAMEBUFFER,null),t.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),ue)for(let Le=0;Le<E.length;Le++){t.bindFramebuffer(i.FRAMEBUFFER,Ce.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+Le,i.RENDERBUFFER,Ce.__webglColorRenderbuffer[Le]);const fe=n.get(E[Le]).__webglTexture;t.bindFramebuffer(i.FRAMEBUFFER,Ce.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+Le,i.TEXTURE_2D,fe,0)}t.bindFramebuffer(i.DRAW_FRAMEBUFFER,Ce.__webglMultisampledFramebuffer)}else if(P.depthBuffer&&P.resolveDepthBuffer===!1&&c){const E=P.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,[E])}}}function we(P){return Math.min(s.maxSamples,P.samples)}function ce(P){const E=n.get(P);return P.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&E.__useRenderToTexture!==!1}function be(P){const E=a.render.frame;h.get(P)!==E&&(h.set(P,E),P.update())}function _t(P,E){const W=P.colorSpace,ne=P.format,oe=P.type;return P.isCompressedTexture===!0||P.isVideoTexture===!0||W!==ys&&W!==hi&&(ct.getTransfer(W)===mt?(ne!==vn||oe!==Un)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",W)),E}function ft(P){return typeof HTMLImageElement<"u"&&P instanceof HTMLImageElement?(l.width=P.naturalWidth||P.width,l.height=P.naturalHeight||P.height):typeof VideoFrame<"u"&&P instanceof VideoFrame?(l.width=P.displayWidth,l.height=P.displayHeight):(l.width=P.width,l.height=P.height),l}this.allocateTextureUnit=O,this.resetTextureUnits=B,this.setTexture2D=X,this.setTexture2DArray=j,this.setTexture3D=K,this.setTextureCube=k,this.rebindTextures=b,this.setupRenderTarget=y,this.updateRenderTargetMipmap=I,this.updateMultisampleRenderTarget=Z,this.setupDepthRenderbuffer=$e,this.setupFrameBufferTexture=me,this.useMultisampledRTT=ce}function cg(i,e){function t(n,s=hi){let r;const a=ct.getTransfer(s);if(n===Un)return i.UNSIGNED_BYTE;if(n===Ko)return i.UNSIGNED_SHORT_4_4_4_4;if(n===jo)return i.UNSIGNED_SHORT_5_5_5_1;if(n===sh)return i.UNSIGNED_INT_5_9_9_9_REV;if(n===rh)return i.UNSIGNED_INT_10F_11F_11F_REV;if(n===nh)return i.BYTE;if(n===ih)return i.SHORT;if(n===$s)return i.UNSIGNED_SHORT;if(n===Yo)return i.INT;if(n===Ni)return i.UNSIGNED_INT;if(n===Ln)return i.FLOAT;if(n===er)return i.HALF_FLOAT;if(n===ah)return i.ALPHA;if(n===oh)return i.RGB;if(n===vn)return i.RGBA;if(n===Ks)return i.DEPTH_COMPONENT;if(n===js)return i.DEPTH_STENCIL;if(n===Zo)return i.RED;if(n===Jo)return i.RED_INTEGER;if(n===lh)return i.RG;if(n===Qo)return i.RG_INTEGER;if(n===el)return i.RGBA_INTEGER;if(n===kr||n===Br||n===Hr||n===Gr)if(a===mt)if(r=e.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(n===kr)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===Br)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===Hr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===Gr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=e.get("WEBGL_compressed_texture_s3tc"),r!==null){if(n===kr)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===Br)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===Hr)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===Gr)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(n===oo||n===lo||n===co||n===ho)if(r=e.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(n===oo)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===lo)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===co)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===ho)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(n===uo||n===fo||n===po)if(r=e.get("WEBGL_compressed_texture_etc"),r!==null){if(n===uo||n===fo)return a===mt?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(n===po)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(n===mo||n===go||n===xo||n===_o||n===vo||n===yo||n===Mo||n===bo||n===So||n===Eo||n===wo||n===To||n===Ao||n===Ro)if(r=e.get("WEBGL_compressed_texture_astc"),r!==null){if(n===mo)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===go)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===xo)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===_o)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===vo)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===yo)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===Mo)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===bo)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===So)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===Eo)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===wo)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===To)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===Ao)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===Ro)return a===mt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(n===Co||n===Po||n===Lo)if(r=e.get("EXT_texture_compression_bptc"),r!==null){if(n===Co)return a===mt?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===Po)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===Lo)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(n===Io||n===Do||n===Uo||n===No)if(r=e.get("EXT_texture_compression_rgtc"),r!==null){if(n===Io)return r.COMPRESSED_RED_RGTC1_EXT;if(n===Do)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===Uo)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===No)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return n===Ys?i.UNSIGNED_INT_24_8:i[n]!==void 0?i[n]:null}return{convert:t}}const hg=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,dg=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`;class ug{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){const n=new Mh(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=n}}getMesh(e){if(this.texture!==null&&this.mesh===null){const t=e.cameras[0].viewport,n=new zn({vertexShader:hg,fragmentShader:dg,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new at(new Hi(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}}class fg extends Ss{constructor(e,t){super();const n=this;let s=null,r=1,a=null,o="local-floor",c=1,l=null,h=null,f=null,d=null,u=null,p=null;const x=typeof XRWebGLBinding<"u",g=new ug,m={},M=t.getContextAttributes();let v=null,_=null;const R=[],T=[],C=new tt;let L=null;const S=new sn;S.viewport=new Ct;const w=new sn;w.viewport=new Ct;const D=[S,w],B=new Iu;let O=null,V=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(ee){let se=R[ee];return se===void 0&&(se=new Ca,R[ee]=se),se.getTargetRaySpace()},this.getControllerGrip=function(ee){let se=R[ee];return se===void 0&&(se=new Ca,R[ee]=se),se.getGripSpace()},this.getHand=function(ee){let se=R[ee];return se===void 0&&(se=new Ca,R[ee]=se),se.getHandSpace()};function X(ee){const se=T.indexOf(ee.inputSource);if(se===-1)return;const me=R[se];me!==void 0&&(me.update(ee.inputSource,ee.frame,l||a),me.dispatchEvent({type:ee.type,data:ee.inputSource}))}function j(){s.removeEventListener("select",X),s.removeEventListener("selectstart",X),s.removeEventListener("selectend",X),s.removeEventListener("squeeze",X),s.removeEventListener("squeezestart",X),s.removeEventListener("squeezeend",X),s.removeEventListener("end",j),s.removeEventListener("inputsourceschange",K);for(let ee=0;ee<R.length;ee++){const se=T[ee];se!==null&&(T[ee]=null,R[ee].disconnect(se))}O=null,V=null,g.reset();for(const ee in m)delete m[ee];e.setRenderTarget(v),u=null,d=null,f=null,s=null,_=null,Oe.stop(),n.isPresenting=!1,e.setPixelRatio(L),e.setSize(C.width,C.height,!1),n.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(ee){r=ee,n.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(ee){o=ee,n.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return l||a},this.setReferenceSpace=function(ee){l=ee},this.getBaseLayer=function(){return d!==null?d:u},this.getBinding=function(){return f===null&&x&&(f=new XRWebGLBinding(s,t)),f},this.getFrame=function(){return p},this.getSession=function(){return s},this.setSession=async function(ee){if(s=ee,s!==null){if(v=e.getRenderTarget(),s.addEventListener("select",X),s.addEventListener("selectstart",X),s.addEventListener("selectend",X),s.addEventListener("squeeze",X),s.addEventListener("squeezestart",X),s.addEventListener("squeezeend",X),s.addEventListener("end",j),s.addEventListener("inputsourceschange",K),M.xrCompatible!==!0&&await t.makeXRCompatible(),L=e.getPixelRatio(),e.getSize(C),x&&"createProjectionLayer"in XRWebGLBinding.prototype){let me=null,Ue=null,Se=null;M.depth&&(Se=M.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,me=M.stencil?js:Ks,Ue=M.stencil?Ys:Ni);const $e={colorFormat:t.RGBA8,depthFormat:Se,scaleFactor:r};f=this.getBinding(),d=f.createProjectionLayer($e),s.updateRenderState({layers:[d]}),e.setPixelRatio(1),e.setSize(d.textureWidth,d.textureHeight,!1),_=new zi(d.textureWidth,d.textureHeight,{format:vn,type:Un,depthTexture:new yh(d.textureWidth,d.textureHeight,Ue,void 0,void 0,void 0,void 0,void 0,void 0,me),stencilBuffer:M.stencil,colorSpace:e.outputColorSpace,samples:M.antialias?4:0,resolveDepthBuffer:d.ignoreDepthValues===!1,resolveStencilBuffer:d.ignoreDepthValues===!1})}else{const me={antialias:M.antialias,alpha:!0,depth:M.depth,stencil:M.stencil,framebufferScaleFactor:r};u=new XRWebGLLayer(s,t,me),s.updateRenderState({baseLayer:u}),e.setPixelRatio(1),e.setSize(u.framebufferWidth,u.framebufferHeight,!1),_=new zi(u.framebufferWidth,u.framebufferHeight,{format:vn,type:Un,colorSpace:e.outputColorSpace,stencilBuffer:M.stencil,resolveDepthBuffer:u.ignoreDepthValues===!1,resolveStencilBuffer:u.ignoreDepthValues===!1})}_.isXRRenderTarget=!0,this.setFoveation(c),l=null,a=await s.requestReferenceSpace(o),Oe.setContext(s),Oe.start(),n.isPresenting=!0,n.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return g.getDepthTexture()};function K(ee){for(let se=0;se<ee.removed.length;se++){const me=ee.removed[se],Ue=T.indexOf(me);Ue>=0&&(T[Ue]=null,R[Ue].disconnect(me))}for(let se=0;se<ee.added.length;se++){const me=ee.added[se];let Ue=T.indexOf(me);if(Ue===-1){for(let $e=0;$e<R.length;$e++)if($e>=T.length){T.push(me),Ue=$e;break}else if(T[$e]===null){T[$e]=me,Ue=$e;break}if(Ue===-1)break}const Se=R[Ue];Se&&Se.connect(me)}}const k=new N,ie=new N;function le(ee,se,me){k.setFromMatrixPosition(se.matrixWorld),ie.setFromMatrixPosition(me.matrixWorld);const Ue=k.distanceTo(ie),Se=se.projectionMatrix.elements,$e=me.projectionMatrix.elements,b=Se[14]/(Se[10]-1),y=Se[14]/(Se[10]+1),I=(Se[9]+1)/Se[5],U=(Se[9]-1)/Se[5],$=(Se[8]-1)/Se[0],Z=($e[8]+1)/$e[0],we=b*$,ce=b*Z,be=Ue/(-$+Z),_t=be*-$;if(se.matrixWorld.decompose(ee.position,ee.quaternion,ee.scale),ee.translateX(_t),ee.translateZ(be),ee.matrixWorld.compose(ee.position,ee.quaternion,ee.scale),ee.matrixWorldInverse.copy(ee.matrixWorld).invert(),Se[10]===-1)ee.projectionMatrix.copy(se.projectionMatrix),ee.projectionMatrixInverse.copy(se.projectionMatrixInverse);else{const ft=b+be,P=y+be,E=we-_t,W=ce+(Ue-_t),ne=I*y/P*ft,oe=U*y/P*ft;ee.projectionMatrix.makePerspective(E,W,ne,oe,ft,P),ee.projectionMatrixInverse.copy(ee.projectionMatrix).invert()}}function z(ee,se){se===null?ee.matrixWorld.copy(ee.matrix):ee.matrixWorld.multiplyMatrices(se.matrixWorld,ee.matrix),ee.matrixWorldInverse.copy(ee.matrixWorld).invert()}this.updateCamera=function(ee){if(s===null)return;let se=ee.near,me=ee.far;g.texture!==null&&(g.depthNear>0&&(se=g.depthNear),g.depthFar>0&&(me=g.depthFar)),B.near=w.near=S.near=se,B.far=w.far=S.far=me,(O!==B.near||V!==B.far)&&(s.updateRenderState({depthNear:B.near,depthFar:B.far}),O=B.near,V=B.far),B.layers.mask=ee.layers.mask|6,S.layers.mask=B.layers.mask&3,w.layers.mask=B.layers.mask&5;const Ue=ee.parent,Se=B.cameras;z(B,Ue);for(let $e=0;$e<Se.length;$e++)z(Se[$e],Ue);Se.length===2?le(B,S,w):B.projectionMatrix.copy(S.projectionMatrix),re(ee,B,Ue)};function re(ee,se,me){me===null?ee.matrix.copy(se.matrixWorld):(ee.matrix.copy(me.matrixWorld),ee.matrix.invert(),ee.matrix.multiply(se.matrixWorld)),ee.matrix.decompose(ee.position,ee.quaternion,ee.scale),ee.updateMatrixWorld(!0),ee.projectionMatrix.copy(se.projectionMatrix),ee.projectionMatrixInverse.copy(se.projectionMatrixInverse),ee.isPerspectiveCamera&&(ee.fov=$r*2*Math.atan(1/ee.projectionMatrix.elements[5]),ee.zoom=1)}this.getCamera=function(){return B},this.getFoveation=function(){if(!(d===null&&u===null))return c},this.setFoveation=function(ee){c=ee,d!==null&&(d.fixedFoveation=ee),u!==null&&u.fixedFoveation!==void 0&&(u.fixedFoveation=ee)},this.hasDepthSensing=function(){return g.texture!==null},this.getDepthSensingMesh=function(){return g.getMesh(B)},this.getCameraTexture=function(ee){return m[ee]};let Ee=null;function ze(ee,se){if(h=se.getViewerPose(l||a),p=se,h!==null){const me=h.views;u!==null&&(e.setRenderTargetFramebuffer(_,u.framebuffer),e.setRenderTarget(_));let Ue=!1;me.length!==B.cameras.length&&(B.cameras.length=0,Ue=!0);for(let y=0;y<me.length;y++){const I=me[y];let U=null;if(u!==null)U=u.getViewport(I);else{const Z=f.getViewSubImage(d,I);U=Z.viewport,y===0&&(e.setRenderTargetTextures(_,Z.colorTexture,Z.depthStencilTexture),e.setRenderTarget(_))}let $=D[y];$===void 0&&($=new sn,$.layers.enable(y),$.viewport=new Ct,D[y]=$),$.matrix.fromArray(I.transform.matrix),$.matrix.decompose($.position,$.quaternion,$.scale),$.projectionMatrix.fromArray(I.projectionMatrix),$.projectionMatrixInverse.copy($.projectionMatrix).invert(),$.viewport.set(U.x,U.y,U.width,U.height),y===0&&(B.matrix.copy($.matrix),B.matrix.decompose(B.position,B.quaternion,B.scale)),Ue===!0&&B.cameras.push($)}const Se=s.enabledFeatures;if(Se&&Se.includes("depth-sensing")&&s.depthUsage=="gpu-optimized"&&x){f=n.getBinding();const y=f.getDepthInformation(me[0]);y&&y.isValid&&y.texture&&g.init(y,s.renderState)}if(Se&&Se.includes("camera-access")&&x){e.state.unbindTexture(),f=n.getBinding();for(let y=0;y<me.length;y++){const I=me[y].camera;if(I){let U=m[I];U||(U=new Mh,m[I]=U);const $=f.getCameraImage(I);U.sourceTexture=$}}}}for(let me=0;me<R.length;me++){const Ue=T[me],Se=R[me];Ue!==null&&Se!==void 0&&Se.update(Ue,se,l||a)}Ee&&Ee(ee,se),se.detectedPlanes&&n.dispatchEvent({type:"planesdetected",data:se}),p=null}const Oe=new Eh;Oe.setAnimationLoop(ze),this.setAnimationLoop=function(ee){Ee=ee},this.dispose=function(){}}}const Ti=new Nn,pg=new ut;function mg(i,e){function t(g,m){g.matrixAutoUpdate===!0&&g.updateMatrix(),m.value.copy(g.matrix)}function n(g,m){m.color.getRGB(g.fogColor.value,gh(i)),m.isFog?(g.fogNear.value=m.near,g.fogFar.value=m.far):m.isFogExp2&&(g.fogDensity.value=m.density)}function s(g,m,M,v,_){m.isMeshBasicMaterial||m.isMeshLambertMaterial?r(g,m):m.isMeshToonMaterial?(r(g,m),f(g,m)):m.isMeshPhongMaterial?(r(g,m),h(g,m)):m.isMeshStandardMaterial?(r(g,m),d(g,m),m.isMeshPhysicalMaterial&&u(g,m,_)):m.isMeshMatcapMaterial?(r(g,m),p(g,m)):m.isMeshDepthMaterial?r(g,m):m.isMeshDistanceMaterial?(r(g,m),x(g,m)):m.isMeshNormalMaterial?r(g,m):m.isLineBasicMaterial?(a(g,m),m.isLineDashedMaterial&&o(g,m)):m.isPointsMaterial?c(g,m,M,v):m.isSpriteMaterial?l(g,m):m.isShadowMaterial?(g.color.value.copy(m.color),g.opacity.value=m.opacity):m.isShaderMaterial&&(m.uniformsNeedUpdate=!1)}function r(g,m){g.opacity.value=m.opacity,m.color&&g.diffuse.value.copy(m.color),m.emissive&&g.emissive.value.copy(m.emissive).multiplyScalar(m.emissiveIntensity),m.map&&(g.map.value=m.map,t(m.map,g.mapTransform)),m.alphaMap&&(g.alphaMap.value=m.alphaMap,t(m.alphaMap,g.alphaMapTransform)),m.bumpMap&&(g.bumpMap.value=m.bumpMap,t(m.bumpMap,g.bumpMapTransform),g.bumpScale.value=m.bumpScale,m.side===qt&&(g.bumpScale.value*=-1)),m.normalMap&&(g.normalMap.value=m.normalMap,t(m.normalMap,g.normalMapTransform),g.normalScale.value.copy(m.normalScale),m.side===qt&&g.normalScale.value.negate()),m.displacementMap&&(g.displacementMap.value=m.displacementMap,t(m.displacementMap,g.displacementMapTransform),g.displacementScale.value=m.displacementScale,g.displacementBias.value=m.displacementBias),m.emissiveMap&&(g.emissiveMap.value=m.emissiveMap,t(m.emissiveMap,g.emissiveMapTransform)),m.specularMap&&(g.specularMap.value=m.specularMap,t(m.specularMap,g.specularMapTransform)),m.alphaTest>0&&(g.alphaTest.value=m.alphaTest);const M=e.get(m),v=M.envMap,_=M.envMapRotation;v&&(g.envMap.value=v,Ti.copy(_),Ti.x*=-1,Ti.y*=-1,Ti.z*=-1,v.isCubeTexture&&v.isRenderTargetTexture===!1&&(Ti.y*=-1,Ti.z*=-1),g.envMapRotation.value.setFromMatrix4(pg.makeRotationFromEuler(Ti)),g.flipEnvMap.value=v.isCubeTexture&&v.isRenderTargetTexture===!1?-1:1,g.reflectivity.value=m.reflectivity,g.ior.value=m.ior,g.refractionRatio.value=m.refractionRatio),m.lightMap&&(g.lightMap.value=m.lightMap,g.lightMapIntensity.value=m.lightMapIntensity,t(m.lightMap,g.lightMapTransform)),m.aoMap&&(g.aoMap.value=m.aoMap,g.aoMapIntensity.value=m.aoMapIntensity,t(m.aoMap,g.aoMapTransform))}function a(g,m){g.diffuse.value.copy(m.color),g.opacity.value=m.opacity,m.map&&(g.map.value=m.map,t(m.map,g.mapTransform))}function o(g,m){g.dashSize.value=m.dashSize,g.totalSize.value=m.dashSize+m.gapSize,g.scale.value=m.scale}function c(g,m,M,v){g.diffuse.value.copy(m.color),g.opacity.value=m.opacity,g.size.value=m.size*M,g.scale.value=v*.5,m.map&&(g.map.value=m.map,t(m.map,g.uvTransform)),m.alphaMap&&(g.alphaMap.value=m.alphaMap,t(m.alphaMap,g.alphaMapTransform)),m.alphaTest>0&&(g.alphaTest.value=m.alphaTest)}function l(g,m){g.diffuse.value.copy(m.color),g.opacity.value=m.opacity,g.rotation.value=m.rotation,m.map&&(g.map.value=m.map,t(m.map,g.mapTransform)),m.alphaMap&&(g.alphaMap.value=m.alphaMap,t(m.alphaMap,g.alphaMapTransform)),m.alphaTest>0&&(g.alphaTest.value=m.alphaTest)}function h(g,m){g.specular.value.copy(m.specular),g.shininess.value=Math.max(m.shininess,1e-4)}function f(g,m){m.gradientMap&&(g.gradientMap.value=m.gradientMap)}function d(g,m){g.metalness.value=m.metalness,m.metalnessMap&&(g.metalnessMap.value=m.metalnessMap,t(m.metalnessMap,g.metalnessMapTransform)),g.roughness.value=m.roughness,m.roughnessMap&&(g.roughnessMap.value=m.roughnessMap,t(m.roughnessMap,g.roughnessMapTransform)),m.envMap&&(g.envMapIntensity.value=m.envMapIntensity)}function u(g,m,M){g.ior.value=m.ior,m.sheen>0&&(g.sheenColor.value.copy(m.sheenColor).multiplyScalar(m.sheen),g.sheenRoughness.value=m.sheenRoughness,m.sheenColorMap&&(g.sheenColorMap.value=m.sheenColorMap,t(m.sheenColorMap,g.sheenColorMapTransform)),m.sheenRoughnessMap&&(g.sheenRoughnessMap.value=m.sheenRoughnessMap,t(m.sheenRoughnessMap,g.sheenRoughnessMapTransform))),m.clearcoat>0&&(g.clearcoat.value=m.clearcoat,g.clearcoatRoughness.value=m.clearcoatRoughness,m.clearcoatMap&&(g.clearcoatMap.value=m.clearcoatMap,t(m.clearcoatMap,g.clearcoatMapTransform)),m.clearcoatRoughnessMap&&(g.clearcoatRoughnessMap.value=m.clearcoatRoughnessMap,t(m.clearcoatRoughnessMap,g.clearcoatRoughnessMapTransform)),m.clearcoatNormalMap&&(g.clearcoatNormalMap.value=m.clearcoatNormalMap,t(m.clearcoatNormalMap,g.clearcoatNormalMapTransform),g.clearcoatNormalScale.value.copy(m.clearcoatNormalScale),m.side===qt&&g.clearcoatNormalScale.value.negate())),m.dispersion>0&&(g.dispersion.value=m.dispersion),m.iridescence>0&&(g.iridescence.value=m.iridescence,g.iridescenceIOR.value=m.iridescenceIOR,g.iridescenceThicknessMinimum.value=m.iridescenceThicknessRange[0],g.iridescenceThicknessMaximum.value=m.iridescenceThicknessRange[1],m.iridescenceMap&&(g.iridescenceMap.value=m.iridescenceMap,t(m.iridescenceMap,g.iridescenceMapTransform)),m.iridescenceThicknessMap&&(g.iridescenceThicknessMap.value=m.iridescenceThicknessMap,t(m.iridescenceThicknessMap,g.iridescenceThicknessMapTransform))),m.transmission>0&&(g.transmission.value=m.transmission,g.transmissionSamplerMap.value=M.texture,g.transmissionSamplerSize.value.set(M.width,M.height),m.transmissionMap&&(g.transmissionMap.value=m.transmissionMap,t(m.transmissionMap,g.transmissionMapTransform)),g.thickness.value=m.thickness,m.thicknessMap&&(g.thicknessMap.value=m.thicknessMap,t(m.thicknessMap,g.thicknessMapTransform)),g.attenuationDistance.value=m.attenuationDistance,g.attenuationColor.value.copy(m.attenuationColor)),m.anisotropy>0&&(g.anisotropyVector.value.set(m.anisotropy*Math.cos(m.anisotropyRotation),m.anisotropy*Math.sin(m.anisotropyRotation)),m.anisotropyMap&&(g.anisotropyMap.value=m.anisotropyMap,t(m.anisotropyMap,g.anisotropyMapTransform))),g.specularIntensity.value=m.specularIntensity,g.specularColor.value.copy(m.specularColor),m.specularColorMap&&(g.specularColorMap.value=m.specularColorMap,t(m.specularColorMap,g.specularColorMapTransform)),m.specularIntensityMap&&(g.specularIntensityMap.value=m.specularIntensityMap,t(m.specularIntensityMap,g.specularIntensityMapTransform))}function p(g,m){m.matcap&&(g.matcap.value=m.matcap)}function x(g,m){const M=e.get(m).light;g.referencePosition.value.setFromMatrixPosition(M.matrixWorld),g.nearDistance.value=M.shadow.camera.near,g.farDistance.value=M.shadow.camera.far}return{refreshFogUniforms:n,refreshMaterialUniforms:s}}function gg(i,e,t,n){let s={},r={},a=[];const o=i.getParameter(i.MAX_UNIFORM_BUFFER_BINDINGS);function c(M,v){const _=v.program;n.uniformBlockBinding(M,_)}function l(M,v){let _=s[M.id];_===void 0&&(p(M),_=h(M),s[M.id]=_,M.addEventListener("dispose",g));const R=v.program;n.updateUBOMapping(M,R);const T=e.render.frame;r[M.id]!==T&&(d(M),r[M.id]=T)}function h(M){const v=f();M.__bindingPointIndex=v;const _=i.createBuffer(),R=M.__size,T=M.usage;return i.bindBuffer(i.UNIFORM_BUFFER,_),i.bufferData(i.UNIFORM_BUFFER,R,T),i.bindBuffer(i.UNIFORM_BUFFER,null),i.bindBufferBase(i.UNIFORM_BUFFER,v,_),_}function f(){for(let M=0;M<o;M++)if(a.indexOf(M)===-1)return a.push(M),M;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function d(M){const v=s[M.id],_=M.uniforms,R=M.__cache;i.bindBuffer(i.UNIFORM_BUFFER,v);for(let T=0,C=_.length;T<C;T++){const L=Array.isArray(_[T])?_[T]:[_[T]];for(let S=0,w=L.length;S<w;S++){const D=L[S];if(u(D,T,S,R)===!0){const B=D.__offset,O=Array.isArray(D.value)?D.value:[D.value];let V=0;for(let X=0;X<O.length;X++){const j=O[X],K=x(j);typeof j=="number"||typeof j=="boolean"?(D.__data[0]=j,i.bufferSubData(i.UNIFORM_BUFFER,B+V,D.__data)):j.isMatrix3?(D.__data[0]=j.elements[0],D.__data[1]=j.elements[1],D.__data[2]=j.elements[2],D.__data[3]=0,D.__data[4]=j.elements[3],D.__data[5]=j.elements[4],D.__data[6]=j.elements[5],D.__data[7]=0,D.__data[8]=j.elements[6],D.__data[9]=j.elements[7],D.__data[10]=j.elements[8],D.__data[11]=0):(j.toArray(D.__data,V),V+=K.storage/Float32Array.BYTES_PER_ELEMENT)}i.bufferSubData(i.UNIFORM_BUFFER,B,D.__data)}}}i.bindBuffer(i.UNIFORM_BUFFER,null)}function u(M,v,_,R){const T=M.value,C=v+"_"+_;if(R[C]===void 0)return typeof T=="number"||typeof T=="boolean"?R[C]=T:R[C]=T.clone(),!0;{const L=R[C];if(typeof T=="number"||typeof T=="boolean"){if(L!==T)return R[C]=T,!0}else if(L.equals(T)===!1)return L.copy(T),!0}return!1}function p(M){const v=M.uniforms;let _=0;const R=16;for(let C=0,L=v.length;C<L;C++){const S=Array.isArray(v[C])?v[C]:[v[C]];for(let w=0,D=S.length;w<D;w++){const B=S[w],O=Array.isArray(B.value)?B.value:[B.value];for(let V=0,X=O.length;V<X;V++){const j=O[V],K=x(j),k=_%R,ie=k%K.boundary,le=k+ie;_+=ie,le!==0&&R-le<K.storage&&(_+=R-le),B.__data=new Float32Array(K.storage/Float32Array.BYTES_PER_ELEMENT),B.__offset=_,_+=K.storage}}}const T=_%R;return T>0&&(_+=R-T),M.__size=_,M.__cache={},this}function x(M){const v={boundary:0,storage:0};return typeof M=="number"||typeof M=="boolean"?(v.boundary=4,v.storage=4):M.isVector2?(v.boundary=8,v.storage=8):M.isVector3||M.isColor?(v.boundary=16,v.storage=12):M.isVector4?(v.boundary=16,v.storage=16):M.isMatrix3?(v.boundary=48,v.storage=48):M.isMatrix4?(v.boundary=64,v.storage=64):M.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",M),v}function g(M){const v=M.target;v.removeEventListener("dispose",g);const _=a.indexOf(v.__bindingPointIndex);a.splice(_,1),i.deleteBuffer(s[v.id]),delete s[v.id],delete r[v.id]}function m(){for(const M in s)i.deleteBuffer(s[M]);a=[],s={},r={}}return{bind:c,update:l,dispose:m}}class xg{constructor(e={}){const{canvas:t=$d(),context:n=null,depth:s=!0,stencil:r=!1,alpha:a=!1,antialias:o=!1,premultipliedAlpha:c=!0,preserveDrawingBuffer:l=!1,powerPreference:h="default",failIfMajorPerformanceCaveat:f=!1,reversedDepthBuffer:d=!1}=e;this.isWebGLRenderer=!0;let u;if(n!==null){if(typeof WebGLRenderingContext<"u"&&n instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");u=n.getContextAttributes().alpha}else u=a;const p=new Uint32Array(4),x=new Int32Array(4);let g=null,m=null;const M=[],v=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=mi,this.toneMappingExposure=1,this.transmissionResolutionScale=1;const _=this;let R=!1;this._outputColorSpace=Jt;let T=0,C=0,L=null,S=-1,w=null;const D=new Ct,B=new Ct;let O=null;const V=new Fe(0);let X=0,j=t.width,K=t.height,k=1,ie=null,le=null;const z=new Ct(0,0,j,K),re=new Ct(0,0,j,K);let Ee=!1;const ze=new Qr;let Oe=!1,ee=!1;const se=new ut,me=new N,Ue=new Ct,Se={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};let $e=!1;function b(){return L===null?k:1}let y=n;function I(A,H){return t.getContext(A,H)}try{const A={alpha:!0,depth:s,stencil:r,antialias:o,premultipliedAlpha:c,preserveDrawingBuffer:l,powerPreference:h,failIfMajorPerformanceCaveat:f};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${qo}`),t.addEventListener("webglcontextlost",xe,!1),t.addEventListener("webglcontextrestored",Ae,!1),t.addEventListener("webglcontextcreationerror",he,!1),y===null){const H="webgl2";if(y=I(H,A),y===null)throw I(H)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}}catch(A){throw console.error("THREE.WebGLRenderer: "+A.message),A}let U,$,Z,we,ce,be,_t,ft,P,E,W,ne,oe,te,Ce,ue,Re,Le,fe,Me,We,Ne,ve,Qe;function F(){U=new Am(y),U.init(),Ne=new cg(y,U),$=new ym(y,U,e,Ne),Z=new og(y,U),$.reversedDepthBuffer&&d&&Z.buffers.depth.setReversed(!0),we=new Pm(y),ce=new Y0,be=new lg(y,U,Z,ce,$,Ne,we),_t=new bm(_),ft=new Tm(_),P=new Nu(y),ve=new _m(y,P),E=new Rm(y,P,we,ve),W=new Im(y,E,P,we),fe=new Lm(y,$,be),ue=new Mm(ce),ne=new $0(_,_t,ft,U,$,ve,ue),oe=new mg(_,ce),te=new j0,Ce=new ng(U),Le=new xm(_,_t,ft,Z,W,u,c),Re=new rg(_,W,$),Qe=new gg(y,we,$,Z),Me=new vm(y,U,we),We=new Cm(y,U,we),we.programs=ne.programs,_.capabilities=$,_.extensions=U,_.properties=ce,_.renderLists=te,_.shadowMap=Re,_.state=Z,_.info=we}F();const pe=new fg(_,y);this.xr=pe,this.getContext=function(){return y},this.getContextAttributes=function(){return y.getContextAttributes()},this.forceContextLoss=function(){const A=U.get("WEBGL_lose_context");A&&A.loseContext()},this.forceContextRestore=function(){const A=U.get("WEBGL_lose_context");A&&A.restoreContext()},this.getPixelRatio=function(){return k},this.setPixelRatio=function(A){A!==void 0&&(k=A,this.setSize(j,K,!1))},this.getSize=function(A){return A.set(j,K)},this.setSize=function(A,H,J=!0){if(pe.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}j=A,K=H,t.width=Math.floor(A*k),t.height=Math.floor(H*k),J===!0&&(t.style.width=A+"px",t.style.height=H+"px"),this.setViewport(0,0,A,H)},this.getDrawingBufferSize=function(A){return A.set(j*k,K*k).floor()},this.setDrawingBufferSize=function(A,H,J){j=A,K=H,k=J,t.width=Math.floor(A*J),t.height=Math.floor(H*J),this.setViewport(0,0,A,H)},this.getCurrentViewport=function(A){return A.copy(D)},this.getViewport=function(A){return A.copy(z)},this.setViewport=function(A,H,J,Q){A.isVector4?z.set(A.x,A.y,A.z,A.w):z.set(A,H,J,Q),Z.viewport(D.copy(z).multiplyScalar(k).round())},this.getScissor=function(A){return A.copy(re)},this.setScissor=function(A,H,J,Q){A.isVector4?re.set(A.x,A.y,A.z,A.w):re.set(A,H,J,Q),Z.scissor(B.copy(re).multiplyScalar(k).round())},this.getScissorTest=function(){return Ee},this.setScissorTest=function(A){Z.setScissorTest(Ee=A)},this.setOpaqueSort=function(A){ie=A},this.setTransparentSort=function(A){le=A},this.getClearColor=function(A){return A.copy(Le.getClearColor())},this.setClearColor=function(){Le.setClearColor(...arguments)},this.getClearAlpha=function(){return Le.getClearAlpha()},this.setClearAlpha=function(){Le.setClearAlpha(...arguments)},this.clear=function(A=!0,H=!0,J=!0){let Q=0;if(A){let G=!1;if(L!==null){const de=L.texture.format;G=de===el||de===Qo||de===Jo}if(G){const de=L.texture.type,ye=de===Un||de===Ni||de===$s||de===Ys||de===Ko||de===jo,Pe=Le.getClearColor(),Te=Le.getClearAlpha(),Ve=Pe.r,Xe=Pe.g,ke=Pe.b;ye?(p[0]=Ve,p[1]=Xe,p[2]=ke,p[3]=Te,y.clearBufferuiv(y.COLOR,0,p)):(x[0]=Ve,x[1]=Xe,x[2]=ke,x[3]=Te,y.clearBufferiv(y.COLOR,0,x))}else Q|=y.COLOR_BUFFER_BIT}H&&(Q|=y.DEPTH_BUFFER_BIT),J&&(Q|=y.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),y.clear(Q)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",xe,!1),t.removeEventListener("webglcontextrestored",Ae,!1),t.removeEventListener("webglcontextcreationerror",he,!1),Le.dispose(),te.dispose(),Ce.dispose(),ce.dispose(),_t.dispose(),ft.dispose(),W.dispose(),ve.dispose(),Qe.dispose(),ne.dispose(),pe.dispose(),pe.removeEventListener("sessionstart",En),pe.removeEventListener("sessionend",ml),vi.stop()};function xe(A){A.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),R=!0}function Ae(){console.log("THREE.WebGLRenderer: Context Restored."),R=!1;const A=we.autoReset,H=Re.enabled,J=Re.autoUpdate,Q=Re.needsUpdate,G=Re.type;F(),we.autoReset=A,Re.enabled=H,Re.autoUpdate=J,Re.needsUpdate=Q,Re.type=G}function he(A){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",A.statusMessage)}function ae(A){const H=A.target;H.removeEventListener("dispose",ae),Ie(H)}function Ie(A){Ye(A),ce.remove(A)}function Ye(A){const H=ce.get(A).programs;H!==void 0&&(H.forEach(function(J){ne.releaseProgram(J)}),A.isShaderMaterial&&ne.releaseShaderCache(A))}this.renderBufferDirect=function(A,H,J,Q,G,de){H===null&&(H=Se);const ye=G.isMesh&&G.matrixWorld.determinant()<0,Pe=Zh(A,H,J,Q,G);Z.setMaterial(Q,ye);let Te=J.index,Ve=1;if(Q.wireframe===!0){if(Te=E.getWireframeAttribute(J),Te===void 0)return;Ve=2}const Xe=J.drawRange,ke=J.attributes.position;let it=Xe.start*Ve,pt=(Xe.start+Xe.count)*Ve;de!==null&&(it=Math.max(it,de.start*Ve),pt=Math.min(pt,(de.start+de.count)*Ve)),Te!==null?(it=Math.max(it,0),pt=Math.min(pt,Te.count)):ke!=null&&(it=Math.max(it,0),pt=Math.min(pt,ke.count));const At=pt-it;if(At<0||At===1/0)return;ve.setup(G,Q,Pe,J,Te);let bt,vt=Me;if(Te!==null&&(bt=P.get(Te),vt=We,vt.setIndex(bt)),G.isMesh)Q.wireframe===!0?(Z.setLineWidth(Q.wireframeLinewidth*b()),vt.setMode(y.LINES)):vt.setMode(y.TRIANGLES);else if(G.isLine){let Ge=Q.linewidth;Ge===void 0&&(Ge=1),Z.setLineWidth(Ge*b()),G.isLineSegments?vt.setMode(y.LINES):G.isLineLoop?vt.setMode(y.LINE_LOOP):vt.setMode(y.LINE_STRIP)}else G.isPoints?vt.setMode(y.POINTS):G.isSprite&&vt.setMode(y.TRIANGLES);if(G.isBatchedMesh)if(G._multiDrawInstances!==null)Js("THREE.WebGLRenderer: renderMultiDrawInstances has been deprecated and will be removed in r184. Append to renderMultiDraw arguments and use indirection."),vt.renderMultiDrawInstances(G._multiDrawStarts,G._multiDrawCounts,G._multiDrawCount,G._multiDrawInstances);else if(U.get("WEBGL_multi_draw"))vt.renderMultiDraw(G._multiDrawStarts,G._multiDrawCounts,G._multiDrawCount);else{const Ge=G._multiDrawStarts,wt=G._multiDrawCounts,lt=G._multiDrawCount,Qt=Te?P.get(Te).bytesPerElement:1,Gi=ce.get(Q).currentProgram.getUniforms();for(let en=0;en<lt;en++)Gi.setValue(y,"_gl_DrawID",en),vt.render(Ge[en]/Qt,wt[en])}else if(G.isInstancedMesh)vt.renderInstances(it,At,G.count);else if(J.isInstancedBufferGeometry){const Ge=J._maxInstanceCount!==void 0?J._maxInstanceCount:1/0,wt=Math.min(J.instanceCount,Ge);vt.renderInstances(it,At,wt)}else vt.render(it,At)};function Mt(A,H,J){A.transparent===!0&&A.side===Nt&&A.forceSinglePass===!1?(A.side=qt,A.needsUpdate=!0,lr(A,H,J),A.side=Kn,A.needsUpdate=!0,lr(A,H,J),A.side=Nt):lr(A,H,J)}this.compile=function(A,H,J=null){J===null&&(J=A),m=Ce.get(J),m.init(H),v.push(m),J.traverseVisible(function(G){G.isLight&&G.layers.test(H.layers)&&(m.pushLight(G),G.castShadow&&m.pushShadow(G))}),A!==J&&A.traverseVisible(function(G){G.isLight&&G.layers.test(H.layers)&&(m.pushLight(G),G.castShadow&&m.pushShadow(G))}),m.setupLights();const Q=new Set;return A.traverse(function(G){if(!(G.isMesh||G.isPoints||G.isLine||G.isSprite))return;const de=G.material;if(de)if(Array.isArray(de))for(let ye=0;ye<de.length;ye++){const Pe=de[ye];Mt(Pe,J,G),Q.add(Pe)}else Mt(de,J,G),Q.add(de)}),m=v.pop(),Q},this.compileAsync=function(A,H,J=null){const Q=this.compile(A,H,J);return new Promise(G=>{function de(){if(Q.forEach(function(ye){ce.get(ye).currentProgram.isReady()&&Q.delete(ye)}),Q.size===0){G(A);return}setTimeout(de,10)}U.get("KHR_parallel_shader_compile")!==null?de():setTimeout(de,10)})};let ht=null;function On(A){ht&&ht(A)}function En(){vi.stop()}function ml(){vi.start()}const vi=new Eh;vi.setAnimationLoop(On),typeof self<"u"&&vi.setContext(self),this.setAnimationLoop=function(A){ht=A,pe.setAnimationLoop(A),A===null?vi.stop():vi.start()},pe.addEventListener("sessionstart",En),pe.addEventListener("sessionend",ml),this.render=function(A,H){if(H!==void 0&&H.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(R===!0)return;if(A.matrixWorldAutoUpdate===!0&&A.updateMatrixWorld(),H.parent===null&&H.matrixWorldAutoUpdate===!0&&H.updateMatrixWorld(),pe.enabled===!0&&pe.isPresenting===!0&&(pe.cameraAutoUpdate===!0&&pe.updateCamera(H),H=pe.getCamera()),A.isScene===!0&&A.onBeforeRender(_,A,H,L),m=Ce.get(A,v.length),m.init(H),v.push(m),se.multiplyMatrices(H.projectionMatrix,H.matrixWorldInverse),ze.setFromProjectionMatrix(se,In,H.reversedDepth),ee=this.localClippingEnabled,Oe=ue.init(this.clippingPlanes,ee),g=te.get(A,M.length),g.init(),M.push(g),pe.enabled===!0&&pe.isPresenting===!0){const de=_.xr.getDepthSensingMesh();de!==null&&sa(de,H,-1/0,_.sortObjects)}sa(A,H,0,_.sortObjects),g.finish(),_.sortObjects===!0&&g.sort(ie,le),$e=pe.enabled===!1||pe.isPresenting===!1||pe.hasDepthSensing()===!1,$e&&Le.addToRenderList(g,A),this.info.render.frame++,Oe===!0&&ue.beginShadows();const J=m.state.shadowsArray;Re.render(J,A,H),Oe===!0&&ue.endShadows(),this.info.autoReset===!0&&this.info.reset();const Q=g.opaque,G=g.transmissive;if(m.setupLights(),H.isArrayCamera){const de=H.cameras;if(G.length>0)for(let ye=0,Pe=de.length;ye<Pe;ye++){const Te=de[ye];xl(Q,G,A,Te)}$e&&Le.render(A);for(let ye=0,Pe=de.length;ye<Pe;ye++){const Te=de[ye];gl(g,A,Te,Te.viewport)}}else G.length>0&&xl(Q,G,A,H),$e&&Le.render(A),gl(g,A,H);L!==null&&C===0&&(be.updateMultisampleRenderTarget(L),be.updateRenderTargetMipmap(L)),A.isScene===!0&&A.onAfterRender(_,A,H),ve.resetDefaultState(),S=-1,w=null,v.pop(),v.length>0?(m=v[v.length-1],Oe===!0&&ue.setGlobalState(_.clippingPlanes,m.state.camera)):m=null,M.pop(),M.length>0?g=M[M.length-1]:g=null};function sa(A,H,J,Q){if(A.visible===!1)return;if(A.layers.test(H.layers)){if(A.isGroup)J=A.renderOrder;else if(A.isLOD)A.autoUpdate===!0&&A.update(H);else if(A.isLight)m.pushLight(A),A.castShadow&&m.pushShadow(A);else if(A.isSprite){if(!A.frustumCulled||ze.intersectsSprite(A)){Q&&Ue.setFromMatrixPosition(A.matrixWorld).applyMatrix4(se);const ye=W.update(A),Pe=A.material;Pe.visible&&g.push(A,ye,Pe,J,Ue.z,null)}}else if((A.isMesh||A.isLine||A.isPoints)&&(!A.frustumCulled||ze.intersectsObject(A))){const ye=W.update(A),Pe=A.material;if(Q&&(A.boundingSphere!==void 0?(A.boundingSphere===null&&A.computeBoundingSphere(),Ue.copy(A.boundingSphere.center)):(ye.boundingSphere===null&&ye.computeBoundingSphere(),Ue.copy(ye.boundingSphere.center)),Ue.applyMatrix4(A.matrixWorld).applyMatrix4(se)),Array.isArray(Pe)){const Te=ye.groups;for(let Ve=0,Xe=Te.length;Ve<Xe;Ve++){const ke=Te[Ve],it=Pe[ke.materialIndex];it&&it.visible&&g.push(A,ye,it,J,Ue.z,ke)}}else Pe.visible&&g.push(A,ye,Pe,J,Ue.z,null)}}const de=A.children;for(let ye=0,Pe=de.length;ye<Pe;ye++)sa(de[ye],H,J,Q)}function gl(A,H,J,Q){const G=A.opaque,de=A.transmissive,ye=A.transparent;m.setupLightsView(J),Oe===!0&&ue.setGlobalState(_.clippingPlanes,J),Q&&Z.viewport(D.copy(Q)),G.length>0&&or(G,H,J),de.length>0&&or(de,H,J),ye.length>0&&or(ye,H,J),Z.buffers.depth.setTest(!0),Z.buffers.depth.setMask(!0),Z.buffers.color.setMask(!0),Z.setPolygonOffset(!1)}function xl(A,H,J,Q){if((J.isScene===!0?J.overrideMaterial:null)!==null)return;m.state.transmissionRenderTarget[Q.id]===void 0&&(m.state.transmissionRenderTarget[Q.id]=new zi(1,1,{generateMipmaps:!0,type:U.has("EXT_color_buffer_half_float")||U.has("EXT_color_buffer_float")?er:Un,minFilter:Di,samples:4,stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,colorSpace:ct.workingColorSpace}));const de=m.state.transmissionRenderTarget[Q.id],ye=Q.viewport||D;de.setSize(ye.z*_.transmissionResolutionScale,ye.w*_.transmissionResolutionScale);const Pe=_.getRenderTarget(),Te=_.getActiveCubeFace(),Ve=_.getActiveMipmapLevel();_.setRenderTarget(de),_.getClearColor(V),X=_.getClearAlpha(),X<1&&_.setClearColor(16777215,.5),_.clear(),$e&&Le.render(J);const Xe=_.toneMapping;_.toneMapping=mi;const ke=Q.viewport;if(Q.viewport!==void 0&&(Q.viewport=void 0),m.setupLightsView(Q),Oe===!0&&ue.setGlobalState(_.clippingPlanes,Q),or(A,J,Q),be.updateMultisampleRenderTarget(de),be.updateRenderTargetMipmap(de),U.has("WEBGL_multisampled_render_to_texture")===!1){let it=!1;for(let pt=0,At=H.length;pt<At;pt++){const bt=H[pt],vt=bt.object,Ge=bt.geometry,wt=bt.material,lt=bt.group;if(wt.side===Nt&&vt.layers.test(Q.layers)){const Qt=wt.side;wt.side=qt,wt.needsUpdate=!0,_l(vt,J,Q,Ge,wt,lt),wt.side=Qt,wt.needsUpdate=!0,it=!0}}it===!0&&(be.updateMultisampleRenderTarget(de),be.updateRenderTargetMipmap(de))}_.setRenderTarget(Pe,Te,Ve),_.setClearColor(V,X),ke!==void 0&&(Q.viewport=ke),_.toneMapping=Xe}function or(A,H,J){const Q=H.isScene===!0?H.overrideMaterial:null;for(let G=0,de=A.length;G<de;G++){const ye=A[G],Pe=ye.object,Te=ye.geometry,Ve=ye.group;let Xe=ye.material;Xe.allowOverride===!0&&Q!==null&&(Xe=Q),Pe.layers.test(J.layers)&&_l(Pe,H,J,Te,Xe,Ve)}}function _l(A,H,J,Q,G,de){A.onBeforeRender(_,H,J,Q,G,de),A.modelViewMatrix.multiplyMatrices(J.matrixWorldInverse,A.matrixWorld),A.normalMatrix.getNormalMatrix(A.modelViewMatrix),G.onBeforeRender(_,H,J,Q,A,de),G.transparent===!0&&G.side===Nt&&G.forceSinglePass===!1?(G.side=qt,G.needsUpdate=!0,_.renderBufferDirect(J,H,Q,G,A,de),G.side=Kn,G.needsUpdate=!0,_.renderBufferDirect(J,H,Q,G,A,de),G.side=Nt):_.renderBufferDirect(J,H,Q,G,A,de),A.onAfterRender(_,H,J,Q,G,de)}function lr(A,H,J){H.isScene!==!0&&(H=Se);const Q=ce.get(A),G=m.state.lights,de=m.state.shadowsArray,ye=G.state.version,Pe=ne.getParameters(A,G.state,de,H,J),Te=ne.getProgramCacheKey(Pe);let Ve=Q.programs;Q.environment=A.isMeshStandardMaterial?H.environment:null,Q.fog=H.fog,Q.envMap=(A.isMeshStandardMaterial?ft:_t).get(A.envMap||Q.environment),Q.envMapRotation=Q.environment!==null&&A.envMap===null?H.environmentRotation:A.envMapRotation,Ve===void 0&&(A.addEventListener("dispose",ae),Ve=new Map,Q.programs=Ve);let Xe=Ve.get(Te);if(Xe!==void 0){if(Q.currentProgram===Xe&&Q.lightsStateVersion===ye)return yl(A,Pe),Xe}else Pe.uniforms=ne.getUniforms(A),A.onBeforeCompile(Pe,_),Xe=ne.acquireProgram(Pe,Te),Ve.set(Te,Xe),Q.uniforms=Pe.uniforms;const ke=Q.uniforms;return(!A.isShaderMaterial&&!A.isRawShaderMaterial||A.clipping===!0)&&(ke.clippingPlanes=ue.uniform),yl(A,Pe),Q.needsLights=Qh(A),Q.lightsStateVersion=ye,Q.needsLights&&(ke.ambientLightColor.value=G.state.ambient,ke.lightProbe.value=G.state.probe,ke.directionalLights.value=G.state.directional,ke.directionalLightShadows.value=G.state.directionalShadow,ke.spotLights.value=G.state.spot,ke.spotLightShadows.value=G.state.spotShadow,ke.rectAreaLights.value=G.state.rectArea,ke.ltc_1.value=G.state.rectAreaLTC1,ke.ltc_2.value=G.state.rectAreaLTC2,ke.pointLights.value=G.state.point,ke.pointLightShadows.value=G.state.pointShadow,ke.hemisphereLights.value=G.state.hemi,ke.directionalShadowMap.value=G.state.directionalShadowMap,ke.directionalShadowMatrix.value=G.state.directionalShadowMatrix,ke.spotShadowMap.value=G.state.spotShadowMap,ke.spotLightMatrix.value=G.state.spotLightMatrix,ke.spotLightMap.value=G.state.spotLightMap,ke.pointShadowMap.value=G.state.pointShadowMap,ke.pointShadowMatrix.value=G.state.pointShadowMatrix),Q.currentProgram=Xe,Q.uniformsList=null,Xe}function vl(A){if(A.uniformsList===null){const H=A.currentProgram.getUniforms();A.uniformsList=Vr.seqWithValue(H.seq,A.uniforms)}return A.uniformsList}function yl(A,H){const J=ce.get(A);J.outputColorSpace=H.outputColorSpace,J.batching=H.batching,J.batchingColor=H.batchingColor,J.instancing=H.instancing,J.instancingColor=H.instancingColor,J.instancingMorph=H.instancingMorph,J.skinning=H.skinning,J.morphTargets=H.morphTargets,J.morphNormals=H.morphNormals,J.morphColors=H.morphColors,J.morphTargetsCount=H.morphTargetsCount,J.numClippingPlanes=H.numClippingPlanes,J.numIntersection=H.numClipIntersection,J.vertexAlphas=H.vertexAlphas,J.vertexTangents=H.vertexTangents,J.toneMapping=H.toneMapping}function Zh(A,H,J,Q,G){H.isScene!==!0&&(H=Se),be.resetTextureUnits();const de=H.fog,ye=Q.isMeshStandardMaterial?H.environment:null,Pe=L===null?_.outputColorSpace:L.isXRRenderTarget===!0?L.texture.colorSpace:ys,Te=(Q.isMeshStandardMaterial?ft:_t).get(Q.envMap||ye),Ve=Q.vertexColors===!0&&!!J.attributes.color&&J.attributes.color.itemSize===4,Xe=!!J.attributes.tangent&&(!!Q.normalMap||Q.anisotropy>0),ke=!!J.morphAttributes.position,it=!!J.morphAttributes.normal,pt=!!J.morphAttributes.color;let At=mi;Q.toneMapped&&(L===null||L.isXRRenderTarget===!0)&&(At=_.toneMapping);const bt=J.morphAttributes.position||J.morphAttributes.normal||J.morphAttributes.color,vt=bt!==void 0?bt.length:0,Ge=ce.get(Q),wt=m.state.lights;if(Oe===!0&&(ee===!0||A!==w)){const $t=A===w&&Q.id===S;ue.setState(Q,A,$t)}let lt=!1;Q.version===Ge.__version?(Ge.needsLights&&Ge.lightsStateVersion!==wt.state.version||Ge.outputColorSpace!==Pe||G.isBatchedMesh&&Ge.batching===!1||!G.isBatchedMesh&&Ge.batching===!0||G.isBatchedMesh&&Ge.batchingColor===!0&&G.colorTexture===null||G.isBatchedMesh&&Ge.batchingColor===!1&&G.colorTexture!==null||G.isInstancedMesh&&Ge.instancing===!1||!G.isInstancedMesh&&Ge.instancing===!0||G.isSkinnedMesh&&Ge.skinning===!1||!G.isSkinnedMesh&&Ge.skinning===!0||G.isInstancedMesh&&Ge.instancingColor===!0&&G.instanceColor===null||G.isInstancedMesh&&Ge.instancingColor===!1&&G.instanceColor!==null||G.isInstancedMesh&&Ge.instancingMorph===!0&&G.morphTexture===null||G.isInstancedMesh&&Ge.instancingMorph===!1&&G.morphTexture!==null||Ge.envMap!==Te||Q.fog===!0&&Ge.fog!==de||Ge.numClippingPlanes!==void 0&&(Ge.numClippingPlanes!==ue.numPlanes||Ge.numIntersection!==ue.numIntersection)||Ge.vertexAlphas!==Ve||Ge.vertexTangents!==Xe||Ge.morphTargets!==ke||Ge.morphNormals!==it||Ge.morphColors!==pt||Ge.toneMapping!==At||Ge.morphTargetsCount!==vt)&&(lt=!0):(lt=!0,Ge.__version=Q.version);let Qt=Ge.currentProgram;lt===!0&&(Qt=lr(Q,H,G));let Gi=!1,en=!1,Ls=!1;const Tt=Qt.getUniforms(),on=Ge.uniforms;if(Z.useProgram(Qt.program)&&(Gi=!0,en=!0,Ls=!0),Q.id!==S&&(S=Q.id,en=!0),Gi||w!==A){Z.buffers.depth.getReversed()&&A.reversedDepth!==!0&&(A._reversedDepth=!0,A.updateProjectionMatrix()),Tt.setValue(y,"projectionMatrix",A.projectionMatrix),Tt.setValue(y,"viewMatrix",A.matrixWorldInverse);const jt=Tt.map.cameraPosition;jt!==void 0&&jt.setValue(y,me.setFromMatrixPosition(A.matrixWorld)),$.logarithmicDepthBuffer&&Tt.setValue(y,"logDepthBufFC",2/(Math.log(A.far+1)/Math.LN2)),(Q.isMeshPhongMaterial||Q.isMeshToonMaterial||Q.isMeshLambertMaterial||Q.isMeshBasicMaterial||Q.isMeshStandardMaterial||Q.isShaderMaterial)&&Tt.setValue(y,"isOrthographic",A.isOrthographicCamera===!0),w!==A&&(w=A,en=!0,Ls=!0)}if(G.isSkinnedMesh){Tt.setOptional(y,G,"bindMatrix"),Tt.setOptional(y,G,"bindMatrixInverse");const $t=G.skeleton;$t&&($t.boneTexture===null&&$t.computeBoneTexture(),Tt.setValue(y,"boneTexture",$t.boneTexture,be))}G.isBatchedMesh&&(Tt.setOptional(y,G,"batchingTexture"),Tt.setValue(y,"batchingTexture",G._matricesTexture,be),Tt.setOptional(y,G,"batchingIdTexture"),Tt.setValue(y,"batchingIdTexture",G._indirectTexture,be),Tt.setOptional(y,G,"batchingColorTexture"),G._colorsTexture!==null&&Tt.setValue(y,"batchingColorTexture",G._colorsTexture,be));const ln=J.morphAttributes;if((ln.position!==void 0||ln.normal!==void 0||ln.color!==void 0)&&fe.update(G,J,Qt),(en||Ge.receiveShadow!==G.receiveShadow)&&(Ge.receiveShadow=G.receiveShadow,Tt.setValue(y,"receiveShadow",G.receiveShadow)),Q.isMeshGouraudMaterial&&Q.envMap!==null&&(on.envMap.value=Te,on.flipEnvMap.value=Te.isCubeTexture&&Te.isRenderTargetTexture===!1?-1:1),Q.isMeshStandardMaterial&&Q.envMap===null&&H.environment!==null&&(on.envMapIntensity.value=H.environmentIntensity),en&&(Tt.setValue(y,"toneMappingExposure",_.toneMappingExposure),Ge.needsLights&&Jh(on,Ls),de&&Q.fog===!0&&oe.refreshFogUniforms(on,de),oe.refreshMaterialUniforms(on,Q,k,K,m.state.transmissionRenderTarget[A.id]),Vr.upload(y,vl(Ge),on,be)),Q.isShaderMaterial&&Q.uniformsNeedUpdate===!0&&(Vr.upload(y,vl(Ge),on,be),Q.uniformsNeedUpdate=!1),Q.isSpriteMaterial&&Tt.setValue(y,"center",G.center),Tt.setValue(y,"modelViewMatrix",G.modelViewMatrix),Tt.setValue(y,"normalMatrix",G.normalMatrix),Tt.setValue(y,"modelMatrix",G.matrixWorld),Q.isShaderMaterial||Q.isRawShaderMaterial){const $t=Q.uniformsGroups;for(let jt=0,ra=$t.length;jt<ra;jt++){const yi=$t[jt];Qe.update(yi,Qt),Qe.bind(yi,Qt)}}return Qt}function Jh(A,H){A.ambientLightColor.needsUpdate=H,A.lightProbe.needsUpdate=H,A.directionalLights.needsUpdate=H,A.directionalLightShadows.needsUpdate=H,A.pointLights.needsUpdate=H,A.pointLightShadows.needsUpdate=H,A.spotLights.needsUpdate=H,A.spotLightShadows.needsUpdate=H,A.rectAreaLights.needsUpdate=H,A.hemisphereLights.needsUpdate=H}function Qh(A){return A.isMeshLambertMaterial||A.isMeshToonMaterial||A.isMeshPhongMaterial||A.isMeshStandardMaterial||A.isShadowMaterial||A.isShaderMaterial&&A.lights===!0}this.getActiveCubeFace=function(){return T},this.getActiveMipmapLevel=function(){return C},this.getRenderTarget=function(){return L},this.setRenderTargetTextures=function(A,H,J){const Q=ce.get(A);Q.__autoAllocateDepthBuffer=A.resolveDepthBuffer===!1,Q.__autoAllocateDepthBuffer===!1&&(Q.__useRenderToTexture=!1),ce.get(A.texture).__webglTexture=H,ce.get(A.depthTexture).__webglTexture=Q.__autoAllocateDepthBuffer?void 0:J,Q.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(A,H){const J=ce.get(A);J.__webglFramebuffer=H,J.__useDefaultFramebuffer=H===void 0};const ed=y.createFramebuffer();this.setRenderTarget=function(A,H=0,J=0){L=A,T=H,C=J;let Q=!0,G=null,de=!1,ye=!1;if(A){const Te=ce.get(A);if(Te.__useDefaultFramebuffer!==void 0)Z.bindFramebuffer(y.FRAMEBUFFER,null),Q=!1;else if(Te.__webglFramebuffer===void 0)be.setupRenderTarget(A);else if(Te.__hasExternalTextures)be.rebindTextures(A,ce.get(A.texture).__webglTexture,ce.get(A.depthTexture).__webglTexture);else if(A.depthBuffer){const ke=A.depthTexture;if(Te.__boundDepthTexture!==ke){if(ke!==null&&ce.has(ke)&&(A.width!==ke.image.width||A.height!==ke.image.height))throw new Error("WebGLRenderTarget: Attached DepthTexture is initialized to the incorrect size.");be.setupDepthRenderbuffer(A)}}const Ve=A.texture;(Ve.isData3DTexture||Ve.isDataArrayTexture||Ve.isCompressedArrayTexture)&&(ye=!0);const Xe=ce.get(A).__webglFramebuffer;A.isWebGLCubeRenderTarget?(Array.isArray(Xe[H])?G=Xe[H][J]:G=Xe[H],de=!0):A.samples>0&&be.useMultisampledRTT(A)===!1?G=ce.get(A).__webglMultisampledFramebuffer:Array.isArray(Xe)?G=Xe[J]:G=Xe,D.copy(A.viewport),B.copy(A.scissor),O=A.scissorTest}else D.copy(z).multiplyScalar(k).floor(),B.copy(re).multiplyScalar(k).floor(),O=Ee;if(J!==0&&(G=ed),Z.bindFramebuffer(y.FRAMEBUFFER,G)&&Q&&Z.drawBuffers(A,G),Z.viewport(D),Z.scissor(B),Z.setScissorTest(O),de){const Te=ce.get(A.texture);y.framebufferTexture2D(y.FRAMEBUFFER,y.COLOR_ATTACHMENT0,y.TEXTURE_CUBE_MAP_POSITIVE_X+H,Te.__webglTexture,J)}else if(ye){const Te=H;for(let Ve=0;Ve<A.textures.length;Ve++){const Xe=ce.get(A.textures[Ve]);y.framebufferTextureLayer(y.FRAMEBUFFER,y.COLOR_ATTACHMENT0+Ve,Xe.__webglTexture,J,Te)}}else if(A!==null&&J!==0){const Te=ce.get(A.texture);y.framebufferTexture2D(y.FRAMEBUFFER,y.COLOR_ATTACHMENT0,y.TEXTURE_2D,Te.__webglTexture,J)}S=-1},this.readRenderTargetPixels=function(A,H,J,Q,G,de,ye,Pe=0){if(!(A&&A.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Te=ce.get(A).__webglFramebuffer;if(A.isWebGLCubeRenderTarget&&ye!==void 0&&(Te=Te[ye]),Te){Z.bindFramebuffer(y.FRAMEBUFFER,Te);try{const Ve=A.textures[Pe],Xe=Ve.format,ke=Ve.type;if(!$.textureFormatReadable(Xe)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(!$.textureTypeReadable(ke)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}H>=0&&H<=A.width-Q&&J>=0&&J<=A.height-G&&(A.textures.length>1&&y.readBuffer(y.COLOR_ATTACHMENT0+Pe),y.readPixels(H,J,Q,G,Ne.convert(Xe),Ne.convert(ke),de))}finally{const Ve=L!==null?ce.get(L).__webglFramebuffer:null;Z.bindFramebuffer(y.FRAMEBUFFER,Ve)}}},this.readRenderTargetPixelsAsync=async function(A,H,J,Q,G,de,ye,Pe=0){if(!(A&&A.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Te=ce.get(A).__webglFramebuffer;if(A.isWebGLCubeRenderTarget&&ye!==void 0&&(Te=Te[ye]),Te)if(H>=0&&H<=A.width-Q&&J>=0&&J<=A.height-G){Z.bindFramebuffer(y.FRAMEBUFFER,Te);const Ve=A.textures[Pe],Xe=Ve.format,ke=Ve.type;if(!$.textureFormatReadable(Xe))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(!$.textureTypeReadable(ke))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");const it=y.createBuffer();y.bindBuffer(y.PIXEL_PACK_BUFFER,it),y.bufferData(y.PIXEL_PACK_BUFFER,de.byteLength,y.STREAM_READ),A.textures.length>1&&y.readBuffer(y.COLOR_ATTACHMENT0+Pe),y.readPixels(H,J,Q,G,Ne.convert(Xe),Ne.convert(ke),0);const pt=L!==null?ce.get(L).__webglFramebuffer:null;Z.bindFramebuffer(y.FRAMEBUFFER,pt);const At=y.fenceSync(y.SYNC_GPU_COMMANDS_COMPLETE,0);return y.flush(),await Yd(y,At,4),y.bindBuffer(y.PIXEL_PACK_BUFFER,it),y.getBufferSubData(y.PIXEL_PACK_BUFFER,0,de),y.deleteBuffer(it),y.deleteSync(At),de}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(A,H=null,J=0){const Q=Math.pow(2,-J),G=Math.floor(A.image.width*Q),de=Math.floor(A.image.height*Q),ye=H!==null?H.x:0,Pe=H!==null?H.y:0;be.setTexture2D(A,0),y.copyTexSubImage2D(y.TEXTURE_2D,J,0,0,ye,Pe,G,de),Z.unbindTexture()};const td=y.createFramebuffer(),nd=y.createFramebuffer();this.copyTextureToTexture=function(A,H,J=null,Q=null,G=0,de=null){de===null&&(G!==0?(Js("WebGLRenderer: copyTextureToTexture function signature has changed to support src and dst mipmap levels."),de=G,G=0):de=0);let ye,Pe,Te,Ve,Xe,ke,it,pt,At;const bt=A.isCompressedTexture?A.mipmaps[de]:A.image;if(J!==null)ye=J.max.x-J.min.x,Pe=J.max.y-J.min.y,Te=J.isBox3?J.max.z-J.min.z:1,Ve=J.min.x,Xe=J.min.y,ke=J.isBox3?J.min.z:0;else{const ln=Math.pow(2,-G);ye=Math.floor(bt.width*ln),Pe=Math.floor(bt.height*ln),A.isDataArrayTexture?Te=bt.depth:A.isData3DTexture?Te=Math.floor(bt.depth*ln):Te=1,Ve=0,Xe=0,ke=0}Q!==null?(it=Q.x,pt=Q.y,At=Q.z):(it=0,pt=0,At=0);const vt=Ne.convert(H.format),Ge=Ne.convert(H.type);let wt;H.isData3DTexture?(be.setTexture3D(H,0),wt=y.TEXTURE_3D):H.isDataArrayTexture||H.isCompressedArrayTexture?(be.setTexture2DArray(H,0),wt=y.TEXTURE_2D_ARRAY):(be.setTexture2D(H,0),wt=y.TEXTURE_2D),y.pixelStorei(y.UNPACK_FLIP_Y_WEBGL,H.flipY),y.pixelStorei(y.UNPACK_PREMULTIPLY_ALPHA_WEBGL,H.premultiplyAlpha),y.pixelStorei(y.UNPACK_ALIGNMENT,H.unpackAlignment);const lt=y.getParameter(y.UNPACK_ROW_LENGTH),Qt=y.getParameter(y.UNPACK_IMAGE_HEIGHT),Gi=y.getParameter(y.UNPACK_SKIP_PIXELS),en=y.getParameter(y.UNPACK_SKIP_ROWS),Ls=y.getParameter(y.UNPACK_SKIP_IMAGES);y.pixelStorei(y.UNPACK_ROW_LENGTH,bt.width),y.pixelStorei(y.UNPACK_IMAGE_HEIGHT,bt.height),y.pixelStorei(y.UNPACK_SKIP_PIXELS,Ve),y.pixelStorei(y.UNPACK_SKIP_ROWS,Xe),y.pixelStorei(y.UNPACK_SKIP_IMAGES,ke);const Tt=A.isDataArrayTexture||A.isData3DTexture,on=H.isDataArrayTexture||H.isData3DTexture;if(A.isDepthTexture){const ln=ce.get(A),$t=ce.get(H),jt=ce.get(ln.__renderTarget),ra=ce.get($t.__renderTarget);Z.bindFramebuffer(y.READ_FRAMEBUFFER,jt.__webglFramebuffer),Z.bindFramebuffer(y.DRAW_FRAMEBUFFER,ra.__webglFramebuffer);for(let yi=0;yi<Te;yi++)Tt&&(y.framebufferTextureLayer(y.READ_FRAMEBUFFER,y.COLOR_ATTACHMENT0,ce.get(A).__webglTexture,G,ke+yi),y.framebufferTextureLayer(y.DRAW_FRAMEBUFFER,y.COLOR_ATTACHMENT0,ce.get(H).__webglTexture,de,At+yi)),y.blitFramebuffer(Ve,Xe,ye,Pe,it,pt,ye,Pe,y.DEPTH_BUFFER_BIT,y.NEAREST);Z.bindFramebuffer(y.READ_FRAMEBUFFER,null),Z.bindFramebuffer(y.DRAW_FRAMEBUFFER,null)}else if(G!==0||A.isRenderTargetTexture||ce.has(A)){const ln=ce.get(A),$t=ce.get(H);Z.bindFramebuffer(y.READ_FRAMEBUFFER,td),Z.bindFramebuffer(y.DRAW_FRAMEBUFFER,nd);for(let jt=0;jt<Te;jt++)Tt?y.framebufferTextureLayer(y.READ_FRAMEBUFFER,y.COLOR_ATTACHMENT0,ln.__webglTexture,G,ke+jt):y.framebufferTexture2D(y.READ_FRAMEBUFFER,y.COLOR_ATTACHMENT0,y.TEXTURE_2D,ln.__webglTexture,G),on?y.framebufferTextureLayer(y.DRAW_FRAMEBUFFER,y.COLOR_ATTACHMENT0,$t.__webglTexture,de,At+jt):y.framebufferTexture2D(y.DRAW_FRAMEBUFFER,y.COLOR_ATTACHMENT0,y.TEXTURE_2D,$t.__webglTexture,de),G!==0?y.blitFramebuffer(Ve,Xe,ye,Pe,it,pt,ye,Pe,y.COLOR_BUFFER_BIT,y.NEAREST):on?y.copyTexSubImage3D(wt,de,it,pt,At+jt,Ve,Xe,ye,Pe):y.copyTexSubImage2D(wt,de,it,pt,Ve,Xe,ye,Pe);Z.bindFramebuffer(y.READ_FRAMEBUFFER,null),Z.bindFramebuffer(y.DRAW_FRAMEBUFFER,null)}else on?A.isDataTexture||A.isData3DTexture?y.texSubImage3D(wt,de,it,pt,At,ye,Pe,Te,vt,Ge,bt.data):H.isCompressedArrayTexture?y.compressedTexSubImage3D(wt,de,it,pt,At,ye,Pe,Te,vt,bt.data):y.texSubImage3D(wt,de,it,pt,At,ye,Pe,Te,vt,Ge,bt):A.isDataTexture?y.texSubImage2D(y.TEXTURE_2D,de,it,pt,ye,Pe,vt,Ge,bt.data):A.isCompressedTexture?y.compressedTexSubImage2D(y.TEXTURE_2D,de,it,pt,bt.width,bt.height,vt,bt.data):y.texSubImage2D(y.TEXTURE_2D,de,it,pt,ye,Pe,vt,Ge,bt);y.pixelStorei(y.UNPACK_ROW_LENGTH,lt),y.pixelStorei(y.UNPACK_IMAGE_HEIGHT,Qt),y.pixelStorei(y.UNPACK_SKIP_PIXELS,Gi),y.pixelStorei(y.UNPACK_SKIP_ROWS,en),y.pixelStorei(y.UNPACK_SKIP_IMAGES,Ls),de===0&&H.generateMipmaps&&y.generateMipmap(wt),Z.unbindTexture()},this.initRenderTarget=function(A){ce.get(A).__webglFramebuffer===void 0&&be.setupRenderTarget(A)},this.initTexture=function(A){A.isCubeTexture?be.setTextureCube(A,0):A.isData3DTexture?be.setTexture3D(A,0):A.isDataArrayTexture||A.isCompressedArrayTexture?be.setTexture2DArray(A,0):be.setTexture2D(A,0),Z.unbindTexture()},this.resetState=function(){T=0,C=0,L=null,Z.reset(),ve.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return In}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;const t=this.getContext();t.drawingBufferColorSpace=ct._getDrawingBufferColorSpace(e),t.unpackColorSpace=ct._getUnpackColorSpace()}}const li=(i,e,t)=>Math.max(e,Math.min(t,i)),_g=i=>i<=.0031308?i*12.92:1.055*Math.pow(i,1/2.4)-.055,vg=i=>li(i*(2.51*i+.03)/(i*(2.43*i+.59)+.14),0,1);class yg{constructor(e){if(this.domElement=e,this.canvas=e,this.context=e.getContext("2d",{alpha:!1,desynchronized:!0}),!this.context)throw new Error("Canvas 2D is unavailable.");this.isSoftwareRenderer=!0,this.shadowMap={enabled:!1,type:null},this.outputColorSpace=Jt,this.toneMapping=$o,this.toneMappingExposure=1.24,this.info={render:{calls:0,triangles:0,points:0}},this._pixelRatio=1,this._width=this._height=1,this._geometries=new WeakMap,this._materials=new WeakMap,this._faces=[],this._pool=[],this._count=0,this._model=new ut,this._instance=new ut,this._viewModel=new ut,this._viewProjection=new ut,this._normal=new Ze,this._frustum=new Qr,this._sphere=new Bi,this._cameraPosition=new N,this._vector=new N,this._instanceColor=new Fe,this._screen=new Float64Array(16),this._clipA=Array.from({length:8},()=>({x:0,y:0,d:0,wy:0})),this._clipB=Array.from({length:8},()=>({x:0,y:0,d:0,wy:0})),this.setSize(e.clientWidth||800,e.clientHeight||600,!1)}setPixelRatio(e){this._pixelRatio=Number.isFinite(e)?li(e,.5,1):1,this.setSize(this._width,this._height,!1)}setSize(e,t,n=!0){this._width=Math.max(1,e|0),this._height=Math.max(1,t|0);const s=Math.min(this._pixelRatio,1440/this._width,1e3/this._height),r=Math.max(1,Math.round(this._width*s)),a=Math.max(1,Math.round(this._height*s));this.canvas.width!==r&&(this.canvas.width=r),this.canvas.height!==a&&(this.canvas.height=a),n&&(this.canvas.style.width=`${this._width}px`,this.canvas.style.height=`${this._height}px`),this._w=r,this._h=a,this._hw=r/2,this._hh=a/2}_geometry(e){const t=e.getAttribute("position");if(!t)return null;const n=e.index,s=`${t.version}:${t.count}:${n?.version||0}:${e.drawRange.start}:${e.drawRange.count}`;let r=this._geometries.get(e);if(r?.signature===s)return r;const a=t.count,o=new Float32Array(a*3);for(let u=0;u<a;u++)o[u*3]=t.getX(u),o[u*3+1]=t.getY(u),o[u*3+2]=t.getZ(u);e.computeBoundingSphere();const c=[],l=u=>n?n.getX(u):u,h=Math.max(0,e.drawRange.start),f=Math.min(n?.count||a,h+e.drawRange.count),d=e.type==="BoxGeometry"&&(e.parameters.widthSegments||1)===1&&(e.parameters.heightSegments||1)===1&&(e.parameters.depthSegments||1)===1;for(let u=h;u+2<f;){let p=[l(u),l(u+1),l(u+2)];if(d&&u+5<f){const O=[l(u+3),l(u+4),l(u+5)],V=[];for(const X of[p,O])for(let j=0;j<3;j++){const K=X[j],k=X[(j+1)%3],ie=V.findIndex(le=>le[0]===k&&le[1]===K);ie>=0?V.splice(ie,1):V.push([K,k])}if(V.length===4)for(p=[V[0][0],V[0][1]];p.length<4;)p.push(V.find(X=>X[0]===p.at(-1))[1]);u+=6}else u+=3;const x=p[0]*3,g=p[1]*3,m=p[2]*3,M=o[g]-o[x],v=o[g+1]-o[x+1],_=o[g+2]-o[x+2],R=o[m]-o[x],T=o[m+1]-o[x+1],C=o[m+2]-o[x+2],L=v*C-_*T,S=_*R-M*C,w=M*T-v*R,D=Math.hypot(L,S,w)||1,B=e.groups.find(O=>u-(d?6:3)>=O.start&&u-(d?6:3)<O.start+O.count);c.push({vertices:p,nx:L/D,ny:S/D,nz:w/D,material:B?.materialIndex||0})}return r={signature:s,xyz:o,faces:c,sphere:e.boundingSphere.clone(),cx:new Float32Array(a),cy:new Float32Array(a),depth:new Float32Array(a),wy:new Float32Array(a),sx:new Float32Array(a),sy:new Float32Array(a)},this._geometries.set(e,r),r}_palette(e,t){const n=e.color||this._white,s=e.emissive,r=`${n.r},${n.g},${n.b}:${s?.r||0},${s?.g||0},${s?.b||0}:${e.emissiveIntensity??0}:${this._styleSignature}`;let a=this._materials.get(e);(!a||a.signature!==r)&&(a={signature:r,colors:new Map},this._materials.set(e,a));const o=t?.r??1,c=t?.g??1,l=t?.b??1,h=`${Math.round(o*1023)},${Math.round(c*1023)},${Math.round(l*1023)}`;let f=a.colors.get(h);return f||(a.colors.size>=512&&a.colors.clear(),f={r:n.r*o,g:n.g*c,b:n.b*l,er:(s?.r||0)*(e.emissiveIntensity??1),eg:(s?.g||0)*(e.emissiveIntensity??1),eb:(s?.b||0)*(e.emissiveIntensity??1),unlit:e.isMeshBasicMaterial||e.isPointsMaterial||e.isLineBasicMaterial,styles:new Map},a.colors.set(h,f)),f}_style(e,t,n){const s=e.unlit?12:li(Math.round(t*12),0,48);let r=0;this._fog?.isFogExp2?r=1-Math.exp(-(this._fog.density**2)*n*n):this._fog&&(r=li((n-this._fog.near)/(this._fog.far-this._fog.near),0,1));const a=Math.round(r*31),o=s*32+a;let c=e.styles.get(o);if(c)return c;const l=s/12,h=a/31,f=(d,u,p)=>{let x=(d*l+u)*this._exposure;return x=this.toneMapping?vg(x):li(x,0,1),Math.round(li(_g(x)*(1-h)+p*h,0,1)*255)};return c=`rgb(${f(e.r,e.er,this._fogRGB.r)},${f(e.g,e.eg,this._fogRGB.g)},${f(e.b,e.eb,this._fogRGB.b)})`,e.styles.set(o,c),c}_record(e,t,n,s,r,a,o,c,l){let h=0,f=1/0,d=1/0,u=-1/0,p=-1/0;for(let M=0;M<t;M++){const v=(M+1)%t,_=e[M*2],R=e[M*2+1];h+=_*e[v*2+1]-R*e[v*2],f=Math.min(f,_),u=Math.max(u,_),d=Math.min(d,R),p=Math.max(p,R)}if(u<0||f>this._w||p<0||d>this._h||Math.abs(h)<.38)return;const x=l?h<0:h>0;if(a.side===Kn&&x||a.side===qt&&!x)return;let g=1;if(!o.unlit){const M=this._normal.elements;let v=M[0]*c.nx+M[3]*c.ny+M[6]*c.nz,_=M[1]*c.nx+M[4]*c.ny+M[7]*c.nz,R=M[2]*c.nx+M[5]*c.ny+M[8]*c.nz;const T=(x?-1:1)/(Math.hypot(v,_,R)||1);v*=T,_*=T,R*=T,g=.9+1.65*Math.max(0,-.52*v+.79*_+.32*R)+.55*Math.max(0,.6*v+.45*_-.65*R)+.13*Math.max(0,_)}let m=this._pool[this._count];m||(this._pool[this._count]=m={points:new Float32Array(16)}),this._count++,m.points.set(e.subarray(0,t*2)),m.count=t,m.depth=n,m.height=s,m.layer=r<1.66?-1:0,m.style=this._style(o,g,n),m.alpha=a.opacity??1,m.wireframe=!!a.wireframe,m.point=!1,m.sealEdges=!a.transparent&&m.alpha===1,this._faces.push(m)}_mesh(e,t){const n=this._geometry(e.geometry);if(!n)return;const s=Array.isArray(e.material)?e.material:[e.material];if(s.every(o=>!o||o.isShaderMaterial||!o.visible))return;const r=e.isInstancedMesh?e.count:1,a=t.projectionMatrix.elements;for(let o=0;o<r;o++){if(e.isInstancedMesh?(e.getMatrixAt(o,this._instance),this._model.multiplyMatrices(e.matrixWorld,this._instance)):this._model.copy(e.matrixWorld),this._sphere.copy(n.sphere).applyMatrix4(this._model),!this._frustum.intersectsSphere(this._sphere)||this._sphere.center.distanceTo(this._cameraPosition)-this._sphere.radius>this._range)continue;this._viewModel.multiplyMatrices(t.matrixWorldInverse,this._model);const c=this._model.elements,l=this._viewModel.elements,h=-(l[2]*n.sphere.center.x+l[6]*n.sphere.center.y+l[10]*n.sphere.center.z+l[14]);if(h>this._sphere.radius&&this._sphere.radius*a[5]*this._hh/h<.38)continue;this._normal.getNormalMatrix(this._model);const f=c[0]*(c[5]*c[10]-c[6]*c[9])-c[4]*(c[1]*c[10]-c[2]*c[9])+c[8]*(c[1]*c[6]-c[2]*c[5])<0,d=e.isInstancedMesh&&e.instanceColor?(e.getColorAt(o,this._instanceColor),this._instanceColor):null,u=s.map(p=>p&&!p.isShaderMaterial?this._palette(p,d):null);for(let p=0;p<n.depth.length;p++){const x=n.xyz[p*3],g=n.xyz[p*3+1],m=n.xyz[p*3+2],M=l[0]*x+l[4]*g+l[8]*m+l[12],v=l[1]*x+l[5]*g+l[9]*m+l[13],_=-(l[2]*x+l[6]*g+l[10]*m+l[14]);n.cx[p]=M,n.cy[p]=v,n.depth[p]=_,n.wy[p]=c[1]*x+c[5]*g+c[9]*m+c[13],n.sx[p]=this._hw+M*a[0]/_*this._hw,n.sy[p]=this._hh-v*a[5]/_*this._hh}for(const p of n.faces){const x=Array.isArray(e.material)?p.material:0,g=s[x],m=u[x];if(!m||!g.visible||g.opacity<.015)continue;let M=p.vertices.length,v=1/0,_=0,R=0,T=-1/0;for(let C=0;C<M;C++){const L=p.vertices[C];v=Math.min(v,n.depth[L]),_+=n.depth[L],R+=n.wy[L],T=Math.max(T,n.wy[L]),this._screen[C*2]=n.sx[L],this._screen[C*2+1]=n.sy[L]}if(v<this._near){for(let L=0;L<M;L++){const S=p.vertices[L],w=this._clipA[L];w.x=n.cx[S],w.y=n.cy[S],w.d=n.depth[S],w.wy=n.wy[S]}let C=0;for(let L=0;L<M;L++){const S=this._clipA[L],w=this._clipA[(L+1)%M];if(S.d>=this._near&&Object.assign(this._clipB[C++],S),S.d>=this._near!=w.d>=this._near){const D=(this._near-S.d)/(w.d-S.d),B=this._clipB[C++];B.x=S.x+(w.x-S.x)*D,B.y=S.y+(w.y-S.y)*D,B.d=this._near,B.wy=S.wy+(w.wy-S.wy)*D}}if(C<3)continue;M=C,_=0,R=0,T=-1/0;for(let L=0;L<M;L++){const S=this._clipB[L];_+=S.d,R+=S.wy,T=Math.max(T,S.wy),this._screen[L*2]=this._hw+S.x*a[0]/S.d*this._hw,this._screen[L*2+1]=this._hh-S.y*a[5]/S.d*this._hh}}this._record(this._screen,M,_/M,R/M,T,g,m,p,f)}}}_points(e,t){const n=e.material;if(!n?.visible||n.opacity<=0)return;const s=this._geometry(e.geometry),r=this._palette(n,null);if(!s)return;this._viewModel.multiplyMatrices(t.matrixWorldInverse,e.matrixWorld);const a=this._viewModel.elements,o=t.projectionMatrix.elements;for(let c=0;c<s.xyz.length;c+=3){const l=s.xyz[c],h=s.xyz[c+1],f=s.xyz[c+2],d=-(a[2]*l+a[6]*h+a[10]*f+a[14]);if(d<this._near||d>t.far)continue;const u=this._hw+(a[0]*l+a[4]*h+a[8]*f+a[12])*o[0]/d*this._hw,p=this._hh-(a[1]*l+a[5]*h+a[9]*f+a[13])*o[5]/d*this._hh;if(u<0||u>this._w||p<0||p>this._h)continue;let x=this._pool[this._count];x||(this._pool[this._count]=x={points:new Float32Array(16)}),this._count++,x.points[0]=u,x.points[1]=p,x.point=!0,x.radius=li((n.size||1)*(n.sizeAttenuation?this._hh/d:1),.45,4),x.depth=d,x.layer=0,x.height=0,x.alpha=n.opacity,x.style=this._style(r,1,n.fog===!1?0:d),this._faces.push(x)}}_background(e){const t=this.context;e.getWorldDirection(this._vector);const n=Math.hypot(this._vector.x,this._vector.z)||1;this._vector.set(this._cameraPosition.x+this._vector.x/n*1e5,-.75,this._cameraPosition.z+this._vector.z/n*1e5).project(e);const s=li((1-this._vector.y)*this._hh,0,this._h),r=t.createLinearGradient(0,0,0,Math.max(1,s));r.addColorStop(0,this._backgroundPalette?.skyTop||"#081522"),r.addColorStop(1,this._backgroundPalette?.skyBottom||"#29455c"),t.fillStyle=r,t.fillRect(0,0,this._w,this._h);const a=t.createLinearGradient(0,s,0,this._h+1);a.addColorStop(0,this._backgroundPalette?.waterTop||"#102b40"),a.addColorStop(1,this._backgroundPalette?.waterBottom||"#163b4b"),t.fillStyle=a,t.fillRect(0,s,this._w,this._h-s)}render(e,t){const n=this.context;e.updateMatrixWorld(),t.updateMatrixWorld(),this._cameraPosition.setFromMatrixPosition(t.matrixWorld),this._viewProjection.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(this._viewProjection),this._near=Math.max(.05,t.near),this._range=Math.min(t.far,470),this._fog=e.fog,this._backgroundPalette=e.userData.backgroundPalette,this._fogRGB=(e.fog?.color||e.background?.isColor&&e.background||new Fe("#152d45")).clone().convertLinearToSRGB(),this._white||=new Fe(1,1,1),this._exposure=Number.isFinite(this.toneMappingExposure)?this.toneMappingExposure:1,this._styleSignature=`${this._exposure}:${this.toneMapping}:${this._fogRGB.r},${this._fogRGB.g},${this._fogRGB.b}`,this._count=0,this._faces.length=0,n.globalAlpha=1,n.globalCompositeOperation="source-over",n.setTransform(1,0,0,1,0,0),this._background(t),e.traverseVisible(c=>{c.layers.test(t.layers)&&(c.isMesh?this._mesh(c,t):c.isPoints&&this._points(c,t))}),this._faces.sort((c,l)=>c.layer-l.layer||(c.layer<0?c.height-l.height:0)||l.depth-c.depth);let s="",r=-1,a=0,o=0;n.lineJoin="round",n.lineWidth=.65;for(const c of this._faces){if(s!==c.style&&(s=c.style,n.fillStyle=s,n.strokeStyle=s),r!==c.alpha&&(r=c.alpha,n.globalAlpha=r),c.point){n.fillRect(c.points[0],c.points[1],c.radius,c.radius),o++;continue}n.beginPath(),n.moveTo(c.points[0],c.points[1]);for(let l=1;l<c.count;l++)n.lineTo(c.points[l*2],c.points[l*2+1]);n.closePath(),c.wireframe?n.stroke():(n.fill(),c.sealEdges&&n.stroke()),a+=c.count-2}n.globalAlpha=1,this.info.render.calls=this._faces.length,this.info.render.triangles=a,this.info.render.points=o}dispose(){this._faces.length=0,this._pool.length=0,this._geometries=new WeakMap,this._materials=new WeakMap}}const ge=(i,e,t,n,s={})=>({axis:i,x:i==="x"?(t+n)/2:e,z:i==="z"?(t+n)/2:e,length:n-t,width:5.3,y:1.2,...s});function Bs(i,e,t=!1){return i.flatMap((n,s)=>e.map((r,a)=>({x:n,z:r,w:t?7.2+(s+a)%3:9+(s*3+a)%5,d:t?9+(s+a*2)%4:9+(s+a*3)%5,h:t?8+(s*3+a*2)%6:4.5+(s*7+a*3)%9})))}function Ch(i="harbor",e={x:-68,z:52,y:1.5}){if(i==="rain")return{kind:i,terrain:"flooded",trafficCount:6,land:[{x:-71,z:-32.5,w:58,d:105,style:"floodbank"},{x:-70.5,z:53,w:59,d:48,style:"floodbank"},{x:5,z:-63.5,w:56,d:43,style:"floodbank"},{x:74,z:-36.5,w:52,d:97,style:"floodbank"},{x:3.5,z:55.5,w:55,d:41,style:"floodbank"},{x:75,z:56,w:50,d:40,style:"floodbank"},{x:6.5,z:-3.5,w:31,d:33,style:"floodbank"}],roads:[ge("z",-87,-80,15),ge("x",-40,-98,-45),ge("x",8,-98,-45),ge("x",68,-98,-44),ge("z",-88,34,74),ge("x",-77,-20,30),ge("z",92,-81,8),ge("x",-42,50,98),ge("x",68,-21,29),ge("x",67,52,97),ge("x",6,-6,19),ge("z",-88,17,33,{bridge:!0,width:6,y:3.2}),ge("x",64,-46,-21,{bridge:!0,width:6.5,y:3.2}),ge("x",64,28,53,{bridge:!0,width:6.5,y:3.2}),ge("x",-75,-45,-20,{bridge:!0,width:6.5,y:3.2})],blocks:[[-92,-64,7,10,6],[-52,-53,8,10,8],[-94,-15,7,11,7],[-52,7,8,8,6],[-13,-54,9,9,8],[23,-53,8,10,7],[54,-66,8,12,9],[84,-3,7,9,8],[-13,46,8,8,6],[23,48,7,9,7],[54,47,7,8,6],[90,47,7,8,7]].map(([t,n,s,r,a])=>({x:t,z:n,w:s,d:r,h:a})),towers:[],runway:{x:e.x+6,z:e.z+9,axis:"x",length:52,width:9},rail:null,buoys:[[-32,-57],[39,-62],[-37,9],[45,8],[31,34],[-33,61]]};if(i==="wildfire")return{kind:i,terrain:"dry",trafficCount:5,land:[{x:-70,z:-4,w:60,d:162,style:"cinder"},{x:30,z:-60,w:140,d:50,style:"cinder"},{x:54,z:21,w:92,d:112,style:"cinder"},{x:-16,z:59.5,w:48,d:35,style:"cinder"},{x:-35,z:-18,w:10,d:28,style:"cinder"},{x:3,z:22,w:10,d:25,style:"cinder"}],roads:[ge("z",67,-78,72,{width:6.2}),ge("x",-48,-98,98),ge("z",-88,-80,73),ge("x",43,-98,-43),ge("x",68,-98,6),ge("x",68,10,98),ge("x",6,-43,11,{bridge:!0,width:6,y:3.2})],blocks:[[-51,-71,7,8,6],[-91,-34,7,9,7],[-53,8,8,9,8],[4,-44,9,8,6],[44,-73,9,9,6],[88,-33,8,10,7],[88,28,8,9,6],[15,28,8,8,6],[-10,48,8,8,7]].map(([t,n,s,r,a])=>({x:t,z:n,w:s,d:r,h:a})),towers:[],runway:{x:e.x+7,z:e.z+9,axis:"x",length:52,width:9},rail:null,buoys:[]};if(i==="glacier")return{kind:i,terrain:"frozen",waterY:-4.4,trafficCount:4,land:[{x:-70,z:-4,w:60,d:162,style:"glacier"},{x:69,z:-4,w:62,d:162,style:"glacier"},{x:-1,z:-67,w:78,d:36,style:"glacier"},{x:-1,z:56,w:78,d:42,style:"glacier"},{x:-1,z:.5,w:38,d:37,style:"glacier"}],roads:[ge("z",-88,-81,73),ge("x",-45,-98,-42),ge("x",32,-98,-42),ge("x",68,-98,-42),ge("z",91,-81,72),ge("x",-44,40,98),ge("x",29,40,98),ge("x",68,40,98),ge("x",-78,-38,36),ge("x",68,-38,36),ge("x",12,-17,15)],blocks:[[-92,-13,7,10,7],[-51,-48,8,9,7],[-51,24,8,8,8],[48,-45,8,8,7],[88,24,7,8,8],[51,23,9,8,7],[-5,-80,8,6,6],[-4,67,8,8,6]].map(([t,n,s,r,a])=>({x:t,z:n,w:s,d:r,h:a})),towers:[],runway:{x:e.x+7,z:e.z+9,axis:"x",length:52,width:9},rail:{x:0,z:-30,axis:"x",length:184,y:9,width:4.6,stations:[-66,65]},frozenLagoon:{x:-1,z:5,w:76,d:89,y:-3.65},buoys:[]};if(i==="volcano")return{kind:i,terrain:"lava",trafficCount:5,land:[{x:-72.5,z:-4,w:55,d:162,style:"basalt"},{x:27.5,z:-64.5,w:145,d:41,style:"basalt"},{x:74,z:16.5,w:52,d:121,style:"basalt"},{x:1.5,z:57,w:93,d:40,style:"basalt"},{x:0,z:-7,w:70,d:67,style:"basalt"}],roads:[ge("x",-56,-96,96,{width:6.2}),ge("z",-88,-80,73),ge("z",91,-80,73),ge("x",68,-98,97),ge("x",-42,-98,-47),ge("x",-42,50,98),ge("x",-8,-47,-32,{bridge:!0,width:6,y:3.2}),ge("x",10,33,50,{bridge:!0,width:6,y:3.2})],blocks:[[-92,-8,6,9,7],[-53,-31,8,9,8],[-52,25,7,8,7],[-48,-76,8,8,7],[47,-75,8,8,8],[55,-13,8,8,7],[92,34,6,8,7],[50,58,8,8,8],[1,68,8,7,6]].map(([t,n,s,r,a])=>({x:t,z:n,w:s,d:r,h:a})),towers:[],runway:{x:e.x+4,z:e.z+9,axis:"x",length:48,width:9},rail:null,buoys:[]};if(i==="canyon")return{kind:i,terrain:"dry",trafficCount:6,land:[{x:-68,z:-4,w:64,d:158,style:"mesa"},{x:41,z:-59,w:118,d:48,style:"mesa"},{x:72,z:16,w:56,d:86,style:"mesa"},{x:7,z:56,w:72,d:38,style:"mesa"}],roads:[ge("z",-84,-79,73),ge("x",-33,-93,-40,{width:5.4}),ge("x",-57,-98,-40),ge("x",-57,-14,96),ge("x",-57,-40,-14,{bridge:!0,width:7,y:3.2}),ge("z",87,-79,-38),ge("z",87,-24,54),ge("z",87,-38,-24,{bridge:!0,width:6.5,y:3.2}),ge("x",67,-98,-40),ge("x",67,-25,39),ge("x",67,-40,-25,{bridge:!0,width:6.5,y:3.2}),ge("z",-13,41,72)],blocks:[[-91,-8,8,10,7],[-56,14,11,13,8],[-54,37,10,12,6],[-8,-77,10,8,5],[23,-48,10,13,7],[43,-65,9,11,9],[75,-40,9,8,7],[91,42,10,13,8],[56,46,10,13,8],[-12,58,10,9,7],[30,45,10,8,8],[66,-14,9,9,9],[56,10,8,9,6]].map(([t,n,s,r,a])=>({x:t,z:n,w:s,d:r,h:a})),towers:[],monuments:[{x:-91,z:-72,w:10,d:11,h:24},{x:45,z:-76,w:10,d:10,h:23}],runway:{x:e.x+7,z:e.z+9,axis:"x",length:52,width:9},rail:null,buoys:[]};if(i==="snow")return{kind:i,trafficCount:4,land:[{x:-66,z:-5,w:68,d:160,style:"snow"},{x:27,z:-62,w:118,d:46,style:"snow"},{x:86,z:-31,w:28,d:62,style:"snow"},{x:65,z:45,w:70,d:56,style:"snow"}],roads:[ge("z",-83,-80,72),...[-66,-22,34,68].map(t=>ge("x",t,-98,-34)),ge("x",-73,-28,81),ge("z",95,-58,-3,{width:4.4}),ge("x",29,34,96),ge("x",65,50,96),ge("z",93,21,69),ge("x",29,-38,36,{bridge:!0,width:6.5,y:3.2})],blocks:[[-91,-34,7,9,6],[-48,-71,9,8,7],[-46,-23,9,10,6],[-92,13,8,9,8],[22,-74,10,8,7],[65,-74,8,8,5],[77,-35,8,9,7],[88,54,7,9,7],[52,26,8,8,6]].map(([t,n,s,r,a])=>({x:t,z:n,w:s,d:r,h:a})),towers:[],monuments:[{x:-93,z:-73,w:11,d:11,h:24}],runway:{x:e.x+7,z:e.z+9,axis:"x",length:52,width:9},rail:{x:6,z:-3,axis:"z",length:154,y:9,width:4.4,stations:[-65,44]},buoys:[[-23,-2],[24,-34],[30,5],[17,67]]};if(i==="citadel")return{kind:i,trafficCount:8,land:[{x:0,z:-4,w:126,d:126,style:"fortress"},{x:0,z:-76,w:82,d:18,style:"fortress"},{x:0,z:68,w:82,d:18,style:"fortress"},{x:-76,z:-4,w:26,d:82,style:"fortress"},{x:76,z:-4,w:26,d:82,style:"fortress"},...[-63,63].flatMap(t=>[-55,47].map(n=>({x:t,z:n,w:26,d:26,style:"fortress"}))),{x:-73,z:58,w:54,d:38,style:"fortress"}],roads:[ge("x",0,-85,85,{width:6.5}),ge("z",0,-81,-45,{width:6.5}),ge("z",0,-13,73,{width:6.5}),ge("x",-43,-58,58),ge("x",16,-39,58),ge("x",67,-97,36)],paths:[[-68,-38],[68,-38],[-56,40],[58,38]].map(([t,n])=>({x1:0,z1:0,x2:t,z2:n,width:5,y:1.2})),blocks:Bs([-40,-20,20,40],[-45,-18,24,47],!0),towers:[[0,-30,10,10,26]],runway:{x:e.x+1,z:e.z+10,axis:"x",length:44,width:9},rail:null,buoys:[[-99,-20],[99,-10],[59,79]]};if(i==="canal"){const t=[...[-80,-48,-24].map(n=>ge("z",n,-83,73)),...[-58,13,35,67].map(n=>ge("x",n,-98,-17)),...[30,66,94].flatMap(n=>[ge("z",n,-83,-13),ge("z",n,13,73)]),...[-58,-25].map(n=>ge("x",n,17,98)),...[35,67].map(n=>ge("x",n,17,98)),ge("x",-58,-19,19,{bridge:!0,width:8,y:3.2}),ge("x",35,-19,19,{bridge:!0,width:8,y:3.2}),ge("z",70,-14,14,{bridge:!0,width:7,y:3.2})];return{kind:i,land:[{x:-57.5,z:-5,w:85,d:160,style:"city"},{x:57.5,z:-48,w:85,d:74,style:"city"},{x:57.5,z:43,w:85,d:64,style:"city"}],roads:t,blocks:[...Bs([-91,-69,-57,-36],[-73,-40,-3,23,52],!0),...Bs([21,43,55,81],[-74,-41],!0),...Bs([21,43,55,81],[22,53],!0)],towers:[[-91,-73,9,10,25],[83,-73,10,11,27]],runway:{x:e.x+5,z:e.z+9,axis:"x",length:58,width:9},rail:{x:0,z:-21,axis:"x",length:184,y:9},buoys:[[-7,-78],[7,-42],[-7,4],[7,61],[41,0],[89,0]]}}return i==="islands"?{kind:i,land:[{x:-67,z:-43,w:43,d:37,style:"island"},{x:-82,z:-25,w:14,d:12,style:"island"},{x:-15,z:-52,w:34,d:36,style:"island"},{x:-11,z:-31,w:18,d:8,style:"island"},{x:52,z:-50,w:48,d:36,style:"island"},{x:79,z:-49,w:10,d:20,style:"island"},{x:66,z:12,w:30,d:29,style:"platform"},{x:15,z:45,w:41,d:34,style:"island"},{x:-8,z:48,w:10,d:18,style:"island"},{x:93,z:-62,w:14,d:18,style:"island"},{x:40,z:70,w:16,d:12,style:"island"},{x:e.x-2,z:39,w:32,d:78,style:"carrier"}],roads:[ge("x",-54,-87,-47,{width:3.4}),ge("x",-39,-28,-3,{width:3.4}),ge("x",-63,32,73,{width:3.4}),ge("x",57,-1,32,{width:3.4})],blocks:[{x:-82,z:-32,w:5,d:7,h:4.8},{x:-27,z:-64,w:5,d:6,h:5.2},{x:69,z:-41,w:6,d:8,h:6},{x:33,z:-55,w:5,d:6,h:4.8},{x:29,z:56,w:5,d:6,h:4.3}],towers:[],runway:{x:e.x-9,z:24,axis:"z",length:44,width:9},rail:null,buoys:[[-99,12],[-57,59],[-42,-20],[13,-69],[25,1],[88,29],[42,40],[-35,35]]}:{kind:"harbor",land:[{x:0,z:-37.5,w:200,d:95,style:"city"},{x:-25,z:42.5,w:150,d:65,style:"city"}],roads:[...[-78,-42,-6,30,66,92].map(t=>ge("z",t,-84.5,t>50?8.5:74.5)),...[-60,-24,12,48].map(t=>ge("x",t,-99.5,t>10?49.5:99.5))],blocks:Bs([-90,-60,-24,12,48,79],[-73,-43,-6,30,64]),towers:[[-17,-77,10,10,25],[86,-70,9,11,28]],runway:{x:e.x+5,z:e.z+10,axis:"x",length:60,width:10},rail:null,buoys:[[-116,-55],[-114,18],[118,-53],[127,24],[86,106],[-53,106]]}}const ko={rain:{ground:"#637970",edge:"#395b61",road:"#243e4a",sidewalk:"#8b9c94",paint:"#c2d4bb",building:"#ffffff",roof:"#667f7e",utility:"#4b6571",glass:"#355c6f",window:"#b9e9dd",warm:"#ffd497",orange:"#c88d5c",teal:"#629a91",navy:"#435f72",white:"#d9e4da",metal:"#789491",black:"#253e4c",tree:"#477565",trunk:"#526858",neon:"#a5e5d3"},wildfire:{ground:"#6a6b56",edge:"#4a4941",road:"#50483f",sidewalk:"#9a8d72",paint:"#d9be8e",building:"#ffffff",roof:"#8d8f7b",utility:"#666e66",glass:"#496a70",window:"#b7d7c5",warm:"#f7d3a3",orange:"#c78755",teal:"#657d71",navy:"#5a6261",white:"#e5d9b5",metal:"#9a9c85",black:"#303c3e",tree:"#6e8261",trunk:"#3d4440",neon:"#b1e2c8"},glacier:{ground:"#e1edf1",edge:"#477f9a",road:"#547d92",sidewalk:"#b7d7e1",paint:"#f3fcff",building:"#ffffff",roof:"#e2eff0",utility:"#739da9",glass:"#3c7c99",window:"#aeeef1",warm:"#ffdda8",orange:"#d9956c",teal:"#8cced7",navy:"#5b86a4",white:"#f1faf9",metal:"#9ab7be",black:"#335771",tree:"#6a8c91",trunk:"#597681",neon:"#9cf0ed"},volcano:{ground:"#5c6670",edge:"#3d4654",road:"#303c49",sidewalk:"#879091",paint:"#dfc9a7",building:"#ffffff",roof:"#9a9d96",utility:"#626f7a",glass:"#426b7c",window:"#b6e2da",warm:"#ffd4a3",orange:"#d89668",teal:"#718d89",navy:"#5c6575",white:"#e4dfca",metal:"#a3aaa6",black:"#2e3948",tree:"#676a64",trunk:"#474c52",neon:"#c0e9d5"},canyon:{ground:"#bb7d55",edge:"#794c3c",road:"#5c4a43",sidewalk:"#c39168",paint:"#e7c196",building:"#ffffff",roof:"#c18c66",utility:"#775c50",glass:"#234653",window:"#9fd3d3",warm:"#f3c38b",orange:"#d49a5b",teal:"#577673",navy:"#69585a",white:"#f1d7a3",metal:"#a18c77",black:"#3e3737",tree:"#826f48",trunk:"#7b6545",neon:"#a9e7d0"},snow:{ground:"#cedde1",edge:"#80a8bb",road:"#4f6979",sidewalk:"#b4ccd5",paint:"#eff9ff",building:"#ffffff",roof:"#e2eef0",utility:"#6c8e9c",glass:"#2a687d",window:"#7bd4e7",warm:"#ffd4a0",orange:"#cf805c",teal:"#9bd4dc",navy:"#5d7e9e",white:"#f0f7f4",metal:"#839fa8",black:"#2c4a60",tree:"#397272",trunk:"#455f63",neon:"#67c9cc"},citadel:{ground:"#8e9e95",edge:"#607b79",road:"#59686a",sidewalk:"#a4b8ad",paint:"#efe0be",building:"#ffffff",roof:"#cbbfa4",utility:"#6c8b88",glass:"#3a787e",window:"#dbcf9b",warm:"#ffe2ab",orange:"#b97e5e",teal:"#59978d",navy:"#516e73",white:"#f1e5c7",metal:"#839f9c",black:"#2a484b",tree:"#4c8569",trunk:"#697552",neon:"#abe1ca"}},Mg={rain:["#8a9f96","#9baea4","#78979a","#adbaaa","#7d9d9e"],wildfire:["#a9aa8b","#b9b19a","#939c89","#bbb79d","#a1a58b"],glacier:["#d8eaf0","#bdd7e2","#e2eef0","#a8cbda","#cde5e9"],volcano:["#a7aaa0","#a0acae","#bac0b2","#8c9ca9","#b2b5a7"],canyon:["#ba8c6a","#c6a17d","#a67a61","#b89979","#b2a086"],snow:["#ccdce0","#b1cbd3","#dbe4de","#9cb9c7","#d0dcd7"],citadel:["#c5b99b","#b5b69d","#d1c7ad","#a8b8a7","#bcba9e"]},bg=i=>Mg[i];function Sg(i,e){if(!ko[i])return;for(const[n,s]of Object.entries(ko[i])){const r=e[n];r&&(r.color.set(s),r.emissive&&r.emissive.getHex()!==0&&r.emissive.set(s))}const t=n=>new bn({color:n,roughness:.9,metalness:.03,flatShading:!0});i==="canyon"&&(e.strata=t("#e3b183"),e.valley=t("#92674e")),i==="snow"&&(e.ice=t("#a7d5de")),i==="citadel"&&(e.stone=t("#cfbea0")),i==="rain"&&(e.flood=t("#355b68"),e.puddle=new bn({color:"#789e9e",metalness:.45,roughness:.16}),e.road.roughness=.22,e.road.metalness=.35),i==="wildfire"&&(e.strata=t("#a59a7a"),e.valley=t("#8a8171"),e.ember=new yt({color:"#ed9553"}),e.emberCore=new yt({color:"#ffd695"})),i==="glacier"&&(e.ice=t("#a8e0ef"),e.deepIce=t("#4b92b6"),e.frozen=new bn({color:"#7ec3d8",roughness:.32,metalness:.18})),i==="volcano"&&(e.strata=t("#8a665c"),e.basalt=t("#58616b"),e.basalt.side=Nt,e.lava=new yt({color:"#d85930"}),e.lavaCore=new yt({color:"#ffc66f"}),e.lavaCrust=t("#4c464b"))}function Eg(i,{box:e}){if(i.style==="floodbank"){e("edge",i.x,-1.15,i.z,i.w,4.4,i.d),e("ground",i.x,.97,i.z,i.w,.16,i.d);for(const t of[-1,1])e("sidewalk",i.x,1.16,i.z+t*i.d/2,i.w,.25,.5),e("sidewalk",i.x+t*i.w/2,1.16,i.z,.5,.25,i.d);return!0}return i.style==="cinder"||i.style==="basalt"?(e("edge",i.x,-1.85,i.z,i.w,5.8,i.d),e("strata",i.x,-2.7,i.z,i.w+.08,.28,i.d+.08),e("ground",i.x,.96,i.z,i.w,.18,i.d),!0):i.style==="glacier"?(e("edge",i.x,-2.5,i.z,i.w,7.1,i.d),e("deepIce",i.x,-3.5,i.z,i.w+.12,.5,i.d+.12),e("ice",i.x,-.7,i.z,i.w+.08,1.1,i.d+.08),e("ground",i.x,.96,i.z,i.w,.18,i.d),!0):i.style==="mesa"?(e("edge",i.x,-3.1,i.z,i.w,8,i.d),e("strata",i.x,-4.6,i.z,i.w+.12,.38,i.d+.12),e("strata",i.x,-2.1,i.z,i.w+.1,.28,i.d+.1),e("ground",i.x,.98,i.z,i.w,.14,i.d),!0):i.style==="snow"?(e("edge",i.x,-1.5,i.z,i.w,4.8,i.d),e("ice",i.x,-.3,i.z,i.w+.15,.65,i.d+.15),e("ground",i.x,.97,i.z,i.w,.16,i.d),!0):i.style==="fortress"?(e("edge",i.x,-1.25,i.z,i.w,3.5,i.d),e("stone",i.x,.45,i.z,i.w+.15,.8,i.d+.15),e("ground",i.x,.98,i.z,i.w,.14,i.d),!0):!1}function wg(i,e){if(!ko[i])return;const{box:t,part:n,cylinder:s,line:r,layout:a,obstacles:o,available:c,inLand:l,rand:h}=e,f={rain:Tg,wildfire:Ag,glacier:Rg,volcano:Cg}[i];if(f){f(e);return}for(const d of a.monuments??[])if(c(d.x,d.z,d.w,d.d,2)){if(i==="snow"){const u=d.h-1.05;n("cone","navy",d.x,1.05+u/2,d.z,d.w/2,u,d.d/2,.18),n("cone","white",d.x,d.h-u*.27,d.z,d.w*.29,u*.54,d.d*.29,.18)}else{t("edge",d.x,(d.h+1.05)/2,d.z,d.w,d.h-1.05,d.d);for(const u of[d.h*.35,d.h*.64])t("strata",d.x,u,d.z,d.w+.2,.45,d.d+.2);t("ground",d.x,d.h-.5,d.z,d.w*.84,1,d.d*.84)}o.push({x:d.x,z:d.z,w:d.w+.3,d:d.d+.3,h:d.h})}if(i==="canyon"){t("valley",0,-6.1,-5,800,.2,800);for(let d=0;d<11;d++){const u=-235+d*46,p=-142-h()*30,x=20+h()*20,g=20+h()*12,m=24+h()*15;t("navy",u,x/2-6,p,g,x,m),t("edge",u,x-7,p,g*.72,3,m*.78),t("strata",u,x*.45,p,g+.1,.8,m+.1)}for(const[d,u]of[[-65,-8],[60,-76],[57,46]])if(c(d,u,16,12,1)){t("sidewalk",d,1.22,u,16,.32,12);for(const p of[-5,0,5])s("metal",d+p,3.5,u,1.65,4.7),s("white",d+p,5.9,u,1.7,.17),t("orange",d+p,3.6,u-1.68,.32,3.6,.07);r([d-7,1.8,u+3],[d+7,1.8,u+3],.17,"teal"),s("edge",d+6,5.6,u+4.1,.65,9),s("orange",d+6,9.5,u+4.1,.68,.7),o.push({x:d,z:u,w:16,d:12,h:10.1})}t("metal",4,6,-16,84,.8,3.5),t("black",4,6.45,-16,82,.1,2.5);for(const d of[-34,-6,22,44])t("metal",d,0,-16,.7,12,2.5),t("orange",d,6.7,-16,1,.5,3.8);for(let d=-34;d<45;d+=5)t("yellow",d,6.53,-16,.15,.03,2.5);o.push({x:4,z:-16,w:84,d:3.5,h:7});for(let d=0;d<38;d++){const u=-96+h()*191,p=-79+h()*151;if(c(u,p,3,3,0)){s("tree",u,2.5,p,.24,2.9);for(const x of[-1,1])r([u,2.7,p],[u+x*.65,2.7,p],.15,"tree"),s("tree",u+x*.65,3.1,p,.15,.9)}}}else if(i==="snow"){const d=a.rail;t("navy",d.x,d.y-.3,d.z,d.width,.6,d.length);for(const u of[-1,1])t("metal",d.x+u*1.08,d.y+.12,d.z,.13,.13,d.length);for(let u=d.z-d.length/2+2;u<d.z+d.length/2;u+=4)t("white",d.x,d.y+.03,u,3.5,.1,.16);for(let u=-75;u<=69;u+=18)t("metal",d.x,4,u,1.4,10,1.4),t("teal",d.x,8.35,u,6.8,.6,1.6);for(const u of d.stations){t("navy",d.x,8.5,u,11.8,.6,14);for(const p of[-1,1]){t("sidewalk",d.x+p*3.9,9.15,u,2.2,.3,14),t("teal",d.x+p*4.2,12.05,u,3.3,.3,13),t("neon",d.x+p*5.9,12.04,u,.08,.15,12);for(const x of[-4,4])t("metal",d.x+p*5.5,10.5,u+x,.2,2.8,.2)}}o.push({x:d.x,z:d.z,w:d.width,d:d.length,h:12.25});for(const[u,p]of[[-91,-34],[28,-51],[83,-47],[-94,25]])c(u,p,12,12,1)&&(t("sidewalk",u,1.2,p,12,.3,12),s("navy",u,2.35,p,4.6,2.6),s("glass",u,3.35,p,4.65,.8),n("sphere","white",u,4,p,4.4,3.3,4.4),t("orange",u+4,2.1,p+3,3,2.1,2),s("metal",u-3.5,5,p+3.5,.1,7.8),t("neon",u-3.5,8.9,p+3.5,.25,.2,.25),o.push({x:u,z:p,w:12,d:12,h:9.1}));for(let u=0;u<62;u++){const p=-96+h()*191,x=-79+h()*151;c(p,x,3,3,0)&&(s("trunk",p,2.1,x,.22,2.1),n("cone","tree",p,4.1,x,1.7,4.6,1.7),n("cone","white",p,5.2,x,1.05,2.7,1.05))}for(let u=0;u<24;u++){const p=-103+h()*206,x=-85+h()*166;a.land.some(g=>Math.abs(p-g.x)<g.w/2+7&&Math.abs(x-g.z)<g.d/2+5)||Math.abs(p-d.x)<7||(n("cylinder","ice",p,-.53,x,3+h()*4,.28,2+h()*3,h()*Math.PI),n("cylinder","white",p,-.37,x,2+h()*3,.08,1.5+h()*2))}for(let u=0;u<12;u++){const p=-235+u*43,x=-145-h()*25,g=29+h()*25,m=16+h()*12;n("cone","navy",p,g/2-3,x,m,g,m,.2),n("cone","white",p,g*.74-3,x,m*.52,g*.52,m*.52,.2)}for(const[u,p]of a.buoys)s("orange",u,.05,p,.6,1.5),s("metal",u,1.25,p,.1,1.3),t("neon",u,1.95,p,.2,.2,.2)}else if(i==="citadel"){for(const u of a.paths){const p=u.x2-u.x1,x=u.z2-u.z1,g=Math.hypot(p,x),m=Math.atan2(p,x),M=(u.x1+u.x2)/2,v=(u.z1+u.z2)/2;t("sidewalk",M,1.08,v,u.width+1.2,.12,g,m),t("road",M,u.y,v,u.width,.045,g,m);for(let _=4;_<g-2;_+=7)t("paint",u.x1+p*_/g,u.y+.045,u.z1+x*_/g,.15,.025,2.5,m)}t("stone",0,1.6,-29,36,1.1,27),t("sidewalk",0,2.5,-29,32,.8,23),t("building",0,6.6,-29,26,7.4,17,0,"#c6baa0"),t("roof",0,10.7,-29,28,.8,19),t("stone",0,11.35,-29,22,.6,15),t("teal",0,11.85,-29,18,.4,12);for(const u of[-10,-5,5,10])t("glass",u,6.2,-20.42,1.3,4.8,.12),t("white",u,5.4,-19.8,.45,6.6,.45),t("warm",u,9.3,-20.2,1.1,.3,.15);for(const u of[-1,1])t("orange",u*12.1,7.6,-20.2,1.8,3.2,.14),t("yellow",u*12.1,8.8,-20.1,.3,.6,.1);o.push({x:0,z:-29,w:36,d:27,h:12.1});const d=(u,p)=>Math.abs(u-e.base.x)<19&&Math.abs(p-e.base.z)<17||e.sites.some(x=>Math.abs(u-x.x)<9&&Math.abs(p-x.z)<9);for(const u of[-63,55])for(let p=-55;p<=55;p+=5)if(!(Math.abs(p)<8||d(p,u))){t("stone",p,4.1,u,5,6.1,2.5),t("roof",p,7.25,u,5.2,.3,2.7);for(const x of[-1.5,1.5])t("stone",p+x,7.95,u,1.25,1.15,2.7);o.push({x:p,z:u,w:5.2,d:2.7,h:8.55})}for(const u of[-58,58])for(let p=-56;p<=49;p+=5)if(!(Math.abs(p)<9||d(u,p))){t("stone",u,4.1,p,2.5,6.1,5),t("roof",u,7.25,p,2.7,.3,5.2);for(const x of[-1.5,1.5])t("stone",u,7.95,p+x,2.7,1.15,1.25);o.push({x:u,z:p,w:2.7,d:5.2,h:8.55})}for(const[u,p]of[[-69,-54],[69,-54],[69,47],[-62,39]]){s("stone",u,5.7,p,4.6,9.3),s("roof",u,10.5,p,5,.4),s("stone",u,11.2,p,4.1,1);for(let x=0;x<8;x++){const g=x*Math.PI/4;t("stone",u+Math.sin(g)*3.9,12.05,p+Math.cos(g)*3.9,1.3,1,1.3,g)}t("orange",u,8.1,p+4.65,1.6,3.6,.15),o.push({x:u,z:p,w:10,d:10,h:12.6})}for(let u=0;u<52;u++){const p=-85+h()*170,x=-72+h()*141;c(p,x,4,4,0)&&(s("trunk",p,2.4,x,.24,2.6),n("sphere","tree",p,4.4,x,1.6,2.5,1.6),t("sidewalk",p,1.18,x,3.6,.25,3.6))}for(let u=0;u<16;u++){const p=-205+u*27,x=-145-h()*25,g=10+h()*20;t("navy",p,g/2-1,x,8+h()*7,g,8+h()*8),t("roof",p,g-.4,x,7,.9,7),u%3===0&&n("cone","teal",p,g+3,x,3,6,3)}for(const[u,p]of a.buoys)s("stone",u,.15,p,.65,1.7),t("warm",u,1.1,p,.2,.2,.2)}}function Tg(i){const{box:e,part:t,cylinder:n,line:s,layout:r,obstacles:a,available:o,rand:c}=i;e("flood",0,-.82,-5,800,.08,800);for(const l of r.land)for(const h of[-1,1]){for(let f=l.x-l.w/2+3;f<l.x+l.w/2;f+=13)e("metal",f,.35,l.z+h*l.d/2,.65,1.6,.7);for(let f=l.z-l.d/2+4;f<l.z+l.d/2;f+=13)e("metal",l.x+h*l.w/2,.35,f,.7,1.6,.65)}for(const[l,h,f,d]of[[-54,-53,14,14],[54,-66,12,14],[-13,46,12,12],[56,45,10,10]])if(o(l,h,f,d,1)){e("sidewalk",l,1.2,h,f,.3,d),e("building",l,4.05,h,f*.8,5.6,d*.57,0,"#91a49a"),e("roof",l,7.02,h,f*.85,.45,d*.62);for(const u of[-f*.23,f*.23])n("metal",l+u,8.2,h-1,.52,2.2),n("black",l+u,9.34,h-1,.55,.16),e("window",l+u,4.7,h-d*.29-.05,1.8,1.2,.1);n("teal",l+f*.34,3.2,h+d*.31,1.35,4.2),n("white",l+f*.34,5.32,h+d*.31,1.4,.17),s([l-f*.4,2.3,h+d*.34],[l+f*.35,2.3,h+d*.34],.2,"orange"),a.push({x:l,z:h,w:f,d,h:9.45})}for(const l of r.roads.filter(h=>!h.bridge))for(let h=-l.length/2+8;h<l.length/2-3;h+=21){const f=l.x+(l.axis==="x"?h:.8),d=l.z+(l.axis==="z"?h:.8);t("cylinder","puddle",f,l.y+.032,d,1.5,.009,.62,c()*Math.PI)}e("metal",-10,1.9,5,7,1.1,.6),e("metal",19,1.85,8,5,1,.6);for(let l=0;l<32;l++){const h=-96+c()*191,f=-79+c()*151;o(h,f,3,3,0)&&(n("trunk",h,2.4,f,.2,2.7),t("sphere","tree",h,4.1,f,1.5,1.7,1.5))}for(let l=0;l<13;l++){const h=-200+l*34,f=-143-c()*20,d=10+c()*19;e("navy",h,d/2-1,f,13,d,11),l%2===0&&(n("metal",h+4,d+4,f,1,10),e("warm",h+4,d+9,f,.3,.3,.3))}for(const[l,h]of r.buoys)n("orange",l,.12,h,.55,1.7),n("metal",l,1.4,h,.09,1.2),e("neon",l,2.05,h,.18,.17,.18)}function Ag(i){const{box:e,part:t,cylinder:n,line:s,obstacles:r,available:a,rand:o}=i;e("valley",0,-4.15,-5,800,.12,800);for(let c=0;c<112;c++){const l=-96+o()*191,h=-79+o()*151;if(!a(l,h,4,4,0))continue;const f=4+o()*3.5,d=(o()-.5)*.7;s([l,1.05,h],[l+d,1.05+f,h],.23,"trunk");for(const u of[-1,1])s([l+d*.6,1.05+f*.6,h],[l+u*1.1,1.05+f*.83,h+u*.6],.12,"trunk");c%4===0?t("cone","tree",l+d,2+f*.65,h,1.9,f*.7,1.9):c%5===0?(s([l-1.8,1.37,h+1.2],[l+1.8,1.37,h+2.1],.32,"black"),t("cone","ember",l+.6,1.75,h+1.9,.4,1.2,.35),t("cone","emberCore",l+.6,1.56,h+1.9,.18,.7,.18)):t("sphere","edge",l,1.25,h,1.15,.2,1.15)}for(const[c,l]of[[-52,-11],[89,25],[14,-74]])if(a(c,l,8,8,1)){for(const h of[-1,1])for(const f of[-1,1])e("trunk",c+h*2.6,5.7,l+f*2.6,.45,9.2,.45);e("metal",c,10.4,l,6.4,.55,6.4),e("teal",c,11.4,l,5.5,1.5,5.5),e("glass",c,11.6,l,5.6,.7,5.6),e("roof",c,12.25,l,6.3,.25,6.3);for(const h of[-1,1])s([c+h*2.6,1.1,l-2.6],[c-h*2.6,10,l-2.6],.13,"metal");r.push({x:c,z:l,w:8,d:8,h:12.4})}for(let c=0;c<11;c++){const l=-218+c*43,h=-144-o()*25,f=18+o()*18;t("cone","navy",l,f/2-4,h,24+o()*10,f,22+o()*9,.2);for(let d=0;d<3;d++){const u=l+(d-1)*6;n("trunk",u,f*.35,h-2,.5,7+o()*3)}}}function Rg(i){const{box:e,part:t,cylinder:n,line:s,layout:r,obstacles:a,available:o,rand:c}=i;e("deepIce",0,-4.49,-5,800,.08,800);const l=r.frozenLagoon;e("frozen",l.x,l.y,l.z,l.w,.15,l.d);for(let f=0;f<16;f++){const d=-36+c()*70,u=-35+c()*78,p=5+c()*9,x=c()*Math.PI;e("deepIce",d,l.y+.083,u,.14,.015,p,x)}const h=r.rail;e("navy",h.x,h.y-.3,h.z,h.length,.6,h.width);for(const f of[-1,1])e("metal",h.x,h.y+.12,h.z+f*1.08,h.length,.13,.13);for(let f=-90;f<92;f+=4)e("white",f,h.y+.03,h.z,.16,.1,3.5);for(let f=-88;f<=88;f+=16)e("metal",f,2.1,h.z,1.5,13.2,1.5),e("teal",f,8.35,h.z,1.6,.6,6.8);for(const f of h.stations){e("navy",f,8.5,h.z,14,.6,11.8);for(const d of[-1,1]){e("sidewalk",f,9.15,h.z+d*3.9,14,.3,2.2),e("white",f,12.05,h.z+d*4.2,13,.3,3.3),e("neon",f,12.04,h.z+d*5.9,12,.15,.08);for(const u of[-4,4])e("metal",f+u,10.5,h.z+d*5.5,.2,2.8,.2)}}a.push({x:h.x,z:h.z,w:h.length,d:h.width,h:12.25});for(let f=0;f<55;f++){const d=-96+c()*191,u=-79+c()*151;if(!o(d,u,5,5,0))continue;const p=4+c()*5;t("cone","ice",d,1.05+p/2,u,2.6,p,1.6,c()*Math.PI),t("cone","white",d,1.05+p*.8,u,1.05,p*.4,.68)}for(const[f,d]of[[-52,24],[51,23],[-91,-14]])o(f,d,10,10,1)&&(e("navy",f,2.3,d,10,2.5,9),t("sphere","white",f,4.8,d,4.4,3.2,4.4),e("glass",f,3.6,d-4.55,7.5,.85,.15),e("orange",f+4.4,2.5,d+2.2,1.2,2.3,3),n("metal",f-4,5.8,d+3,.12,9.4),e("neon",f-4,10.6,d+3,1.7,.18,.18),a.push({x:f,z:d,w:10,d:10,h:10.8}));for(let f=0;f<13;f++){const d=-225+f*39,u=-145-c()*25,p=34+c()*24,x=18+c()*12;t("cone","navy",d,p/2-5,u,x,p,x,.2),t("cone","ice",d,p*.72-5,u,x*.56,p*.56,x*.56,.2),t("cone","white",d,p*.88-5,u,x*.25,p*.25,x*.25,.2)}for(const[f,d]of[[-116,-35],[115,-7],[6,90]])t("cone","ice",f,.8,d,7,10,6,.4),t("cone","white",f,3.4,d,3.7,4.8,3.2,.4)}function Cg(i){const{box:e,part:t,cylinder:n,line:s,obstacles:r,available:a,rand:o}=i;e("lava",0,-3.3,-5,800,.15,800);for(let c=0;c<26;c++){const l=-110+o()*220,h=-93+o()*184,f=7+o()*14;e("lavaCore",l,-3.21,h,.25+o()*.55,.025,f,o()*Math.PI)}t("crater","basalt",0,5.2,-8,30,8.3,30),n("lava",0,1.18,-8,21.3,.14),n("lavaCore",0,1.265,-8,14,.025);for(let c=0;c<18;c++){const l=c*Math.PI*2/18,h=Math.sin(l)*22,f=-8+Math.cos(l)*22;e("edge",h,9.4,f,6.5,1.1,2.5,l),e("strata",h,9.97,f,4.1,.14,1.9,l),c%3===0&&s([Math.sin(l)*17,1.31,-8+Math.cos(l)*17],[Math.sin(l)*19,1.31,-8+Math.cos(l)*19],.22,"lavaCrust")}r.push({x:0,z:-8,w:61,d:61,h:10.1});for(const[c,l]of[[-52,-31],[55,-13],[50,58]])if(a(c,l,11,10,1)){e("sidewalk",c,1.2,l,11,.3,10);for(const h of[-3.2,0,3.2])n("metal",c+h,4,l,1.25,5.9),n("orange",c+h,6.98,l,1.3,.17),e("glass",c+h,3.9,l-1.28,.8,2.4,.08);s([c-4.5,2,l+3],[c+4.5,2,l+3],.3,"teal"),r.push({x:c,z:l,w:11,d:10,h:7.2})}for(let c=0;c<48;c++){const l=-96+o()*191,h=-79+o()*151;if(!a(l,h,4,4,0))continue;const f=2.1+o()*3.4;t("cylinder","edge",l,1.05+f/2,h,1.6,f,1.7,o()*Math.PI),t("cylinder","strata",l,1.05+f,h,1.55,.16,1.65)}for(let c=0;c<10;c++){const l=-220+c*49,h=-150-o()*24,f=24+o()*24,d=21+o()*11;t("crater","navy",l,f/2-4,h,d,f,d),n("lava",l,f-4,h,d*.68,.18),n("lavaCore",l,f-3.9,h,d*.44,.06)}}const Xs=Math.PI*2,Ph=new N(0,1,0),dt=(i,e=.7,t=.12)=>new bn({color:i,roughness:e,metalness:t}),$n=(i,e=1.6)=>new bn({color:i,emissive:i,emissiveIntensity:e,roughness:.45});function Pg(i=47){return()=>{i|=0,i=i+1831565813|0;let e=Math.imul(i^i>>>15,1|i);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}function He(i,e,t,n=[0,0,0],s=[1,1,1],r=[0,0,0]){const a=new at(e,t);return a.position.set(...n),a.scale.set(...s),a.rotation.set(...r),a.castShadow=!0,a.receiveShadow=!0,i.add(a),a}function qn(i,e,t,n,s,r=8){const a=new N(...e),o=new N(...t),c=o.clone().sub(a),l=new at(new xt(n,n,c.length(),r),s);return l.position.copy(a.add(o).multiplyScalar(.5)),l.quaternion.setFromUnitVectors(Ph,c.normalize()),l.castShadow=!0,i.add(l),l}function ss(i,e,t){const n=new Lt,s=[];for(let a=1;a<e.length-1;a++)s.push(...e[0],...e[a],...e[a+1]);n.setAttribute("position",new ot(s,3)),n.computeVertexNormals();const r=new at(n,t);return i.add(r),r}function sr(i,e=[]){const t=new Set(e.filter(r=>r.isBufferGeometry)),n=new Set(e.filter(r=>r.isMaterial)),s=new Set;i.traverse(r=>{r.isInstancedMesh&&r.dispose(),r.geometry&&t.add(r.geometry);const a=Array.isArray(r.material)?r.material:r.material?[r.material]:[];for(const o of a){n.add(o);for(const c of Object.values(o))c?.isTexture&&s.add(c)}}),t.forEach(r=>r.dispose()),s.forEach(r=>r.dispose()),n.forEach(r=>r.dispose()),i.removeFromParent()}function Pc(i="#ff8754"){const e=new Je;e.name="Afterlight rescue helicopter";const t=dt(i,.38,.3),n=dt("#f2e9d2",.43,.2),s=dt("#114c57",.4,.35);t.side=Nt;const r=dt("#172331",.52,.48),a=dt("#899fa4",.35,.7),o=new bn({color:"#80d8e9",emissive:"#143846",emissiveIntensity:.5,metalness:.78,roughness:.16,side:Nt}),c=new Gt(1,1,1),l=new an(1,12,8),h=[[-2.6,.22,.34,-.2],[-2.1,.78,.7,-.06],[-1.15,1.02,.98,.02],[.6,.99,.95,.02],[1.6,.64,.65,.12],[2,.28,.32,.2]],f=[],d=[],u=10;for(const[_,R,T,C]of h)for(let L=0;L<u;L++){const S=Xs*L/u;f.push(Math.sin(S)*R,Math.cos(S)*T+C,_)}for(let _=0;_<h.length-1;_++)for(let R=0;R<u;R++){const T=(R+1)%u,C=_*u+R,L=_*u+T,S=(_+1)*u+R,w=(_+1)*u+T;d.push(C,S,L,L,S,w)}for(let _=1;_<u-1;_++)d.push(0,_,_+1,(h.length-1)*u,(h.length-1)*u+_+1,(h.length-1)*u+_);const p=new Lt;p.setAttribute("position",new ot(f,3)),p.setIndex(d),p.computeVertexNormals(),He(e,p,t),He(e,l,n,[0,-.47,-.2],[.91,.46,1.9]),ss(e,[[-.08,.32,-2.49],[-.68,.32,-2.13],[-.7,.77,-1.35],[-.08,.91,-1.18]],o),ss(e,[[.08,.32,-2.49],[.08,.91,-1.18],[.7,.77,-1.35],[.68,.32,-2.13]],o);for(const _ of[-1,1])ss(e,[[_*.77,.25,-2.08],[_*.99,.21,-.57],[_*.94,.81,-.57],[_*.73,.79,-1.32]],o),ss(e,[[_*1.006,.19,-.34],[_*1.008,.2,.58],[_*.945,.74,.58],[_*.986,.78,-.34]],o),He(e,c,s,[_*1.005,-.08,.05],[.045,.14,2.5]),He(e,c,n,[_*1.015,-.13,1],[.055,.15,.62]),He(e,c,n,[_*1.02,-.12,1],[.055,.58,.15]),He(e,c,r,[_*1.018,.09,.69],[.045,.08,.24]),qn(e,[_*1.018,-.45,-.42],[_*1.018,.79,-.42],.025,s,6),qn(e,[_*.68,-.64,-1.15],[_*1.21,-1.39,-1.15],.075,a),qn(e,[_*.66,-.55,1.02],[_*1.21,-1.39,1.02],.075,a),qn(e,[_*1.21,-1.41,-1.85],[_*1.21,-1.41,1.78],.095,r),qn(e,[_*1.21,-1.41,-1.85],[_*1.21,-1.18,-2.17],.095,r),He(e,c,s,[_*1.06,-.73,.05],[.38,.085,1.34]),He(e,new xt(.28,.28,1.35,10),t,[_*.48,1.02,.32],[1,1,1],[Math.PI/2,0,0]),He(e,new xt(.19,.22,.38,10),r,[_*.48,1.02,1.1],[1,1,1],[Math.PI/2,0,0]),He(e,l,$n(_<0?"#ff5d62":"#69f7c7",3),[_*1.05,.18,.92],[.105,.09,.1]);const x=new at(new xt(.16,.38,4.2,8),t);x.rotation.x=Math.PI/2,x.position.set(0,.45,3.7),x.castShadow=!0,e.add(x),He(e,c,s,[0,.63,4.53],[2.25,.1,.46]),ss(e,[[0,.55,4.5],[0,2.15,5.59],[0,2.12,6.02],[0,.52,5.83]],t),ss(e,[[.02,1.48,5.38],[.02,1.8,5.6],[.02,1.78,5.97],[.02,1.44,5.9]],n),qn(e,[0,1.02,.05],[0,1.77,.05],.11,a);const g=new Je;g.position.set(0,1.79,.05),e.add(g),He(g,new xt(.24,.24,.13,10),r);for(let _=0;_<4;_++){const R=new Je;R.rotation.y=_*Math.PI/2,g.add(R),He(R,c,r,[2.3,.015,.08],[4.15,.045,.23],[0,-.025,0]),He(R,c,n,[4.2,.017,.08],[.35,.047,.23])}const m=He(e,new Ts(4.38,48),new yt({color:"#e1eef1",transparent:!0,opacity:.035,side:Nt,depthWrite:!1}),[0,1.79,.05],[1,1,1],[-Math.PI/2,0,0]);m.castShadow=!1;const M=new Je;M.position.set(.23,1.18,5.6),e.add(M),He(M,new xt(.1,.1,.27,8),a,[0,0,0],[1,1,1],[0,0,Math.PI/2]);for(let _=0;_<3;_++){const R=He(M,c,r,[0,0,0],[.055,1.65,.13]);R.rotation.x=_*Math.PI/3}He(e,l,r,[0,-.68,-1.74],[.28,.21,.3]),He(e,l,$n("#eafaff",3),[0,-.77,-1.8],[.15,.08,.15]);const v=new Pu("#c6f3ff",30,38,.53,.7,1.3);return v.position.set(0,-.7,-1.4),v.target.position.set(0,-20,-4),e.add(v,v.target),v.castShadow=!1,He(e,c,s,[0,.98,-.83],[.08,.25,.36]),e.userData={rotor:g,tailRotor:M,light:v,rotorDisc:m,forward:"-Z",dispose:()=>sr(e)},e}function Lg(i="drone"){const e=new Je;e.name=i==="boss"?"Heavy patrol gunship":"Patrol drone";const t=dt("#34405c",.42,.45),n=dt("#101d30",.5,.5),s=$n("#ff526c",2.1),r=dt("#7c8a9f",.45,.5),a=new Gt(1,1,1);He(e,new As(1,0),t,[0,0,0],[1.2,.58,1.55]),He(e,a,s,[0,.04,-1.22],[.7,.15,.12]);const o=[];for(const c of[-1,1])for(const l of[-1,1]){qn(e,[c*.42,0,l*.6],[c*1.65,.17,l*1.45],.1,r);const h=new Je;h.position.set(c*1.65,.22,l*1.45),e.add(h),o.push(h),He(h,new Fn(.65,.065,5,16),n,[0,0,0],[1,1,1],[Math.PI/2,0,0]),He(h,a,n,[0,.03,0],[1.19,.04,.13]),He(h,a,n,[0,.03,0],[.13,.04,1.19]),He(h,new xt(.12,.12,.2,8),s,[0,-.08,0])}if(He(e,new an(.28,8,6),n,[0,-.49,-.7]),i==="boss"||i==="gunship"){e.scale.setScalar(1.9),He(e,a,r,[0,.55,.12],[.7,.2,1.5]);const c=new yt({color:"#ff674b"});for(const l of[-1,1]){const h=He(e,a,c,[l*.58,.59,-.65],[.25,.12,.65]);h.userData.warningLight=!0}for(const l of[-1,1]){He(e,a,t,[l*1.05,-.33,.1],[.48,.4,1.9]);for(const h of[-.12,.12])He(e,new xt(.1,.1,.6,6),s,[l*1.05+h,-.34,-1.05],[1,1,1],[Math.PI/2,0,0])}}return e.userData={rotors:o,rotor:o[0],forward:"-Z",dispose:()=>sr(e)},e}function Ig(){const i=new Je;i.name="Rooftop survivor";const e=new Gt(1,1,1),t=dt("#233c60"),n=dt("#ffd76e"),s=dt("#dca57f"),r=dt("#0e2036");for(const o of[-1,1])He(i,e,t,[o*.16,.34,0],[.23,.6,.25]),He(i,e,r,[o*.16,.08,-.06],[.27,.14,.4]);He(i,e,n,[0,.94,0],[.7,.7,.36]),He(i,e,$n("#fff0b6",.4),[0,.93,-.188],[.63,.11,.025]),He(i,new an(.25,8,6),s,[0,1.57,0]),He(i,new an(.26,8,6,0,Xs,0,Math.PI/2),dt("#263c4e"),[0,1.65,.015]),qn(i,[-.34,1.1,0],[-.55,.66,0],.13,s);const a=new Je;return a.position.set(.32,1.18,0),i.add(a),qn(a,[0,0,0],[.2,.55,0],.12,s),He(a,new an(.13,6,4),s,[.2,.61,0]),i.userData={arm:a,dispose:()=>sr(i)},i}function Lc(i="#7de9e9",e=4){const t=new Je;t.name="Rescue locator";const n=He(t,new ir(e*.88,e,48),new yt({color:i,transparent:!0,opacity:.8,side:Nt,depthWrite:!1}),[0,.09,0],[1,1,1],[-Math.PI/2,0,0]),s=He(t,new xt(e*.42,e*.75,5.5,24,1,!0),new yt({color:i,transparent:!0,opacity:.045,side:Nt,depthWrite:!1}),[0,2.8,0]),r=He(t,new bs(.5),new yt({color:i}),[0,6.3,0]);return t.traverse(a=>{a.castShadow=!1,a.receiveShadow=!1}),t.userData={ring:n,column:s,diamond:r,dispose:()=>sr(t)},t}function Dg(i,e){const t=new Je;t.name=`Afterlight city ${e.index??0}`,i.add(t);const n=Pg(e.seed??47),s=[],r=[],a={...e.base??{x:-68,z:52,y:1.5}},o=e.sites??[],c=e.index??0,l=Ch(e.mapKind??["harbor","canal","islands","canyon","snow","citadel","rain","wildfire","glacier","volcano"][c],a),h=l.kind,f=l.land.map(({x:b,z:y,w:I,d:U})=>({x:b,z:y,w:I,d:U})),d=b=>({x:b.x,z:b.z,w:b.axis==="x"?b.length:b.width,d:b.axis==="z"?b.length:b.width}),u=(b,y,I=0,U=0,$=!1)=>l.land.some(Z=>(!$||!["carrier","platform"].includes(Z.style))&&Math.abs(b-Z.x)+I/2<=Z.w/2&&Math.abs(y-Z.z)+U/2<=Z.d/2);t.name=`${e.name??"Afterlight"} / ${h}`;const p={box:new Gt(1,1,1),cylinder:new xt(1,1,1,8),cone:new nr(1,1,7),sphere:new an(1,7,5)};h==="volcano"&&(p.crater=new xt(.72,1,1,18,1,!0));const x={ground:dt("#243f4e"),edge:dt("#193344"),road:dt("#142937"),sidewalk:dt("#3a535c"),paint:dt("#84908c"),building:dt("#496375"),roof:dt("#334c5d"),utility:dt("#263f52"),glass:dt("#193f53",.27,.48),window:$n("#a5e7ed",.9),warm:$n("#ffcf8d",1.2),orange:dt("#dc8052"),teal:dt("#386c75"),navy:dt("#253c5a"),white:dt("#d8e5dd"),metal:dt("#5d7480",.5,.5),black:dt("#112b3c"),tree:dt("#2e6868"),trunk:dt("#345258"),neon:$n("#61ded8",2),red:$n("#ff5972",2),yellow:$n("#ffc881",1.7)};Sg(h,x);const g=new Map,m=new Et;function M(b,y,I,U,$,Z=1,we=1,ce=1,be=0,_t=null){const ft=b+":"+y;let P=g.get(ft);return P||(P={geometry:p[b],material:x[y],items:[]},g.set(ft,P)),P.items.push({x:I,y:U,z:$,w:Z,h:we,d:ce,ry:be,color:_t}),P.items.length-1}function v(b,y,I,U,$,Z,we,ce=0,be=null){return M("box",b,y,I,U,$,Z,we,ce,be)}function _(b,y,I,U,$,Z){return M("cylinder",b,y,I,U,$,Z,$)}function R(b,y,I,U){const $=new N(...b),Z=new N(...y),we=Z.clone().sub($),ce=$.add(Z).multiplyScalar(.5),be=_(U,ce.x,ce.y,ce.z,I,we.length());g.get("cylinder:"+U).items[be].q=new Es().setFromUnitVectors(Ph,we.normalize())}function T(b,y,I,U,$,Z=2){return Math.abs(b-$.x)<I/2+$.w/2+Z&&Math.abs(y-$.z)<U/2+$.d/2+Z}const C=[{x:a.x,z:a.z,w:32,d:28},{...d(l.runway),w:d(l.runway).w+5,d:d(l.runway).d+5},...o.map(b=>({...b,w:20,d:20}))];for(const b of o){const y=b.platform?.path;if(!y?.length)continue;const I=b.platform.loop?y.length:y.length-1;for(let U=0;U<I;U++){const $=y[U],Z=y[(U+1)%y.length];C.push({x:($.x+Z.x)/2,z:($.z+Z.z)/2,w:Math.abs($.x-Z.x)+25,d:Math.abs($.z-Z.z)+25})}}for(const b of e.mapHazards??[])b.kind==="cargo"&&(C.push({x:b.anchor.x,z:b.anchor.z,w:10,d:10}),s.push({x:b.anchor.x,z:b.anchor.z,w:3,d:3,h:28}));l.rail&&C.push({x:l.rail.x,z:l.rail.z,w:l.rail.axis==="z"?10:l.rail.length,d:l.rail.axis==="z"?l.rail.length:10});for(const b of l.land)if(!(b.style==="carrier"||Eg(b,{box:v}))){if(v("edge",b.x,-1.25,b.z,b.w,3.5,b.d),v("ground",b.x,.35,b.z,b.w,1.4,b.d),b.style==="city")for(const y of[-1,1])v("metal",b.x,1.08,b.z+y*b.d/2,b.w,.18,.6),v("metal",b.x+y*b.w/2,1.08,b.z,.6,.18,b.d);if(b.style==="island")for(let y=0;y<8;y++){const I=y*Xs/8;M("sphere","edge",b.x+Math.cos(I)*b.w*.48,-.15,b.z+Math.sin(I)*b.d*.48,2.1+n()*1.5,1.1+n(),2.3+n(),I)}}const L=new zn({uniforms:{uTime:{value:0},uDeep:{value:new Fe("#071c36")},uLight:{value:new Fe("#124d65")}},vertexShader:"varying vec3 vPos; void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",fragmentShader:"uniform float uTime;uniform vec3 uDeep;uniform vec3 uLight;varying vec3 vPos;void main(){float a=sin(vPos.x*.13+uTime*.42+sin(vPos.y*.11+uTime*.21)*1.7);float b=sin(vPos.y*.19-uTime*.36+vPos.x*.035);float wave=.5+.5*a*b;float crest=smoothstep(.86,1.,wave);float lane=sin(vPos.x*.028+vPos.y*.014)*.5+.5;vec3 col=mix(uDeep,uLight,.18+wave*.22+lane*.12);col+=vec3(.16,.35,.42)*crest*.3;gl_FragColor=vec4(col,1.);}",side:Nt}),S=new at(new Hi(1e3,1e3),L);S.rotation.x=-Math.PI/2,S.position.y=l.waterY??-.75,S.name=["dry","lava"].includes(l.terrain)?"Hidden water beneath terrain":"Animated open water",S.visible=!["dry","lava"].includes(l.terrain),t.add(S),h==="snow"?(L.uniforms.uDeep.value.set("#244859"),L.uniforms.uLight.value.set("#709caa")):h==="citadel"&&(L.uniforms.uDeep.value.set("#253f4b"),L.uniforms.uLight.value.set("#61938c")),h==="rain"?(L.uniforms.uDeep.value.set("#243e4c"),L.uniforms.uLight.value.set("#527d80")):h==="glacier"&&(L.uniforms.uDeep.value.set("#23465e"),L.uniforms.uLight.value.set("#76becf"));const w=[...new Set(l.roads.filter(b=>b.axis==="z").map(b=>b.x))],D=[...new Set(l.roads.filter(b=>b.axis==="x").map(b=>b.z))];function B(b,y,I=0){_("metal",b,3.55,y,.09,5),v("metal",b+Math.cos(I)*.5,6.02,y+Math.sin(I)*.5,1.1,.1,.13,I),v(h==="canal"?"neon":"warm",b+Math.cos(I)*.96,5.99,y+Math.sin(I)*.96,.42,.12,.31)}for(const b of l.roads){const y=d(b),I=b.y??1.2;v(b.bridge?"metal":"sidewalk",b.x,I-(b.bridge?.32:.12),b.z,y.w+(b.axis==="z"?1.4:0),b.bridge?.6:.12,y.d+(b.axis==="x"?1.4:0)),v("road",b.x,I,b.z,y.w,.045,y.d);for(let U=-b.length/2+3;U<b.length/2-1;U+=7)v("paint",b.x+(b.axis==="x"?U:0),I+.04,b.z+(b.axis==="z"?U:0),b.axis==="x"?2.5:.13,.025,b.axis==="x"?.13:2.5);if(b.bridge){f.push(y);const U=($,Z,we)=>[b.x+(b.axis==="x"?$:Z),we,b.z+(b.axis==="z"?$:Z)];for(const $ of[-1,1]){const Z=$*(b.width/2+.35);R(U(-b.length/2,Z,I+.8),U(b.length/2,Z,I+.8),.1,"neon"),R(U(-b.length/2+1,Z,I),U(0,Z,I+4.5),.17,"teal"),R(U(0,Z,I+4.5),U(b.length/2-1,Z,I),.17,"teal");for(let we=-b.length/2+2;we<b.length/2;we+=6)R(U(we,Z,I),U(we,Z,I+.9),.06,"metal")}for(const $ of[-b.length*.3,b.length*.3]){const Z=U($,0,.5);v("edge",Z[0],Z[1],Z[2],1.4,4.6,1.4)}s.push({...y,h:I+4.7})}else if(b.axis==="z")for(let U=-b.length/2+10;U<b.length/2;U+=29){const $=b.x+b.width/2+1.1,Z=b.z+U;u($,Z)&&!C.some(we=>T($,Z,1,1,we,0))&&B($,Z)}}for(const b of l.roads.filter(y=>y.axis==="x"&&!y.bridge))for(const y of l.roads.filter(I=>I.axis==="z"&&!I.bridge))if(!(Math.abs(y.x-b.x)>b.length/2||Math.abs(b.z-y.z)>y.length/2))for(let I=-2;I<=2;I++)v("white",y.x+I*.7,1.25,b.z+b.width/2+1.1,.32,.025,1.5);const O=bg(h)??["#3e586b","#3c5765","#4c6475","#586e7b","#354c62","#446577"];function V(b,y,I,U,$,Z=!1){const we=Math.max(1,$-1.05);v("building",b,1.05+we/2,y,I,we,U,0,O[Math.floor(n()*O.length)]),v("roof",b,$-.08,y,I+.2,.2,U+.2),s.push({x:b,z:y,w:I+.3,d:U+.3,h:$});for(let ce=2.45;ce<$-1;ce+=2.5){for(let be=-I/2+1.25;be<I/2-.6;be+=2.05)n()>.24&&v(n()>.18?"window":"warm",b+be,ce,y-U/2-.025,.75,.8,.04),n()>.32&&v("window",b+be,ce,y+U/2+.025,.75,.8,.04);for(let be=-U/2+1.3;be<U/2-.7;be+=2.1)n()>.25&&v("warm",b-I/2-.025,ce,y+be,.04,.75,.85),n()>.29&&v("window",b+I/2+.025,ce,y+be,.04,.75,.85)}if(!Z){const ce=b+I*.19,be=y+U*.16;v("utility",ce,$+.45,be,I*.28,.9,U*.25),v("metal",ce,$+.94,be,I*.29,.08,U*.26);for(let _t=0;_t<2;_t++)_("black",ce+(_t-.5)*.9,$+1.02,be,.32,.13);n()>.58&&(_("metal",b-I*.28,$+1.3,y-U*.2,.055,2.6),v("red",b-I*.28,$+2.66,y-U*.2,.14,.13,.14))}}function X(b,y,I,U,$){const Z=$.x2-$.x1,we=$.z2-$.z1,ce=Math.max(0,Math.min(1,((b-$.x1)*Z+(y-$.z1)*we)/(Z*Z+we*we)));return Math.hypot(b-$.x1-ce*Z,y-$.z1-ce*we)<Math.hypot(I,U)/2+$.width/2+.5}function j(b,y,I,U,$=2){return u(b,y,I,U)&&!C.some(Z=>T(b,y,I,U,Z,$))&&!l.roads.some(Z=>T(b,y,I,U,d(Z),.6))&&!(l.paths??[]).some(Z=>X(b,y,I,U,Z))&&!s.some(Z=>T(b,y,I,U,Z,1))}for(const b of l.towers)j(b[0],b[1],b[2],b[3],7)&&o.every(y=>Math.hypot(Math.max(0,Math.abs(y.x-b[0])-b[2]/2),Math.max(0,Math.abs(y.z-b[1])-b[3]/2))>15)&&(V(...b),v("neon",b[0],b[4]-.45,b[1],b[2]+.2,.22,b[3]+.2),_("metal",b[0],b[4]+2,b[1],.07,4),v("red",b[0],b[4]+4,b[1],.2,.2,.2));wg(h,{box:v,part:M,cylinder:_,line:R,layout:l,base:a,sites:o,obstacles:s,available:j,inLand:u,rand:n});for(const b of l.blocks)j(b.x,b.z,b.w,b.d)&&(V(b.x,b.z,b.w,b.d,b.h),h==="canal"&&(v("neon",b.x,b.h-.55,b.z+b.d/2+.05,b.w*.9,.18,.07),v("neon",b.x+b.w/2+.04,b.h/2,b.z-b.d*.3,.07,Math.min(8,b.h-2),.15),v("roof",b.x,b.h+.18,b.z,b.w*.65,.5,b.d*.68)),h==="harbor"&&n()>.45&&j(b.x+10,b.z+8,5,6,1)&&V(b.x+10,b.z+8,5,6,3.5+n()*3.5));function K(b,y,I,U,$="neon"){_("black",b,I-.12,y,U,.25),_("roof",b,I+.015,y,U*.94,.045);const Z=new at(new ir(U*.83,U*.88,48),x[$]);Z.rotation.x=-Math.PI/2,Z.position.set(b,I+.05,y),t.add(Z),v("white",b-U*.24,I+.07,y,U*.12,.035,U*.77),v("white",b+U*.24,I+.07,y,U*.12,.035,U*.77),v("white",b,I+.07,y,U*.48,.035,U*.12);for(let we=0;we<8;we++){const ce=we*Xs/8;_($,b+Math.cos(ce)*(U+.45),I+.1,y+Math.sin(ce)*(U+.45),.14,.18)}return{x:b,z:y,y:I,radius:U}}if(o.forEach((b,y)=>{if(b.platform){r.push({...b,radius:5,number:y+1,buildingHeight:b.y});return}if(V(b.x,b.z,13,13,b.y,!0),h==="islands"){const I=y===3?19:15;v("navy",b.x,b.y-.3,b.z,I,.6,I);for(const U of[-1,1])for(const $ of[-1,1])_("metal",b.x+U*(I/2-1),b.y/2,b.z+$*(I/2-1),.55,b.y);for(const U of[-1,1])v("yellow",b.x+U*(I/2-.2),b.y+.25,b.z,.12,.15,I),v("yellow",b.x,b.y+.25,b.z+U*(I/2-.2),I,.15,.12);s.push({x:b.x,z:b.z,w:I,d:I,h:b.y})}K(b.x,b.z,b.y,5,"yellow");for(const I of[-1,1])v("metal",b.x+I*6.35,b.y+.22,b.z,.16,.38,12.5),v("metal",b.x,b.y+.22,b.z+I*6.35,12.5,.38,.16);v("utility",b.x-4.8,b.y+.7,b.z+4.8,1.5,1.4,1.5),v("red",b.x-4.8,b.y+1.44,b.z+4.8,.16,.08,.16),r.push({...b,radius:5,number:y+1,buildingHeight:b.y})}),h!=="islands"){v("sidewalk",a.x,1.2,a.z,30,.36,26),K(a.x,a.z,a.y,8,"neon"),v("building",a.x-17,4.25,a.z-(h==="canal"?10:4),10,6.5,19),v("roof",a.x-17,7.55,a.z-(h==="canal"?10:4),10.4,.25,19.4),v("black",a.x-11.95,3.5,a.z-(h==="canal"?10:4),.08,4.7,12);for(let b=0;b<6;b++)v("metal",a.x-11.89,1.3+b*.75,a.z-(h==="canal"?10:4),.1,.07,11.7);v("neon",a.x-11.85,6.8,a.z-(h==="canal"?10:4),.07,.25,13),s.push({x:a.x-17,z:a.z-(h==="canal"?10:4),w:10,d:19,h:7.8});for(let b=0;b<5;b++)v("yellow",a.x+11,1.51,a.z-9+b*4,1,.05,1.8)}else{const b=l.land.find($=>$.style==="carrier"),y=a.y-.1;v("black",b.x,-.65,b.z,b.w-5,3.2,b.d-5),v("navy",b.x,.55,b.z,b.w,1.5,b.d),v("roof",b.x,y-.08,b.z,b.w,.16,b.d);for(const $ of[-1,1]){v("white",b.x+$*(b.w/2-.7),y+.04,b.z,.14,.035,b.d-2);for(let Z=5;Z<77;Z+=7)v("warm",b.x+$*(b.w/2-.2),y+.12,Z,.2,.08,.4)}const I=b.x+11,U=27;v("navy",I,5,U,6,7.2,16),v("white",I,9.6,U-1,5.7,2,10),v("glass",I,10,U-1,5.9,.75,10.2),v("roof",I,10.8,U-1,6.3,.3,10.8),_("metal",I,12,U,.15,2.4),v("neon",I,13.2,U,2.7,.2,.2),s.push({x:I,z:U,w:6.3,d:16,h:13.4});for(const $ of[8,70])M("sphere","white",b.x+11,2.02,$,.62,.42,2.6),v("white",b.x+11,2.03,$,6.4,.12,1.2),v("teal",b.x+11,2.06,$+2,2.6,.1,.7),v("teal",b.x+11,2.5,$+2,.12,1.05,.8),v("glass",b.x+11,2.4,$-.7,.6,.25,.9);K(a.x,a.z,a.y,8,"neon")}const k=l.runway,ie=h==="islands"?a.y-.07:1.43,le=d(k),z=k.axis==="x";v("black",k.x,ie,k.z,le.w,.06,le.d);function re(b,y,I,U,$="white"){v($,k.x+(z?y:b),ie+.055,k.z+(z?b:y),z?U:I,.03,z?I:U)}for(const b of[-1,1]){re(b*(k.width/2-.35),0,.13,k.length-1);for(const y of[-2.3,-1.1,1.1,2.3])re(y,b*(k.length/2-2.4),.38,2.7);for(let y=-k.length/2;y<=k.length/2;y+=6)_("neon",k.x+(z?y:b*(k.width/2+.5)),ie+.12,k.z+(z?b*(k.width/2+.5):y),.12,.14)}for(let b=-k.length/2+8;b<k.length/2-7;b+=7)re(0,b,.2,2.6);const Ee=[];let ze=null;if(h==="harbor"){v("edge",106,.1,26,14,1.6,54),v("sidewalk",106,1,26,14,.3,54);for(let y=0;y<12;y++){const I=103+y%2*6.2,U=4+Math.floor(y/2)*8.3;v(y%3===0?"orange":y%3===1?"teal":"navy",I,2.3,U,5.3,2.4,6.7),v("metal",I,3.52,U,5.3,.06,6.7);for(let $=0;$<5;$++)v("metal",I-2.68,2.35,U-2.6+$*1.3,.035,2.1,.07)}for(const y of[-5,58]){for(const I of[99,111])v("metal",I,6.7,y,.7,11.4,.7);v("orange",105,12.6,y,13.3,1,.9),v("orange",111,12.6,y-7,.8,.85,15),R([111,12.4,y-12],[111,5.2,y-12],.045,"metal"),v("black",111,4.9,y-12,1,.6,.7),R([99,1,y],[111,11.9,y],.1,"metal"),v("yellow",111,13.23,y-13,.22,.2,.22)}v("edge",38,-.05,83,72,1.5,17),v("sidewalk",38,.78,83,72,.22,17);for(let y=6;y<73;y+=9)_("black",y,.9,90,.3,.35),v("warm",y,.97,90,.17,.05,.17);const b=new Je;b.position.set(39,-.05,100),t.add(b),He(b,new Gt(8,1.6,17),x.navy,[0,.2,0]),He(b,new Gt(6,.5,14),x.orange,[0,1.15,0]),He(b,new Gt(4,2.5,4.5),x.white,[0,2.55,1]),He(b,new Gt(3.5,.8,.08),x.glass,[0,2.9,-1.3]),He(b,new xt(.7,.7,2,8),x.black,[0,4.5,3.5]);for(const[y,I]of[[-116,-55],[-114,18],[118,-53],[127,24],[86,106],[-53,106]])_("orange",y,.05,I,.8,1.5),_("metal",y,1.25,I,.12,1.3),M("sphere","red",y,2,I,.2,.2,.2);Ee.push(b),f.push({x:106,z:26,w:14,d:54},{x:38,z:83,w:72,d:17})}else if(h==="canal"){for(const y of[-16,16])for(let I=-79;I<74;I+=10)l.roads.some(U=>U.bridge&&T(y,I,1,1,d(U),1))||(_("metal",y,1.55,I,.13,1.1),v("neon",y,2.15,I,.27,.16,.27));for(const y of[-1,1])v("teal",y*13.5,-.08,-5,2.7,.6,158),v("neon",y*14.1,.26,-5,.14,.05,157);for(const[y,I,U]of[[-4,-37,0],[5,59,Math.PI],[48,0,Math.PI/2]]){const $=new Je;$.position.set(y,-.05,I),$.rotation.y=U,t.add($),He($,p.box,x.navy,[0,.2,0],[3.7,.8,9]),He($,p.box,x.orange,[0,.75,0],[3.2,.3,7.5]),He($,p.box,x.white,[0,1.6,1],[2.2,1.5,2.8]),Ee.push($)}const b=l.rail;v("navy",b.x,b.y-.3,b.z,b.length,.6,3.3);for(const y of[-1,1])v("metal",b.x,b.y+.12,b.z+y*1.08,b.length,.13,.12);for(let y=-88;y<=88;y+=16)v("metal",y,4.5,b.z,.75,8.8,1.9),v("navy",y,b.y-.6,b.z,3.2,.5,4);for(let y=-89;y<92;y+=4)v("white",y,b.y+.03,b.z,.15,.1,2.7);for(const y of[-69,54]){v("roof",y,b.y+.15,b.z,17,.4,6.3);for(const I of[-1,1])for(const U of[-1,1])v("metal",y+I*6,10.65,b.z+U*2.4,.2,3,.2);v("teal",y,12.2,b.z,18,.3,6.8),v("neon",y,12.25,b.z+3.45,15,.16,.09)}if(s.push({x:b.x,z:b.z,w:b.length,d:3.3,h:12.4}),!o.some(y=>y.platform?.type==="train")){ze=new Je,ze.position.set(-65,b.y,b.z),t.add(ze);for(let y=0;y<3;y++)He(ze,p.box,x.white,[-y*8,1.05,0],[7.2,1.6,2.1]),He(ze,p.box,x.glass,[-y*8,1.25,0],[6.7,.65,2.15]),He(ze,p.box,x.teal,[-y*8,1.92,0],[7.1,.15,2.2])}for(const[y,I]of l.buoys)_("orange",y,.05,I,.55,1.5),v("neon",y,1,I,.18,.12,.18)}else if(h==="islands"){_("white",29,6.3,56,1.65,10.5),_("orange",29,8.8,56,1.69,1.5),_("navy",29,11.7,56,2.25,.5),_("window",29,12.45,56,1.5,1.1),_("roof",29,13.08,56,2,.2),s.push({x:29,z:56,w:4.5,d:4.5,h:13.2});for(const[b,y]of[[-80,-28],[64,-39],[-24,-65],[-7,54]])for(let I=0;I<3;I++)v("metal",b+I*2.4,1.7,y,.16,1.3,.16),v("glass",b+I*2.4,2.35,y,1.9,.12,3.3),v("neon",b+I*2.4,2.43,y,.03,.025,3.2);for(let b=0;b<16;b++)M("sphere","navy",-180+b*24,40+n()*13,-125-n()*35,15+n()*12,3.4+n()*3,10+n()*10);for(const[b,y]of l.buoys)_("orange",b,.05,y,.65,1.5),_("metal",b,1.25,y,.1,1.3),M("sphere","red",b,2,y,.17,.17,.17)}for(let b=0;b<(["dry","lava"].includes(l.terrain)?0:h==="islands"?90:65);b++){const y=-108+n()*216,I=-88+n()*171;l.land.some(U=>T(y,I,8,2,U,1))||v("teal",y,l.waterY!=null?l.waterY+.07:-.68,I,3+n()*5,.025,.09+n()*.12,-.16)}if(h==="harbor"){for(let b=19;b<70;b+=10)_("black",49.7,.95,b,.33,.5),v("warm",49.7,1.23,b,.19,.08,.19);for(let b=59;b<96;b+=12)_("black",b,.95,9.8,.33,.5),v("warm",b,1.23,9.8,.19,.08,.19)}if(["harbor","canal","islands"].includes(h))for(let b=0;b<62;b++){const y=-95+n()*188,I=-79+n()*150;!u(y,I,4,4,!0)||C.some(U=>T(y,I,3,3,U,0))||w.some(U=>Math.abs(U-y)<5)||D.some(U=>Math.abs(U-I)<5)||s.some(U=>T(y,I,3,3,U,1))||(_("trunk",y,2.3,I,.22,2.5),M("sphere","tree",y,4.3,I,1.65,2.25,1.65,n()*Xs,"#"+new Fe().setHSL(.45,.29,.19+n()*.09).getHexString()))}if(h==="harbor")for(let b=-79;b<73;b+=14)v("black",-97,1.6,b,.4,1,.4),v("neon",-97,2.16,b,.25,.14,.25);if(h==="harbor"||h==="canal")for(let b=0;b<36;b++){const y=-230+b*11+n()*4,I=-150-n()*38,U=10+n()*36;v("navy",y,U/2-1,I,6+n()*8,U,6+n()*9),b%3===0&&v("red",y,U-.9,I,.22,.18,.22)}const Oe=[],ee=l.roads.filter(b=>b.axis==="x"&&!b.bridge&&b.length>40);for(let b=0;b<(l.trafficCount??(h==="islands"?0:14));b++){const y=ee[b%ee.length],I=y.x+(n()-.5)*(y.length-5),U=y.z+(b%2?1.5:-1.5),$=b%2?1:-1,Z=v("white",I,1.8,U,2.7,.75,1.3,0,["#db926a","#78a6ac","#9ab7bb","#526e80"][b%4]),we=v("glass",I-.2*$,2.24,U,1.3,.45,1.15),ce=v("warm",I+$*1.4,1.76,U,.06,.15,1);Oe.push({x:I,z:U,direction:$,speed:3+n()*3,bodyIndex:Z,cabinIndex:we,lampIndex:ce,min:y.x-y.length/2+2,max:y.x+y.length/2-2})}const se=new Map;for(const[b,y]of g){const I=new gi(y.geometry,y.material,y.items.length);I.name=b,I.castShadow=!["warm","window","neon","red","yellow","ember","emberCore","lava","lavaCore"].includes(b.split(":")[1]),I.receiveShadow=!0,y.items.forEach((U,$)=>{m.position.set(U.x,U.y,U.z),m.scale.set(U.w,U.h,U.d),m.rotation.set(0,U.ry,0),U.q&&m.quaternion.copy(U.q),m.updateMatrix(),I.setMatrixAt($,m.matrix),I.setColorAt($,new Fe(U.color??"#ffffff"))}),I.instanceMatrix.needsUpdate=!0,I.instanceColor&&(I.instanceColor.needsUpdate=!0),I.computeBoundingSphere(),t.add(I),se.set(b,I)}const me={body:se.get("box:white"),cabin:se.get("box:glass"),lamp:se.get("box:warm")};Object.values(me).filter(Boolean).forEach(b=>{b.frustumCulled=!1,b.instanceMatrix.setUsage(Zs)});function Ue(b,y,I,U,$,Z,we,ce){m.position.set(I,U,$),m.rotation.set(0,0,0),m.scale.set(Z,we,ce),m.updateMatrix(),b.setMatrixAt(y,m.matrix)}const Se={x:w,z:D,width:5.3,segments:l.roads.map(b=>({x1:b.x-(b.axis==="x"?b.length/2:0),z1:b.z-(b.axis==="z"?b.length/2:0),x2:b.x+(b.axis==="x"?b.length/2:0),z2:b.z+(b.axis==="z"?b.length/2:0),width:b.width,bridge:!!b.bridge})).concat((l.paths??[]).map(b=>({...b,bridge:!1})))};t.userData={roads:Se,radarLand:f,mapKind:h,base:a,rescueSites:r,landBounds:{minX:-100,maxX:100,minZ:-85,maxZ:78},seed:e.seed};let $e=!1;return{group:t,obstacles:s,base:a,rescueSites:r,roads:Se,radarLand:f,mapKind:h,terrain:l.terrain??"coastal",runway:{...k},update(b,y){if(!$e){L.uniforms.uTime.value=y*(h==="islands"?1.7:1);for(const I of Ee)I.rotation.z=Math.sin(y*.6)*.014,I.position.y=-.05+Math.sin(y*.8)*.06;ze&&(ze.position.x=-68+y*5%138);for(const I of Oe)I.x+=I.direction*I.speed*b,I.x>I.max&&(I.x=I.min),I.x<I.min&&(I.x=I.max),Ue(me.body,I.bodyIndex,I.x,1.8,I.z,2.7,.75,1.3),Ue(me.cabin,I.cabinIndex,I.x-.2*I.direction,2.24,I.z,1.3,.45,1.15),Ue(me.lamp,I.lampIndex,I.x+I.direction*1.4,1.76,I.z,.06,.15,1);Oe.length&&Object.values(me).filter(Boolean).forEach(I=>I.instanceMatrix.needsUpdate=!0)}},dispose(){$e||($e=!0,sr(t,[...Object.values(p),...Object.values(x)]))}}}const Ic=Math.PI*2,Ug=new N(0,1,0);function Lh(i,e,t){const n=i.map(h=>new N(...h)),s=n.reduce((h,f)=>h.add(f),new N).multiplyScalar(1/n.length),r=[],a=new Lt,o=new N,c=new N,l=new N;for(const h of e){const f=[...h.indices||h];o.subVectors(n[f[1]],n[f[0]]).cross(c.subVectors(n[f[2]],n[f[0]])),l.set(0,0,0);for(const u of f)l.add(n[u]);l.multiplyScalar(1/f.length).sub(s),o.dot(l)<0&&f.reverse();const d=r.length/3;for(let u=1;u<f.length-1;u++)for(const p of[f[0],f[u],f[u+1]])r.push(...i[p]);a.addGroup(d,r.length/3-d,h.material||0)}return a.name=t,a.setAttribute("position",new ot(r,3)),a.computeVertexNormals(),a.computeBoundingSphere(),a.userData.closedSolid=!0,a}function Hs(i,e,t,n=0,s=0,r=0){const a=i.length,o=[-.5,.5].flatMap(l=>i.map(h=>h.map((f,d)=>f+e[d]*l))),c=[{indices:Array.from({length:a},(l,h)=>h),material:s},{indices:Array.from({length:a},(l,h)=>a+h),material:n}];for(let l=0;l<a;l++)c.push({indices:[l,(l+1)%a,(l+1)%a+a,l+a],material:r});return Lh(o,c,t)}function Gs(i,e,t){const n=i.map(h=>[...h]),s=new N(...n[0]),r=new N(...n[1]),a=new N(...n[2]);r.sub(s).cross(a.sub(s)).dot(new N(...e))<0&&n.reverse();const c=[];for(let h=1;h<n.length-1;h++)c.push(...n[0],...n[h],...n[h+1]);const l=new Lt;return l.name=t,l.setAttribute("position",new ot(c,3)),l.computeVertexNormals(),l.userData.facing=e,l}function Ng(i="#ff8754"){const e=new Je;e.name="Afterlight Skylark rescue airplane";const t=new Set,n=new Set,s=(z,re=.48,Ee=.18)=>new bn({color:z,roughness:re,metalness:Ee,flatShading:!0}),r=s(i,.37,.28),a=s("#f4e9ce",.45,.18),o=s("#164b58",.42,.3),c=s("#142333",.62,.12),l=s("#839ea9",.35,.65),h=new bn({color:"#76cddd",emissive:"#143848",emissiveIntensity:.45,roughness:.19,metalness:.58,flatShading:!0}),f=z=>new bn({color:z,emissive:z,emissiveIntensity:2.4,roughness:.35}),d=f("#ff6169"),u=f("#76ffd1"),p=f("#deffff"),x=new Gt(1,1,1),g=new an(1,10,6);function m(z,re,Ee,ze=[0,0,0],Oe=[1,1,1],ee=[0,0,0],se=e){const me=new at(re,Ee);me.name=z,me.position.set(...ze),me.scale.set(...Oe),me.rotation.set(...ee),me.castShadow=!0,me.receiveShadow=!0,se.add(me),t.add(re);for(const Ue of Array.isArray(Ee)?Ee:[Ee])n.add(Ue);return me}function M(z,re,Ee,ze,Oe,ee=e,se=6){const me=new N(...re),Ue=new N(...Ee),Se=Ue.clone().sub(me),$e=m(z,new xt(ze,ze,Se.length(),se),Oe,[0,0,0],[1,1,1],[0,0,0],ee);return $e.position.copy(me.add(Ue).multiplyScalar(.5)),$e.quaternion.setFromUnitVectors(Ug,Se.normalize()),$e}const v=[[-3.42,.5,.5,.1],[-3.1,.7,.64,.1],[-2.42,.79,.72,.06],[-1.28,.84,.77,0],[.35,.77,.7,-.02],[1.25,.58,.57,-.01],[2.55,.31,.32,.08],[3.65,.16,.19,.18],[4.05,.08,.12,.22]],_=[],R=[],T=12;for(const[z,re,Ee,ze]of v)for(let Oe=0;Oe<T;Oe++){const ee=Oe*Ic/T;_.push([Math.cos(ee)*re,Math.sin(ee)*Ee+ze,z])}for(let z=0;z<v.length-1;z++)for(let re=0;re<T;re++){const Ee=(re+1)%T;R.push({indices:[z*T+re,z*T+Ee,(z+1)*T+Ee,(z+1)*T+re],material:re===6||re===11?2:re>=7&&re<=10?1:0})}R.push({indices:Array.from({length:T},(z,re)=>re),material:0}),R.push({indices:Array.from({length:T},(z,re)=>(v.length-1)*T+re),material:0}),m("Faceted rescue fuselage",Lh(_,R,"Closed fuselage"),[r,a,o]),m("Engine intake",new xt(.495,.495,.065,12),c,[0,.1,-3.445],[1,1,1],[Math.PI/2,0,0]),m("Cowling rim",new Fn(.5,.045,5,16),a,[0,.1,-3.49]),m("Lower air scoop",x,o,[0,-.4,-2.84],[.48,.19,.66]),m("Scoop opening",x,c,[0,-.405,-3.18],[.35,.11,.025]);for(const z of[-1,1]){m("Exhaust shroud",new xt(.105,.105,.36,8),l,[z*.74,-.18,-2.5],[1,1,1],[0,0,Math.PI/2]),m("Exhaust opening",new xt(.073,.073,.018,8),c,[z*.93,-.18,-2.5],[1,1,1],[0,0,Math.PI/2]);for(let re=0;re<3;re++)m("Cowling vent",x,c,[z*.783,.09,-2.38+re*.18],[.022,.22,.063])}for(const z of[-1,1]){const re=[[z*.055,.66,-2.17],[z*.635,.54,-1.99],[z*.51,1.2,-1.55],[z*.055,1.29,-1.57]],Ee=[[z*.66,.55,-1.96],[z*.535,1.2,-1.52],[z*.535,1.16,-.25],[z*.745,.5,.06]];m("Split windshield",Gs(re,[z*.2,.45,-1],"Windshield pane"),h),m("Cabin side glazing",Gs(Ee,[z,.25,0],"Cabin side pane"),h),m("Canopy roof",Gs([[z*.055,1.29,-1.54],[z*.51,1.205,-1.52],[z*.535,1.165,-.25],[z*.055,1.235,-.18]],[z*.15,1,0],"Canopy roof pane"),h),m("Rear canopy",Gs([[z*.055,1.23,-.15],[z*.53,1.16,-.23],[z*.65,.55,.4],[z*.055,.69,.54]],[z*.3,.65,1],"Rear canopy pane"),h),M("Windshield outer frame",[z*.645,.55,-2],[z*.52,1.215,-1.55],.032,a),M("Cabin roof rail",[z*.52,1.215,-1.55],[z*.54,1.18,-.23],.033,o),M("Cabin rear pillar",[z*.54,1.18,-.23],[z*.755,.505,.07],.041,a),M("Cabin sill",[z*.665,.55,-1.96],[z*.755,.505,.07],.035,o),m("Door handle",x,a,[z*.785,.16,.02],[.035,.055,.2]),m("Cabin step",x,l,[z*.92,-.63,-.02],[.37,.06,.62])}M("Center windshield mullion",[0,.66,-2.18],[0,1.3,-1.57],.037,a),M("Canopy spine",[0,1.3,-1.57],[0,1.25,-.16],.034,o);const C=z=>.62+(Math.abs(z)-.62)*.066,L=[[.62,-.95],[4.62,-.48],[5.14,-.1],[4.95,.7],[.62,1.14]],S=[];for(const z of[-1,1]){const re=L.map(([Oe,ee])=>[z*Oe,C(Oe),ee]);m(z<0?"Port rescue wing":"Starboard rescue wing",Hs(re,[0,.17,0],"Closed tapered wing",0,1,0),[r,a]);const Ee=z*Math.atan(.066);for(const Oe of[3.92,4.24])m("Wingtip recognition stripe",x,a,[z*Oe,C(Oe)+.094,.1],[.145,.018,1.13],[0,0,Ee]);m("Rescue wing marking",x,a,[z*2.55,C(2.55)+.095,.06],[.76,.02,.2],[0,0,Ee]),m("Rescue wing marking",x,a,[z*2.55,C(2.55)+.107,.06],[.2,.02,.76],[0,0,Ee]),M("Aileron hinge",[z*2.72,C(2.72)+.092,.78],[z*4.62,C(4.62)+.092,.59],.012,o),M("Lift strut",[z*.57,-.32,.26],[z*2.85,C(2.85)-.085,.24],.038,l),M("Lift strut brace",[z*.58,-.24,-.47],[z*2.48,C(2.48)-.085,-.32],.028,o),m("Wingtip light housing",g,c,[z*5.04,C(5.04),.1],[.18,.105,.22]);const ze=m(z<0?"Port red navigation light":"Starboard green navigation light",g,z<0?d:u,[z*5.15,C(5.04)+.035,.08],[.078,.07,.115]);ze.castShadow=!1,S.push(ze),m("Landing light housing",g,o,[z*1.23,C(1.23)-.04,-.91],[.22,.16,.15]),m("Landing light lens",g,p,[z*1.23,C(1.23)-.035,-1.01],[.14,.095,.045]).castShadow=!1}m("Tapered horizontal stabilizer",Hs([[-2.02,.37,3.18],[-1.83,.37,3.73],[0,.37,4.06],[1.83,.37,3.73],[2.02,.37,3.18],[0,.37,2.57]],[0,.105,0],"Closed tailplane",0,1,0),[r,a]);for(const z of[-1,1])m("Tailplane recognition stripe",x,a,[z*1.57,.431,3.45],[.18,.015,.46]),M("Elevator hinge",[z*.35,.427,3.82],[z*1.72,.427,3.59],.011,o);m("Swept vertical tail",Hs([[0,.24,2.55],[0,1.67,3.16],[0,1.9,3.5],[0,1.86,3.88],[0,.25,4.13]],[.17,0,0],"Closed vertical fin"),r);for(const z of[-1,1])m("Tail flash",Gs([[z*.087,.87,3.02],[z*.087,1.19,3.16],[z*.087,1.18,3.96],[z*.087,.86,4.01]],[z,0,0],"Tail flash"),a),M("Rudder hinge",[z*.088,.42,3.88],[z*.088,1.64,3.72],.012,o);m("Tail navigation light",g,p,[0,.3,4.17],[.07,.075,.085]).castShadow=!1,m("Anti-collision light",g,d,[0,1.925,3.57],[.085,.065,.09]).castShadow=!1,M("Radio antenna",[0,.83,.8],[0,1.28,1.01],.021,c);const B=new xt(.35,.35,.22,12),O=new xt(.145,.145,.235,10);for(const z of[-1,1])M("Main gear leg",[z*.49,-.43,-.79],[z*1.2,-1.19,-1.09],.062,l),M("Main gear trailing brace",[z*.49,-.46,.2],[z*1.2,-1.19,-1.09],.041,o),m("Main wheel tire",B,c,[z*1.23,-1.2,-1.09],[1,1,1],[0,0,Math.PI/2]),m("Main wheel hub",O,a,[z*1.23,-1.2,-1.09],[1,1,1],[0,0,Math.PI/2]),m("Axle cap",g,l,[z*1.36,-1.2,-1.09],[.055,.075,.075]);M("Tailwheel fork",[0,.06,3.35],[0,-.48,3.66],.044,l),m("Tailwheel tire",new xt(.205,.205,.15,10),c,[0,-.5,3.67],[1,1,1],[0,0,Math.PI/2]),m("Tailwheel hub",new xt(.08,.08,.16,8),l,[0,-.5,3.67],[1,1,1],[0,0,Math.PI/2]);const V=new Je;V.name="Rescue skyhook pod",V.position.set(0,-.87,.36),e.add(V),m("Streamlined rescue pod",g,o,[0,0,0],[.35,.25,.7],[0,0,0],V),m("Pod protective keel",x,a,[0,-.19,.03],[.23,.08,.71],[0,0,0],V),m("Skyhook pickup eye",new Fn(.13,.035,5,10),l,[0,-.28,.15],[1,1,1],[0,Math.PI/2,0],V),m("Rescue searchlight",g,p,[0,-.14,-.48],[.155,.11,.08],[0,0,0],V).castShadow=!1;const X=new Je;X.name="Three-blade propeller",X.position.set(0,.1,-3.69),e.add(X);const K=Hs([[.16,-.075,0],[.94,-.13,0],[1.31,.005,0],[1.27,.165,0],[.24,.11,0]],[0,0,.055],"Closed propeller blade"),k=Hs([[1.08,-.078,0],[1.31,.005,0],[1.27,.165,0],[1.08,.155,0]],[0,0,.057],"Closed propeller tip");for(let z=0;z<3;z++){const re=new Je;re.name="Propeller blade assembly",re.rotation.z=z*Ic/3,X.add(re),m("Swept propeller blade",K,c,[0,0,0],[1,1,1],[0,0,0],re),m("Propeller safety tip",k,a,[0,0,0],[1,1,1],[0,0,0],re)}m("Propeller hub",new xt(.26,.26,.15,10),l,[0,0,-.005],[1,1,1],[Math.PI/2,0,0],X),m("Nose spinner",new nr(.3,.61,12),r,[0,0,-.22],[1,1,1],[-Math.PI/2,0,0],X);const ie=m("Propeller motion disc",new Ts(1.32,36),new yt({color:"#dbece7",transparent:!0,opacity:.045,side:Nt,depthWrite:!1}),[0,.1,-3.69]);ie.castShadow=!1;let le=!1;return e.userData={aircraft:"airplane",forward:"-Z",propeller:X,propellerDisc:ie,skyhook:V,navigationLights:S,winchOrigin:new N(0,-1.1,.5),dispose(){le||(le=!0,t.forEach(z=>z.dispose()),n.forEach(z=>z.dispose()),t.clear(),n.clear(),e.removeFromParent())}},e}const zg=Object.freeze({pixelRatio:1.7,compatibilityPixelRatio:1,shadows:!0,weatherScale:1,weatherHz:60,particleLimit:360,burstScale:1,trailSegments:22,washArcs:12,driftCount:20}),Fg=Object.freeze({pixelRatio:.9,compatibilityPixelRatio:.65,shadows:!1,weatherScale:.35,weatherHz:24,particleLimit:128,burstScale:.45,trailSegments:10,washArcs:6,driftCount:6}),qs=i=>i==="low"?Fg:zg,Og={rain:{color:"#b0dae8",opacity:.43,speed:29,drift:5.2,width:168,depth:144,height:49,budget:360},snow:{color:"#e8f8ff",opacity:.82,speed:3.7,drift:2.8,width:168,depth:144,height:48,budget:300},embers:{color:"#ffb35d",opacity:.8,speed:-3.8,drift:1.9,width:160,depth:138,height:40,budget:120},ash:{color:"#d1c5b7",opacity:.57,speed:2.2,drift:2.4,width:160,depth:138,height:46,budget:190}},Oa=(i,e)=>(i%e+e)%e,kg=Object.freeze({x:0,z:0});function Bg(i,{compatibility:e=!1}={}){const t=new Je;t.name="mission-atmosphere";const n=i.weather?.kind,s=Og[n];let r=!1;if(!s)return t.userData.update=()=>{},t.userData.dispose=()=>{t.removeFromParent()},t;const a=qe(Number.isFinite(i.weather.intensity)?i.weather.intensity:.5,0,1),o=a===0?0:Math.round(s.budget*(e?.68:1)*(.45+a*.55)),c=n==="rain"?new Gt(1,1,1):new As(1,0),l=new yt({color:s.color,transparent:!0,opacity:s.opacity,depthWrite:!1}),h=new gi(c,l,o);h.name=`${n}-particles`,h.instanceMatrix.setUsage(Zs),h.frustumCulled=!1,t.add(h);const f=Kc((i.seed||1)+9107),d=new Et,u=Array.from({length:o},()=>({x:f()*s.width,z:f()*s.depth,y:f()*s.height,size:.075+f()*.12,phase:f()*Math.PI*2}));t.userData.kind=n,t.userData.particles=h;let p=NaN,x=NaN,g=NaN,m=null,M=null;return t.userData.update=(v,_=kg,R={})=>{if(r)return;const T=!!R.reduceMotion,C=R.quality==="low"?"low":"high",L=qs(C),S=Number.isFinite(v)?v:0,w=Math.floor(S*L.weatherHz),D=Number.isFinite(_?.x)?_.x:0,B=Number.isFinite(_?.z)?_.z:0;if(w===p&&Math.abs(D-x)<8&&Math.abs(B-g)<8&&m===T&&M===C)return;p=w,x=D,g=B,m=T,M=C;const O=w/L.weatherHz*(T?.18:1),V=Math.round(o*L.weatherScale*(T?.22:1));h.count=V,l.opacity=s.opacity*(T?.68:1);for(let X=0;X<V;X++){const j=u[X],K=Math.sin(O*.6+j.phase),k=Oa(j.x+O*s.drift-D,s.width)+D-s.width/2,ie=Oa(j.z+O*.55-B,s.depth)+B-s.depth/2,le=2+Oa(j.y-O*s.speed,s.height);d.position.set(k+(n==="rain"?0:K*1.2),le,ie),n==="rain"?(d.rotation.set(.03,0,.18),d.scale.set(.048,1.7+j.size*6,.048)):(d.rotation.set(j.phase+O*.25,j.phase,O*.17),d.scale.setScalar(j.size*(n==="snow"?1.2:1))),d.updateMatrix(),h.setMatrixAt(X,d.matrix)}h.instanceMatrix.needsUpdate=!0},t.userData.dispose=()=>{r||(r=!0,h.dispose(),c.dispose(),l.dispose(),t.removeFromParent())},t.userData.update(0),t}const Ai=24,Hg=Math.PI*2,Gg=new N(0,0,1),Vg=new Fe("#d6f1ee"),Wg={water:new Fe("#9fcbd1"),snow:new Fe("#a7c8d8"),dust:new Fe("#c5b99f"),ash:new Fe("#bcb7b1"),roof:new Fe("#b8cccb")},Xg=new Fe("#d8edf1"),qg=new Fe("#bfb6aa"),$g=new Fe("#cbbfa6"),ka=(i,e,t)=>Math.abs(e-i.x)<=i.w/2&&Math.abs(t-i.z)<=i.d/2,Ba=(i,e,t)=>Math.min(i.w/2-Math.abs(e-i.x),i.d/2-Math.abs(t-i.z));function Yg(){const i=new Je;i.name="aircraft-airflow";const e=new Hi(1,1);e.rotateX(-Math.PI/2);const t=new ir(.94,1,5,1,0,Math.PI*.26);t.rotateX(-Math.PI/2);const n=K=>new yt({color:"#ffffff",transparent:!0,opacity:K,depthWrite:!1,side:Nt}),s=new gi(e,n(.24),2*(Ai-1)),r=new gi(t,n(.17),12),a=new gi(new As(1,0),n(.3),20);s.name="wingtip-ribbons",r.name="rotor-surface-arcs",a.name="rotor-surface-drift";for(const K of[s,r,a])K.count=0,K.frustumCulled=!1,K.castShadow=!1,K.receiveShadow=!1,K.instanceMatrix.setUsage(Zs),i.add(K);const o=new Float32Array(Ai*6),c=new Float64Array(Ai),l=new Et,h=new N,f=new N,d=new N,u=new Fe,p={kind:"dust",y:1.17,maxRadius:12};let x=null,g=null,m=null,M=-1,v=0,_=-1/0,R=NaN,T=NaN,C=NaN,L=!1;function S(){M=-1,v=0,_=-1/0,R=NaN,T=NaN,C=NaN,s.count=r.count=a.count=0}function w(K,k){g=K,x=k,m=Ch(g.mapKind,g.base),S()}function D(K,k){p.kind=g.weather?.kind==="snow"?"snow":g.weather?.kind==="ash"||g.weather?.kind==="embers"?"ash":"dust",p.y=1.17,p.maxRadius=0;let ie=!1;for(const re of m.land)ka(re,K,k)&&(ie=!0,p.maxRadius=Math.max(p.maxRadius,Ba(re,K,k)),re.style==="carrier"&&(p.y=g.base.y+.08));if(!ie){if(p.maxRadius=12,m.terrain==="lava"){p.maxRadius=0;return}if(m.terrain==="dry"){p.y=g.mapKind==="canyon"?-5.94:-4.02;return}p.kind="water",p.y=(m.waterY??-.75)+.08,m.frozenLagoon&&ka(m.frozenLagoon,K,k)&&(p.kind="snow",p.y=m.frozenLagoon.y+.13,p.maxRadius=Ba(m.frozenLagoon,K,k))}const le=g.base,z=Math.hypot(K-le.x,k-le.z);z<8&&(p.kind="roof",p.y=le.y+.1,p.maxRadius=8-z);for(const re of x.obstacles)if(!(re.h>15||re.h<p.y||!ka(re,K,k))){if(re.w<8||re.d<8||re.w>40&&re.d>40){p.maxRadius=0;continue}p.y=re.h+.12,p.kind=g.weather?.kind==="snow"?"snow":"roof",p.maxRadius=Math.max(0,Ba(re,K,k)-.25)}}function B(K,k,ie,le,z){const re=K.player,Ee=K.aircraft==="airplane",ze=Math.hypot(re.vx,re.vz),Oe=Ee||re.boosting,ee=ze/Math.max(1,K.speed||31),se=qe(.15+(ee-.7)*.55+Math.abs(re.bank||0)*.25+(re.boosting?.25:0),.1,1);k.updateWorldMatrix(!0,!1);const me=Ee?4.95:.65,Ue=Ee?.93:.3,Se=Ee?.58:1.7;f.set(-me,Ue,Se).applyMatrix4(k.matrixWorld),d.set(me,Ue,Se).applyMatrix4(k.matrixWorld);const $e=z.trailSegments>10?.035:.065;if(Oe&&le>0&&(ie-_>=$e||!v)&&ze>3){M=(M+1)%Ai;const U=M*6;o[U]=f.x,o[U+1]=f.y,o[U+2]=f.z,o[U+3]=d.x,o[U+4]=d.y,o[U+5]=d.z,c[M]=ie,v=Math.min(Ai,v+1),_=ie}const b=Ee?qe(8+ze*.12+(re.boosting?6:0),8,22):9,y=Math.min(Ee?.9:.42,b/Math.max(ze,12)+.12);s.material.opacity=Ee?.13+se*.2:.19;let I=0;for(let U=0;U<2;U++){const $=U?d:f;let Z=$.x,we=$.y,ce=$.z,be=0,_t=0;for(let ft=0;ft<v&&_t<z.trailSegments;ft++){const P=(M-ft+Ai)%Ai,E=P*6+U*3,W=ie-c[P];if(W>=y)break;const ne=o[E],oe=o[E+1],te=o[E+2];h.set(ne-Z,oe-we,te-ce);const Ce=h.length();if(Ce>.025){const ue=Math.min(Ce,b-be);if(ue<=.025)break;const Re=ue/Ce,Le=Math.max(0,1-W/y)*(1-(be+ue*.5)/b);if(l.position.set(Z+(ne-Z)*Re*.5,we+(oe-we)*Re*.5,ce+(te-ce)*Re*.5),l.quaternion.setFromUnitVectors(Gg,h.multiplyScalar(1/Ce)),l.scale.set((Ee?.18+se*.14:.19)*Le,1,ue+.035),l.updateMatrix(),s.setMatrixAt(I,l.matrix),s.setColorAt(I,u.copy(Vg).multiplyScalar(.6+.4*Le)),I++,_t++,be+=ue,be>=b)break}Z=ne,we=oe,ce=te}}s.count=I,I&&(s.instanceMatrix.needsUpdate=!0,s.instanceColor.needsUpdate=!0)}function O(K,k,ie,le){const z=K.player;if(K.aircraft==="airplane"){r.count=a.count=0;return}D(z.x,z.z);const re=Math.max(0,k.position.y-p.y),Ee=Math.hypot(z.vx,z.vz),ze=qe(1-Ee/37,0,1)*qe(1-(re-5)/25,0,1);if(ze<.055||p.maxRadius<1.8){r.count=a.count=0;return}const Oe=p.kind==="water",ee=p.kind==="snow",se=Math.min(3.2+re*.12,p.maxRadius-.2),me=le.washArcs,Ue=ie*.68,Se=ie*.22,$e=Wg[p.kind];r.material.opacity=(Oe?.25:ee?.16:.12)*ze;let b=0;for(let I=0;I<me;I++){const U=I<6?0:1,$=(Ue+U*.5)%1,Z=se*(.6+$*.4),we=I%6*Hg/6+Se+U*.3;l.position.set(z.x-z.vx*.018*$,p.y,z.z-z.vz*.018*$),l.rotation.set(0,we,0),l.scale.set(Z,1,Z),l.updateMatrix(),r.setMatrixAt(b,l.matrix),r.setColorAt(b,u.copy($e).multiplyScalar(.65+.35*(1-$))),b++}r.count=b,r.instanceMatrix.needsUpdate=!0,r.instanceColor.needsUpdate=!0;const y=Oe?0:le.driftCount;a.material.color.copy(ee?Xg:p.kind==="ash"?qg:$g),a.material.opacity=(ee?.5:.24)*ze;for(let I=0;I<y;I++){const U=(ie*.8+I/y)%1,$=I*2.399+ie*.16,Z=se*(.48+U*.48),we=Math.sin(U*Math.PI)*(.4+re*.035),ce=Math.sin(U*Math.PI);l.position.set(z.x+Math.cos($)*Z-z.vx*.025*U,p.y+we,z.z+Math.sin($)*Z-z.vz*.025*U),l.rotation.set(U*.2,$,0);const be=(ee?.13:.22)*ce;l.scale.set(be*1.5,be*.45,be),l.updateMatrix(),a.setMatrixAt(I,l.matrix)}a.count=y,y&&(a.instanceMatrix.needsUpdate=!0)}let V=null;function X(K,k,ie,le,z={}){if(L)return;const re=K?.player;if(!re||!k||!x||z.reduceMotion){i.visible=!1,S();return}i.visible=!0,ie=Number.isFinite(ie)?ie:0,le=Number.isFinite(le)?Math.max(0,le):0;const Ee=z.quality==="low"?"low":"high";if(ie===R&&le===0&&Ee===V&&re.x===T&&re.z===C)return;(ie<R||Math.hypot(re.x-T,re.z-C)>24)&&S();const ze=qs(Ee);B(K,k,ie,le,ze),O(K,k,ie,ze),R=ie,T=re.x,C=re.z,V=Ee}function j(){if(!L){L=!0;for(const K of[s,r,a])K.dispose(),K.geometry.dispose(),K.material.dispose();i.removeFromParent(),x=g=m=null}}return i.userData={setWorld:w,reset:S,update:X,dispose:j,trails:s,wash:r,drift:a},i}const An=Math.PI*2,Kg=new N(0,1,0),Bo=(i,e,t)=>Math.max(e,Math.min(t,i));function na(i){const e=new Je;e.name=i;const t=new Set,n=new Set,s=new Map,r=(p,x)=>(s.has(p)||s.set(p,x()),s.get(p)),a=(p,x=0)=>{const g=new bn({color:p,roughness:.5,metalness:.2,flatShading:!0,...x?{emissive:p,emissiveIntensity:x}:{}});return n.add(g),g},o=(p,x=1)=>{const g=new yt({color:p,transparent:x<1,opacity:x,side:Nt,depthWrite:x===1});return n.add(g),g};function c(p,x,g=[0,0,0],m=[1,1,1],M=[0,0,0],v=e){const _=new at(p,x);return _.position.set(...g),_.scale.set(...m),_.rotation.set(...M),_.castShadow=!x.transparent,_.receiveShadow=!0,v.add(_),t.add(p),n.add(x),_}const l=(p,x,g,m,M)=>c(r("box",()=>new Gt(1,1,1)),p,x,g,m,M),h=(p,x,g,m,M)=>c(r("cylinder",()=>new xt(1,1,1,8)),p,x,g,m,M),f=(p,x,g,m,M)=>c(r("sphere",()=>new an(1,8,5)),p,x,g,m,M);function d(p,x,g,m,M=e){const v=new N(...x),_=new N(...g),R=_.clone().sub(v),T=h(p,v.add(_).multiplyScalar(.5).toArray(),[m,R.length(),m],[0,0,0],M);return T.quaternion.setFromUnitVectors(Kg,R.normalize()),T}function u(p=()=>{}){const x=new Map;for(const m of[...e.children]){if(!m.isMesh||m.userData.dynamic||m.userData.warningLight)continue;const M=m.geometry.uuid+":"+m.material.uuid;x.has(M)||x.set(M,[]),x.get(M).push(m)}for(const m of x.values())if(m.length>1){const M=m[0],v=new gi(M.geometry,M.material,m.length);v.name=i+" details",v.castShadow=M.castShadow,v.receiveShadow=!0,m.forEach((_,R)=>{_.updateMatrix(),v.setMatrixAt(R,_.matrix),_.removeFromParent()}),v.instanceMatrix.needsUpdate=!0,v.computeBoundingSphere(),e.add(v)}let g=!1;return Object.assign(e.userData,{forward:"-Z",update:p,dispose(){g||(g=!0,e.traverse(m=>{m.isInstancedMesh&&m.dispose()}),t.forEach(m=>m.dispose()),n.forEach(m=>m.dispose()),t.clear(),n.clear(),e.removeFromParent())}}),e}return{root:e,paint:a,light:o,mesh:c,box:l,cyl:h,ball:f,beam:d,geometry:r,finish:u}}function ui(i,e,t){const n=[e,t].flatMap(l=>i.map(([h,f])=>new N(h,l,f))),s=i.length,r=[Array.from({length:s},(l,h)=>h),Array.from({length:s},(l,h)=>h+s)];for(let l=0;l<s;l++)r.push([l,(l+1)%s,(l+1)%s+s,l+s]);const a=n.reduce((l,h)=>l.add(h),new N).multiplyScalar(1/n.length),o=[];for(const l of r){const h=n[l[1]].clone().sub(n[l[0]]).cross(n[l[2]].clone().sub(n[l[0]])),f=l.reduce((d,u)=>d.add(n[u]),new N).multiplyScalar(1/l.length).sub(a);h.dot(f)<0&&l.reverse();for(let d=1;d<l.length-1;d++)for(const u of[l[0],l[d],l[d+1]])o.push(...n[u].toArray())}const c=new Lt;return c.setAttribute("position",new ot(o,3)),c.computeVertexNormals(),c}function hn(i,e,t,n,s=28){const r=[];for(let o=0;o<s;o++){const c=t+(n-t)*o/s,l=t+(n-t)*(o+1)/s,h=(d,u)=>[Math.sin(d)*u,0,-Math.cos(d)*u],f=[h(c,i-e/2),h(c,i+e/2),h(l,i-e/2),h(l,i+e/2)];r.push(...f[0],...f[2],...f[1],...f[1],...f[2],...f[3])}const a=new Lt;return a.setAttribute("position",new ot(r,3)),a.computeVertexNormals(),a}function Ha(i,e,t,n,s=0){i.box(e,[0,.02,s],[n,.035,n]),i.box(t,[0,.045,s],[n*.7,.025,n*.2]),i.box(t,[0,.06,s],[n*.2,.025,n*.7])}function jg(i="boat"){const e=na("Moving rescue "+i),t=e.root,n=e.paint("#263f52"),s=e.paint("#dfebdc"),r=e.paint("#3d8d75"),a=e.light("#a5f7cf"),o=e.paint("#4d99af",.16),c=e.paint("#132732"),l=e.paint("#8aadb0"),h=e.paint("#d98c5c");let f=null,d=null;if(i==="boat"){const u=[[0,-7.4],[3.2,-4.6],[3.2,6.2],[-3.2,6.2],[-3.2,-4.6]];e.mesh(ui(u,-3.3,-.16),n),e.mesh(ui(u,-.16,0),s),e.box(s,[0,.8,-3.55],[4.25,1.6,3.1]),e.box(r,[0,1.68,-3.55],[4.5,.18,3.35]),e.box(o,[0,1,-5.13],[3.7,.72,.06]);for(const x of[-1,1]){e.box(o,[x*2.15,.96,-3.55],[.05,.78,2.5]),e.box(h,[x*3.2,-.45,1],[.13,.35,9.5]),e.beam(l,[x*3.02,.65,-1.6],[x*3.02,.65,5.7],.07);for(const g of[-1.5,2,5.6])e.beam(l,[x*3.02,0,g],[x*3.02,.65,g],.055);e.mesh(e.geometry("lifebuoy",()=>new Fn(.5,.14,5,12)),h,[x*3.3,.06,3],[1,1,1],[0,Math.PI/2,0]),e.ball(a,[x*2.85,.18,-4.3],[.15,.13,.15])}Ha(e,r,a,3.6),e.cyl(l,[0,2.4,-3.6],[.06,1.4,.06]),e.box(a,[0,3.1,-3.6],[1.15,.14,.14]),f=new Je,t.add(f);const p=e.light("#a9d9e0",.28);for(const x of[-1,1]){const g=new Lt;g.setAttribute("position",new ot([x*2.4,0,5.9,x*5.5,0,16,x*4.1,0,14],3)),g.computeVertexNormals(),e.mesh(g,p,[0,0,0],[1,1,1],[0,0,0],f)}}else if(i==="train"){for(let u=0;u<3;u++){const p=u*6.1;e.box(s,[0,-1.08,p],[3.5,2.1,5.4]),e.box(n,[0,-1.82,p],[3.6,.35,5.4]),e.box(r,[0,-.08,p],[3.6,.15,5.5]);for(const x of[-1,1]){e.box(a,[x*1.77,-1.55,p],[.045,.12,4.9]);for(const g of[-1.7,-.8,.1,1])e.box(o,[x*1.77,-.76,p+g],[.055,.75,.68]);e.box(n,[x*1.79,-1.03,p+2.05],[.05,1.8,.55]);for(const g of[-1.65,1.65])e.cyl(c,[x*1.77,-1.84,p+g],[.42,.25,.42],[0,0,Math.PI/2]),e.cyl(l,[x*1.92,-1.84,p+g],[.16,.03,.16],[0,0,Math.PI/2])}u<2&&e.box(c,[0,-1.5,p+3.05],[1.1,.4,.85])}for(const u of[-2.73,14.93]){e.box(o,[0,-.7,u],[2.7,.8,.055]);for(const p of[-1,1])e.box(a,[p*1.1,-1.4,u],[.3,.17,.07])}Ha(e,r,a,2.7)}else{d=e.light("#e67d65");for(let u=0;u<2;u++){const p=u*6.4;e.box(n,[0,-1.3,p],[2.55,.3,4.8]),e.box(s,[0,-.52,p+.55],[2.9,1.04,3.6]),e.box(r,[0,.03,p+.55],[2.93,.07,3.65]),e.box(s,[0,-.3,p-1.8],[2.9,1.8,1.6]),e.box(r,[0,.66,p-1.8],[3.03,.16,1.76]),e.box(o,[0,.13,p-2.63],[2.5,.62,.045]),e.box(n,[0,-.82,p-2.63],[2.3,.35,.06]);for(const x of[-1,1]){e.box(o,[x*1.47,.1,p-1.8],[.04,.64,1.15]),e.box(a,[x*1.15,-.55,p-2.67],[.4,.23,.07]),e.box(a,[x*1.48,-.25,p+.55],[.04,.12,3.2]);for(const g of[-1.7,1.6])e.cyl(c,[x*1.5,-1.43,p+g],[.67,.35,.67],[0,0,Math.PI/2]),e.cyl(l,[x*1.7,-1.43,p+g],[.28,.05,.28],[0,0,Math.PI/2]);e.box(d,[x*1.12,-.55,p+2.39],[.35,.17,.06])}}Ha(e,r,a,2.4)}return Object.assign(t.userData,{platformType:i,wake:f,deckY:0}),e.finish((u,p,x=!1)=>{if(f&&(f.position.y=-.69-(u.y??2.3),f.visible=Math.hypot(u.vx??0,u.vz??0)>.1,f.scale.x=x?1:1+Math.sin(p*2.2)*.035),d){const g=t.userData.trackAngle??u.angle??0,m=(u.vx??0)*Math.sin(g)-(u.vz??0)*Math.cos(g)<-.1;t.userData.reversing!==m&&(d.color.set(m?"#fff0c9":"#e67d65"),t.userData.reversing=m)}})}function Zg(i){if(!["chaser","shield","bomber"].includes(i)){const d=Lg(i);return d.userData.enemyType=i,d}const e=na(i==="chaser"?"Interceptor chaser":i==="shield"?"Shield escort":"Heavy bomber"),t=e.root,n=e.paint(i==="chaser"?"#bc6268":i==="shield"?"#3c668d":"#ba8558"),s=e.paint("#182536"),r=e.paint("#b5b9c1"),a=e.light(i==="shield"?"#ff8c89":"#ffbc86"),o=e.paint("#283f59",.2),c=[];let l=null,h=null,f=null;if(i==="chaser"){e.mesh(ui([[0,-2.8],[.8,-.6],[.65,1.8],[-.65,1.8],[-.8,-.6]],-.45,.35),n),e.mesh(ui([[-2.9,.8],[-.7,-.7],[.7,-.7],[2.9,.8],[1.8,1.5],[-1.8,1.5]],-.1,.08),n),e.ball(o,[0,.4,-.6],[.45,.26,.75]);for(const d of[-1,1])e.box(r,[d*.65,.66,1.15],[.15,.8,1.1],[0,0,d*-.3]),e.cyl(s,[d*.95,-.1,1.4],[.32,.95,.32],[Math.PI/2,0,0]),e.ball(a,[d*.95,-.1,1.93],[.22,.22,.07]),e.box(a,[d*2.4,.1,1.05],[.35,.08,.13])}else if(i==="shield"){e.cyl(n,[0,0,0],[2.1,.7,2.1]),e.ball(s,[0,.2,-.1],[1.35,.7,1.5]),e.box(a,[0,.35,-1.65],[1.1,.15,.15]);for(const d of[-1,1]){e.box(r,[d*2.3,.05,0],[1.6,.19,.4]),e.mesh(e.geometry("guard",()=>new Fn(.86,.09,5,16)),n,[d*3.1,.15,0],[1,1,1],[Math.PI/2,0,0]);const u=new Je;u.position.set(d*3.1,.17,0),t.add(u),e.box(s,[0,0,0],[1.65,.05,.17],[0,0,0],u),e.box(s,[0,0,0],[.17,.05,1.65],[0,0,0],u),c.push(u)}l=new Je,t.add(l),h=e.light("#83c0ff",.11),f=e.light("#96c9ff",.74),e.mesh(new xt(12,12,3.4,22,1,!0,Math.PI-1.05,2.1),h,[0,0,0],[1,1,1],[0,0,0],l);for(const d of[-1.7,1.7])e.mesh(hn(12,.13,-1.05,1.05,24),f,[0,d,0],[1,1,1],[0,0,0],l);for(const d of[-1.05,0,1.05])e.beam(f,[Math.sin(d)*12,-1.7,-Math.cos(d)*12],[Math.sin(d)*12,1.7,-Math.cos(d)*12],.055,l);l.visible=!1}else{e.mesh(ui([[0,-3],[.95,-1.1],[.65,2.5],[-.65,2.5],[-.95,-1.1]],-.5,.45),n),e.mesh(ui([[-4.2,0],[-2.8,-.6],[2.8,-.6],[4.2,0],[3.6,1.3],[-3.6,1.3]],-.12,.12),n),e.ball(o,[0,.5,-1.3],[.62,.3,.8]),e.box(r,[0,.55,2.05],[3.2,.13,.6]),e.box(n,[0,1.05,2.05],[.2,1,.85]);for(const d of[-1,1])e.cyl(s,[d*2.2,.1,1.05],[.43,1.7,.43],[Math.PI/2,0,0]),e.ball(a,[d*2.2,.1,1.96],[.3,.3,.08]),e.cyl(s,[d*1.35,-.7,-.25],[.33,2,.33],[Math.PI/2,0,0]),e.box(a,[d*1.35,-.64,-1.3],[.36,.2,.1]),e.box(r,[d*3.25,.14,.4],[.2,.035,1.1])}return Object.assign(t.userData,{enemyType:i,rotors:c,shield:l}),e.finish((d,u,p=!1)=>{if(c.forEach((x,g)=>x.rotation.y=u*(g%2?-40:40)),l){l.visible=!!d.shieldActive,l.rotation.y=-((d.shieldAngle??d.angle)-d.angle),l.scale.setScalar((d.shieldRadius??12)/12);const x=(d.shieldFlash??0)>0;h.opacity=x?.22:.09+.05*(d.shieldCharge??1),f.opacity=x?.95:.7,f.color.set(x?"#eef7ff":"#96c9ff")}a.color.set((d.warning??0)>0?"#fff0c4":i==="shield"?"#ff8c89":"#ffbc86")})}function Dc(i){const e=na("Environmental "+i.kind),t=e.root,n=e.paint("#708b96"),s=e.paint("#263b4e"),r=e.paint("#d69960"),a=e.paint("#e7ddc7"),o=e.paint("#4f8c9d"),c=e.light("#ffd086",.68),l=e.light("#ffc779",.08),h=e.light("#dcd4ff",.7);let f=()=>{};if(i.kind==="cargo"){const d=i.anchor,u=i.arm??16;for(const T of[-1.12,1.12])for(const C of[-1.12,1.12])e.box(n,[d.x+T,14,d.z+C],[.3,28,.3]);for(let T=2;T<28;T+=4){e.box(s,[d.x,T,d.z],[2.8,.16,2.8]);for(const C of[-1,1])e.beam(n,[d.x-1.1,T,d.z+C*1.1],[d.x+1.1,T+3.5,d.z+C*1.1],.07)}e.box(r,[d.x,24.2,d.z],[2.6,2.6,2.6]),e.box(o,[d.x,24.5,d.z-1.33],[2.2,.8,.04]);const p=new Je;p.position.set(d.x,28,d.z),t.add(p),e.box(r,[0,0,(5-u)/2],[1.05,.5,u+5],[0,0,0],p),e.box(s,[0,-.6,4],[2.2,1.1,2.2],[0,0,0],p),e.beam(n,[0,2.1,0],[0,.2,-u],.08,p),e.beam(n,[0,2.1,0],[0,.2,5],.08,p);const x=new Je;t.add(x),e.box(r,[0,0,0],[5.6,3.8,4.6],[0,0,0],x);for(const T of[-1,1])e.box(s,[T*2.84,0,0],[.1,3.9,4.7],[0,0,0],x),e.box(c,[T*1.7,0,-2.34],[.24,3.8,.06],[0,0,0],x),e.box(c,[T*1.7,1.94,0],[.24,.06,4.6],[0,0,0],x);const g=e.cyl(n,[d.x,24,d.z],[.06,8,.06]);g.userData.dynamic=!0;const m=new Je;m.position.set(d.x,18,d.z),t.add(m);const M=i.fromAngle??-.9,v=i.toAngle??1.05,_=i.r??4.4;e.mesh(hn(u,2*_,M,v,28),l,[0,0,0],[1,1,1],[0,0,0],m);for(const T of[u-_,u+_])e.mesh(hn(T,.12,M,v,28),c,[0,.03,0],[1,1,1],[0,0,0],m);const R=e.mesh(hn(_,.14,0,An,32),c);R.userData.dynamic=!0,t.userData.boundary=R,t.userData.load=x,f=T=>{x.position.set(T.x,T.y??18,T.z),x.rotation.y=-(T.angle??0),p.rotation.y=-Math.atan2(T.x-d.x,-(T.z-d.z));const C=(T.y??18)+1.9;g.position.set(T.x,(28+C)/2,T.z),g.scale.y=Math.max(.1,28-C),R.position.set(T.x,T.y??18,T.z),m.visible=T.phase!=="idle",R.visible=T.phase!=="idle"}}else if(i.kind==="traffic"){const[d,u]=i.path,p=Math.hypot(u.x-d.x,u.z-d.z),x=Math.atan2(u.x-d.x,-(u.z-d.z)),g=i.r??4.3,m=new Je;m.position.set(d.x,18,d.z),m.rotation.y=-x,t.add(m);for(const _ of[-1,1])e.beam(c,[_*g,0,0],[_*g,0,-p],.065,m);for(let _=8;_<p;_+=17)for(const R of[-1,1])e.beam(c,[R*.8,0,-_+.7],[0,0,-_-.7],.065,m);const M=new Je;t.add(M),e.mesh(ui([[0,-4],[.68,-2.7],[.58,2.8],[0,3.8],[-.58,2.8],[-.68,-2.7]],-.38,.38),a,[0,0,0],[1,1,1],[0,0,0],M),e.mesh(ui([[-4,.1],[-2.7,-.8],[2.7,-.8],[4,.1],[3.5,.8],[-3.5,.8]],-.08,.08),s,[0,0,0],[1,1,1],[0,0,0],M),e.box(o,[0,.44,-1.85],[.85,.25,1.15],[0,0,0],M),e.box(s,[0,.35,2.8],[2.7,.12,.6],[0,0,0],M),e.box(r,[0,.8,2.8],[.14,1,.75],[0,0,0],M);for(const _ of[-1,1])e.cyl(r,[_*2,-.22,-.3],[.34,1.7,.34],[Math.PI/2,0,0],M),e.ball(c,[_*3.8,.12,.15],[.14,.1,.18],[0,0,0],M);const v=e.mesh(hn(g,.12,0,An,32),c);v.userData.dynamic=!0,t.userData.boundary=v,t.userData.aircraft=M,f=_=>{m.visible=_.phase!=="idle",M.visible=_.phase==="active",M.position.set(_.x,_.y??18,_.z),M.rotation.y=-(_.angle??x),v.visible=_.phase==="active",v.position.copy(M.position)}}else if(i.kind==="fire"){const d=i.r??12,u=1.4-18,p=new Je,x=new Je,g=new Je;p.name="Heat-burst flames",p.position.y=u,x.name="Rising smoke",g.name="Heat-ring embers",t.add(p,x,g);const m=e.paint("#342729"),M=e.light("#ff7038"),v=e.light("#ffd990"),_=e.light("#61575b",.2),R=e.light("#ffc778"),T=e.geometry("flame",()=>new nr(1,1,5)),C=e.geometry("ember",()=>new bs(1,0));e.cyl(m,[0,u,0],[d*.72,.16,d*.72]);const L=e.cyl(l,[0,u+.14,0],[d*.85,.035,d*.85]);L.userData.dynamic=!0;const S=e.mesh(hn(d,.22,0,An,40),c);S.userData.dynamic=!0;const w=e.mesh(hn(d*.78,.16,0,An,36),c,[0,.12,0]);w.userData.dynamic=!0;for(let O=0;O<7;O++){const V=O*An/6,X=O===6?0:d*.4,j=Math.sin(V)*X,K=-Math.cos(V)*X,k=O===6?24:18+O%3*1.6,ie=O===6?d*.21:d*.17;e.mesh(T,M,[j,k/2,K],[ie,k,ie],[0,V,(O%2?1:-1)*.05],p),e.mesh(T,v,[j,k*.34,K],[ie*.56,k*.68,ie*.56],[0,V,0],p)}const D=[];for(let O=0;O<5;O++){const V=(O%2?1:-1)*(1+O*.65),X=6+O*2.2,j=Math.sin(O*1.8)*2,K=e.ball(_,[V,X,j],[d*(.25+O*.035),2.2+O*.35,d*(.22+O*.025)],[0,0,0],x);D.push({puff:K,x:V,y:X,z:j})}const B=[];for(let O=0;O<10;O++){const V=O*2.399963,X=d*(.18+.055*(O%6)),j=e.mesh(C,R,[Math.sin(V)*X,u+2+O*2,-Math.cos(V)*X],[.16,.4,.16],[0,V,.3],g);B.push({spark:j,x:j.position.x,y:j.position.y,z:j.position.z})}Object.assign(t.userData,{boundary:S,heatRing:w,flames:p,smoke:x,embers:g}),f=(O,V,X)=>{t.position.set(O.x,O.y??18,O.z);const j=O.phase==="active",K=O.phase!=="idle";S.visible=K,w.visible=j,p.visible=j,g.visible=K,L.visible=K,_.opacity=j?.28:K?.18:.09,p.scale.y=X?1:.96+Math.sin(V*1.7)*.035,w.scale.setScalar(X?1:.8+.2*Bo(O.phaseProgress??0,0,1));for(const{puff:k,x:ie,y:le,z}of D)k.position.set(ie+(X?0:Math.sin(V*.35+le)*.7),le,z+(X?0:Math.sin(V*.25+ie)*.5));for(const{spark:k,x:ie,y:le,z}of B)k.position.set(ie+(X?0:Math.sin(V*.8+le)*.35),le+(X?0:Math.sin(V*.6+ie)*1.1),z)}}else{const d=i.effect==="snow",u=i.r??14,p=new Je,x=new Je,g=new Je;t.add(p,x,g);const m=e.light(d?"#92aebb":"#506078",d?.4:.48);for(let _=0;_<5;_++)e.ball(m,[(_-2)*u*.35,13+_%2*1.2,-u*.36],[u*.37,2.3+_%2*.5,u*.3],[0,0,0],p);const M=e.mesh(hn(u,.18,0,An,40),c);M.userData.dynamic=!0,t.userData.boundary=M;const v=[[[-1,13,0],[1,9,-.5]],[[1,9,-.5],[-1.5,5,.3]],[[-1.5,5,.3],[.4,.2,0]]];if(!d)for(const[_,R]of v)e.beam(h,_,R,.13,x);if(d){const _=e.light("#d5f0ff",.75);for(let R=0;R<3;R++)e.mesh(hn(u*(.56+R*.12),.14,-1.1+R*.7,1.2+R*.7,18),_,[0,R*.65,0],[1,1,1],[0,0,0],g);for(let R=0;R<5;R++){const T=R*2.4,C=Math.sin(T)*u*.48,L=-Math.cos(T)*u*.48,S=1+R*.85;for(const w of[0,Math.PI/3,Math.PI*2/3])e.beam(_,[C+Math.cos(w)*.5,S,L+Math.sin(w)*.5],[C-Math.cos(w)*.5,S,L-Math.sin(w)*.5],.055,g)}}for(let _=0;_<3;_++)e.mesh(hn(u*.72,.09,_*An/3,_*An/3+.72,8),l,[0,.3,0]);Object.assign(t.userData,{bolt:x,gust:g,effect:i.effect}),f=(_,R,T)=>{t.position.set(_.x,_.y??18,_.z),M.visible=_.phase!=="idle",p.rotation.y=T?0:Math.sin(R*.12)*.035,x.visible=!d&&_.phase==="active",g.visible=d&&_.phase==="active",g.rotation.y=-(_.angle??0)+(T?0:Math.sin(R*.4)*.12),h.opacity=T?.6:.2+.6*Math.sin(Math.PI*Bo(_.phaseProgress??0,0,1))}}return t.userData.hazardKind=i.kind,e.finish((d,u,p=!1)=>{if(f(d,u,p),t.userData.phase!==d.phase){t.userData.phase=d.phase;const x=d.phase==="active",g=i.effect==="snow";c.color.set(g?x?"#a94d29":"#ad6e22":x?"#ffae81":"#ffd086"),c.opacity=g?x?.96:.9:x?.72:.6}t.visible=i.kind!=="traffic"||d.phase!=="idle"})}function Jg(){const i=na("Bomb impact warning"),e=i.root,t=i.light("#ff8a61",.78),n=i.light("#ffd2a2",.65),s=i.mesh(hn(1,.055,0,An,32),t),r=i.mesh(hn(1,.035,0,An,28),n);return r.userData.dynamic=!0,s.userData.dynamic=!0,i.box(n,[0,.02,0],[.5,.025,.06],[0,Math.PI/4,0]),i.box(n,[0,.02,0],[.06,.025,.5],[0,Math.PI/4,0]),i.finish((a,o,c=!1)=>{e.position.set(a.x,a.y??18,a.z),e.scale.setScalar(a.r??10);const l=Bo(a.age/Math.max(.1,a.delay),0,1);r.scale.setScalar(c?.62:1-l*.85),t.color.set(a.kind==="bomb"?"#ff8a61":"#ff785b"),t.opacity=a.hit?.24:.78,n.opacity=a.hit?.2:.65})}const Qg=new N(0,1,0),ai=new N,wn=new Et,Ga=new Fe,Rt=i=>{if(!i)return;if(i.userData?.dispose){i.userData.dispose();return}const e=new Set,t=new Set,n=new Set;i.traverse(s=>{s.isInstancedMesh&&s.dispose(),s.geometry&&e.add(s.geometry);for(const r of Array.isArray(s.material)?s.material:s.material?[s.material]:[]){t.add(r);for(const a of Object.values(r))a?.isTexture&&n.add(a)}}),n.forEach(s=>s.dispose()),e.forEach(s=>s.dispose()),t.forEach(s=>s.dispose()),i.removeFromParent()},Va=i=>{const e=i.platform?.path;return!e||e.length<2?0:Math.atan2(e[1].x-e[0].x,-(e[1].z-e[0].z))},Uc=i=>{const e=i.kind==="cargo"?i.fromAngle??0:i.path?.length>1?Math.atan2(i.path[1].x-i.path[0].x,-(i.path[1].z-i.path[0].z)):0,t=i.kind==="cargo"?{x:i.anchor.x+Math.sin(e)*i.arm,z:i.anchor.z-Math.cos(e)*i.arm}:i.path?.[0]??i.center??{x:0,z:0};return{...i,...t,y:18,angle:e,phase:"idle",phaseProgress:0,vx:0,vz:0}},ex=()=>{const i=new Je,e=new yt({color:"#ffc477"}),t=new yt({color:"#45322c"}),n=new at(new Gt(1.9,1.4,.25),e);i.add(n);const s=new at(new Fn(.62,.14,5,16,Math.PI),e);s.position.y=.65,i.add(s);const r=new at(new Ts(.15,10),t);r.position.set(0,.12,.14),i.add(r);const a=new at(new Hi(.12,.33),t);return a.position.set(0,-.11,.14),i.add(a),i.visible=!1,i};class tx{constructor(e,t){this.canvas=e,this.settings=t,this.qualityLevel="high",this.renderSettings={quality:"high",reduceMotion:!!t.reduceMotion},this.cameraTarget=new N,this.lookTarget=new N,this.weatherCenter={x:0,z:0},this.time=0,this.game=null,this.menu=!0,this.selectedPilot="niko",this.selectedAircraft="helicopter",this.shake=0;try{const a=e.getContext("webgl2",{antialias:!0,alpha:!1,powerPreference:"high-performance"});if(!a)throw new Error("WebGL 2 unavailable");this.renderer=new xg({canvas:e,context:a,antialias:!0,alpha:!1,powerPreference:"high-performance"}),this.compatibility=!1}catch{this.renderer=new yg(e),this.compatibility=!0,document.body.classList.add("compatibility")}this.renderer.outputColorSpace=Jt,this.renderer.toneMapping=$o,this.renderer.toneMappingExposure=1.24,this.renderer.shadowMap.enabled=!0,this.renderer.shadowMap.type=Qc,this.scene=new vu,this.scene.background=new Fe("#132438"),this.scene.fog=new sl("#152d45",.0038),this.camera=new sn(47,innerWidth/innerHeight,.2,700),this.camera.position.set(44,45,74),this.look=new N(3,14,0),this.camera.lookAt(this.look);const n=new Ru("#bddff7","#35425a",2.2);this.scene.add(n),this.sun=new nc("#ffbe91",3.5),this.sun.position.set(-65,100,45),this.sun.castShadow=!0,this.sun.shadow.mapSize.set(2048,2048),this.sun.shadow.camera.left=-110,this.sun.shadow.camera.right=110,this.sun.shadow.camera.top=110,this.sun.shadow.camera.bottom=-110,this.sun.shadow.camera.near=5,this.sun.shadow.camera.far=240,this.sun.shadow.bias=-6e-4,this.sun.shadow.normalBias=.12,this.scene.add(this.sun);const s=new nc("#7acbff",1.2);s.position.set(50,35,-50),this.scene.add(s),this.addSky(),this.dynamic=new Je,this.scene.add(this.dynamic),this.enemyModels=new Map,this.pickupModels=new Map,this.mapHazardModels=new Map,this.bombModels=new Map,this.hazardLabels=new Map,this.flightEffects=Yg(),this.scene.add(this.flightEffects),this.helicopter=Pc(un.niko.color),this.scene.add(this.helicopter);const r=new an(4.4,24,14);this.shield=new at(r,new yt({color:"#88e9ff",transparent:!0,opacity:.12,wireframe:!0,depthWrite:!1})),this.scene.add(this.shield),this.shield.visible=!1,this.shadow=new at(new Ts(4.8,32),new yt({color:"#020914",transparent:!0,opacity:.3,depthWrite:!1})),this.shadow.rotation.x=-Math.PI/2,this.scene.add(this.shadow),this.winch=new at(new xt(.034,.034,1,5),new yt({color:"#dae9cf"})),this.scene.add(this.winch),this.winch.visible=!1,this.bulletMesh=new gi(new Gt(.2,.2,1),new yt({color:"#ffffff"}),260),this.bulletMesh.instanceMatrix.setUsage(Zs),this.bulletMesh.frustumCulled=!1,this.bulletMesh.count=0,this.scene.add(this.bulletMesh),this.particles=[],this.particleMesh=new gi(new As(1,0),new yt({color:"#ffffff"}),360),this.particleMesh.instanceMatrix.setUsage(Zs),this.particleMesh.frustumCulled=!1,this.particleMesh.count=0,this.scene.add(this.particleMesh),this.raycaster=new Du,this.aimPlane=new ci(new N(0,1,0),-18),this.screenPoint=new tt,this.radar=document.querySelector("#minimap"),this.rctx=this.radar.getContext("2d"),this.labelLayer=document.querySelector("#world-labels"),this.loadWorld(nt[0]),this.setQuality(t.quality==="low"||t.quality==="auto"&&globalThis.matchMedia?.("(pointer:coarse)").matches?"low":"high"),this.resize(),this.onResize=()=>this.resize(),window.addEventListener("resize",this.onResize)}addSky(){const e=new an(550,24,12),t=new zn({side:qt,depthWrite:!1,uniforms:{top:{value:new Fe("#07111e")},bottom:{value:new Fe("#294762")}},vertexShader:"varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",fragmentShader:"varying vec3 p;uniform vec3 top;uniform vec3 bottom;void main(){float h=clamp(normalize(p).y*1.8,0.,1.);gl_FragColor=vec4(mix(bottom,top,h),1.);}"});this.scene.add(new at(e,t)),this.skyMaterial=t;const n=new at(new an(7,20,16),new yt({color:"#ffd9a8"}));n.position.set(-130,120,-260),this.scene.add(n),this.moon=n;const s=[];for(let a=0;a<200;a++){const o=a*2.399,c=70+a*31%230;s.push(Math.cos(o)*380,c,Math.sin(o)*380)}const r=new Lt;r.setAttribute("position",new ot(s,3)),this.stars=new wu(r,new vh({color:"#a6d4ec",size:.55,sizeAttenuation:!0,transparent:!0,opacity:.55})),this.scene.add(this.stars)}setQuality(e="high"){this.qualityLevel=e==="low"?"low":"high";const t=qs(this.qualityLevel);this.renderSettings.quality=this.qualityLevel,this.renderer.setPixelRatio(this.compatibility?t.compatibilityPixelRatio:Math.min(globalThis.devicePixelRatio||1,t.pixelRatio));const n=t.shadows&&!this.compatibility;return this.renderer.shadowMap.enabled=n,this.sun.castShadow=n,n?this.sun.shadow.needsUpdate=!0:(this.sun.shadow.map?.dispose(),this.sun.shadow.map=null,this.sun.shadow.mapPass?.dispose(),this.sun.shadow.mapPass=null),this.helicopter?.userData.light&&(this.helicopter.userData.light.visible=n),this.particles.length>t.particleLimit&&this.particles.splice(0,this.particles.length-t.particleLimit),this.resize(),this.qualityLevel}resize(){this.width=innerWidth,this.height=innerHeight,this.camera.aspect=this.width/this.height,this.camera.updateProjectionMatrix(),this.renderer.setSize(this.width,this.height,!1)}clearMissionModels(){Rt(this.atmosphere),this.atmosphere=null,this.flightEffects?.userData.reset();for(const e of[this.enemyModels,this.pickupModels,this.mapHazardModels,this.bombModels])e?.forEach(Rt),e?.clear();this.rescueModels?.forEach(e=>{Rt(e.beacon),Rt(e.person),Rt(e.skyhook),Rt(e.vehicle),Rt(e.lock)}),this.rescueModels=[],Rt(this.baseBeacon),this.baseBeacon=null,this.hazardLabels?.clear(),this.particles=[],this.particleMesh&&(this.particleMesh.count=0),this.bulletMesh&&(this.bulletMesh.count=0)}loadWorld(e){this.clearMissionModels(),this.mission=e;const t=e.weather?.kind==="snow",n=t?"#24765d":"#aaf6d0";this.world?.dispose(),this.world=Dg(this.scene,e),this.currentMission=e.index,this.flightEffects?.userData.setWorld(e,this.world),this.atmosphere=Bg(e,{compatibility:this.compatibility}),this.scene.add(this.atmosphere);for(const h of this.enemyModels.values())Rt(h);for(const h of this.pickupModels.values())Rt(h);this.enemyModels.clear(),this.pickupModels.clear(),this.rescueModels?.forEach(h=>{Rt(h.beacon),Rt(h.person),Rt(h.skyhook)}),this.rescueModels=e.sites.map((h,f)=>{const d=Lc(n,5.5);d.position.set(h.x,h.y+.2,h.z),this.dynamic.add(d);const u=Ig();u.position.set(h.x,h.y+.3,h.z),this.dynamic.add(u);const p=h.platform?jg(h.platform.type):null;p&&(p.position.set(h.x,h.y,h.z),p.userData.trackAngle=Va(h),p.rotation.y=-p.userData.trackAngle,this.dynamic.add(p));const x=new Je,g=new at(new Fn(8.4,t?.17:.12,5,36),new yt({color:t?"#1d755f":"#aff8d2"}));x.add(g);const m=new at(new bs(.75,0),new yt({color:t?"#1e624c":"#e1ffed"}));m.position.y=10.5,x.add(m),x.userData.mark=m;const M=new at(new xt(.04,.04,1,4),new yt({color:t?"#38967c":"#b7e5da",transparent:!0,opacity:.6}));M.position.y=-(18-h.y)/2,M.scale.y=Math.max(1,18-h.y),x.add(M),x.userData.tether=M,x.position.set(h.x,18,h.z),x.visible=!1,this.dynamic.add(x);const v=ex();this.dynamic.add(v);const _=[];for(const R of[d,x])R.traverse(T=>{T.material?.color&&_.push({material:T.material,color:T.material.color.clone()})});return{beacon:d,person:u,skyhook:x,vehicle:p,lock:v,markerMaterials:_,locked:!1,site:h,i:f}}),this.baseBeacon&&Rt(this.baseBeacon),this.baseBeacon=Lc(t?"#3d6f9f":"#a9d9ff",7.5),this.baseBeacon.position.set(e.base.x,e.base.y+.2,e.base.z),this.dynamic.add(this.baseBeacon);for(const[h,f]of(e.mapHazards??[]).entries()){const d=f.id??`map-${e.index}-${h}`,u=Dc(f);u.userData.descriptor=f,u.userData.update(Uc(f),0,this.settings.reduceMotion),this.mapHazardModels.set(d,u),this.dynamic.add(u)}this.labelLayer.innerHTML=e.sites.map((h,f)=>`<div class="world-label" data-label="${f}"><b>＋</b> RESCUE ${String(f+1).padStart(2,"0")}</div>`).join("")+'<div class="world-label home" data-label="home"><b>H</b> HOME BASE</div>'+(e.mapHazards??[]).map((h,f)=>`<div class="world-label" data-map-hazard="${h.id??`map-${e.index}-${f}`}" style="color:#ffcc8d;border-color:#ffbd7560" hidden></div>`).join(""),this.labels=[...this.labelLayer.querySelectorAll("[data-label]")],this.hazardLabels=new Map([...this.labelLayer.querySelectorAll("[data-map-hazard]")].map(h=>[h.dataset.mapHazard,h])),this.particles=[];const s={harbor:["#132438","#152d45","#ffbe91",1.24],canal:["#101e35","#14283e","#afc6ff",1.28],islands:["#182439","#1b3045","#c5b8ea",1.25],canyon:["#2b2837","#54413f","#ffd1a0",1.28],snow:["#223449","#526577","#e0f2ff",1.22],citadel:["#374650","#7d8585","#ffe1b2",1.3],rain:["#122a39","#294c59","#a8d6eb",1.13],wildfire:["#271e27","#694638","#ffc38c",1.2],glacier:["#203b51","#7891a1","#e1f6ff",1.16],volcano:["#281c2c","#62413e","#ffb795",1.15]},[r,a,o,c]=s[e.mapKind]||s.harbor;this.scene.background.set(r),this.scene.fog.color.set(a),this.sun.color.set(o),this.renderer.toneMappingExposure=c;const l={canyon:["#201c2c","#78544c",.3],snow:["#102b45","#638b9f",.12],citadel:["#27374f","#b89985",.08],rain:["#0c1d2a","#365865",0],wildfire:["#251d29","#92513b",0],glacier:["#17334c","#9bb8c5",.05],volcano:["#201528","#9b523d",0]}[e.mapKind]||["#07111e","#294762",.55];this.scene.fog.density=e.weather?.kind==="snow"?.0047:e.weather?.kind==="rain"?.0046:.0038,this.scene.userData.backgroundPalette={skyTop:l[0],skyBottom:l[1],waterTop:e.mapKind==="rain"?"#153342":"#102b40",waterBottom:e.mapKind==="rain"?"#234a53":"#163b4b"},this.skyMaterial.uniforms.top.value.set(l[0]),this.skyMaterial.uniforms.bottom.value.set(l[1]),this.stars.material.opacity=l[2],this.moon.material.color.set(e.mapKind==="citadel"?"#ffe6b8":"#ffd9a8")}setAircraft(e=this.selectedAircraft,t=this.selectedPilot){this.selectedAircraft===e&&this.selectedPilot===t||(this.selectedAircraft=e,this.selectedPilot=t,Rt(this.helicopter),this.helicopter=e==="airplane"?Ng(un[t].color):Pc(un[t].color),this.scene.add(this.helicopter),this.flightEffects?.userData.reset(),this.helicopter.userData.light&&(this.helicopter.userData.light.visible=qs(this.qualityLevel).shadows&&!this.compatibility))}setPilot(e){this.setAircraft(this.selectedAircraft,e)}setGame(e){this.flightEffects?.userData.reset(),this.game=e,this.menu=!1,this.currentMission!==e.stage&&this.loadWorld(e.mission),this.setAircraft(e.aircraft,e.pilot),e.setObstacles(this.world.obstacles),this.helicopter.position.set(e.player.x,e.player.y,e.player.z),this.camera.position.set(e.player.x,e.player.y+66,e.player.z+59),this.look.set(e.player.x,6,e.player.z-10),this.helicopter.scale.setScalar(1),this.helicopter.visible=!0,this.shake=0,this.frozenTime=null}setMenu(e,t=0,n=this.selectedAircraft){this.flightEffects?.userData.reset(),this.menu=!0,this.game=null,this.setAircraft(n,e),this.currentMission!==t&&this.loadWorld(nt[t]),this.helicopter.visible=!0,this.enemyModels.forEach(s=>s.visible=!1),this.pickupModels.forEach(s=>s.visible=!1),this.bombModels.forEach(s=>s.visible=!1),this.labels.forEach(s=>s.hidden=!0),this.hazardLabels.forEach(s=>s.hidden=!0),this.shield.visible=!1,this.winch.visible=!1,this.bulletMesh.count=0,this.particles=[],this.shadow.visible=!0}aimAt(e,t){this.screenPoint.set(e/this.width*2-1,-t/this.height*2+1),this.raycaster.setFromCamera(this.screenPoint,this.camera);const n=this.raycaster.ray.intersectPlane(this.aimPlane,new N);return n?{x:n.x,z:n.z}:null}project(e,t,n){return ai.set(e,t,n).project(this.camera),{x:(ai.x*.5+.5)*this.width,y:(-.5*ai.y+.5)*this.height,visible:ai.z<1&&ai.z>0}}burst({x:e,z:t,y:n=18,big:s=!1},r="explosion"){const a=qs(this.qualityLevel),o=this.settings.reduceMotion?r==="rescue"?10:12:r==="rescue"?30:s?65:28,c=Math.max(4,Math.round(o*a.burstScale));for(let l=0;l<c;l++){const h=Math.random()*Math.PI*2,f=(s?18:10)*(.3+Math.random()),d=.3+Math.random()*(s?1.3:.7);this.particles.push({x:e,y:n,z:t,vx:Math.cos(h)*f,vy:r==="rescue"?5+Math.random()*8:Math.random()*9-2,vz:Math.sin(h)*f,life:d,max:d,size:r==="rescue"?.18:.25+Math.random()*.6,color:r==="rescue"?"#b0ffdb":r==="hit"?"#ff654a":Math.random()>.4?"#ffbe63":"#ff7751"})}this.particles.length>a.particleLimit&&this.particles.splice(0,this.particles.length-a.particleLimit),!this.settings.reduceMotion&&r!=="rescue"&&(this.shake=Math.max(this.shake,s?.65:.22))}event(e){["explosion","hit"].includes(e.type)&&this.burst(e,e.type),(e.type==="rescue"||e.type==="pickup")&&this.burst({...e,y:18},"rescue")}update(e,t){if(this.disposed)return;t=this.menu?t:this.game?.time??0;const n=this.menu||this.game?.state==="playing"?e:0;this.time=t,this.world.update(n,t);const s=this.game?.player;if(this.menu){const r=this.width/this.height>1.2,a=this.cameraTarget.set(r?36:31,r?42:49,r?64:70);this.camera.position.lerp(a,1-Math.exp(-e*3)),this.look.lerp(this.lookTarget.set(r?-1:0,r?13:8,0),1-Math.exp(-e*3)),this.helicopter.position.set(r?21:18,24+(this.settings.reduceMotion?0:Math.sin(t*1.2)*.35),9),this.helicopter.rotation.set(this.settings.reduceMotion?0:.035*Math.sin(t),-1.05+(this.settings.reduceMotion?0:Math.sin(t*.22)*.12),this.selectedAircraft==="airplane"?-.12:-.045),this.helicopter.scale.setScalar((r?2.25:1.8)*(this.selectedAircraft==="airplane"?.9:1)),this.shadow.position.set(this.helicopter.position.x,1.08,this.helicopter.position.z),this.shadow.scale.setScalar(2),this.updateRescueModels(null,t),this.mapHazardModels.forEach(o=>o.userData.update(Uc(o.userData.descriptor),0,!0)),this.baseBeacon.visible=!1}else if(s){const r=t,a=this.width/this.height<1?80:65,o=this.cameraTarget.set(s.x+s.vx*.18,18+a,s.z+61+s.vz*.1);this.camera.position.lerp(o,1-Math.exp(-e*5)),this.look.lerp(this.lookTarget.set(s.x+s.vx*.24,5,s.z-8+s.vz*.1),1-Math.exp(-e*7));const c=this.game.hoverTarget,l=c&&Math.hypot(s.vx-(c.vx||0),s.vz-(c.vz||0))<8?Math.max(17,c.y+8):18;this.helicopter.position.set(s.x,Is(this.helicopter.position.y,l+(this.settings.reduceMotion?0:Math.sin(r*3)*.1),Math.min(1,n*5)),s.z);const h=s.vx*Math.sin(s.angle)-s.vz*Math.cos(s.angle),f=s.vx*Math.cos(s.angle)+s.vz*Math.sin(s.angle),d=this.game.aircraft==="airplane";if(this.helicopter.rotation.set(d?-.025+((s.throttle||1)-1)*-.06:qe(-h*.007,-.25,.25),-s.angle,d?-(s.bank||0):qe(-f*.009,-.3,.3),"YXZ"),this.helicopter.scale.setScalar(1),this.helicopter.visible=!0,this.shadow.position.set(s.x,1.08,s.z),this.shadow.scale.setScalar(1),this.shield.visible=s.shield>0||s.invulnerable>0,this.shield.position.copy(this.helicopter.position),this.shield.rotation.y=this.settings.reduceMotion?0:t*.25,this.shield.material.opacity=s.shield>0?.1:.075,this.winch.visible=!!c&&c.progress>0,this.winch.visible){const u=c.progress,p=this.helicopter.position.y-.7,x=Is(c.x,s.x,u),g=Is(c.z,s.z,u),m=Math.min(p-.1,c.y+1.7+u*(this.helicopter.position.y-c.y-2.5));ai.set(x-s.x,m-p,g-s.z),this.winch.position.set((s.x+x)/2,(p+m)/2,(s.z+g)/2),this.winch.scale.y=ai.length(),this.winch.quaternion.setFromUnitVectors(Qg,ai.normalize())}this.updateRescueModels(s,t),this.baseBeacon.visible=!0,this.baseBeacon.scale.setScalar(this.settings.reduceMotion?1:1+Math.sin(t*1.8)*.025),this.updateEntities(n,t)}this.helicopter.userData.rotor&&(this.helicopter.userData.rotor.rotation.y=t*(s?.boosting?72:54)),this.helicopter.userData.tailRotor&&(this.helicopter.userData.tailRotor.rotation.x=t*70),this.helicopter.userData.propeller&&(this.helicopter.userData.propeller.rotation.z=t*(s?.boosting?100:72)),this.shake=this.settings.reduceMotion?0:Math.max(0,this.shake-e*1.6),this.camera.lookAt(this.look),this.shake&&(this.camera.position.x+=(Math.random()-.5)*this.shake,this.camera.position.y+=(Math.random()-.5)*this.shake),this.camera.updateMatrixWorld(),!this.menu&&s&&(this.updateLabels(),this.drawRadar()),this.updateParticles(n),this.renderSettings.reduceMotion=!!this.settings.reduceMotion,this.flightEffects.userData.update(this.game,this.helicopter,t,n,this.renderSettings),this.atmosphere?.userData.update(t,this.menu?this.weatherCenter:s,this.renderSettings),this.renderer.render(this.scene,this.camera)}updateRescueModels(e,t){const n=this.game?.aircraft==="airplane",s=this.settings.reduceMotion;this.rescueModels.forEach((r,a)=>{const o=this.game?.rescues[a]??r.site,c=!this.game||o.status==="waiting",l=!!this.game?.isRescueLocked?.(o);if(r.locked!==l){r.locked=l;for(const p of r.markerMaterials)l?p.material.color.set(this.mission.weather?.kind==="snow"?"#b36c24":"#ffc477"):p.material.color.copy(p.color)}r.beacon.userData.diamond.visible=!l,r.skyhook.userData.mark.visible=!l,r.lock.visible=!this.menu&&c&&l,r.lock.position.set(o.x,n?18:o.y+6.4,o.z),r.lock.quaternion.copy(this.camera.quaternion),r.lock.scale.setScalar(n?1.5:1.2);const h=r.site.platform?.type==="train"||r.site.platform?.type==="convoy"&&!r.site.platform.loop,f=h?Va(r.site):o.angle??Va(r.site);r.vehicle&&(r.vehicle.visible=!0,r.vehicle.position.set(o.x,o.y,o.z),r.vehicle.rotation.y=-f,r.vehicle.userData.update(o,t,s)),r.beacon.position.set(o.x,o.y+.2,o.z),r.beacon.visible=!this.menu&&c,r.beacon.scale.setScalar(s?1:1+Math.sin(t*2+a)*.025);const d=e&&!n&&c?o.progress??0:0;r.person.position.set(e?Is(o.x,e.x,d):o.x,o.y+.3+d*(this.helicopter.position.y-o.y-2.5),e?Is(o.z,e.z,d):o.z),r.person.visible=c,r.person.userData.arm&&(r.person.userData.arm.rotation.z=s?0:Math.sin(t*4+a)*.16),r.skyhook.position.set(o.x,18,o.z),r.skyhook.visible=!this.menu&&n&&c,e&&r.skyhook.visible&&(r.skyhook.rotation.y=Math.atan2(e.x-o.x,e.z-o.z));const u=Math.max(.1,18-o.y);r.skyhook.userData.tether.scale.y=u,r.skyhook.userData.tether.position.y=-u/2})}updateEntities(e,t){const n=this.game,s=new Set;for(const c of n.enemies){if(c.dead)continue;s.add(c.id);let l=this.enemyModels.get(c.id);l&&l.userData.enemyType!==c.type&&(Rt(l),l=null),l||(l=Zg(c.type),l.userData.baseScale=l.scale.x,this.enemyModels.set(c.id,l),this.dynamic.add(l)),l.visible=!0,l.position.set(c.x,c.y+(this.settings.reduceMotion?0:Math.sin(t*2+c.id)*.16),c.z),l.rotation.y=-c.angle,l.rotation.z=this.settings.reduceMotion||c.type==="shield"?0:Math.sin(t+c.id)*.04,l.scale.setScalar(l.userData.baseScale*(c.flash>0&&c.type!=="shield"?1.05:1)),l.userData.rotor&&(l.userData.rotor.rotation.y=t*45),l.userData.rotors&&l.userData.rotors.forEach((h,f)=>h.rotation.y=t*(f%2?-50:50)),l.userData.update?.(c,t,this.settings.reduceMotion),l.traverse(h=>{h.userData?.warningLight&&h.material&&h.material.color.set(c.warning>0?"#fff5c7":"#ff674b")})}for(const[c,l]of this.enemyModels)s.has(c)||(Rt(l),this.enemyModels.delete(c));const r=new Set;for(const c of n.pickups){r.add(c.id);let l=this.pickupModels.get(c.id);if(!l){l=new Je;const h=new at(new bs(1.3,0),new bn({color:c.kind==="repair"?"#a7f4d3":"#ffb175",emissive:c.kind==="repair"?"#50e5b0":"#ff8952",emissiveIntensity:.75,roughness:.3}));l.add(h);const f=new at(new Fn(2.1,.035,4,24),new yt({color:c.kind==="repair"?"#a7f4d3":"#ffb175"}));f.rotation.x=Math.PI/2,l.add(f),this.pickupModels.set(c.id,l),this.dynamic.add(l)}l.position.set(c.x,18+(this.settings.reduceMotion?0:Math.sin(t*3+c.id)*.35),c.z),l.rotation.y=this.settings.reduceMotion?0:t*1.1,l.visible=this.settings.reduceMotion||c.life>4||Math.sin(t*6)>0}for(const[c,l]of this.pickupModels)r.has(c)||(Rt(l),this.pickupModels.delete(c));let a=0;for(const c of n.shots){if(a>=260)break;wn.position.set(c.x,c.y,c.z),wn.rotation.set(0,-c.angle,0),wn.scale.set(c.rocket?3:c.enemy?2.2:1,c.rocket?3:c.enemy?2:1,c.rocket?2.8:c.enemy?1.9:3.2),wn.updateMatrix(),this.bulletMesh.setMatrixAt(a,wn.matrix),this.bulletMesh.setColorAt(a,Ga.set(c.enemy?"#ff9469":c.rocket?"#ffd49c":"#c9fff1")),a++}this.bulletMesh.count=a,this.bulletMesh.instanceMatrix.needsUpdate=!0,this.bulletMesh.instanceColor&&(this.bulletMesh.instanceColor.needsUpdate=!0);const o=new Set;for(const[c,l]of(n.hazards??[]).entries()){const h=l.id??c;o.add(h);let f=this.bombModels.get(h);f||(f=Jg(),this.bombModels.set(h,f),this.dynamic.add(f)),f.visible=!0,f.userData.update(l,t,this.settings.reduceMotion)}for(const[c,l]of this.bombModels)o.has(c)||(Rt(l),this.bombModels.delete(c));for(const[c,l]of(n.mapHazards??[]).entries()){const h=l.id??`map-${n.stage}-${c}`;let f=this.mapHazardModels.get(h);f||(f=Dc(l),f.userData.descriptor=l,this.mapHazardModels.set(h,f),this.dynamic.add(f)),f.userData.update(l,t,this.settings.reduceMotion)}}updateParticles(e){let t=0;for(let n=0;n<this.particles.length;n++){const s=this.particles[n];s.life-=e,!(s.life<=0)&&(this.particles[t]=s,s.x+=s.vx*e,s.y+=s.vy*e,s.z+=s.vz*e,s.vy-=e*(s.gravity??6),wn.position.set(s.x,s.y,s.z),wn.rotation.set(s.life*3,s.x,s.z),wn.scale.setScalar(s.size*Math.min(1,s.life*4)),wn.updateMatrix(),this.particleMesh.setMatrixAt(t,wn.matrix),Ga.set(s.color).multiplyScalar(.55+.45*s.life/s.max),this.particleMesh.setColorAt(t,Ga),t++)}this.particles.length=t,this.particleMesh.count=t,this.particleMesh.instanceMatrix.needsUpdate=!0,this.particleMesh.instanceColor&&(this.particleMesh.instanceColor.needsUpdate=!0)}updateLabels(){const e=this.game,t=document.querySelector("#boss-hud"),n=t&&!t.hidden?t.getBoundingClientRect().bottom+12:0;this.labels.forEach((f,d)=>{const u=d===e.rescues.length,p=u?e.mission.base:e.rescues[d],x=this.project(p.x,u?(p.y||1)+4:e.aircraft==="airplane"?29:(p.y||1)+4,p.z),g=(u||p.status==="waiting")&&x.visible&&x.x>45&&x.x<this.width-45&&x.y>Math.max(145,n)&&x.y<this.height-180,m=!u&&e.isRescueLocked(p),M=e.aircraft+":"+(p.platform?.type??"roof")+":"+m;!u&&f.dataset.mode!==M&&(f.dataset.mode=M,f.classList.toggle("rescue-locked",m),f.innerHTML=m?"<b>▣</b> LOCKED · DEFEAT BOSS":`<b>${e.aircraft==="airplane"?"◎":"＋"}</b> ${e.aircraft==="airplane"?"SKYHOOK":"RESCUE"} ${String(d+1).padStart(2,"0")}${p.platform?" · "+p.platform.type.toUpperCase():""}`),f.hidden=!g,g&&(f.style.transform=`translate(${x.x}px,${x.y}px) translate(-50%,-100%)`)}),this.hazardLabels.forEach(f=>f.hidden=!0);for(const f of e.mapHazards??[]){const d=this.hazardLabels.get(f.id);if(!d||f.phase==="idle")continue;const u=this.project(f.x,(f.y??18)+(f.kind==="storm"?16:6),f.z);if(!u.visible||u.x<50||u.x>this.width-50||u.y<Math.max(170,n)||u.y>this.height-185)continue;const p=f.phase==="warning"?`${f.label} · ${Math.max(0,f.warningRemaining??0).toFixed(1)}s`:f.activeLabel||(f.kind==="storm"?"LIGHTNING":f.label);d.textContent!==p&&(d.textContent=p),d.hidden=!1,d.style.transform=`translate(${u.x}px,${u.y}px) translate(-50%,-100%)`}const s=this.width<=700&&document.querySelector("#hud")?.classList.contains("has-flight-warning"),r=document.querySelector("#toast")?.classList.contains("visible"),a=Math.max(110,Math.min(Math.max(n,s?r?250:190:155),this.height-190)),o=e.target,c=this.project(o.x,18,o.z),l=document.querySelector("#target-pointer"),h=c.x<80||c.x>this.width-100||c.y<a+5||c.y>this.height-185;if(l.classList.toggle("boss-target",o.type==="boss"),l.classList.toggle("rescue-locked",e.isRescueLocked(o)),l.hidden=!h,h){const f=qe(c.x,55,this.width-140),d=qe(c.y,a,this.height-185);l.style.left=`${f}px`,l.style.top=`${d}px`;const u=Math.atan2(c.y-this.height/2,c.x-this.width/2)+Math.PI/2;l.firstElementChild.style.transform=`rotate(${u}rad)`,l.lastElementChild.textContent=`${o.type==="boss"?(e.mission.bossName||"BOSS").toUpperCase():e.finalRescueLocked?"RESCUE LOCKED":e.rescuedCount===e.totalRescues?"HOME":e.aircraft==="airplane"?"SKYHOOK":"RESCUE"} · ${Math.round(je(e.player,o))} M`}}drawRadar(){const e=this.rctx,t=this.radar.width,n=this.radar.height,s=this.game,r=h=>(h+113)/226*t,a=h=>(h+95)/184*n;e.clearRect(0,0,t,n),e.fillStyle="#0d2535";const o=this.world.radarLand||[{x:0,z:-5,w:200,d:160}];for(const h of o)e.fillRect(r(h.x-h.w/2),a(h.z-h.d/2),h.w/226*t,h.d/184*n);e.strokeStyle="#86c7d22c",e.lineWidth=1;for(const h of this.world.roads?.segments||[])e.beginPath(),e.moveTo(r(h.x1),a(h.z1)),e.lineTo(r(h.x2),a(h.z2)),e.stroke();for(const h of this.world.obstacles)h.h>18&&(e.fillStyle="#a1bac43c",e.fillRect(r(h.x-h.w/2),a(h.z-h.d/2),h.w/226*t,h.d/184*n));for(const h of s.mapHazards??[])h.phase!=="idle"&&(e.save(),e.strokeStyle=h.phase==="active"?"#ffad82":"#ffd38a",e.fillStyle=e.strokeStyle,e.lineWidth=1.3,h.kind==="traffic"&&h.path?.length>1&&(e.globalAlpha=.4,e.beginPath(),e.moveTo(r(h.path[0].x),a(h.path[0].z)),e.lineTo(r(h.path[1].x),a(h.path[1].z)),e.stroke()),e.globalAlpha=.65,e.beginPath(),e.arc(r(h.x),a(h.z),Math.max(2,h.r/226*t),0,Math.PI*2),e.stroke(),e.globalAlpha=.09,e.fill(),e.restore());const c=s.mission.base;e.strokeStyle="#a5d7ff",e.strokeRect(r(c.x)-4,a(c.z)-4,8,8);for(const h of s.rescues)if(h.status==="waiting"){const f=s.isRescueLocked(h);e.fillStyle=f?"#ffc477":"#b0f9d0",f?(e.strokeStyle="#ffc477",e.lineWidth=1.2,e.strokeRect(r(h.x)-3,a(h.z)-4.5,6,4),e.fillRect(r(h.x)-4,a(h.z)-1,8,6)):(e.beginPath(),e.arc(r(h.x),a(h.z),3.1,0,Math.PI*2),e.fill()),h===s.target&&(e.strokeStyle=f?"#ffc47788":"#b0f9d055",e.beginPath(),e.arc(r(h.x),a(h.z),6+(this.settings.reduceMotion?0:Math.sin(this.time*3)),0,Math.PI*2),e.stroke())}for(const h of s.enemies)h.dead||(e.fillStyle=h.type==="boss"?"#ffb782":h.type==="shield"?"#96c9ff":h.type==="bomber"?"#f0c579":"#f68f72",e.beginPath(),e.arc(r(h.x),a(h.z),h.type==="boss"?4:1.8,0,Math.PI*2),e.fill(),h===s.target&&(e.strokeStyle="#ffb782",e.beginPath(),e.arc(r(h.x),a(h.z),7,0,Math.PI*2),e.stroke()));const l=s.player;e.save(),e.translate(r(l.x),a(l.z)),e.rotate(l.angle),e.fillStyle="#ffffff",e.beginPath(),e.moveTo(0,-5),e.lineTo(-3.5,4),e.lineTo(0,2),e.lineTo(3.5,4),e.closePath(),e.fill(),e.restore()}restoreGraphics(){if(this.disposed||this.renderer.getContext?.()?.isContextLost?.())return!1;const e=this.game,t=this.menu,n=this.mission||nt[this.currentMission||0];return this.renderer.resetState?.(),this.sun.shadow.map?.dispose(),this.sun.shadow.map=null,this.sun.shadow.mapPass?.dispose(),this.sun.shadow.mapPass=null,this.loadWorld(n),this.setQuality(this.qualityLevel),e&&!t?this.setGame(e):this.setMenu(this.selectedPilot,n.index,this.selectedAircraft),!0}dispose(){this.disposed||(this.disposed=!0,window.removeEventListener("resize",this.onResize),this.clearMissionModels(),this.world?.dispose(),this.world=null,Rt(this.flightEffects),this.flightEffects=null,Rt(this.helicopter),Rt(this.scene),this.scene.clear(),this.renderer.dispose(),this.labelLayer.innerHTML="")}}const Nc=.12,zc=["fire","rocket","boost","shield"],Ri=()=>({fire:!1,rocket:!1,shield:!1}),Nr=(i,e)=>{if(e!=null)try{i?.hasPointerCapture?.(e)&&i.releasePointerCapture(e)}catch{}};class nx{constructor(e,{onPause:t,onSound:n,onInteraction:s,onModeChange:r}={}){this.canvas=e,this.keys=new Set,this.queued=Ri(),this.mouseQueued=Ri(),this.mouse={x:innerWidth*.65,y:innerHeight*.45,active:!1,fire:!1,rocket:!1},this.touch={x:0,z:0,fire:!1,rocket:!1,shield:!1,boost:!1},this.enabled=!1,this.coarse=!1,this.onInteraction=s,this.onModeChange=r,this.stickId=null,this.mousePointerId=null,this.actionPointers=new Map(zc.map(p=>[p,new Set])),this.actionButtons=new Map,this.touchQueued=new Map(["fire","rocket","shield"].map(p=>[p,new Set])),this.modeInitialized=!1,this.modeNotificationPending=!1;const a=new Set(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space","ShiftLeft","ShiftRight","KeyQ","KeyE"]);window.addEventListener("keydown",p=>{if(!["INPUT","SELECT","TEXTAREA"].includes(p.target?.tagName)){if(this.setTouch(!1),p.code==="Escape"||p.code==="KeyP"){p.repeat||t?.(),p.preventDefault();return}p.code==="KeyM"&&!p.repeat&&n?.(),this.enabled&&(a.has(p.code)&&p.preventDefault(),p.repeat||(p.code==="KeyE"&&(this.queued.rocket=!0),p.code==="KeyQ"&&(this.queued.shield=!0),p.code==="Space"&&(this.queued.fire=!0)),this.keys.add(p.code))}}),window.addEventListener("keyup",p=>this.keys.delete(p.code)),window.addEventListener("blur",()=>this.reset()),window.addEventListener("pointerdown",p=>{p.pointerType&&this.setTouch(p.pointerType==="touch")}),window.addEventListener("pointermove",p=>{(p.pointerType==="mouse"||p.pointerType==="pen")&&this.setTouch(!1)});const o=p=>{const x=this.enabled&&!!(p.buttons&1),g=this.enabled&&!!(p.buttons&2);x&&!this.mouse.fire&&(this.mouseQueued.fire=!0),g&&!this.mouse.rocket&&(this.mouseQueued.rocket=!0),this.mouse.fire=x,this.mouse.rocket=g,p.buttons||(this.mousePointerId=null)},c=p=>{!this.enabled||p.sourceCapabilities?.firesTouchEvents||(this.setTouch(!1),this.mouse.x=p.clientX,this.mouse.y=p.clientY,this.mouse.active=!0,o(p),p.button===0&&(this.mouseQueued.fire=!0),p.button===2&&(this.mouseQueued.rocket=!0))};e.addEventListener("pointermove",p=>{p.pointerType!=="touch"&&(this.setTouch(!1),this.mouse.x=p.clientX,this.mouse.y=p.clientY,this.mouse.active=!0,this.enabled&&o(p))}),e.addEventListener("pointerdown",p=>{if(this.enabled){if(s?.(),p.preventDefault(),p.pointerType==="touch"){this.setTouch(!0);return}this.mousePointerId=p.pointerId,e.setPointerCapture(p.pointerId),c(p)}}),window.addEventListener("pointerup",p=>{p.pointerType!=="touch"&&o(p)}),e.addEventListener("mousedown",c),window.addEventListener("mouseup",p=>{p.sourceCapabilities?.firesTouchEvents||o(p)});const l=p=>{p.pointerType==="touch"||p.pointerId!==this.mousePointerId||(this.mousePointerId=null,this.mouse.fire=this.mouse.rocket=!1,this.mouseQueued=Ri(),Nr(e,p.pointerId))};e.addEventListener("pointercancel",l),e.addEventListener("lostpointercapture",l),e.addEventListener("contextmenu",p=>p.preventDefault()),this.setTouch(matchMedia("(pointer:coarse)").matches);const h=document.querySelector("#touch-stick"),f=h.firstElementChild;this.stick=h,this.knob=f;const d=p=>{const x=h.getBoundingClientRect(),g=Math.max(1,x.width*.36);let m=(p.clientX-x.left-x.width/2)/g,M=(p.clientY-x.top-(x.height??x.width)/2)/g;const v=Math.hypot(m,M),_=Math.max(0,(Math.min(1,v)-Nc)/(1-Nc)),R=_*_*(3-2*_),T=v?R/v:0;m*=T,M*=T,this.touch.x=m,this.touch.z=M,f.style.transform=`translate(${m*g}px,${M*g}px)`};h.addEventListener("pointerdown",p=>{this.enabled&&(p.preventDefault(),this.stickId===null&&(s?.(),this.setTouch(!0),this.stickId=p.pointerId,h.setPointerCapture(p.pointerId),d(p)))}),h.addEventListener("pointermove",p=>{this.enabled&&p.pointerId===this.stickId&&(this.setTouch(!0),d(p))});const u=p=>{p.pointerId===this.stickId&&(this.stickId=null,this.touch.x=this.touch.z=0,f.style.transform="",Nr(h,p.pointerId))};for(const p of["pointerup","pointercancel","lostpointercapture"])h.addEventListener(p,u);for(const p of zc){const x=document.querySelector(`#touch-${p}`),g=this.actionPointers.get(p);this.actionButtons.set(p,x),x.addEventListener("pointerdown",M=>{this.enabled&&(M.preventDefault(),s?.(),this.setTouch(!0),g.add(M.pointerId),x.setPointerCapture(M.pointerId),this.touch[p]=!0,this.touchQueued.get(p)?.add(M.pointerId))});const m=M=>{g.delete(M.pointerId)&&(M.type!=="pointerup"&&this.touchQueued.get(p)?.delete(M.pointerId),this.touch[p]=g.size>0,Nr(x,M.pointerId))};for(const M of["pointerup","pointercancel","lostpointercapture"])x.addEventListener(M,m)}}setTouch(e){e=!!e,!(this.modeInitialized&&this.coarse===e)&&(this.modeInitialized=!0,this.coarse=e,document.body.classList.toggle("touch",e),!this.modeNotificationPending&&(this.modeNotificationPending=!0,queueMicrotask(()=>{this.modeNotificationPending=!1,this.onModeChange?.(this.coarse)})))}reset(){const e=[[this.canvas,this.mousePointerId],[this.stick,this.stickId]];for(const[t,n]of this.actionPointers){for(const s of n)e.push([this.actionButtons.get(t),s]);n.clear()}this.queued=Ri(),this.mouseQueued=Ri();for(const t of this.touchQueued.values())t.clear();this.stickId=this.mousePointerId=null,this.keys.clear(),this.mouse.fire=this.mouse.rocket=!1,Object.assign(this.touch,{x:0,z:0,fire:!1,rocket:!1,shield:!1,boost:!1}),this.knob&&(this.knob.style.transform="");for(const[t,n]of e)Nr(t,n)}setEnabled(e){this.enabled=e,e||this.reset()}sample(e){if(!this.enabled)return{};const t=this.keys,n=this.queued;for(const s of Object.keys(n))n[s]=n[s]||this.mouseQueued[s]||this.touchQueued.get(s).size>0;this.queued=Ri(),this.mouseQueued=Ri();for(const s of this.touchQueued.values())s.clear();return{moveX:(t.has("KeyD")||t.has("ArrowRight")?1:0)-(t.has("KeyA")||t.has("ArrowLeft")?1:0)+this.touch.x,moveZ:(t.has("KeyS")||t.has("ArrowDown")?1:0)-(t.has("KeyW")||t.has("ArrowUp")?1:0)+this.touch.z,firing:n.fire||this.mouse.fire||t.has("Space")||this.touch.fire,rocket:n.rocket||this.mouse.rocket||t.has("KeyE")||this.touch.rocket,shield:n.shield||t.has("KeyQ")||this.touch.shield,boost:t.has("ShiftLeft")||t.has("ShiftRight")||this.touch.boost,aimX:this.mouse.active&&!this.coarse?e?.x:void 0,aimZ:this.mouse.active&&!this.coarse?e?.z:void 0,aimActive:this.mouse.active&&!this.coarse,autoAim:t.has("Space")||this.coarse}}}const Tn=(i,e=0,t=1)=>Math.min(t,Math.max(e,Number.isFinite(i)?i:e)),oi=i=>440*2**((i-69)/12),zr=1e-4,Fc=60/94/2,Wa={rain:{wind:.11,cutoff:700,detail:.12,detailHz:3600,crackle:0,gust:.015,rate:.13},snow:{wind:.2,cutoff:480,detail:.018,detailHz:1200,crackle:0,gust:.034,rate:.065},embers:{wind:.15,cutoff:260,detail:.01,detailHz:1400,crackle:.17,gust:.02,rate:.1},ash:{wind:.18,cutoff:330,detail:.045,detailHz:1550,crackle:.06,gust:.032,rate:.085}};class ix{constructor(){this.context=null,this.unlocked=!1,this.muted=!1,this.musicEnabled=!0,this.paused=!1,this.aircraft="helicopter",this._aircraftBlend=0,this.intensity=0,this._intensity=0,this._disposed=!1,this._hidden=typeof document<"u"&&document.hidden,this._rotorState={speed:0,boost:!1,active:!1},this._rotorNodes=[],this._weatherState={kind:"none",intensity:0,active:!1},this._weatherNodes=[],this._weatherBuffer=null,this._voices=new Set,this._lastSound=new Map,this._nextStepTime=0,this._step=0,this._resumeAttempt=null,this._resumeAfter=0,this._noiseBuffer=null,this._visibilityHandler=()=>{this._hidden=document.hidden,this._syncOutput(),this._hidden?this._stopVoices():(this._resetMusicClock(),this._resumeIfAllowed())},typeof document<"u"&&document.addEventListener("visibilitychange",this._visibilityHandler)}async unlock(){if(this._disposed)return!1;try{if(!this.context){const s=globalThis.AudioContext||globalThis.webkitAudioContext;if(!s)return!1;this.context=new s({latencyHint:"interactive"}),this._createGraph()}const e=this.context,t=e.state!=="running"?e.resume():Promise.resolve(),n=e.createBufferSource();return n.buffer=e.createBuffer(1,1,e.sampleRate),n.connect(this.master),n.onended=()=>n.disconnect(),n.start(),await t,this._disposed||e.state==="closed"?!1:(this.unlocked=e.state==="running",this._resetMusicClock(),this._syncOutput(),this.unlocked)}catch{return!1}}_createGraph(){const e=this.context;this.master=e.createGain(),this.master.gain.value=0,this.compressor=e.createDynamicsCompressor(),this.compressor.threshold.value=-19,this.compressor.knee.value=12,this.compressor.ratio.value=5,this.compressor.attack.value=.006,this.compressor.release.value=.2,this.effectsBus=e.createGain(),this.effectsBus.gain.value=.68,this.musicBus=e.createGain(),this.musicBus.gain.value=.18,this.rotorBus=e.createGain(),this.rotorBus.gain.value=0,this.weatherBus=e.createGain(),this.weatherBus.gain.value=0,this.effectsBus.connect(this.master),this.musicBus.connect(this.master),this.rotorBus.connect(this.master),this.weatherBus.connect(this.effectsBus),this.master.connect(this.compressor),this.compressor.connect(e.destination);const t=e.sampleRate*2;this._noiseBuffer=e.createBuffer(1,t,e.sampleRate);const n=this._noiseBuffer.getChannelData(0);let s=0;for(let r=0;r<t;r++){const a=Math.random()*2-1;s=(s+.035*a)/1.035,n[r]=a*.66+s*2.8}this._createRotor(),this._createWeather(),e.onstatechange=()=>{this._disposed||(e.state==="running"?(this._resetMusicClock(),this._syncOutput()):(this._stopVoices(),this._resetMusicClock()))}}_createRotor(){const e=this.context,t=e.createOscillator();t.type="triangle",t.frequency.value=48;const n=e.createOscillator();n.type="sine",n.frequency.value=24;const s=e.createGain();s.gain.value=.13;const r=e.createGain();r.gain.value=.12;const a=e.createOscillator();a.type="sine",a.frequency.value=16;const o=e.createGain();o.gain.value=.065,a.connect(o),o.connect(s.gain),t.connect(s).connect(this.rotorBus),n.connect(r).connect(this.rotorBus);const c=e.createBufferSource();c.buffer=this._noiseBuffer,c.loop=!0;const l=e.createBiquadFilter();l.type="lowpass",l.frequency.value=460,l.Q.value=.5;const h=e.createGain();h.gain.value=.035,c.connect(l).connect(h).connect(this.rotorBus),t.start(),n.start(),a.start(),c.start(),this._rotor={body:t,sub:n,bodyGain:s,subGain:r,blade:a,bladeDepth:o,air:c,airFilter:l,airGain:h},this._rotorNodes=[t,n,s,r,a,o,c,l,h]}_createWeather(){const e=this.context,t=this._weatherNodes,n=Math.floor(e.sampleRate*6);this._weatherBuffer=e.createBuffer(1,n,e.sampleRate);const s=this._weatherBuffer.getChannelData(0),r=Math.exp(-1/(e.sampleRate*.012));let a=0,o=0;for(let p=0;p<n;p++){Math.random()<7/e.sampleRate&&(a=Math.min(1,a+.2+Math.random()*.55)),a*=r;const x=Math.random()*2-1;o=o*.84+x*.16;const g=Math.min(1,p/512,(n-1-p)/512);s[p]=(x*.65+o*.35)*a*g}const c=(p,x,g,m,M=0)=>{const v=e.createBufferSource();v.buffer=p,v.loop=!0;const _=e.createBiquadFilter();_.type=x,_.frequency.value=g,_.Q.value=.55;const R=e.createGain();if(R.gain.value=0,v.connect(_).connect(R),t.push(v,_,R),m&&typeof e.createStereoPanner=="function"){const T=e.createStereoPanner();T.pan.value=m,R.connect(T).connect(this.weatherBus),t.push(T)}else R.connect(this.weatherBus);return v.start(0,M),{source:v,filter:_,gain:R}},l=c(this._noiseBuffer,"lowpass",480,0),h=c(this._noiseBuffer,"bandpass",1200,.25,.63),f=c(this._weatherBuffer,"lowpass",2400,-.18),d=e.createOscillator();d.type="sine",d.frequency.value=.065;const u=e.createGain();u.gain.value=0,d.connect(u).connect(l.gain.gain),d.start(),t.push(d,u),this._weather={wind:l,detail:h,crackle:f,gust:d,gustDepth:u}}setWeather(e=null,t=!0){const n=Object.hasOwn(Wa,e?.kind)?e.kind:"none",s=n==="none"?0:Tn(e?.intensity??.65),r=!!t&&n!=="none"&&s>0,a=this._weatherState;a.kind===n&&a.intensity===s&&a.active===r||(this._weatherState={kind:n,intensity:s,active:r},this._syncWeather())}_syncWeather(){if(!this._weather||this._disposed||this.context.state==="closed")return;const e=this._weatherState,t=Wa[e.kind]||Wa.snow,n=this._canPlay()&&e.active;this._target(this.weatherBus.gain,n?e.intensity*.65:0,n?.7:.035),this._target(this._weather.wind.filter.frequency,t.cutoff,.55),this._target(this._weather.wind.gain.gain,t.wind,.55),this._target(this._weather.detail.filter.frequency,t.detailHz,.55),this._target(this._weather.detail.gain.gain,t.detail,.55),this._target(this._weather.crackle.gain.gain,t.crackle,.55),this._target(this._weather.gust.frequency,t.rate,.6),this._target(this._weather.gustDepth.gain,t.gust,.55)}setMuted(e){this.muted=!!e,this._syncOutput(),this.muted?this._stopVoices():(this._resetMusicClock(),this._resumeIfAllowed())}setMusicEnabled(e){this.musicEnabled=!!e,this.context&&this._target(this.musicBus.gain,this.musicEnabled?.18:0,.08),this.musicEnabled||this._stopVoices("music"),this._resetMusicClock()}setPaused(e){const t=this.paused!==!!e;this.paused=!!e,t&&(this._syncOutput(),this.paused?this._stopVoices():(this._resetMusicClock(),this._resumeIfAllowed()))}setIntensity(e){this.intensity=Tn(e)}setAircraft(e="helicopter"){this.aircraft=e==="airplane"?"airplane":"helicopter",this.context||(this._aircraftBlend=this.aircraft==="airplane"?1:0)}setRotor({speed:e=0,boost:t=!1,active:n=!0}={}){this._rotorState={speed:Tn(e),boost:!!t,active:!!n}}_target(e,t,n=.06){const s=this.context.currentTime;e.cancelScheduledValues(s),e.setTargetAtTime(t,s,n)}_syncOutput(){!this.context||this._disposed||this.context.state==="closed"||(this._target(this.master.gain,this._canPlay()?.64:0,.035),this._canPlay()||this._target(this.rotorBus.gain,0,.025),this._syncWeather())}_canPlay(){return this.unlocked&&!this._disposed&&!this.muted&&!this.paused&&!this._hidden&&this.context?.state==="running"}_resetMusicClock(){this.context&&(this._nextStepTime=this.context.currentTime+.06)}_resumeIfAllowed(){const e=this.context;if(!e||!this.unlocked||this._disposed||this.paused||this.muted||this._hidden||e.state==="closed"||e.state==="running")return;const t=typeof performance<"u"?performance.now():Date.now();if(!(this._resumeAttempt||t<this._resumeAfter)){this._resumeAfter=t+2e3;try{this._resumeAttempt=Promise.resolve(e.resume()).catch(()=>{}).finally(()=>{this._resumeAttempt=null})}catch{this._resumeAttempt=null}}}update(e=.016){if(!this.context||this._disposed)return;if(this.context.state!=="running"){this._resumeIfAllowed();return}if(!this._canPlay())return;const t=Tn(e,0,.25);this._intensity+=(this.intensity-this._intensity)*(1-Math.exp(-t*2.5)),this._aircraftBlend+=((this.aircraft==="airplane"?1:0)-this._aircraftBlend)*(1-Math.exp(-t*6));const n=this._aircraftBlend,s=(d,u)=>d+(u-d)*n,{speed:r,boost:a,active:o}=this._rotorState,c=.8+r*.3+(a?.12:0),l=.82+r*.34+(a?.14:0);if(this._target(this.rotorBus.gain,o?s(.68+r*.18,.64+r*.14):0,.15),this._target(this._rotor.body.frequency,s(48*c,96*l),.15),this._target(this._rotor.sub.frequency,s(24*c,47*l),.15),this._target(this._rotor.blade.frequency,s(15.5*c,49*l),.14),this._target(this._rotor.bodyGain.gain,s(.13,.085),.15),this._target(this._rotor.subGain.gain,s(.12,.07),.15),this._target(this._rotor.bladeDepth.gain,s(.065,.024),.15),this._target(this._rotor.airFilter.frequency,s(440+r*330+(a?320:0),900+r*900+(a?440:0)),.18),this._target(this._rotor.airGain.gain,s(.035+r*.035+(a?.02:0),.05+r*.04+(a?.012:0)),.15),!this.musicEnabled)return;const h=this.context.currentTime;this._nextStepTime<h-.2&&(this._nextStepTime=h+.03);let f=0;for(;this._nextStepTime<h+.16&&f++<3;)this._scoreStep(this._step++,this._nextStepTime),this._nextStepTime+=Fc}_scoreStep(e,t){const n=[[50,57,62,65,69],[46,53,58,62,65],[41,48,53,57,60],[48,55,60,64,67]],s=n[Math.floor(e/16)%n.length],r=e%16,a=this._intensity;if(r===0)for(let o=1;o<5;o++)this._tone({time:t,duration:Fc*15.7,frequency:oi(s[o]),type:"triangle",gain:.038,attack:.45,release:.75,cutoff:780+a*650,pan:(o-2.5)*.3,group:"music",detune:o%2?-4:4});if((r%4===0||a>.5&&r%4===2)&&this._tone({time:t,duration:.46,frequency:oi(s[0]-12),type:"triangle",gain:.15,attack:.012,release:.25,cutoff:340+a*260,group:"music"}),r%2===0||a>.6){const o=[1,3,2,4,3,2,4,2],c=s[o[Math.floor(r/(a>.6?1:2))%o.length]]+12;this._tone({time:t,duration:.5,frequency:oi(c),type:"sine",gain:.073+a*.025,attack:.008,release:.38,pan:r%4?.36:-.36,group:"music"})}a>.23&&r%4===0&&this._tone({time:t,duration:.14,frequency:94,endFrequency:42,gain:.17*a,attack:.002,release:.115,group:"music"}),a>.4&&r%2===1&&this._noise({time:t,duration:.055,gain:.026*a,frequency:6500,filterType:"highpass",attack:.001,release:.04,pan:.2,group:"music"})}play(e,t={}){if(!this._canPlay())return!1;const n=this.context.currentTime,s={fire:.055,rocket:.12,explosion:.045,hit:.08,warning:.7,hazardWarning:.8,thunder:1.1,shieldBlock:.12,perfectRescue:.2,boost:.45,ui:.05,levelUp:.45};if(n-(this._lastSound.get(e)??-1/0)<(s[e]||.025))return!1;this._lastSound.set(e,n);const r=Tn(t.volume??1),a=Tn(t.intensity??1),o=Tn(t.pan??0,-1,1),c=f=>this._tone({time:n,pan:o,...f,gain:(f.gain??.15)*r}),l=f=>this._noise({time:n,pan:o,...f,gain:(f.gain??.15)*r}),h=(f,d,u,p,x="sine")=>f.forEach((g,m)=>c({time:n+m*d,frequency:oi(g),duration:u,gain:p,type:x,attack:.008,release:u*.75}));switch(e){case"fire":c({frequency:180,endFrequency:62,duration:.09,gain:.14,type:"triangle",attack:.002,release:.07}),l({frequency:1900,endFrequency:650,duration:.065,gain:.1,filterType:"bandpass",q:.7,attack:.001,release:.055});break;case"rocket":l({frequency:650,endFrequency:2500,duration:.38,gain:.19,filterType:"bandpass",q:.65,attack:.018,release:.24}),c({frequency:180,endFrequency:55,duration:.3,gain:.15,type:"sawtooth",cutoff:650,attack:.007,release:.22});break;case"explosion":l({frequency:1900+a*1400,endFrequency:110,duration:.48+a*.35,gain:.23+a*.12,filterType:"lowpass",attack:.003,release:.45+a*.26}),c({frequency:110+a*35,endFrequency:30,duration:.38+a*.2,gain:.28,type:"sine",attack:.002,release:.33+a*.18});break;case"hit":c({frequency:170,endFrequency:65,duration:.18,gain:.2,type:"triangle",attack:.001,release:.16}),l({frequency:900,duration:.13,gain:.13,filterType:"bandpass",q:1.5,attack:.002,release:.11});break;case"rescue":h([74,77,81],.075,.32,.16),c({frequency:oi(62),duration:.45,gain:.08,attack:.012,release:.36,type:"triangle"});break;case"perfectRescue":h([74,81,86,89],.075,.42,.14),[62,69].forEach(f=>c({time:n+.16,frequency:oi(f),duration:.6,gain:.06,type:"triangle",attack:.018,release:.48})),l({time:n+.12,frequency:4200,duration:.3,gain:.025,filterType:"highpass",attack:.02,release:.24});break;case"delivery":h([62,69,74,77,81],.09,.5,.16),l({time:n+.03,frequency:4200,duration:.28,gain:.034,filterType:"highpass",attack:.02,release:.22});break;case"shield":c({frequency:330,endFrequency:1320,duration:.42,gain:.13,type:"sine",attack:.02,release:.28}),c({frequency:495,endFrequency:1980,duration:.45,gain:.07,type:"triangle",attack:.03,release:.3,cutoff:2400}),l({frequency:2e3,endFrequency:4e3,duration:.22,gain:.045,filterType:"bandpass",attack:.02,release:.17});break;case"boost":l({frequency:400,endFrequency:2200,duration:.55,gain:.12,filterType:"bandpass",q:.6,attack:.08,release:.32}),c({frequency:65,endFrequency:145,duration:.45,gain:.085,type:"triangle",attack:.035,release:.25});break;case"pickup":h([81,86],.06,.25,.14);break;case"levelUp":h([74,77,81,86],.07,.42,.115,"triangle"),c({time:n+.2,frequency:oi(62),duration:.58,gain:.065,attack:.02,release:.45}),l({time:n+.04,frequency:4400,duration:.18,gain:.018,filterType:"highpass",attack:.012,release:.14});break;case"ui":c({frequency:760,endFrequency:1050,duration:.075,gain:.11,attack:.003,release:.055});break;case"win":h([62,65,69,74,77,81,86],.13,.65,.16,"triangle"),[62,69,74].forEach(f=>c({time:n+.95,frequency:oi(f),duration:1.25,gain:.075,attack:.06,release:.95,type:"sine"}));break;case"lose":h([69,65,62,57],.17,.55,.13,"triangle");break;case"warning":[0,.16].forEach(f=>c({time:n+f,frequency:660,duration:.095,gain:.11,type:"triangle",attack:.006,release:.07}));break;case"hazardWarning":[520,780].forEach((f,d)=>c({time:n+d*.18,frequency:f,duration:.14,gain:.1,type:"triangle",attack:.012,release:.1}));break;case"shieldBlock":c({frequency:760,endFrequency:1580,duration:.12,gain:.08,type:"sine",attack:.003,release:.1}),l({frequency:2400,endFrequency:1200,duration:.07,gain:.045,filterType:"bandpass",q:1.6,attack:.002,release:.055});break;case"thunder":l({frequency:850,endFrequency:130,duration:1.15,gain:.18,filterType:"lowpass",attack:.065,release:.95}),c({frequency:58,endFrequency:30,duration:.95,gain:.13,type:"sine",attack:.04,release:.82});break;default:return!1}return!0}_makeVoice(e,t,n,s){const r=this.context,a=n==="music"?24:64,o=[...this._voices].filter(d=>d.group===n);o.length>=a&&this._releaseVoice(o[0]);const c=r.createGain(),l=[c];let h=c;if(typeof r.createStereoPanner=="function"&&s!==0){const d=r.createStereoPanner();d.pan.value=Tn(s,-1,1),c.connect(d),h=d,l.push(d)}h.connect(n==="music"?this.musicBus:this.effectsBus);const f={group:n,nodes:l,sources:[],envelope:c,end:e+t,released:!1};return this._voices.add(f),f}_envelope(e,t,n,s,r,a){const o=Tn(r,.001,n*.45),c=Tn(a,.005,n-o);e.setValueAtTime(zr,t),e.linearRampToValueAtTime(Math.max(zr,s),t+o),e.setValueAtTime(Math.max(zr,s),t+Math.max(o,n-c)),e.exponentialRampToValueAtTime(zr,t+n)}_tone({time:e,duration:t=.2,frequency:n=440,endFrequency:s,type:r="sine",gain:a=.1,attack:o=.005,release:c=.14,cutoff:l,pan:h=0,group:f="effects",detune:d=0}){if(!this._canPlay())return;const u=this.context,p=this._makeVoice(e,t,f,h),x=u.createOscillator();if(x.type=r,x.frequency.setValueAtTime(Math.max(20,n),e),s!=null&&x.frequency.exponentialRampToValueAtTime(Math.max(20,s),e+t),x.detune.value=d,l){const g=u.createBiquadFilter();g.type="lowpass",g.frequency.value=l,g.Q.value=.6,x.connect(g).connect(p.envelope),p.nodes.push(g)}else x.connect(p.envelope);this._envelope(p.envelope.gain,e,t,a,o,c),p.sources.push(x),p.nodes.push(x),x.onended=()=>this._releaseVoice(p,!1),x.start(e),x.stop(e+t+.015)}_noise({time:e,duration:t=.2,frequency:n=1e3,endFrequency:s,gain:r=.1,attack:a=.003,release:o=.16,filterType:c="lowpass",q:l=.7,pan:h=0,group:f="effects"}){if(!this._canPlay())return;const d=this.context,u=this._makeVoice(e,t,f,h),p=d.createBufferSource();p.buffer=this._noiseBuffer;const x=d.createBiquadFilter();x.type=c,x.Q.value=l,x.frequency.setValueAtTime(n,e),s!=null&&x.frequency.exponentialRampToValueAtTime(s,e+t),p.connect(x).connect(u.envelope),this._envelope(u.envelope.gain,e,t,r,a,o),u.sources.push(p),u.nodes.push(p,x),p.onended=()=>this._releaseVoice(u,!1),p.start(e,Math.random()*.7),p.stop(e+t+.015)}_releaseVoice(e,t=!0){if(!e.released){if(e.released=!0,t)for(const n of e.sources)try{n.stop()}catch{}for(const n of e.nodes)try{n.disconnect()}catch{}this._voices.delete(e)}}_stopVoices(e){for(const t of[...this._voices])(!e||t.group===e)&&this._releaseVoice(t)}dispose(){if(!this._disposed){this._disposed=!0,typeof document<"u"&&document.removeEventListener("visibilitychange",this._visibilityHandler),this._stopVoices();for(const e of[...this._rotorNodes,...this._weatherNodes]){try{typeof e.stop=="function"&&e.stop()}catch{}try{e.disconnect()}catch{}}if(this._rotorNodes=[],this._weatherNodes=[],this._weather=null,this.context){this.context.onstatechange=null;for(const e of[this.effectsBus,this.musicBus,this.rotorBus,this.weatherBus,this.master,this.compressor])try{e?.disconnect()}catch{}this.context.state!=="closed"&&this.context.close().catch(()=>{})}this.unlocked=!1,this._noiseBuffer=null,this._weatherBuffer=null,this._lastSound.clear()}}}const ol=(i,e,t)=>{const n=typeof i=="number"?i:typeof i=="string"?Number(i):NaN;return Number.isFinite(n)?qe(Math.floor(n),e,t):e},Ui=i=>i&&typeof i=="object"&&!Array.isArray(i)?i:{},Ho=i=>Number.isFinite(i)&&i>0,Go=i=>Number.isInteger(i)&&i>=0;function Kr(i){const e=Ui(i);return Object.fromEntries(["armor","guns","rotor","rockets"].map(t=>[t,ol(e[t],0,2)]))}function Oc(i){const e=Ui(i),t={},n={};for(let d=0;d<nt.length;d++){const u=Ui(e.records)[d];u&&!Array.isArray(u)&&Number.isInteger(u.medal)&&u.medal>=1&&u.medal<=3&&Number.isFinite(u.score)&&u.score>=0&&u.score<=1e9&&(t[d]={medal:u.medal,score:Math.floor(u.score)},Ho(u.bestTime)&&(t[d].bestTime=u.bestTime),Go(u.bestPerfect)&&(t[d].bestPerfect=u.bestPerfect));const p=Ui(e.loadouts)[d];p&&typeof p=="object"&&!Array.isArray(p)&&(n[d]=Kr(p))}let s=Number.isInteger(e.unlocked)&&e.unlocked>=0&&e.unlocked<nt.length?e.unlocked:0;const r=s;for(;s<nt.length-1&&t[s];)s++;const a=e.started===!0||s>0||Object.keys(t).length>0,o=nt.every((d,u)=>t[u]),c=s>r,l=e.inProgress===!0&&Number.isInteger(e.resumeStage)&&e.resumeStage>=0&&e.resumeStage<=s,h=a&&(l||!o&&(c||(typeof e.inProgress=="boolean"?e.inProgress:!0))),f=c&&e.inProgress!==!0&&e.resumeStage===r?s:fi({unlocked:s,resumeStage:e.resumeStage});return{unlocked:s,records:t,loadouts:n,started:a,inProgress:h,resumeStage:f}}function fi(i){const e=Number.isInteger(i?.unlocked)&&i.unlocked>=0&&i.unlocked<nt.length?i.unlocked:0,t=i?.resumeStage;return Number.isInteger(t)&&t>=0&&t<=e?t:e}function sx(i,e,t,n){if(typeof e!="string"||typeof t!="string"||!Object.hasOwn(fn,e)||!Object.hasOwn(Sn,t)||!Number.isInteger(n)||n<0||n>=nt.length)return!1;const s=i?.campaigns?.[`${e}:${t}`];return!s||!Number.isInteger(s.unlocked)||s.unlocked<0||s.unlocked>=nt.length||n>s.unlocked?!1:(s.started=!0,s.inProgress=!0,s.resumeStage=n,!0)}function Ih(i={}){const e=Ui(i),t={};for(const n of Object.keys(fn))for(const s of Object.keys(Sn)){const r=`${n}:${s}`;t[r]=Oc(Ui(e.campaigns)[r])}if(!e.campaigns){const n=typeof e.difficulty=="string"&&Object.hasOwn(Sn,e.difficulty)?e.difficulty:"rookie";t[`helicopter:${n}`]=Oc(e)}return{best:ol(e.best,0,1e9),campaigns:t}}function ll(i,e,t){return i.campaigns[`${e}:${t}`]}function rx(i,e){const t=Ui(i?.loadouts);for(let n=ol(e,0,nt.length-1);n>=0;n--)if(Object.hasOwn(t,n))return Kr(t[n]);return Kr()}function ax(i,e){if(!["complete","victory"].includes(e?.state)||!Number.isInteger(e.stage)||e.stage<0||e.stage>=nt.length)return;const t=ll(i,e.aircraft,e.difficulty),n=e.stats,s=t.records[e.stage],r={medal:Math.max(n.medal,s?.medal||0),score:Math.max(n.score,s?.score||0)};Ho(s?.bestTime)&&(r.bestTime=s.bestTime),Ho(n.time)&&(r.bestTime=Math.min(n.time,r.bestTime??1/0)),Go(s?.bestPerfect)&&(r.bestPerfect=s.bestPerfect),Go(n.perfectRescues)&&(r.bestPerfect=Math.max(n.perfectRescues,r.bestPerfect??0)),t.records[e.stage]=r,t.unlocked=Math.max(t.unlocked,Math.min(nt.length-1,e.stage+1)),t.started=!0,t.resumeStage=Math.min(e.stage+1,nt.length-1),t.inProgress=!(e.state==="victory"&&e.stage===nt.length-1),t.loadouts[e.stage]=Kr(e.upgrades),i.best=Math.max(i.best,e.score)}const ox="night-chopper-afterlight-3d-v1",kc=256*1024,lx=new Set(Object.keys(fn).flatMap(i=>Object.keys(Sn).map(e=>`${i}:${e}`))),as=i=>i!==null&&typeof i=="object"&&!Array.isArray(i),Dh=i=>typeof i=="string"&&i.length<=kc&&new TextEncoder().encode(i).byteLength<=kc;function cl(i){if(!as(i))return!1;if(Object.hasOwn(i,"campaigns")&&as(i.campaigns)){const e=Object.keys(i.campaigns);if(e.some(t=>lx.has(t)&&as(i.campaigns[t]))||!e.length&&Number.isFinite(i.best)&&i.best>=0)return!0}return Object.hasOwn(i,"unlocked")&&Number.isInteger(i.unlocked)&&i.unlocked>=0&&(as(i.records)||as(i.loadouts))}function Vs(i){if(!Dh(i))return null;try{const e=JSON.parse(i);return cl(e)?e:null}catch{return null}}function cx(i=()=>globalThis.localStorage,e=ox){const t=`${e}-backup`;return{load(){try{const n=i();if(typeof n?.getItem!="function")return{data:{},status:"unavailable"};const s=n.getItem(e),r=Vs(s);if(r)return{data:r,status:"ready"};const a=n.getItem(t),o=Vs(a);return o?{data:o,status:"recovered"}:{data:{},status:s===null&&a===null?"ready":"unavailable"}}catch{return{data:{},status:"unavailable"}}},save(n){try{const s=JSON.stringify(n);if(!Vs(s))return!1;const r=i();if(typeof r?.getItem!="function"||typeof r?.setItem!="function")return!1;const a=r.getItem(e);let o=Vs(a)?a:null;if(!o){const c=r.getItem(t);Vs(c)&&(o=c)}return r.setItem(t,o??s),r.setItem(e,s),!0}catch{return!1}}}}function hx(i){if(!cl(i))throw new Error("There is no valid Night Chopper save to export.");const e=JSON.stringify({format:"night-chopper-save",version:1,save:i},null,2);return Uh(e),e}function Uh(i){if(!Dh(i))throw new Error("The backup must be a JSON file no larger than 256 KB.");let e;try{e=JSON.parse(i)}catch{throw new Error("The backup file is not valid JSON.")}if(!as(e)||e.format!=="night-chopper-save")throw new Error("This is not a Night Chopper backup.");if(e.version!==1)throw new Error("This Night Chopper backup version is not supported.");if(!cl(e.save))throw new Error("The backup does not contain a valid Night Chopper save.");return e.save}class dx{constructor(e="auto",{touch:t=!1,compatibility:n=!1}={}){this.touch=t,this.compatibility=n,this.reset(e)}reset(e=this.preference){return this.preference=["auto","high","low"].includes(e)?e:"auto",this.level=this.preference==="low"||this.preference==="auto"&&(this.touch||this.compatibility)?"low":"high",this.warmup=1.5,this.slowTime=0,this.level}observe(e,t=!0){if(!t||this.preference!=="auto"||this.level!=="high"||!Number.isFinite(e)||e<=0||e>250)return null;const n=e/1e3;return this.warmup>0?(this.warmup-=n,null):(this.slowTime=Math.max(0,this.slowTime+(e>29?n:-n*2)),this.slowTime<2.4?null:(this.level="low",this.slowTime=0,this.level))}}function ux(i,{touch:e=!1,enabled:t=!0,warning:n=!1}={}){if(!t||n||i?.state!=="playing")return null;const s=i.player,r=i.aircraft==="airplane",a=je(s,i.mission.base),o=a<(r?16:11);if(s.hp<s.maxHp*.32)return{kind:"repair",icon:"+",title:o?"REPAIRING AT BASE":"HULL LOW · FIND THE BLUE H",text:o?r?"Make another supply pass if you need more hull.":"Hover here to repair and reload.":r?"Fly over the blue base to repair and reload.":"Hover above the blue base to repair and reload."};if(i.finalRescueLocked&&i.boss)return{kind:"boss",icon:"◇",title:"BOSS FIRST · FINAL RESCUE LOCKED",text:e?"Use ROCKET. Tap SHIELD when a volley closes in.":"E launches rockets. Q shields incoming volleys."};if(i.bossDefeated&&i.totalRescues-i.rescuedCount===1)return{kind:"rescue",icon:"✓",title:"LAST SURVIVOR · UNLOCKED",text:r?"Fly through the green ring to finish this level.":"Hold steady over the green ring to bring everyone home."};if(i.hoverTarget)return null;if(s.rockets===0&&i.boss&&a>16)return{kind:"repair",icon:"+",title:"ROCKETS EMPTY",text:"The blue base repairs your hull and reloads rockets."};const c=i.target;return c?.platform&&je(s,c)<25&&!i.isRescueLocked?.(c)?{kind:"rescue",icon:"◎",title:"MOVING RESCUE",text:r?"Line up with the ring. A centered pass earns a bonus.":e?"Let go of the stick. Match the deck and lower the winch.":"Release movement. Match the deck and lower the winch."}:i.time<13?{kind:"controls",icon:"↗",title:r?"BANK · LINE UP · RESCUE":"FLY · HOVER · RESCUE",text:e?r?"Stick left/right to bank. Up/down changes speed. Hold FIRE.":"Left stick flies. Let go over green rings. Hold FIRE to fight.":r?"A / D bank. W / S change speed. Space assists your fire.":"WASD flies. Let go over green rings. Space assists your fire."}:null}const q=i=>document.getElementById(i),Nh=cx(),zh=Nh.load(),rr=zh.data;let jn=Ih(rr),hs=zh.status,di;const st=Bh(rr.settings);let dn=gs(un,rr.pilot,"niko"),Fi=gs(Sn,rr.difficulty,"rookie"),Dt=gs(fn,rr.aircraft,"helicopter"),gt=0,Y=null,Bt,Ut,De,Pt="menu",ds=!1,Wr=0,ms=0,Cn=0,Xa=0,us=!1,Ke=null,Fh=null;const Vo=new WeakSet,Qs=nt.reduce((i,e)=>i+e.sites.length,0),Oh={boat:"boat",train:"train",convoy:"convoy"},fx={rain:"RAIN",snow:"SNOW",embers:"EMBERS",ash:"ASHFALL"},Bc={harbor:{label:"SWINGING CARGO",hint:"Keep clear of the marked cargo sweep above the docks."},canal:{label:"CROSSING AIR TRAFFIC",hint:"Watch the marked flight lane. Let crossing aircraft pass."},islands:{label:"LIGHTNING + WIND",hint:"Fly out of storm rings and steer against the gusts."},canyon:{label:"CARGO + AIR TRAFFIC",hint:"Watch for cargo sweeps and crossing aircraft between the copper cliffs."},snow:{label:"SNOW + AIR TRAFFIC",hint:"Clear gust warnings and watch the marked flight lanes above the ice."},citadel:{label:"CARGO + TRAFFIC + STORMS",hint:"Watch for cargo sweeps, crossing aircraft and storm rings around the citadel."},rain:{label:"RAIN + AIR TRAFFIC",hint:"Cross the flooded delta. Watch aircraft lanes and leave marked storm rings."},wildfire:{label:"FIRE + HEAT BURSTS",hint:"Leave the marked heat rings before they ignite. Your shield can block a burst."},glacier:{label:"SNOW + BLIZZARD GUSTS",hint:"Follow the research train and leave warning rings before each blizzard gust."},volcano:{label:"ASH + HEAT + LIGHTNING",hint:"Clear heat rings and storm warnings as you cross the lava field."}},Hc={cargo:"CARGO SWING",traffic:"AIR TRAFFIC",storm:"STORM WARNING",fire:"HEAT WARNING",bomb:"BOMBER WARNING",bomber:"BOMBER WARNING"},Gc={repair:'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>',boss:'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m12 2 10 10-10 10L2 12Z M12 8v8M8 12h8"/></svg>',rescue:'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="m7.5 12 3 3 6-6"/></svg>',controls:'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 19 19 5M6 5h13v13"/></svg>'},yn=()=>ll(jn,Dt,Fi),Vc=i=>Oh[i?.platform?.type]||"",kh=i=>Bc[i.mapKind]||Bc.harbor,Dn=i=>i.bossName||"Gunship",Wc=i=>fx[i?.kind]||"",px=i=>Number.isFinite(i)&&i>0?` · ${i} PERFECT / +${i*250} BONUS`:"";function xn(i,e){const t=q(i);t.textContent!==e&&(t.textContent=e)}function gs(i,e,t){return typeof e=="string"&&Object.hasOwn(i,e)?e:t}function mx(i){const e=typeof i=="string"&&Object.hasOwn(Gc,i)?i:"controls",t=q("guide-icon");t.dataset.kind!==e&&(t.innerHTML=Gc[e],t.dataset.kind=e)}function Bh(i={}){const e=i&&typeof i=="object"&&!Array.isArray(i)?i:{};return{muted:e.muted===!0,music:e.music!==!1,quality:["auto","high","low"].includes(e.quality)?e.quality:"auto",reduceMotion:typeof e.reduceMotion=="boolean"?e.reduceMotion:matchMedia("(prefers-reduced-motion:reduce)").matches,coach:e.coach!==!1}}function Hh(){return{...jn,pilot:dn,difficulty:Fi,aircraft:Dt,settings:{...st}}}function Gh(){const i=q("storage-note");i&&(i.hidden=hs==="ready",i.dataset.state=hs,i.textContent=hs==="recovered"?"Your last good save was recovered. Back up progress in Settings.":hs==="unavailable"?"Saving is unavailable in this browser. Back up progress in Settings before leaving.":"")}function Ht(){const i=Nh.save(Hh());return hs=i?"ready":"unavailable",Gh(),i}function hl(){return Ut?.coarse??matchMedia("(pointer:coarse)").matches}function Xc(i,e){return'<span class="keyboard-specific">'+i+'</span><span class="touch-specific">'+e+"</span>"}function dl(){const i=(Y?.aircraft||Dt)==="airplane",e=hl();q("aircraft-help").textContent=Dt==="airplane"?e?"Stick left/right banks · Up/down changes speed · Fly through green rings":"A / D bank · W / S speed · Fly through green rings":e?"Left stick flies · Let go above green rings to lower the winch":"WASD fly · Release above moving rescues to winch",q("movement-hint").innerHTML=i?"<kbd>A D</kbd> BANK <kbd>W S</kbd> THROTTLE":"<kbd>W A S D</kbd> FLY";const t=q("touch-stick").querySelector("span");t&&(t.textContent=i?"BANK + SPEED":"FLY"),q("game-canvas").setAttribute("aria-label",e?i?"Airplane flight area. Left stick banks and changes speed. Right buttons fire, launch rockets, boost and shield. Fly through green rescue rings.":"Helicopter flight area. Left stick flies. Release over green rings to winch. Right buttons fire, launch rockets, boost and shield.":i?"Airplane flight area. A and D bank. W and S change speed. Space assists fire. Fly through green rescue rings. Escape pauses.":"Helicopter flight area. WASD flies. Release over green rings to winch. Mouse aims and fires. Space assists fire. Escape pauses.")}function Vh(i){st.quality=i,di.touch=hl(),Bt.setQuality(di.reset(i))}function gx(){const i=new Blob([hx(Hh())],{type:"application/json"}),e=URL.createObjectURL(i),t=document.createElement("a");t.href=e,t.download="night-chopper-progress.json",document.body.append(t),t.click(),t.remove(),setTimeout(()=>URL.revokeObjectURL(e),1e3);const n=q("backup-status");n&&(n.textContent="Backup downloaded. Keep it to restore your campaign on another browser.")}async function xx(i){if(!(!i||Pt!=="settings-menu"))try{if(i.size>262144)throw new Error("Choose a Night Chopper progress backup smaller than 256 KB.");const e=Uh(await i.text());if(Pt!=="settings-menu")return;const t=Ih(e),n=gs(un,e.pilot,"niko"),s=gs(Sn,e.difficulty,"rookie"),r=gs(fn,e.aircraft,"helicopter"),a=Bh(e.settings),o=Object.values(t.campaigns).reduce((c,l)=>c+Object.keys(l.records).length,0);Pt="restore-menu",Zn("YOUR SAVED FLIGHTS","Restore this backup?",o+" completed map records. This replaces the campaign progress and preferences on this browser."),zt("RESTORE PROGRESS",()=>{jn=t,dn=n,Fi=s,Dt=r,Object.assign(st,a),Vh(st.quality),De.setMuted(st.muted),De.setMusicEnabled(st.music),gt=fi(yn()),Ht(),Ps()},!0),zt("KEEP CURRENT PROGRESS",()=>pl(!1)),Jn()}catch(e){const t=q("backup-status");t&&(t.textContent=e.message||"That file could not be restored. Your current progress is unchanged.")}}function Fr(){Ke&&Ke.deadline!==null&&(Ke.remaining=Math.max(0,Ke.deadline-performance.now()),Ke.deadline=null,Ke.suspended=!0)}function qa(){document.hidden||!document.hasFocus()||us||Ke?.suspended&&(Ke.suspended=!1,Ke.held||(Ke.deadline=performance.now()+Ke.remaining))}function Oi(i){const e=Math.floor(i);return`${String(Math.floor(e/60)).padStart(2,"0")}:${String(e%60).padStart(2,"0")}`}function xi(i){return String(Math.floor(i)).padStart(6,"0")}function Wh(){Y&&(jn.best=Math.max(jn.best,Y.score),Ht())}function ia(){Ut?.setEnabled(!1),document.body.classList.remove("playing"),q("flight-objective")&&(q("flight-objective").hidden=!0)}function _i(){ds=!0;const i=De.unlock();return i?.catch?.(()=>{}),De.setMuted(st.muted),De.setMusicEnabled(st.music),i}function $a(){ds?(st.muted=!st.muted,De.setMuted(st.muted),st.muted||_i()):(st.muted=!1,_i()),Ht(),ul()}function ul(){for(const i of["menu-sound","game-sound"])q(i).textContent=st.muted?"♪̸":"♫",q(i).setAttribute("aria-label",st.muted?"Unmute sound":"Mute sound"),q(i).setAttribute("aria-pressed",String(!st.muted)),q(i).title=st.muted?"Sound off · M":"Sound on · M"}function os(i,e=3500,t="neutral"){q("toast").textContent=i,q("toast").dataset.tone=t,Wr=performance.now()+e,q("toast").classList.add("visible")}function Cs(){q("overlay").hidden=!0}function Zn(i,e,t){ia(),q("overlay").dataset.screen=Pt,q("dialog-kicker").textContent=i,q("dialog-title").textContent=e,q("dialog-description").textContent=t,q("dialog-content").replaceChildren(),q("dialog-actions").replaceChildren(),q("overlay").hidden=!1,q("overlay").querySelector(".dialog").scrollTop=0}function zt(i,e,t=!1){const n=document.createElement("button");return n.className=t?"primary":"secondary",n.textContent=i,n.addEventListener("click",()=>{_i(),De.play("ui"),e()}),q("dialog-actions").appendChild(n),n}function Jn(){requestAnimationFrame(()=>(q("dialog-actions").querySelector("button")||q("dialog-content").querySelector("button"))?.focus())}function _x(){q("mission-list").innerHTML=nt.map((i,e)=>`<button data-mission="${e}" class="mission-card${e===0?" selected":""}" aria-pressed="${e===0}"><span class="mission-number">${String(e+1).padStart(2,"0")}</span><span class="mission-copy"><small>${Wc(i.weather)?`${Wc(i.weather)} / `:""}${i.sites.length} RESCUES</small><b>${i.name}</b></span><i class="mission-state">${e===0?"READY ↗":"PREVIEW ◇"}</i></button>`).join(""),q("campaign-summary").innerHTML=`${nt.length} MAPS<span class="note-divider">/</span>${Qs} LIVES TO SAVE<span class="note-divider">/</span>${Object.keys(fn).length} WAYS TO FLY`,xn("campaign-map-count",`${nt.length} MAPS · ${Qs} RESCUES`)}function ls(){const i=yn(),e=nt[gt],t=gt>i.unlocked,n=fi(i);document.querySelectorAll("[data-pilot]").forEach(l=>l.setAttribute("aria-pressed",String(l.dataset.pilot===dn))),document.querySelectorAll("[data-difficulty]").forEach(l=>l.setAttribute("aria-pressed",String(l.dataset.difficulty===Fi))),document.querySelectorAll("[data-aircraft]").forEach(l=>l.setAttribute("aria-pressed",String(l.dataset.aircraft===Dt))),document.querySelectorAll("[data-mission]").forEach(l=>{const h=Number(l.dataset.mission),f=h>i.unlocked,d=nt[h],u=i.records[h];l.disabled=!1,l.classList.toggle("locked",f),l.classList.toggle("selected",h===gt),l.setAttribute("aria-pressed",String(h===gt)),l.setAttribute("aria-label","Level "+(h+1)+": "+d.name+". "+d.sites.length+" rescues. Boss: "+Dn(d)+". "+(f?"Preview only; complete the previous level to unlock.":u?"Completed; ready to replay.":"Ready to fly.")),l.querySelector(".mission-state").textContent=f?"PREVIEW ◇":u?"★".repeat(u.medal||1)+"  ↗":"READY ↗"});const s=i.started&&i.inProgress&&gt===n;q("launch").disabled=t,q("launch-title").textContent=t?"CLEAR LEVEL "+gt+" FIRST":(s?"CONTINUE LEVEL ":i.records[gt]?"REPLAY LEVEL ":"FLY LEVEL ")+(gt+1),q("launch-kicker").textContent=t?"MAP PREVIEW / KEEP YOUR CAMPAIGN GOING":fn[Dt].name.toUpperCase()+" / "+Sn[Fi].name.toUpperCase();const r=q("campaign-continue");r.hidden=!i.started||gt===n,q("continue-kicker").textContent=i.inProgress?"CONTINUE YOUR CAMPAIGN":"RETURN TO YOUR LATEST MAP",q("continue-title").textContent="Level "+(n+1)+" · "+nt[n].name,r.title="Restart this level with saved upgrades. Completed maps stay cleared.",q("selected-map-title").textContent=e.name,q("selected-map-detail").textContent=e.terrain+" · "+e.sites.length+" RESCUES · "+e.threat+" THREAT",q("selected-map-warning").textContent="WATCH FOR "+kh(e).label,q("selected-map-boss").textContent="FINAL RESCUE / DEFEAT "+Dn(e).toUpperCase();const a=i.records[gt];q("selected-map-record").textContent=a?"YOUR RECORD · "+"★".repeat(a.medal)+" · "+xi(a.score)+(a.bestTime?" · "+Oi(a.bestTime):""):"GOLD WINGS · UNDER 3:10 · LESS THAN 45 DAMAGE";const o=Object.values(i.records),c=o.reduce((l,h)=>l+h.medal,0);q("campaign-map-count").textContent=o.length+" / "+nt.length+" CLEARED · "+c+" / "+nt.length*3+" WINGS",q("craft-model").textContent=fn[Dt].model,q("craft-type").textContent=fn[Dt].tag,q("best-flight").textContent="BEST "+xi(jn.best),q("craft-callsign").textContent=un[dn].callsign,dl(),ul(),Gh()}function qc(){Cs(),Pt="playing",Y.start(),Ut.reset(),Ut.setEnabled(!0),Cn=0,ms=performance.now(),q("game-canvas").focus({preventScroll:!0}),document.body.classList.add("playing"),De.setPaused(!1),De.setWeather(Y.mission.weather,!0),De.play("boost");const i=`${Dn(Y.mission).toUpperCase()} GUARDS THE FINAL RESCUE`;os(`LEVEL ${Y.stage+1} · ${Y.mission.name.toUpperCase()} — ${i}`,4800)}function fl(i,e=!1){Ke=null,Y=i,gt=i.stage,sx(jn,i.aircraft,i.difficulty,i.stage),Ht(),Fh={score:i.score,totalRescued:i.totalRescued,totalKills:i.totalKills,perfectRescues:i.perfectRescues||0},Pt="briefing",q("menu").hidden=!0,q("hud").hidden=!1,Bt.setGame(Y),De.setAircraft(Y.aircraft),De.setPaused(!1),De.setWeather(Y.mission.weather,!1),De.setIntensity(.15),De.setRotor({speed:.3,active:!0,boost:!1}),document.body.classList.toggle("airplane-mode",Y.aircraft==="airplane"),dl();const t=Y.mission,n=Y.aircraft==="airplane",s=kh(t),r=yn().records[t.index];if(e){qc(),jr();return}Zn("LEVEL "+String(t.index+1).padStart(2,"0")+" OF "+nt.length+" / "+fn[Y.aircraft].name.toUpperCase()+" / "+Sn[Y.difficulty].name.toUpperCase(),t.name,t.description),q("dialog-content").innerHTML='<div class="briefing-grid"><div><strong>01</strong><span>'+(n?"Keep flying. Bank into green rings, including the ones on moving vehicles.":"Fly above green rescue rings. Let go to match a moving vehicle and winch.")+"</span><small>"+Xc(n?"A / D BANK · W / S THROTTLE":"WASD FLY · RELEASE TO WINCH",n?"LEFT STICK BANKS + CHANGES SPEED":"LEFT STICK FLIES · LET GO TO WINCH")+'</small></div><div class="boss-brief"><strong>02</strong><span>Defeat '+Dn(t)+" to unlock the last survivor.</span><small>EVERY MAP HAS A REQUIRED BOSS</small></div><div><strong>03</strong><span>Pick up the final survivor to finish. Secure all "+Y.totalRescues+" here.</span><small>"+(t.index<nt.length-1?"NEXT LEVEL STARTS AUTOMATICALLY":"FINAL MAP · COMPLETE THE CAMPAIGN")+'</small></div></div><div class="briefing-intel"><span>WATCH THE MAP</span><strong>'+s.label+"</strong><p>"+s.hint+'</p></div><p class="caption-note">'+Xc((n?"Cannons face forward.":"Point and hold click to fire.")+" Space assists your aim. E fires a rocket; Q shields you.","Hold FIRE for assisted aim. Tap ROCKET for a guided shot; tap SHIELD for protection.")+' The blue base repairs and reloads.</p><div class="flight-record"><span>'+(r?"YOUR PERSONAL BEST":"EARN YOUR GOLD WINGS")+"</span><strong>"+(r?"★".repeat(r.medal)+" · "+xi(r.score)+(r.bestTime?" · "+Oi(r.bestTime):""):"Finish under 3:10. Take less than 45 damage.")+"</strong><small>Completed maps and upgrades are saved. A continued mission starts fresh.</small></div>",zt("LET’S FLY ↗",qc,!0),zt("BACK TO HANGAR",Ps),Jn(),jr()}function Wo(){gt>yn().unlocked||(_i(),fl(new Zr({pilot:dn,difficulty:Fi,aircraft:Dt,stage:gt,upgrades:rx(yn(),gt)})))}function Ps(){Ke=null,Wh(),ia(),Pt="menu",Y=null,gt=fi(yn()),Cs(),q("hud").hidden=!0,q("menu").hidden=!1,Bt.setMenu(dn,gt,Dt),De.setAircraft(Dt),De.setPaused(!1),De.setWeather(null,!1),De.setRotor({active:!1,speed:0,boost:!1}),De.setIntensity(.05),ls(),q("launch").focus({preventScroll:!0})}function ar(){!Y||Y.state!=="paused"||(Cs(),Pt="playing",Y.resume(),Ut.reset(),Ut.setEnabled(!0),_i(),De.setPaused(!1),De.setWeather(Y.mission.weather,!0),document.body.classList.add("playing"),q("game-canvas").focus({preventScroll:!0}))}function rs(){!Y||Y.state!=="playing"||(Y.pause(),Pt="paused",De.setPaused(!0),Xh())}function Xh(){Zn("FLIGHT ON HOLD","Take a breath.",`${un[Y.pilot].name}, your aircraft is holding position. The city can wait a moment.`),q("dialog-content").innerHTML=`<div class="debrief"><div><strong>${xi(Y.score)}</strong><span>SCORE</span></div><div><strong>${Y.rescuedCount} / ${Y.totalRescues}</strong><span>RESCUED</span></div><div><strong>${Oi(Y.time)}</strong><span>FLIGHT TIME</span></div><div><strong>${Y.lives}</strong><span>AIRCRAFT</span></div></div>`,zt("BACK TO THE SKY ↗",ar,!0),zt("FLIGHT SCHOOL",()=>qh(!0)),zt("SETTINGS",()=>pl(!0)),zt("HANGAR",vx),Jn()}function vx(){Zn("RETURN TO HANGAR","End this flight?","Completed districts and your best score stay saved. Your current district will restart on your next flight."),zt("KEEP FLYING",ar,!0),zt("RETURN TO HANGAR",Ps),Jn()}function qh(i=!1){const e=(i?Y.aircraft:Dt)==="airplane";Pt=i?"manual":"manual-menu",Zn("A LITTLE COURAGE. A WHOLE SKY.","Flight school",e?"Your airplane keeps moving. Bank through green skyhook rings, even on moving boats, trains, and convoys.":"Fly above a green rescue ring and let go of movement. Match the moving deck and lower the winch.");const t=e?[["A / D · ← / →","Bank left or right"],["W / S · ↑ / ↓","Speed up or slow down"],["MOUSE + CLICK","Fire in the forward arc"],["SPACE","Assisted fire at a drone ahead"]]:[["WASD / ARROWS","Fly in any direction"],["RELEASE MOVEMENT","Match the rescue and lower the winch"],["MOUSE + CLICK","Aim and hold to fire"],["SPACE","Assisted fire at a nearby drone"]];t.push(["E / RIGHT CLICK","Launch a guided rocket"],["SHIFT","Boost — recharges when released"],["Q","Shield for 3 seconds"],["ESC / P","Pause the flight"],["M","Toggle sound"]);const n=e?[["LEFT / RIGHT","Bank with the left stick"],["UP / DOWN","Change speed with the left stick"]]:[["LEFT STICK","Fly in any direction"],["LET GO","Match a rescue and lower the winch"]];n.push(["HOLD FIRE",e?"Assisted shots in front of your plane":"Assisted shots toward nearby drones"],["TAP ROCKET","Launch a guided rocket"],["HOLD BOOST","Speed up — recharges when released"],["TAP SHIELD","3 seconds of protection"],["Ⅱ BUTTON","Pause and open settings"]);const s=r=>r.map(([a,o])=>"<div><kbd>"+a+"</kbd><span>"+o+"</span></div>").join("");q("dialog-content").innerHTML='<div class="manual-grid keyboard-specific">'+s(t)+'</div><div class="manual-grid touch-specific">'+s(n)+'</div><p class="perfect-tip"><strong>✦ PERFECT RESCUE · +250</strong><span>'+(e?"Avoid hits and fly through the center of a moving skyhook ring.":"Stay centered above a moving deck. Finish the winch without taking a hit.")+'</span></p><section class="patrol-school" aria-label="Enemy patrol guide"><h3>Know your patrols</h3><div class="patrol-guide"><article data-role="chaser"><span>KEEP MOVING</span><strong>Chaser</strong><p>Fast and close. Turn to face it as you fly.</p></article><article data-role="escort"><span>FLY AROUND IT</span><strong>Shield escort</strong><p>Blue front shield? Attack its side or its recharge gap.</p></article><article data-role="bomber"><span>LEAVE THE RING</span><strong>Bomber</strong><p>An orange ring marks the blast. Fly out before it lands.</p></article></div></section><section class="boss-school"><span>THE LAST RESCUE</span><strong>Boss first. Then bring them home.</strong><p>Every map has a named gunship. The final survivor stays locked until it is defeated. Follow the boss marker, dodge its announced volleys, and use rockets. When the ring turns green, '+(e?"fly through it":"return and lower the winch")+' to finish.</p></section><div class="flight-record"><span>CHASE YOUR PERSONAL BEST</span><strong>Gold: under 3:10 and less than 45 damage.</strong><small>Silver: less than 160 damage. Every completed rescue mission earns wings. Your best time, score, and medal stay on the map card.</small></div><p class="manual-note"><strong>'+nt.length+" maps. "+Qs+" people to save.</strong> Snow, rain, fire and ash make each route different. Leave marked hazard rings before the warning ends. Boss defeated + everyone rescued = level complete.<br><br>Choose an upgrade between levels. After level "+nt.length+", the campaign ends until you choose to replay. "+(e?"Fly over the blue base to repair and reload.":"Hover above the blue H to repair and reload.")+"<br><br>Continue returns you to your current level with saved upgrades. It starts that mission fresh. Back up or restore progress in Settings.</p>",zt(i?"BACK TO FLIGHT":"READY FOR TAKEOFF",()=>{i?ar():(Pt="menu",Cs(),q("launch").focus())},!0),Jn()}function pl(i=!1){Pt=i?"settings":"settings-menu",Zn("YOUR FLIGHT DECK","Make it your own.","Tune the flight, keep your progress, and make the controls comfortable.");const e=n=>n?"checked":"",t=n=>st.quality===n?"selected":"";q("dialog-content").innerHTML='<label class="setting-row"><span>Sound effects<small>Engines, weather, rescue signals and warnings</small></span><input id="setting-sound" type="checkbox" '+e(!st.muted)+'></label><label class="setting-row"><span>Original soundtrack<small>A quiet synth score that builds with the action</small></span><input id="setting-music" type="checkbox" '+e(st.music)+'></label><label class="setting-row"><span>Visual quality<small>Auto keeps phones light and adapts if flight slows down</small></span><select id="setting-quality"><option value="auto" '+t("auto")+'>Auto</option><option value="high" '+t("high")+'>High</option><option value="low" '+t("low")+'>Performance</option></select></label><label class="setting-row"><span>Flight guidance<small>Helpful cues for controls, repairs and the last rescue</small></span><input id="setting-coach" type="checkbox" '+e(st.coach)+'></label><label class="setting-row"><span>Reduce motion<small>Steady camera and quieter flight effects</small></span><input id="setting-motion" type="checkbox" '+e(st.reduceMotion)+'></label><section class="save-tools"><span class="field-label">YOUR CAMPAIGN</span><p>Keep a copy of all aircraft, difficulty, upgrade and medal progress.</p><div><button id="save-backup" class="secondary">BACK UP PROGRESS ↓</button><button id="load-backup" class="secondary" '+(i?"disabled":"")+'>RESTORE A BACKUP ↑</button><input id="restore-file" type="file" accept=".json,application/json" hidden></div><small id="backup-status" role="status">'+(hs==="unavailable"?"Browser saving is unavailable. Download a backup before leaving.":i?"Return to the hangar to restore a backup.":"Progress is saved on this browser. A downloaded backup can move it to another one.")+'</small></section><p class="caption-note">Headphones bring out the engines and weather. If sound is silent, check the device volume and the game sound button.</p>',q("setting-sound").onchange=n=>{st.muted=!n.target.checked,_i(),De.setMuted(st.muted),ul(),Ht()},q("setting-music").onchange=n=>{st.music=n.target.checked,_i(),De.setMusicEnabled(st.music),Ht()},q("setting-quality").onchange=n=>{Vh(n.target.value),Ht()},q("setting-motion").onchange=n=>{st.reduceMotion=n.target.checked,Ht()},q("setting-coach").onchange=n=>{st.coach=n.target.checked,Ht()},q("save-backup").onclick=gx,q("load-backup").onclick=()=>{i||q("restore-file").click()},q("restore-file").onchange=n=>xx(n.target.files?.[0]),zt(i?"BACK TO FLIGHT":"BACK TO HANGAR",()=>{i?ar():(Pt="menu",Cs(),q("launch").focus())},!0),Jn()}function $h(){if(!Y||Vo.has(Y))return;Vo.add(Y);const i=Y.stats,e=yn().records[Y.stage],t=e?e.bestTime?i.time<e.bestTime?"NEW PERSONAL BEST · "+Oi(i.time):"":"FLIGHT TIME RECORDED":"FIRST CLEAR";if(ax(jn,Y),Ht(),De.setIntensity(.1),De.setRotor({active:!1,speed:0,boost:!1}),De.setWeather(null,!1),De.play("win"),ia(),Pt="complete",Y.state==="victory"||Y.stage===nt.length-1){Mx(t);return}const n=Yc.filter(o=>Y.upgrades[o.id]<o.max),s=nt[Y.stage+1],r=n.length?`<div class="upgrade-grid">${n.map((o,c)=>`<button class="upgrade-card" data-upgrade="${o.id}" aria-pressed="${c===0}"><span>FREE UPGRADE / ${c===0?"RECOMMENDED":"YOUR CHOICE"}</span><i>${c===0?"✓":"+"}</i><strong>${o.name}</strong><small>${o.description}</small></button>`).join("")}</div>`:'<div class="loadout-complete"><strong>FULLY UPGRADED · READY TO FLY</strong><p>All four systems are at maximum. Your aircraft is repaired, rearmed, and ready for the next map.</p></div>';Ke={source:Y,upgrade:n[0]?.id,remaining:7e3,deadline:performance.now()+7e3,held:!1},$c(Ke.upgrade),Zn(`LEVEL ${Y.stage+1} COMPLETE / BOSS DOWN + CREW SAFE`,`${Y.mission.name}. Clear.`,`${un[Y.pilot].name}, ${Dn(Y.mission)} is down and all ${Y.totalRescues} survivors are safe. Your aircraft is ready for level ${Y.stage+2}. ${n.length?`Choose a free upgrade; ${n[0].name.toLowerCase()} is selected.`:"Your loadout is fully upgraded."}`),q("dialog-content").innerHTML=`<div class="medals">${"★".repeat(i.medal)}${"☆".repeat(3-i.medal)}<small>${i.medal===3?"GOLD WINGS":i.medal===2?"SILVER WINGS":"MISSION COMPLETE"}</small></div><div class="debrief"><div><strong>${xi(i.score)}</strong><span>SCORE</span></div><div><strong>${Y.totalRescues} / ${Y.totalRescues}</strong><span>HOME SAFE</span></div><div><strong>${Oi(i.time)}</strong><span>FLIGHT TIME</span></div><div><strong>${i.kills}</strong><span>DRONES DOWN</span></div></div><div class="next-flight"><div><span>AUTO TAKEOFF / LEVEL ${Y.stage+2}</span><strong>${s.name}</strong><small>${s.sites.length} survivors · ${s.terrain.toLowerCase()} · tougher patrols</small></div><div class="takeoff-clock"><b id="next-countdown" aria-live="off">7</b><small>SECONDS</small></div></div>${r}`,q("dialog-content").querySelector(".medals small").textContent+=px(i.perfectRescues),t&&(q("dialog-content").querySelector(".medals small").textContent+=" · "+t),document.querySelectorAll("[data-upgrade]").forEach(o=>o.addEventListener("click",()=>{$c(o.dataset.upgrade)&&(document.querySelectorAll("[data-upgrade]").forEach(c=>{const l=c===o;c.setAttribute("aria-pressed",String(l)),c.querySelector("i").textContent=l?"✓":"+"}),De.play("ui"))})),zt(`FLY LEVEL ${Y.stage+2} NOW ↗`,Yh,!0);const a=zt("HOLD HERE",()=>{Ke&&(Ke.held=!Ke.held,Ke.held?(Ke.deadline!==null&&(Ke.remaining=Math.max(0,Ke.deadline-performance.now())),Ke.deadline=null,a.textContent="RESUME COUNTDOWN"):(Ke.deadline=performance.now()+Ke.remaining,Ke.suspended=!1,a.textContent="HOLD HERE"))});a.id="hold-countdown",zt("HANGAR",Ps),Jn(),jr()}function $c(i){if(!Ke)return!1;const e=Ke.source.nextMission(i);return e?(Ke.upgrade=i,Ke.next=e,ll(jn,e.aircraft,e.difficulty).loadouts[e.stage]={...e.upgrades},Ht(),!0):!1}function Yh(){if(!Ke||Y!==Ke.source)return;const i=Ke.next;i&&(gt=i.stage,Ht(),De.play("levelUp"),fl(i,!0))}function yx(i){if(!Ke||Pt!=="complete")return;const e=Ke.deadline===null?Ke.remaining:Math.max(0,Ke.deadline-i),t=q("next-countdown");t&&(t.textContent=Ke.held?"Ⅱ":String(Math.ceil(e/1e3)),t.title=Ke.held?"Countdown paused":"Next level starts automatically"),!Ke.held&&Ke.deadline!==null&&e<=0&&Yh()}function Mx(i=""){Ke=null,Pt="victory",De.setWeather(null,!1),Zn(`CAMPAIGN COMPLETE / ALL ${nt.length} LEVELS`,"Everyone. Home safe.",`${un[Y.pilot].name}, ${Dn(Y.mission)} is down. Your ${fn[Y.aircraft].name.toLowerCase()} campaign on ${Sn[Y.difficulty].name} is complete.`),q("dialog-content").innerHTML=`<div class="campaign-finish"><span class="finish-mark" aria-hidden="true">✦</span><div><span>THE COMPLETE CAMPAIGN</span><strong>${Qs}<small> / ${Qs} HOME SAFE</small></strong><p>${nt.length} maps cleared · every boss defeated</p></div></div><div class="medals">★ ★ ★<small>${un[Y.pilot].callsign} / MISSION ACCOMPLISHED</small></div><div class="debrief"><div><strong>${xi(Y.score)}</strong><span>RUN SCORE</span></div><div><strong>${Y.totalRescued}</strong><span>RESCUED THIS RUN</span></div><div><strong>${Y.totalKills}</strong><span>DRONES THIS RUN</span></div><div><strong>${Y.totalRescues} / ${Y.totalRescues}</strong><span>FINAL MAP RESCUES</span></div></div><p class="manual-note">Your campaign is saved. All ${nt.length} maps remain open in this aircraft and difficulty. Return to the hangar, revisit a favorite, or replay from level one whenever you are ready.<br><br>For Niko & Kyrie. Keep a little courage in the cockpit.</p>`,i&&(q("dialog-content").querySelector(".medals small").textContent+=" · "+i),Y.perfectRescues&&(q("dialog-content").querySelector(".medals small").textContent+=` · ${Y.perfectRescues} PERFECT RESCUES THIS RUN`),zt("BACK TO HANGAR ↗",Ps,!0),zt("REPLAY FROM LEVEL 1",()=>{gt=0,Wo()}),Jn()}function Kh(){Pt!=="defeat"&&(Wh(),ia(),Pt="defeat",De.play("lose"),De.setRotor({active:!1,speed:0,boost:!1}),De.setWeather(null,!1),Zn("FLIGHT ENDED","One more try?","The rescue crew has your back. Restart this district with your upgrades, a fresh aircraft, and everything you learned."),q("dialog-content").innerHTML=`<div class="debrief"><div><strong>${xi(Y.score)}</strong><span>SCORE</span></div><div><strong>${Y.rescuedCount} / ${Y.totalRescues}</strong><span>RESCUED</span></div><div><strong>${Oi(Y.time)}</strong><span>FLIGHT TIME</span></div><div><strong>${Y.kills}</strong><span>DRONES DOWN</span></div></div>`,zt("TRY AGAIN ↗",()=>{fl(new Zr({pilot:Y.pilot,difficulty:Y.difficulty,aircraft:Y.aircraft,stage:Y.stage,upgrades:{...Y.upgrades},...Fh}))},!0),zt("HANGAR",Ps),Jn())}function bx(){let i=Y?.state==="playing"?Y.activeWarning:null;if(Y?.state==="playing"){const r=Y.hazards.filter(a=>a.kind==="bomb"&&!a.hit&&a.age<a.delay&&je(Y.player,a)<a.r+35).sort((a,o)=>a.delay-a.age-(o.delay-o.age))[0];r&&(!i||i.phase!=="active"&&r.delay-r.age<i.remaining)&&(i={kind:"bomb",phase:"warning",remaining:r.delay-r.age,text:"BOMBER RUN · LEAVE THE ORANGE CIRCLE"})}const e=!!i?.text;if(q("flight-warning").hidden=!e,q("hud").classList.toggle("has-flight-warning",e),!e)return;q("flight-warning").dataset.kind=i.kind||"danger",q("flight-warning").dataset.effect=i.effect||"",q("flight-warning").dataset.phase=i.phase||"warning",xn("warning-label",i.effect==="snow"?"BLIZZARD GUST":Hc[i.kind]||"FLIGHT WARNING");const t=Hc[i.kind]?i.text.indexOf(" · "):-1;xn("warning-text",t>=0?i.text.slice(t+3):i.text);const n=i.phase==="active",s=Number.isFinite(i.remaining);q("warning-time").hidden=!n&&!s,(n||s)&&xn("warning-time",n||i.remaining<=0?"NOW":`${Math.ceil(i.remaining)}s`)}function jr(){if(!Y)return;const i=Y.player,e=Y.target,t=Y.boss,n=Y.aircraft==="airplane",s=Y.rescuedCount===Y.totalRescues,r=Y.totalRescues-Y.rescuedCount,a=!!Y.finalRescueLocked,o=Y.bossName||Dn(Y.mission),c=Vc(e),l=n?c?`Fly through the ${c} skyhook`:"Fly through the green ring":c?`Match the ${c} rescue`:"Hover over a green beacon";q("hud-model").textContent=fn[Y.aircraft].model.replace("–"," / "),q("hud-callsign").textContent=`${un[Y.pilot].callsign} / ${n?"PLANE":"HELO"}`,q("district-label").textContent=`LEVEL ${Y.stage+1} / ${Y.mission.name.toUpperCase()}`;const h=Math.max(0,Math.ceil(Y.bossWarning||0)),f=s?"Everyone secured · level complete!":a?t?`FINAL RESCUE LOCKED · Defeat ${o} · ${Math.round(je(i,t))} m`:`FINAL RESCUE LOCKED · ${o} inbound${h?` ${h}s`:""}`:`${r===1?Y.mission.boss&&Y.bossDefeated?"FINAL RESCUE UNLOCKED":"LAST SURVIVOR":`${r} survivors left`} · ${l} · ${Math.round(je(i,e))} m`;xn("objective",f),q("objective").classList.toggle("rescue-locked",a),q("score").textContent=xi(Y.score),q("crew-count").textContent=`${Y.rescuedCount} / ${Y.totalRescues}`,q("flight-timer").textContent=Oi(Y.time),q("aircraft-status").textContent=n?`AIRPLANE · ${Math.round(Math.hypot(i.vx,i.vz)*3.6)} KM/H`:"HELICOPTER · HOVER RESCUE",q("health").textContent=String(Math.ceil(i.hp/i.maxHp*100)),q("hull-fill").style.width=`${i.hp/i.maxHp*100}%`,q("hull-fill").style.background=i.hp<i.maxHp*.3?"#ff885f":"#aff0cc",q("boost-fill").style.width=`${i.energy}%`,q("lives").textContent="◆ ".repeat(Y.lives).trim(),q("rockets").textContent=String(i.rockets).padStart(2,"0"),q("shield-status").textContent=i.shield>0?"ACTIVE":i.shieldCd>0?`${Math.ceil(i.shieldCd)}s`:"READY",q("shield-status").style.color=i.shieldCd>0&&i.shield<=0?"#88a5b8":"#aff0cc";const d=Number.isFinite(Y.perfectRescues)?Y.perfectRescues:0;q("perfect-count").hidden=d<=0,xn("perfect-value",String(d)),bx();const u=!!t||h>0;q("boss-hud").hidden=!u,q("hud").classList.toggle("has-boss",u),u&&(q("boss-hud").dataset.state=t?"active":"inbound",xn("boss-name",o.toUpperCase()),xn("boss-instruction",a?"FINAL RESCUE LOCKED":"DEFEAT TO UNLOCK THE LAST RESCUE"),xn("boss-phase",t?`PHASE 0${t.phase+1}`:`INBOUND · ${h}s`),q("boss-meter").hidden=!t,t&&(q("boss-fill").style.width=`${qe(t.hp/t.maxHp,0,1)*100}%`));const p=Y.hoverTarget,x=je(i,Y.mission.base)<(n?12:9);let g=0,m="";const M=a&&Y.rescues.some(_=>Y.isRescueLocked(_)&&je(i,_)<Y.rescueRadius+5);if(M)m=`RESCUE LOCKED · DEFEAT ${o.toUpperCase()}`;else if(p){const _=Vc(p),R=Math.hypot(i.vx-(p.vx||0),i.vz-(p.vz||0));g=p.progress,m=_?R>=8?`LET GO · MATCH THE ${_.toUpperCase()}`:`${_.toUpperCase()} RESCUE · WINCH LOWERING`:R>=8?"RELEASE MOVEMENT TO HOVER":"HOLD STEADY · WINCH LOWERING"}else x&&Y.cargo&&!n?(g=Y.baseProgress,m="OPTIONAL BASE STOP · CREW DISEMBARKING"):x&&Y.time>5&&(g=i.hp/i.maxHp,m=n?"SUPPLY PASS · REPAIRING + REARMING":"HOME BASE · REPAIRING + REARMING");q("rescue-progress").hidden=!m,q("rescue-progress").classList.toggle("rescue-locked",!!M),q("winch-meter").hidden=!!M,m&&(q("winch-text").textContent=m,q("rescue-progress").querySelector("i").style.width=`${g*100}%`,q("winch-meter").setAttribute("aria-valuenow",String(Math.round(g*100))));const v=ux(Y,{touch:hl(),enabled:st.coach,warning:!q("flight-warning").hidden||!!m});q("flight-objective").hidden=!v,v&&(q("flight-objective").dataset.kind=v.kind,mx(v.kind),xn("guide-title",v.title),xn("guide-text",v.text)),q("touch-rocket").dataset.ready=String(i.rockets>0),q("touch-shield").dataset.ready=String(i.shieldCd<=0||i.shield>0),q("touch-shield").textContent=i.shield>0?"ACTIVE":i.shieldCd>0?Math.ceil(i.shieldCd)+"s":"SHIELD",q("touch-shield").setAttribute("aria-label",i.shield>0?"Shield active":i.shieldCd>0?"Shield recharges in "+Math.ceil(i.shieldCd)+" seconds":"Activate shield"),q("touch-boost").style.setProperty("--boost-charge",qe(i.energy,0,100)+"%"),q("combo").hidden=Y.combo<3,Y.combo>=3&&(q("combo").innerHTML=`×${Math.min(4,1+Math.floor(Y.combo/3))} <span>STREAK</span>`)}function Sx(){for(const i of Y.drainEvents()){Bt.event(i),i.type==="rescue"?De.play(i.perfect?"perfectRescue":"rescue"):["fire","rocket","explosion","hit","delivery","shield","pickup"].includes(i.type)&&De.play(i.type);const e=i.type==="mapWarning"||i.type==="bombWarning";if(e&&De.play("hazardWarning"),i.type==="shieldBlock"&&De.play("shieldBlock"),i.type==="mapActive"&&i.kind==="storm"&&i.effect!=="snow"&&De.play("thunder"),i.type==="rescue"&&i.perfect){const t=Oh[i.platform];os(`PERFECT ${t?`${t.toUpperCase()} `:""}RESCUE · +250 BONUS`,3800,"perfect")}else i.type==="bossIncoming"?os(`${(i.bossName||Y.bossName||Dn(Y.mission)).toUpperCase()} INBOUND · DEFEAT TO UNLOCK THE FINAL RESCUE`,5e3,"boss"):i.type==="bossSpawn"?os(`${(i.bossName||Y.bossName||Dn(Y.mission)).toUpperCase()} HAS ARRIVED · FOLLOW THE BOSS MARKER`,3500,"boss"):i.type==="bossDown"?os(`${(i.bossName||Y.bossName||Dn(Y.mission)).toUpperCase()} DOWN · ${i.unlocked?"FINAL RESCUE UNLOCKED. GO BRING THEM HOME!":"KEEP RESCUING. THE LAST PICKUP IS CLEAR."}`,4500,"perfect"):i.text&&!e&&i.type!=="mapActive"&&os(i.text,i.type==="bossIncoming"?5e3:3500);(i.type==="bossIncoming"||i.type==="bossTell")&&De.play("warning"),i.type==="bossDown"&&De.play("win"),i.type==="complete"&&$h(),i.type==="lose"&&Kh()}}function jh(i){if(requestAnimationFrame(jh),us)return;performance.now();const e=i-ms,t=Math.min(e/1e3||.016,.06);if(ms=i,document.hidden)return;if(Y?.state==="playing"){Cn=Math.min(Cn+t,.12);const s=Bt.aimAt(Ut.mouse.x,Ut.mouse.y),r=Cn>=1/60?Ut.sample(s):{};for(;Cn>=1/60&&Y.state==="playing";)Y.tick(1/60,r),Cn-=1/60;Sx();const a=Y.boss?1:Y.enemies.filter(o=>je(o,Y.player)<48).length*.14;De.setIntensity(qe(a+.15,0,1)),De.setRotor({speed:Math.min(1,Math.hypot(Y.player.vx,Y.player.vz)/Y.speed),boost:Y.player.boosting,active:Y.state==="playing"})}else Cn=0,Pt==="menu"&&De.setRotor({active:!1,speed:0,boost:!1});Y&&["complete","victory"].includes(Y.state)&&!Vo.has(Y)&&$h(),Y?.state==="defeat"&&Pt!=="defeat"&&Kh(),yx(i),De.update(t),Bt.update(t,i/1e3);const n=di.observe(e,Y?.state==="playing");if(n&&Bt.setQuality(n),Xa+=t,Xa>.075&&(Xa=0,jr()),q("damage-vignette").style.opacity=Y?.player.hitFlash>0?String(Y.player.hitFlash*(st.reduceMotion?.35:1.4)):"0",Wr&&i>Wr&&(q("toast").classList.remove("visible"),Wr=0),Ut.mouse.active&&!Ut.coarse){q("crosshair").style.left=`${Ut.mouse.x}px`,q("crosshair").style.top=`${Ut.mouse.y}px`;let s=!1;if(Y?.aircraft==="airplane"){const r=Bt.aimAt(Ut.mouse.x,Ut.mouse.y);if(r){const a=Math.atan2(r.x-Y.player.x,-(r.z-Y.player.z))-Y.player.angle;s=Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))>.55}}q("crosshair").classList.toggle("out-of-arc",s)}}function Ex(){try{_x(),gt=fi(yn()),De=new ix,De.setMuted(st.muted),De.setMusicEnabled(st.music),Bt=new tx(q("game-canvas"),st),di=new dx(st.quality,{touch:matchMedia("(pointer:coarse)").matches,compatibility:Bt.compatibility}),Bt.setQuality(di.level),Ut=new nx(q("game-canvas"),{onPause:()=>{us||(Y?.state==="playing"?rs():Y?.state==="paused"?ar():Ke?q("hold-countdown")?.click():Pt.endsWith("-menu")&&(Pt="menu",Cs()))},onSound:$a,onInteraction:_i,onModeChange:i=>{dl(),i&&st.quality==="auto"&&di.level==="high"&&(di.touch=!0,Bt.setQuality(di.reset("auto")))}}),document.querySelectorAll("[data-pilot]").forEach(i=>i.addEventListener("click",()=>{dn=i.dataset.pilot,Bt.setPilot(dn),Ht(),ls(),ds&&De.play("ui")})),document.querySelectorAll("[data-aircraft]").forEach(i=>i.addEventListener("click",()=>{Dt=i.dataset.aircraft,gt=fi(yn()),Bt.setMenu(dn,gt,Dt),De.setAircraft(Dt),Ht(),ls(),ds&&De.play("ui")})),document.querySelectorAll("[data-difficulty]").forEach(i=>i.addEventListener("click",()=>{Fi=i.dataset.difficulty,gt=fi(yn()),Bt.setMenu(dn,gt,Dt),Ht(),ls(),ds&&De.play("ui")})),document.querySelectorAll("[data-mission]").forEach(i=>i.addEventListener("click",()=>{gt=Number(i.dataset.mission),Bt.setMenu(dn,gt,Dt),ls(),ds&&De.play("ui")})),q("launch").onclick=Wo,q("campaign-continue").onclick=()=>{gt=fi(yn()),Wo()},q("manual").onclick=()=>qh(),q("settings").onclick=()=>pl(),q("pause").onclick=rs,q("menu-sound").onclick=$a,q("game-sound").onclick=$a,document.querySelector(".wordmark").addEventListener("click",i=>i.preventDefault()),q("fullscreen").onclick=async()=>{try{document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen()}catch{q("fullscreen").title="Use the browser fullscreen or landscape mode on this device."}},document.addEventListener("visibilitychange",()=>{document.hidden?(rs(),Fr(),Ut.reset(),De.setPaused(!0),Ht()):(ms=performance.now(),Cn=0,qa(),De.setPaused(us||Y?.state==="paused"))}),window.addEventListener("blur",()=>{Y?.state==="playing"&&rs(),Fr()}),window.addEventListener("focus",()=>{document.hidden||qa()}),window.addEventListener("pagehide",()=>{rs(),Fr(),Ut.reset(),De.setPaused(!0),Ht()}),window.addEventListener("pageshow",()=>{ms=performance.now(),Cn=0}),q("overlay").addEventListener("keydown",i=>{if(i.key!=="Tab")return;const e=[...q("overlay").querySelectorAll("button:not(:disabled),input:not([hidden]),select")],t=e[0],n=e[e.length-1];i.shiftKey&&document.activeElement===t?(i.preventDefault(),n?.focus()):!i.shiftKey&&document.activeElement===n&&(i.preventDefault(),t?.focus())}),q("game-canvas").addEventListener("webglcontextlost",i=>{i.preventDefault(),us=!0,rs(),Fr(),Ut.reset(),De.setPaused(!0),Ht(),q("fatal-title").textContent="Graphics paused.",q("fatal-message").textContent="Your flight is paused while graphics recover. If it does not return, reload to restart this mission. Completed maps and upgrades stay saved.",q("fatal-reload").textContent="Reload this mission",q("fatal").hidden=!1}),q("game-canvas").addEventListener("webglcontextrestored",()=>{try{if(Bt.restoreGraphics()===!1)throw new Error("Graphics are still unavailable");us=!1,ms=performance.now(),Cn=0,q("fatal").hidden=!0,Y?.state==="paused"?Xh():(qa(),De.setPaused(!1))}catch{q("fatal-message").textContent="Graphics could not recover. Reload to restart your saved mission."}}),q("edition-version").textContent="V"+id,ls(),Bt.setMenu(dn,gt,Dt),De.setAircraft(Dt),q("loading").hidden=!0,q("menu").hidden=!1,requestAnimationFrame(jh)}catch(i){console.error("Flight deck initialization failed",i),q("loading").hidden=!0,q("fatal-message").textContent="The flight deck could not start. Reload to try again. Your saved campaign is kept on this browser.",q("fatal").hidden=!1}}Ex();

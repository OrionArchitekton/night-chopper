// World-space footprints. Streets stop at shorelines; bridges are explicit spans.
const road = (axis, fixed, start, end, extra = {}) => ({
  axis, x: axis === 'x' ? (start + end) / 2 : fixed,
  z: axis === 'z' ? (start + end) / 2 : fixed,
  length: end - start, width: 5.3, y: 1.2, ...extra
});

function blocksAt(xs, zs, dense = false) {
  return xs.flatMap((x, ix) => zs.map((z, iz) => ({
    x, z, w: dense ? 7.2 + (ix + iz) % 3 : 9 + (ix * 3 + iz) % 5,
    d: dense ? 9 + (ix + iz * 2) % 4 : 9 + (ix + iz * 3) % 5,
    h: dense ? 8 + (ix * 3 + iz * 2) % 6 : 4.5 + (ix * 7 + iz * 3) % 9
  })));
}

export function getMapLayout(kind = 'harbor', base = { x: -68, z: 52, y: 1.5 }) {
  if(kind==='rain')return {
    kind,terrain:'flooded',trafficCount:6,
    land:[{x:-71,z:-32.5,w:58,d:105,style:'floodbank'},{x:-70.5,z:53,w:59,d:48,style:'floodbank'},{x:5,z:-63.5,w:56,d:43,style:'floodbank'},{x:74,z:-36.5,w:52,d:97,style:'floodbank'},{x:3.5,z:55.5,w:55,d:41,style:'floodbank'},{x:75,z:56,w:50,d:40,style:'floodbank'},{x:6.5,z:-3.5,w:31,d:33,style:'floodbank'}],
    roads:[road('z',-87,-80,15),road('x',-40,-98,-45),road('x',8,-98,-45),road('x',68,-98,-44),road('z',-88,34,74),road('x',-77,-20,30),road('z',92,-81,8),road('x',-42,50,98),road('x',68,-21,29),road('x',67,52,97),road('x',6,-6,19),road('z',-88,17,33,{bridge:true,width:6,y:3.2}),road('x',64,-46,-21,{bridge:true,width:6.5,y:3.2}),road('x',64,28,53,{bridge:true,width:6.5,y:3.2}),road('x',-75,-45,-20,{bridge:true,width:6.5,y:3.2})],
    blocks:[[-92,-64,7,10,6],[-52,-53,8,10,8],[-94,-15,7,11,7],[-52,7,8,8,6],[-13,-54,9,9,8],[23,-53,8,10,7],[54,-66,8,12,9],[84,-3,7,9,8],[-13,46,8,8,6],[23,48,7,9,7],[54,47,7,8,6],[90,47,7,8,7]].map(([x,z,w,d,h])=>({x,z,w,d,h})),
    towers:[],runway:{x:base.x+6,z:base.z+9,axis:'x',length:52,width:9},rail:null,buoys:[[-32,-57],[39,-62],[-37,9],[45,8],[31,34],[-33,61]]
  };
  if(kind==='wildfire')return {
    kind,terrain:'dry',trafficCount:5,
    land:[{x:-70,z:-4,w:60,d:162,style:'cinder'},{x:30,z:-60,w:140,d:50,style:'cinder'},{x:54,z:21,w:92,d:112,style:'cinder'},{x:-16,z:59.5,w:48,d:35,style:'cinder'},{x:-35,z:-18,w:10,d:28,style:'cinder'},{x:3,z:22,w:10,d:25,style:'cinder'}],
    roads:[road('z',67,-78,72,{width:6.2}),road('x',-48,-98,98),road('z',-88,-80,73),road('x',43,-98,-43),road('x',68,-98,6),road('x',68,10,98),road('x',6,-43,11,{bridge:true,width:6,y:3.2})],
    blocks:[[-51,-71,7,8,6],[-91,-34,7,9,7],[-53,8,8,9,8],[4,-44,9,8,6],[44,-73,9,9,6],[88,-33,8,10,7],[88,28,8,9,6],[15,28,8,8,6],[-10,48,8,8,7]].map(([x,z,w,d,h])=>({x,z,w,d,h})),
    towers:[],runway:{x:base.x+7,z:base.z+9,axis:'x',length:52,width:9},rail:null,buoys:[]
  };
  if(kind==='glacier')return {
    kind,terrain:'frozen',waterY:-4.4,trafficCount:4,
    land:[{x:-70,z:-4,w:60,d:162,style:'glacier'},{x:69,z:-4,w:62,d:162,style:'glacier'},{x:-1,z:-67,w:78,d:36,style:'glacier'},{x:-1,z:56,w:78,d:42,style:'glacier'},{x:-1,z:.5,w:38,d:37,style:'glacier'}],
    roads:[road('z',-88,-81,73),road('x',-45,-98,-42),road('x',32,-98,-42),road('x',68,-98,-42),road('z',91,-81,72),road('x',-44,40,98),road('x',29,40,98),road('x',68,40,98),road('x',-78,-38,36),road('x',68,-38,36),road('x',12,-17,15)],
    blocks:[[-92,-13,7,10,7],[-51,-48,8,9,7],[-51,24,8,8,8],[48,-45,8,8,7],[88,24,7,8,8],[51,23,9,8,7],[-5,-80,8,6,6],[-4,67,8,8,6]].map(([x,z,w,d,h])=>({x,z,w,d,h})),
    towers:[],runway:{x:base.x+7,z:base.z+9,axis:'x',length:52,width:9},rail:{x:0,z:-30,axis:'x',length:184,y:9,width:4.6,stations:[-66,65]},
    frozenLagoon:{x:-1,z:5,w:76,d:89,y:-3.65},buoys:[]
  };
  if(kind==='volcano')return {
    kind,terrain:'lava',trafficCount:5,
    land:[{x:-72.5,z:-4,w:55,d:162,style:'basalt'},{x:27.5,z:-64.5,w:145,d:41,style:'basalt'},{x:74,z:16.5,w:52,d:121,style:'basalt'},{x:1.5,z:57,w:93,d:40,style:'basalt'},{x:0,z:-7,w:70,d:67,style:'basalt'}],
    roads:[road('x',-56,-96,96,{width:6.2}),road('z',-88,-80,73),road('z',91,-80,73),road('x',68,-98,97),road('x',-42,-98,-47),road('x',-42,50,98),road('x',-8,-47,-32,{bridge:true,width:6,y:3.2}),road('x',10,33,50,{bridge:true,width:6,y:3.2})],
    blocks:[[-92,-8,6,9,7],[-53,-31,8,9,8],[-52,25,7,8,7],[-48,-76,8,8,7],[47,-75,8,8,8],[55,-13,8,8,7],[92,34,6,8,7],[50,58,8,8,8],[1,68,8,7,6]].map(([x,z,w,d,h])=>({x,z,w,d,h})),
    towers:[],runway:{x:base.x+4,z:base.z+9,axis:'x',length:48,width:9},rail:null,buoys:[]
  };
  if(kind==='canyon')return {
    kind,terrain:'dry',trafficCount:6,
    land:[{x:-68,z:-4,w:64,d:158,style:'mesa'},{x:41,z:-59,w:118,d:48,style:'mesa'},{x:72,z:16,w:56,d:86,style:'mesa'},{x:7,z:56,w:72,d:38,style:'mesa'}],
    roads:[road('z',-84,-79,73),road('x',-33,-93,-40,{width:5.4}),road('x',-57,-98,-40),road('x',-57,-14,96),road('x',-57,-40,-14,{bridge:true,width:7,y:3.2}),road('z',87,-79,-38),road('z',87,-24,54),road('z',87,-38,-24,{bridge:true,width:6.5,y:3.2}),road('x',67,-98,-40),road('x',67,-25,39),road('x',67,-40,-25,{bridge:true,width:6.5,y:3.2}),road('z',-13,41,72)],
    blocks:[[-91,-8,8,10,7],[-56,14,11,13,8],[-54,37,10,12,6],[-8,-77,10,8,5],[23,-48,10,13,7],[43,-65,9,11,9],[75,-40,9,8,7],[91,42,10,13,8],[56,46,10,13,8],[-12,58,10,9,7],[30,45,10,8,8],[66,-14,9,9,9],[56,10,8,9,6]].map(([x,z,w,d,h])=>({x,z,w,d,h})),
    towers:[],monuments:[{x:-91,z:-72,w:10,d:11,h:24},{x:45,z:-76,w:10,d:10,h:23}],
    runway:{x:base.x+7,z:base.z+9,axis:'x',length:52,width:9},rail:null,buoys:[]
  };
  if(kind==='snow')return {
    kind,trafficCount:4,
    land:[{x:-66,z:-5,w:68,d:160,style:'snow'},{x:27,z:-62,w:118,d:46,style:'snow'},{x:86,z:-31,w:28,d:62,style:'snow'},{x:65,z:45,w:70,d:56,style:'snow'}],
    roads:[road('z',-83,-80,72),...[-66,-22,34,68].map(z=>road('x',z,-98,-34)),road('x',-73,-28,81),road('z',95,-58,-3,{width:4.4}),road('x',29,34,96),road('x',65,50,96),road('z',93,21,69),road('x',29,-38,36,{bridge:true,width:6.5,y:3.2})],
    blocks:[[-91,-34,7,9,6],[-48,-71,9,8,7],[-46,-23,9,10,6],[-92,13,8,9,8],[22,-74,10,8,7],[65,-74,8,8,5],[77,-35,8,9,7],[88,54,7,9,7],[52,26,8,8,6]].map(([x,z,w,d,h])=>({x,z,w,d,h})),
    towers:[],monuments:[{x:-93,z:-73,w:11,d:11,h:24}],
    runway:{x:base.x+7,z:base.z+9,axis:'x',length:52,width:9},
    rail:{x:6,z:-3,axis:'z',length:154,y:9,width:4.4,stations:[-65,44]},buoys:[[-23,-2],[24,-34],[30,5],[17,67]]
  };
  if(kind==='citadel')return {
    kind,trafficCount:8,
    land:[{x:0,z:-4,w:126,d:126,style:'fortress'},{x:0,z:-76,w:82,d:18,style:'fortress'},{x:0,z:68,w:82,d:18,style:'fortress'},{x:-76,z:-4,w:26,d:82,style:'fortress'},{x:76,z:-4,w:26,d:82,style:'fortress'},...[-63,63].flatMap(x=>[-55,47].map(z=>({x,z,w:26,d:26,style:'fortress'}))),{x:-73,z:58,w:54,d:38,style:'fortress'}],
    roads:[road('x',0,-85,85,{width:6.5}),road('z',0,-81,-45,{width:6.5}),road('z',0,-13,73,{width:6.5}),road('x',-43,-58,58),road('x',16,-39,58),road('x',67,-97,36)],
    paths:[[-68,-38],[68,-38],[-56,40],[58,38]].map(([x2,z2])=>({x1:0,z1:0,x2,z2,width:5,y:1.2})),
    blocks:blocksAt([-40,-20,20,40],[-45,-18,24,47],true),towers:[[0,-30,10,10,26]],
    runway:{x:base.x+1,z:base.z+10,axis:'x',length:44,width:9},rail:null,buoys:[[-99,-20],[99,-10],[59,79]]
  };
  if (kind === 'canal') {
    const roads = [
      ...[-80, -48, -24].map(x => road('z', x, -83, 73)),
      ...[-58, 13, 35, 67].map(z => road('x', z, -98, -17)),
      ...[30, 66, 94].flatMap(x => [road('z', x, -83, -13), road('z', x, 13, 73)]),
      ...[-58, -25].map(z => road('x', z, 17, 98)),
      ...[35, 67].map(z => road('x', z, 17, 98)),
      road('x', -58, -19, 19, { bridge: true, width: 8, y: 3.2 }),
      road('x', 35, -19, 19, { bridge: true, width: 8, y: 3.2 }),
      road('z', 70, -14, 14, { bridge: true, width: 7, y: 3.2 })
    ];
    return {
      kind,
      land: [
        { x: -57.5, z: -5, w: 85, d: 160, style: 'city' },
        { x: 57.5, z: -48, w: 85, d: 74, style: 'city' },
        { x: 57.5, z: 43, w: 85, d: 64, style: 'city' }
      ],
      roads,
      blocks: [
        ...blocksAt([-91, -69, -57, -36], [-73, -40, -3, 23, 52], true),
        ...blocksAt([21, 43, 55, 81], [-74, -41], true),
        ...blocksAt([21, 43, 55, 81], [22, 53], true)
      ],
      towers: [[-91, -73, 9, 10, 25], [83, -73, 10, 11, 27]],
      runway: { x: base.x + 5, z: base.z + 9, axis: 'x', length: 58, width: 9 },
      rail: { x: 0, z: -21, axis: 'x', length: 184, y: 9 },
      buoys: [[-7, -78], [7, -42], [-7, 4], [7, 61], [41, 0], [89, 0]]
    };
  }

  if (kind === 'islands') {
    return {
      kind,
      land: [
        { x: -67, z: -43, w: 43, d: 37, style: 'island' },
        { x: -82, z: -25, w: 14, d: 12, style: 'island' },
        { x: -15, z: -52, w: 34, d: 36, style: 'island' },
        { x: -11, z: -31, w: 18, d: 8, style: 'island' },
        { x: 52, z: -50, w: 48, d: 36, style: 'island' },
        { x: 79, z: -49, w: 10, d: 20, style: 'island' },
        { x: 66, z: 12, w: 30, d: 29, style: 'platform' },
        { x: 15, z: 45, w: 41, d: 34, style: 'island' },
        { x: -8, z: 48, w: 10, d: 18, style: 'island' },
        { x: 93, z: -62, w: 14, d: 18, style: 'island' },
        { x: 40, z: 70, w: 16, d: 12, style: 'island' },
        { x: base.x - 2, z: 39, w: 32, d: 78, style: 'carrier' }
      ],
      roads: [
        road('x', -54, -87, -47, { width: 3.4 }),
        road('x', -39, -28, -3, { width: 3.4 }),
        road('x', -63, 32, 73, { width: 3.4 }),
        road('x', 57, -1, 32, { width: 3.4 })
      ],
      blocks: [
        { x: -82, z: -32, w: 5, d: 7, h: 4.8 },
        { x: -27, z: -64, w: 5, d: 6, h: 5.2 },
        { x: 69, z: -41, w: 6, d: 8, h: 6 },
        { x: 33, z: -55, w: 5, d: 6, h: 4.8 },
        { x: 29, z: 56, w: 5, d: 6, h: 4.3 }
      ],
      towers: [],
      runway: { x: base.x - 9, z: 24, axis: 'z', length: 44, width: 9 },
      rail: null,
      buoys: [[-99, 12], [-57, 59], [-42, -20], [13, -69], [25, 1], [88, 29], [42, 40], [-35, 35]]
    };
  }

  return {
    kind: 'harbor',
    land: [
      { x: 0, z: -37.5, w: 200, d: 95, style: 'city' },
      { x: -25, z: 42.5, w: 150, d: 65, style: 'city' }
    ],
    roads: [
      ...[-78, -42, -6, 30, 66, 92].map(x => road('z', x, -84.5, x > 50 ? 8.5 : 74.5)),
      ...[-60, -24, 12, 48].map(z => road('x', z, -99.5, z > 10 ? 49.5 : 99.5))
    ],
    blocks: blocksAt([-90, -60, -24, 12, 48, 79], [-73, -43, -6, 30, 64]),
    towers: [[-17, -77, 10, 10, 25], [86, -70, 9, 11, 28]],
    runway: { x: base.x + 5, z: base.z + 10, axis: 'x', length: 60, width: 10 },
    rail: null,
    buoys: [[-116, -55], [-114, 18], [118, -53], [127, 24], [86, 106], [-53, 106]]
  };
}

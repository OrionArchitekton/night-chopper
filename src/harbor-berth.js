// A breakbulk coaster lies broadside to the north bank of the boat inlet.
// The open hold, two steel coils and quayside derrick read in the same view.
// All of the shapes go into the existing waterfront material/tier batches.
const iron = '#344957';
const hullBlue = '#396a70';
const deckGrey = '#84948d';
const cream = '#d2c9ad';
const copper = '#b9754c';

function steelCoil(art, x, bottom, z, radius, depth) {
  // The open bore lets the cargo read as rolled steel from a gameplay camera.
  const faceZ = z + depth / 2;
  const backZ = z - depth / 2;
  function point(i, r, atZ) {
    const a = i * Math.PI / 4;
    return [x + r * Math.cos(a), bottom + radius + r * Math.sin(a), atZ];
  }
  for (let i = 0; i < 8; i++) {
    const j = i + 1;
    art.quad('#718588', point(i,radius,faceZ), point(j,radius,faceZ),
      point(j,radius,backZ), point(i,radius,backZ));
    art.quad('#bdba9e', point(i,radius,faceZ), point(i,radius*.38,faceZ),
      point(j,radius*.38,faceZ), point(j,radius,faceZ));
    art.quad(iron, point(i,radius*.38,faceZ), point(i,radius*.38,backZ),
      point(j,radius*.38,backZ), point(j,radius*.38,faceZ));
    art.quad(deckGrey, point(i,radius,backZ), point(j,radius,backZ),
      point(j,radius*.38,backZ), point(i,radius*.38,backZ));
  }
}

function coaster(art, x, z) {
  const p = (u, y, v) => [x + u, y, z + v];
  const box = (color, u, y, v, w, h, d, style, tier) =>
    art.box(color, ...p(u, y, v), w, h, d, style, tier);
  // Bow flare, a lifted forecastle and a transom give the hull a silhouette
  // even when the high-detail rub rail and portholes are hidden.
  const stations = [
    [-14.8,0,2.7], [-12,2.15,2.56], [-8.5,3.50,2.05],
    [4.9,3.65,2.05], [12.5,3.23,2.1], [13.1,2.43,2.1]
  ];
  const rim = (s, side) => p(s[0],s[2],side*s[1]);
  for (const side of [-1,1]) {
    for (let i=1; i<stations.length; i++) {
      const a = stations[i-1], b = stations[i];
      const waterline = s => p(s[0]*.98, -.12, side*s[1]*.91);
      const keel = s => p(s[0]*.94,-.93,side*s[1]*.76);
      art.quad('#9b6557',keel(a),keel(b),waterline(b),waterline(a));
      art.quad(hullBlue,waterline(a),waterline(b),rim(b,side),rim(a,side));
      art.beam('#beb699',rim(a,side),rim(b,side),.16);
      art.beam(iron,p(a[0],.70,side*a[1]*.97),p(b[0],.70,side*b[1]*.97),.15,'solid','high');
    }
  }
  const end = stations.at(-1);
  art.quad(hullBlue, p(end[0]*.98,-.12,-end[1]*.91),p(end[0]*.98,-.12,end[1]*.91),rim(end,1),rim(end,-1));
  // Two narrow side decks frame a deliberately lower, shadowed hold.
  const shoulder = stations[2];
  art.tri(deckGrey,rim(stations[0],1),rim(stations[1],1),rim(stations[1],-1));
  art.quad(deckGrey,rim(stations[1],-1),rim(stations[1],1),rim(shoulder,1),rim(shoulder,-1));
  for (let i=3; i<stations.length; i++) {
    const a=stations[i-1], b=stations[i];
    for (const side of [-1,1]) {
      art.quad(deckGrey,rim(a,side),rim(b,side),p(b[0],b[2],side*2.48),p(a[0],a[2],side*2.48));
    }
  }
  box(iron,-1.55,1.23,0,13.92,.27,5.02);
  for (const side of [-1,1]) {
    box('#64736f',-1.6,1.95,side*2.48,14.0,1.15,.25);
    box(cream,-1.6,2.57,side*2.48,14.12,.18,.38);
  }
  for (const u of [-8.52,5.36]) box('#607374',u,1.96,0,.31,1.2,5.2);
  box(deckGrey,9.23,1.9,0,7.64,.31,5.03);
  // A partly closed, ribbed hatch; steel coils remain visible at the open end.
  box('#a9644d',-5.86,2.66,0,5.32,.32,5.22);
  for (const u of [-7.7,-6.0,-4.3]) box('#c18b64',u,2.86,0,.16,.12,4.96,'solid','high');
  for (const u of [-.80,2.34]) steelCoil(art,x+u,1.38,z,1.18,2.9);

  // Stepped aft accommodation, bridge wings and a dark glazing band.
  box(cream,8.42,3.13,0,6.04,2.14,5.18);
  box('#9dafa6',8.18,4.28,0,6.46,.20,6.32);
  box('#a5b5a8',7.85,4.72,0,4.78,.72,4.63);
  box('#385861',7.79,5.27,0,4.93,.79,4.8,'wet');
  box('#d3c5a4',7.79,5.79,0,5.37,.26,5.33);
  for (const side of [-1,1]) {
    for (const u of [6.36,8.0,9.61]) box(cream,u,5.29,side*2.414,.11,.75,.05,'solid','high');
    for (const u of [6.52,8.02,9.53]) box(iron,u,3.4,side*2.60,.52,.52,.06);
  }
  box(copper,11.52,3.90,-.45,1.88,3.63,2.02);
  box(iron,11.52,5.75,-.45,1.97,.68,2.1);
  box('#bdc0ac',8.6,6.66,-.2,.21,1.5,.21);
  box(iron,8.6,7.40,-.2,2.0,.18,.32);
  for (const u of [-10.65,10.9]) {
    box(iron,u,2.59,-2.33,.68,.57,.69);
    const bollardX = u < 0 ? 69.0 : 93.0;
    art.beam('#9b927e',p(u,2.8,-2.33),[bollardX,1.45,11.16],.14);
  }
  // Pale hawse plates and anchor shank on the camera-facing bow.
  art.beam(cream,p(-12.35,1.8,2.13),p(-10.39,1.65,2.88),.29);
  art.beam(iron,p(-11.33,1.83,2.59),p(-11.18,.98,2.56),.23);
}

function quayDerrick(art, x, z) {
  const p = (u,y,v) => [x+u,y,z+v];
  const box = (c,u,y,v,w,h,d,style,tier) => art.box(c,...p(u,y,v),w,h,d,style,tier);
  const beam = (c,a,b,width,style,tier) => art.beam(c,p(...a),p(...b),width,style,tier);
  // Travelling pedestal, counterweight, operator glass and triangulated jib.
  box('#727c78',0,1.47,0,5.6,.72,3.7);
  for (const u of [-1.84,1.84]) {
    for (const v of [-1.15,1.15]) beam(iron,[u,1.81,v],[u*.49,4.75,v*.62],.58);
  }
  box('#677e7e',0,4.77,0,3.03,.54,2.75);
  box(iron,.47,5.18,0,3.65,.48,2.46);
  box('#ad8d67',1.33,6.05,-.48,2.13,1.42,2.16);
  box('#7c9a9b',-.71,5.74,-.2,1.6,1.08,1.9);
  box('#365660',-.71,6.50,-.20,1.65,.53,1.98,'wet');
  box(cream,-.71,6.88,-.2,1.92,.22,2.22);
  const boomFoot=[-.72,5.4,.78], boomTip=[-7.0,10.8,6.45];
  for (const side of [-1,1]) {
    const a=[boomFoot[0]+side*.55,boomFoot[1],boomFoot[2]];
    const b=[boomTip[0]+side*.27,boomTip[1],boomTip[2]];
    beam('#c09261',a,b,.37);
    beam(iron,[.72+side*.64,5.34,-.65],[1.65+side*.40,9.60,-.52],.26);
    beam('#829392',[1.65+side*.40,9.60,-.52],b,.13);
    // Web joins the near and far chords of the truss.
    beam(copper,[a[0],a[1]+.90,a[2]],b,.23);
    for (let step=0; step<4; step++) {
      const at = (t, rise) => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t+rise*(1-t),a[2]+(b[2]-a[2])*t];
      beam(copper,at(step/4,0),at((step+1)/4,.9),.15,'solid','high');
    }
  }
  beam(iron,boomTip,[-7.0,3.65,6.45],.12);
  box('#9c835a',-7.0,3.56,6.45,1.06,.26,1.32);
}

function terminalTractor(art, x, z) {
  const box = (c,u,y,v,w,h,d,style,tier) => art.box(c,x+u,y,z+v,w,h,d,style,tier);
  for (const u of [-2.05,-.15,3.1]) {
    for (const side of [-1,1]) box(iron,u,1.60,side*.77,.8,.81,.42);
  }
  box('#658487',-1.08,2.01,0,3.55,.54,1.80);
  box(cream,-1.95,2.59,0,1.49,.76,1.78);
  box('#385864',-1.95,3.12,0,1.39,.56,1.74,'wet');
  box('#c0b499',-1.95,3.48,0,1.61,.19,1.95);
  box('#ad7750',2.37,1.97,0,4.12,.36,2.12);
  steelCoil(art,x+2.30,2.18,z,.77,1.40);
}

export function buildHarborBerth(art) {
  // A small extension along the existing city slab (top 1.05). The ship's
  // maximum z is 20.05; the moving rescue boat takes the open lane to its south.
  art.box('#516570',81,.07,10.48,27,1.37,2.60);
  art.box('#9c9b86',81,.90,10.48,27.2,.29,2.70);
  for (const x of [69.0,75.2,81.4,87.6,93.0]) {
    art.box(iron,x,.37,11.89,.78,1.34,.46);
    art.box('#98a198',x,1.25,11.16,.90,.39,.64);
  }
  art.box('#617579',81,1.08,8.03,20.08,.055,3.98);
  art.box('#b7a57f',81.1,1.12,9.82,20.04,.04,.17);
  coaster(art,84.6,16.4);
  quayDerrick(art,86,8.92);
  terminalTractor(art,76,7.75);
}

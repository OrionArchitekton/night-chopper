import { buildBasinIntakes } from './carrier-pump-art.js';

// The west boat leg runs north at x=-31. A pair of screw lifts marks its
// west bank; the operator's station looks down the channel from the next
// block. The big water staircase starts beyond the north flight limit.
const concrete = '#82938c';
const coping = '#b8c0ab';
const shadow = '#344a50';
const steel = '#456d71';
const rust = '#ae7954';
const lamps = '#d5ae74';

function bankLifts(art) {
  // The service walk follows the dry side of the floodwall. Its headstocks
  // line up with the original twin outfalls at z=-5 and z=-24.
  art.box('#596b68', -43.8, 1.18, -14.5, 2.8, .2, 29);
  for (const z of [-24, -5]) {
    for (const offset of [-2.5, 2.5]) {
      const at = z + offset;
      art.box(shadow, -43.3, 1.53, at, 1.55, .56, 1.35);
      art.box(rust, -43.3, 2.15, at, .72, .70, .82);
      art.box(coping, -43.3, 2.59, at, 1.01, .18, 1.02);
    }
    art.beam(steel, [-43.3, 1.89, z-3.65], [-43.3, 1.89, z+3.65], .22);
    for (let s = -2; s <= 2; s++)
      art.box(s%2 ? coping : shadow, -41.90, .28+s*.27, z, .25, .27, .44);
  }
}

function pumpStation(art) {
  // The standing pump block occupies a 14 x 14 collision volume centred
  // at (-54,-53), top 9.45. Its stacks, tank and existing pumpwork remain.
  const x = -54, z = -53;
  const box = (color, u, y, v, w, h, d, style, tier) =>
    art.box(color, x+u, y, z+v, w, h, d, style, tier);
  box('#60756e', 0, 2.54, 4.55, 12.9, 2.85, 3.15);
  box(coping, 0, 4.06, 4.6, 13.1, .28, 3.3);
  // Daylight under the overhang separates the upper control room from
  // the two recessed gate bays. Keep the south and east elevations open.
  for (const u of [-5.75, 0, 5.75]) {
    box(concrete, u, 2.63, 6.37, .74, 2.98, .97);
  }
  for (const u of [-2.9, 2.9]) {
    box(shadow, u, 2.50, 6.16, 4.63, 2.44, .15);
    for (const dy of [-.58, 0, .58])
      box(steel, u, 2.50+dy, 6.29, 4.20, .16, .19,'solid','high');
  }
  box(steel, -.8, 7.23, 1.75, 9.60, 2.06, 6.8);
  box(shadow, -.8, 7.55, 5.22, 9.03, 1.06, .16);
  for (const u of [-4.33,-2,.33,2.66])
    box(u<0 ? lamps : '#839e97', u, 7.52, 5.33, 1.85, .72, .08,'glow');
  box('#c7bf9f', -.78, 8.54, 1.78, 10.42, .48, 7.45);
  for (const u of [-5.10,3.42])
    box(steel, u, 5.52, 5.10, .63, 2.65, .70);
  box(rust, 5.45, 3.82, 4.40, .59, 5.42, .59);
  art.beam(rust, [x+5.45,6.45,z+4.40], [x+5.45,6.45,z-1.70], .57);
}

// Closed concrete side sections seen both from water level and from above.
// Coordinates are in the transverse section of the works, where z decreases
// upstream and y is the elevation of the sidewall coping.
function tieredWall(art, centerX, width, profile) {
  const left = centerX-width/2, right = centerX+width/2;
  for (let i = 1; i < profile.length; i++) {
    const [za,ya] = profile[i-1], [zb,yb] = profile[i];
    const color = i%2 ? concrete : '#728882';
    // The vertical risers have zero length in plan and need only a cap.
    if (za !== zb) {
      art.quad(color,[left,-1,za],[left,ya,za],[left,yb,zb],[left,-1,zb]);
      art.quad(color,[right,-1,zb],[right,yb,zb],[right,ya,za],[right,-1,za]);
    }
    art.quad(za === zb ? shadow : coping,[left,ya,za],[right,ya,za],[right,yb,zb],[left,yb,zb]);
  }
  const [front,y] = profile[0];
  art.quad(concrete,[left,-1,front],[right,-1,front],[right,y,front],[left,y,front]);
}

function spillChannels(art) {
  // The east training wall meets the west end of the original dam.
  // The toe stays five metres past the flight limit even at full climb.
  const nose = -98, tread = 4.1, rise = 2.65, bed = -.55;
  const profile = [[nose+1,bed+1.42]];
  for (let step = 0; step < 6; step++) {
    const front = nose-step*tread, y = bed+step*rise;
    if (step) profile.push([front,y+1.42]);
    profile.push([front-tread,y+1.42]);
    for (const x of [-65.4,-53.0]) {
      const width = 11.05;
      // A wet concrete nose and an inset broken sheet make individual
      // risers visible from the boat even when rain motion is reduced.
      art.box(step%2 ? '#687f79' : '#738b84', x, (y-1.4)/2, front-tread/2, width,y+1.4,tread);
      const l = x-width*.47, r = x+width*.47, back = front-tread;
      art.quad('#447a80',[l,y+.05,front],[r,y+.05,front],[r,y+.05,back],[l,y+.05,back],'wet');
      if (step) {
        art.quad('#97b8af',[l,y+.05,front],[l+.36,y-rise+.10,front+.70],
          [r-.45,y-rise+.10,front+.70],[r,y+.05,front],'wet');
        art.quad('#bad2c5',[l+.36,y-rise+.13,front+.70],[l+.73,y-rise+.13,front+1.14],
          [r-.83,y-rise+.13,front+1.44],[r-.45,y-rise+.13,front+.70],'wet');
      }
      art.quad('#88aba4',[l+.3,y+.09,front],[r-.15,y+.09,front],[r-.46,y+.09,front-.65],[l+.70,y+.09,front-.35],'wet');
      for (const shift of [-2.8, 1.9])
        art.tri('#8fb5af',[x+shift-.65,y+.10,front-.6],[x+shift+.68,y+.10,front-tread+.55],
          [x+shift+.38,y+.10,front-1.15],'wet','high');
    }
  }
  for (const x of [-71.65,-59.2,-46.75]) tieredWall(art,x,1.75,profile);
  // Tailwater moving into the original basin. The existing open-water
  // shader below owns all animation, including its reduced-motion setting.
  for (const x of [-65.4,-53.0]) {
    art.quad('#547f80',[x-5.4,-.60,nose],[x-6.1,-.60,nose+2.7],
      [x+4.7,-.60,nose+4.1],[x+5.4,-.60,nose],'wet');
  }
}

function crestWorks(art) {
  // The existing stack at (-64,-143.59) rises to y=26.64. The new
  // headstocks stand 21.6 m downstream of it, in front of its footprint.
  // Copper coping and tall louvers pick up the old chimney's silhouette.
  art.box('#a18b70',-64,26.40,-143.59,13.42,.46,11.40);
  for (const x of [-68.0,-64,-60.0]) {
    art.box(shadow,x,19.45,-138.0,2.75,9.0,.22);
    for (const y of [16.85,19.5,22.15])
      art.box(steel,x,y,-137.80,2.73,.40,.36);
  }

  // Heavy closed footings tie the upper gates and control room into one
  // sill. Real open bays let the distant skyline show through the hoist.
  art.box('#586f6d', -48, 5.92,-129.8, 59,14,16);
  art.box(concrete, -47.5, 12.85,-129.7,60,.94,16.4);
  for (const x of [-71.65,-59.2,-46.75]) {
    art.box(concrete,x,16.16,-122,2.5,7.4,5.9);
    art.box(coping,x,19.85,-122,3.0,.45,6.28);
    art.box(steel,x,23.60,-122,1.39,7.5,1.7);
    art.beam(steel,[x,20.4,-124.7],[x,25.4,-122],.83);
  }
  for (const x of [-65.4,-53.0]) {
    art.box(shadow,x,14.69,-124.85,10.1,3.5,.75);
    for (const y of [13.66,14.80,15.94]) art.box(steel,x,y,-124.28,9.98,.24,.52);
    for (const u of [-3.3,3.3]) art.beam('#6e756a',[x+u,16.49,-122],[x+u,24.13,-122],.20);
  }
  for (const z of [-123.4,-120.5]) {
    art.box(rust,-59.2,25.07,z,28.5,.65,.65);
    art.box('#d29a68',-59.2,27.37,z,28.5,.6,.66);
    for(let x=-73.1; x< -46; x+=4.65) {
      art.beam(rust,[x,25.2,z],[x+2.32,27.23,z],.34);
      art.beam(rust,[x+2.32,27.23,z],[x+4.65,25.2,z],.34);
    }
  }
  art.box(shadow,-58.3,26.29,-122,5.6,2.1,4.9);
  art.box(coping,-58.3,27.62,-122,6.1,.56,5.35);

  // The channel-side control room looks south over the old dam. Setbacks,
  // canted buttresses and a deep roof shade break up the broad wet walls.
  art.box('#617c7c',-33.7,16.17,-127.7,22.6,6.5,12.7);
  for (const x of [-43.6,-36.7,-29.8,-23.5])
    art.beam(concrete,[x,12.9,-118.3],[x,19.45,-122.2],1.17,'solid','all',1.52);
  art.box(coping,-32.7,19.40,-126.4,22.7,.83,12.4);
  art.box('#466669',-31.8,22.03,-127.6,18.1,4.8,9.35);
  art.box(shadow,-31.8,22.64,-122.79,18.45,2.35,.40);
  for (const [i,u] of [-6.75,-3.38,0,3.38,6.75].entries())
    art.box(i<2 ? '#d6b57c' : '#92a99f',-31.8+u,22.58,-122.53,2.93,1.56,.20,'glow');
  art.box('#bdd0bb',-32.4,24.65,-127.3,20.3,.85,11.1);
  art.box(steel,-25.9,26.0,-128.8,4.1,2.1,4.7);
  art.box(coping,-25.9,27.19,-128.8,4.6,.32,5.1);
  art.box('#586f6d',-34.1,5.92,-119.2,25.9,14,6.2);
  art.box(concrete,-34.1,12.85,-119.2,26.0,.94,6.25);
  // An external stair connects the upper room to the gallery deck.
  for(let i=0; i<9; i++)
    art.box(i%2 ? '#7e938a' : '#8c9c90',-22.18,13.35+i*.72/2,-118.7-i*.85,2.15,.34+i*.72,.92);
  art.beam(rust,[-21.22,14.56,-118.32],[-21.22,20.25,-125.5],.17);
  for (let x=-42; x<=-25; x+=2.7) {
    art.box(shadow,x,16.67,-121.27,1.4,1.35,.18);
    art.box('#b8aa86',x,16.58,-121.12,1.01,.74,.15,'glow','high');
  }
}

export function buildRainfallSpillway(art) {
  buildBasinIntakes(art);
  bankLifts(art);
  pumpStation(art);
  spillChannels(art);
  crestWorks(art);
}

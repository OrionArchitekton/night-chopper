import { buildCalderaWorks } from './stormbreak-works.js';

// The last mission's geothermal station is built into the existing flight map.
// Exterior terraces stop clear of the playable convoy lane. All scenery inside
// the map stays below the cruiseline; the fixed rescue roofs remain unobstructed.
const TAU = Math.PI * 2;
const basalt = ['#51444c', '#655358', '#635057', '#413e48', '#725a56'];
const scoria = ['#88685b', '#775b50', '#9a7561', '#785a52'];

function crater(art) {
  const slices = 66;
  const section = [];
  for (let i = 0; i < slices; i++) {
    const a = i * TAU / slices;
    const corrugation = Math.sin(7 * a + .4) + .6 * Math.sin(11 * a - .7);
    const shoulder = 1.3 * Math.sin(3 * a + .35);
    const local = (r, h, skew = 0) => [(r + corrugation) * Math.sin(a + skew), h, -8 + (r + corrugation) * Math.cos(a + skew)];
    section.push([
      local(33.1 + shoulder, 1.11), local(29.4 + shoulder, 3.5 + corrugation * .4),
      local(27.8 + shoulder, 4.15 + corrugation * .3), local(25, 8.6 + corrugation * .4),
      local(23.4, 10.35 + corrugation * .55), local(20.4, 11.25 + corrugation + shoulder * .4),
      local(18.8, 8.7 + corrugation * .85), local(17.2, 5.5 + corrugation * .55),
      local(16.5, 5.15 + corrugation * .55), local(14.2, 1.31, .025)
    ]);
  }
  const colors = [basalt, scoria, basalt, scoria, scoria, basalt, basalt, scoria, basalt];
  for (let i = 0; i < slices; i++) {
    const a = section[i], b = section[(i + 1) % slices];
    for (let layer = 0; layer < colors.length; layer++) {
      const p = colors[layer];
      art.tri(p[(i + layer) % p.length], a[layer], b[layer], b[layer + 1]);
      art.tri(p[(i + 2 * layer + 1) % p.length], a[layer], b[layer + 1], a[layer + 1]);
    }
    // Small orange joints descend only on the inside face. The stock HUD owns
    // the hazard boundary, which is deliberately distinct from these seams.
    if (i % 11 === 2) {
      for (let k = 6; k < 9; k++) {
        const near = point => [point[0] * .993, point[1] + .08, -8 + (point[2] + 8) * .993];
        art.beam(k === 8 ? '#ffb36e' : '#d46b4d', near(a[k]), near(a[k + 1]), .23, 'glow', 'high');
      }
    }
  }
}

function escarpment(art, profile, at) {
  const sections = profile.map(([s, crest, depth], i) => {
    const tilt = Math.sin(i * 1.61) * 2.8;
    return [at(s, -3.35, depth), at(s + tilt, crest * .29, depth + 6),
      at(s + tilt, crest * .31, depth + 9), at(s - tilt, crest * .69, depth + 14),
      at(s - tilt, crest * .72, depth + 19), at(s + tilt, crest, depth + 25),
      at(s + tilt, crest * .88, depth + 39), at(s, -3.4, depth + 57)];
  });
  for (let i = 0; i < sections.length - 1; i++) {
    const [s,h,d] = profile[i], [end,hh,dd] = profile[i + 1];
    // Talus aprons, fluting and narrow strata give the wall an eroded face at
    // flight scale. Their toes project toward the valley, not the flight deck.
    const width = end-s;
    for (let j = 0; j < 3; j++) {
      const f = (j + .38)/3, span = width*(.13 + .02*Math.sin(i+j));
      const center=s+width*f, height=h+(hh-h)*f, setback=d+(dd-d)*f;
      const toe=at(center,-3.26,setback-2.5);
      const saddle=at(center + span*.45,height*(.28+.10*Math.cos(i+j)),setback+3.4);
      const cap=at(center + span*.73,height*(.55+.07*Math.sin(i-j)),setback+12);
      const left=at(center-span*.82,-3.25,setback+.25), right=at(center+span*1.22,-3.25,setback+.7);
      art.tri('#645557',left,toe,saddle);
      art.tri('#55484e',toe,right,saddle);
      art.tri('#735c56',saddle,left,cap);
      art.tri('#695457',saddle,cap,right);
      const p=at(center+span*.28,height*.32,setback+5.2);
      art.tri('#957362',p,saddle,at(center-span*.78,height*.28,setback+6.1),'solid','high');
    }
    for (let n = 0; n < 7; n++) {
      const a = sections[i], b = sections[i + 1];
      const tones = n % 2 ? scoria : basalt;
      art.tri(tones[(i + n) % tones.length], a[n], b[n], b[n + 1]);
      art.tri(tones[(i + n + 1) % tones.length], a[n], b[n + 1], a[n + 1]);
    }
  }
}

function basaltFan(art, x, z, lean, count) {
  // Vertical polygonal joints distinguish the basalt cliffs from piled scree.
  for (let i = 0; i < count; i++) {
    const h = 1.2 + Math.sin(i * 2.19 + .5) * .7 + Math.sin(Math.PI * (i + 1)/(count + 1)) * 3.5;
    const cx = x + i * 1.52, cz = z + lean * i + Math.sin(i * 1.43) * .8, sides = 5;
    const corner = (j, bottom) => {
      const a = j * TAU / sides + .24, r = bottom ? 1.6 : 1.28;
      return [cx + Math.cos(a) * r, bottom ? -3.22 : h + .22 * Math.cos(a), cz + Math.sin(a) * r];
    };
    for (let j = 0; j < sides; j++) {
      const a = corner(j, false), b = corner(j + 1, false);
      art.quad(basalt[(j + i) % basalt.length], a, b, corner(j + 1, true), corner(j, true));
      art.tri(scoria[(j + i) % scoria.length], [cx, h + .25, cz], a, b);
    }
  }
}

function evacuationStation(art, site, watchRoom) {
  const {x, z, y} = site;
  const cream = '#dbc6ad', oxide = '#9e503b', slate = '#42484e', glass = '#536775';
  // Rescue sites are 13 m square. Dress the perimeter below the working roof.
  art.box(oxide, x, y * .51, z + 6.53, 12.95, y - 1.7, .35);
  art.box(slate, x - 6.53, y * .51, z, .35, y - 1.7, 12.9);
  art.box(cream, x, y - .55, z + 6.65, 13.6, .85, .57);
  art.box(cream, x - 6.65, y - .55, z, .57, .85, 13.6);
  // Continuous clerestory, vertical mullions and asymmetric covered entrance.
  art.box(glass, x, y - 2.26, z + 6.77, 12.4, 1.55, .13, 'wet');
  art.box('#ffce94', x - 2.86, y - 2.28, z + 6.86, 4.35, .54, .11, 'glow');
  for (const dx of [-5.8, -3.5, -1.2, 1.1, 3.4, 5.7])
    art.box(slate, x + dx, y - 2.28, z + 6.90, .23, 1.63, .18);
  art.box(slate, x + 3, 2.4, z + 6.87, 3.2, 2.7, .25);
  art.box(cream, x + 3, 3.94, z + 7.35, 4.5, .3, 2.12);
  for (const dx of [1.0,5.0]) art.box('#76625c', x + dx, 2.51, z + 8.28, .20, 2.76, .20);
  if (watchRoom) {
    // The entrance tower occupies the far corner away from the winch circle.
    art.box(slate, x + 4.88, y + .73, z - 4.8, 3.35, 1.48, 3.31);
    art.box(glass, x + 4.88, y + 1.87, z - 4.8, 3.56, 1.08, 3.55, 'wet');
    art.box(cream, x + 4.88, y + 2.54, z - 4.8, 3.96, .34, 3.89);
    art.box('#e6a779', x + 4.88, y + 1.71, z - 2.99, 2.33, .23, .11, 'glow');
  }
}

function commandPost(art) {
  // Prefabricated shelters step down toward the home runway and repeat at
  // the far-north truck checkpoint. Roof crosses are painted in ash-white.
  for (const [x,z,units] of [[-91,31,2], [-40,-90,3]]) {
    art.box('#584f51',x,1.18,z,units*6.4+1, .4,9.3);
    for (let j = 0; j < units; j++) {
      const cx = x + (j - (units - 1) / 2) * 6.4;
      art.box('#9a593f',cx,2.88,z,5.8,3.1,7.2);
      const front = z + 3.72, eave = 4.52, peak = 5.88;
      for (const side of [-1,1]) {
        const lip = cx + side * 3.2;
        art.quad('#aeb5ac',[lip,eave,z-3.8],[lip,eave,front],[cx,peak,front],[cx,peak,z-3.8]);
        art.tri('#8c7160',[lip,eave,front],[cx,peak,front],[cx,eave,front]);
      }
      art.box('#443e41',cx + 1.23,2.65,front,1.55,2.5,.13);
      art.box('#f2c496',cx - 1.18,3.16,front,1.23,.74,.13,'glow');
      art.box('#d4c7b1',cx,4.15,front+.46,5.95,.23,1.38);
      // Stencil sits flush on the slope, painted instead of a floating marker.
      const p = (dx,dz) => [cx + dx, peak - Math.abs(dx)*(peak-eave)/3.2 + .025, z + dz];
      art.quad('#ac4e3c',p(.62,-.30),p(2.62,-.30),p(2.62,.30),p(.62,.30));
      art.quad('#ac4e3c',p(1.31,-1.05),p(1.91,-1.05),p(1.91,1.05),p(1.31,1.05));
    }
    const tower = x - units*3.2 - 2.6;
    for (const sx of [-1,1]) for (const sz of [-1,1]) {
      art.beam('#817471',[tower+sx*1.7,1.05,z+sz*1.7],[tower+sx*.9,8.2,z+sz*.9],.34);
      art.beam('#ac9d86',[tower+sx*1.49,2.85,z+sz*1.49],[tower-sx*1.04,6.9,z+sz*1.04],.14,'solid','high');
    }
    art.box('#443f49',tower,8.29,z,3.4,.38,3.4);
    art.box('#cc865a',tower,9.13,z,2.56,1.37,2.56);
    art.box('#ffe2a7',tower,9.46,z+1.30,2.2,.44,.12,'glow');
    art.box('#66646b',tower,9.98,z,3.15,.36,3.15);
  }
}

function coolLava(material, core) {
  if (!material) return;
  // The existing lava sheet covers the whole horizon. A static world-space
  // flow field breaks it into cooled plates and luminous seams without another
  // screen pass, timer, light, texture request or GPU resource owner.
  material.customProgramCacheKey = () => 'nc18-lava-' + (core ? 'pool' : 'sheet');
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 vCalderaFloor;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `#include <project_vertex>
      vec4 pCaldera = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        pCaldera = instanceMatrix * pCaldera;
      #endif
      vCalderaFloor = (modelMatrix * pCaldera).xz;`);
    shader.fragmentShader = 'varying vec2 vCalderaFloor;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      vec2 p = vCalderaFloor;
      vec2 warp = vec2(sin(p.y*.128 + sin(p.x*.08)), sin(p.x*.112 + p.y*.045));
      vec2 q = p + 2.35*warp;
      float channel = abs(sin(q.y*.17 + q.x*.12 + .72*sin(q.x*.31) +.31*sin(q.y*.62)));
      float joint = abs(sin(q.x*.389 - q.y*.19 + 1.23*sin(q.y*.227)));
      float line = min(channel, joint*1.15+.095+.065*sin(q.y*.37));
      float hot = 1.-smoothstep(.025,.23 + fwidth(line),line);
      float skin = .52+.18*sin(q.y*1.21+q.x*.72)+.14*sin(q.x*2.09-q.y*.77);
      vec3 plate = mix(vec3(.052,.037,.043),vec3(.22,.101,.068),skin);
      vec3 melt = mix(vec3(.81,.148,.038),vec3(1.,.54,.16),1.-smoothstep(0.,.12,line));
      diffuseColor.rgb = mix(plate, melt, ${core ? '.32 + hot*.68' : 'hot'});`);
  };
  material.needsUpdate = true;
}

export function buildStormbreak(art, world, mission) {
  crater(art);
  // Set the north wall back behind the transfer hall. The toes of the cut and
  // both transitions stay outside the flight boundary, even at the lowest altitude.
  const crown = [[-185,25,5],[-139,34,2],[-112,25,5],[-95,37,19],[-82,28,15],[-65,47,18],[-51,39,19],
    [-39,26,15],[-26,30,18],[-12,46,16],[3,57,7],[15,45,7],[32,32,1],[45,38,3],[57,29,2],
    [75,45,4],[92,53,5],[107,35,0],[122,29,5],[152,41,6],[183,23,8]];
  escarpment(art,crown,(s,h,d)=>[s,h,-89-d]);
  for (const side of [-1,1])
    escarpment(art,[[-94,31,5],[-76,38,2],[-55,26,4],[-34,39,2],[-15,31,1],[8,22,6],
      [27,33,0],[47,23,3],[64,28,4],[84,18,1],[112,10,8]],(s,h,d)=>[side*(105+d),h,s]);
  for (const [x,z,lean,count] of [[-48,22,.16,9],[35,-24,-.45,7],[-40,-39,.38,9],[6,30,-.36,10]])
    basaltFan(art,x,z,lean,count);
  for (const [i,site] of mission.sites.entries()) if (!site.platform) evacuationStation(art, site, i%3===0);
  commandPost(art);
  buildCalderaWorks(art, mission);
  for (const k of ['box:lava','cylinder:lava','box:lavaCore','cylinder:lavaCore']) {
    coolLava(world.group.getObjectByName(k)?.material, k.endsWith('Core'));
  }
}

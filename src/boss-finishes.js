import { Material } from 'three';
import { finishFlightGlass } from './flight-glazing.js';
import { attachHeroFresnelRim } from './tactical-diorama-lighting.js';

// The stock GLBs use metres in object space. Keeping the markings in that space
// makes them follow each airframe and its articulated parts through a turn.
const paintSchemes = {
  'boss-gunship': `
    // Orange engine shrouds, pale dorsal armor and a dark aft service panel.
    float side = abs(bossPoint.x);
    float cowl = smoothstep(1.58, 1.90, side);
    float shoulder = smoothstep(-1.45, -1.13, bossPoint.z) * (1.0 - smoothstep(.12, .39, bossPoint.z));
    float tail = smoothstep(.60, .76, bossPoint.z) * (1.0 - smoothstep(1.46, 1.55, bossPoint.z));
    paint = mix(paint, vec3(.60, .62, .51), .68);
    paint = mix(paint, vec3(.55, .19, .045), max(cowl * .83, shoulder * .55));
    paint *= 1.0 - tail * .45;
    float station = (bossPoint.z + .28 * side) / 1.33;
    float seam = bossJoint(station);
    paint *= 1.0 - .36 * seam;
    wear = bossEdge(station) * (.48 + .28 * sin(bossPoint.x * 7.0 + bossPoint.y * 8.0));
  `,
  'boss-interceptor': `
    // Oxide-red wing roots give way to graphite swept tips and bare service edges.
    float sweep = abs(bossPoint.x) - .28 * bossPoint.z;
    float tip = smoothstep(1.35, 2.25, sweep);
    paint = mix(paint, vec3(.36, .055, .066), .65);
    paint = mix(paint, vec3(.055, .078, .10), tip * .91);
    float station = (bossPoint.z - .83 * abs(bossPoint.x) + .2) / 1.58;
    paint *= 1.0 - .38 * bossJoint(station);
    wear = bossEdge(station) * .56;
  `,
  'boss-storm': `
    // Alternating titanium and blue ceramic armor leaves the center dome,
    // recessed lamps, and the open spaces between rim shoes clearly separate.
    float radius = length(bossPoint.xz);
    float azimuth = atan(bossPoint.z, bossPoint.x + .00001) * .95493;
    float petal = .5 + .5 * cos(azimuth * 6.28318);
    paint = mix(vec3(.055, .10, .20), vec3(.32, .48, .60), smoothstep(.17, .74, petal));
    paint = mix(paint, vec3(.52, .65, .69), smoothstep(3.68, 3.89, radius) * .80);
    float station = (radius - .38) / 1.26;
    paint *= 1.0 - .38 * max(bossJoint(station), bossJoint(azimuth + .5));
    wear = bossEdge(station) * (.46 + .19 * petal);
  `,
  'boss-stage-0-harbor-warden': `
    // Maritime patrol slate hull with safety-orange sponsons and waterline salt wear.
    float side = abs(bossPoint.x);
    float sponson = smoothstep(1.50, 2.05, side);
    float band = smoothstep(-1.40, -1.05, bossPoint.z) * (1.0 - smoothstep(.18, .48, bossPoint.z));
    paint = mix(paint, vec3(.28, .36, .43), .70);
    paint = mix(paint, vec3(.78, .29, .08), max(sponson * .82, band * .58));
    float station = (bossPoint.z + .24 * side) / 1.28;
    paint *= 1.0 - .34 * bossJoint(station);
    wear = bossEdge(station) * (.42 + .24 * smoothstep(-.6, .2, bossPoint.y));
  `,
  'boss-stage-1-crosswind': `
    // Urban stealth obsidian-graphite with electric cyan leading-edge chines.
    float chine = abs(bossPoint.x) - .46 * bossPoint.z;
    float lead = smoothstep(.75, 1.35, chine) * (1.0 - smoothstep(1.65, 2.25, chine));
    paint = mix(paint, vec3(.075, .095, .125), .78);
    paint = mix(paint, vec3(.14, .68, .82), lead * .75);
    float station = (bossPoint.z - .65 * abs(bossPoint.x)) / 1.45;
    paint *= 1.0 - .40 * bossJoint(station);
    wear = bossEdge(station) * .50;
  `,
  'boss-stage-2-blackout': `
    // Midnight indigo EMP carrier with glowing violet capacitor ring seams.
    float radius = length(bossPoint.xz);
    float azimuth = atan(bossPoint.z, bossPoint.x + .00001) * .95493;
    float sector = .5 + .5 * cos(azimuth * 6.28318);
    paint = mix(vec3(.08, .08, .19), vec3(.24, .22, .48), smoothstep(.20, .78, sector));
    paint = mix(paint, vec3(.48, .36, .82), smoothstep(3.55, 4.10, radius) * .76);
    float station = (radius - .32) / 1.18;
    paint *= 1.0 - .38 * max(bossJoint(station), bossJoint(azimuth + .5));
    wear = bossEdge(station) * (.44 + .22 * sector);
  `,
  'boss-stage-3-ridgekeeper': `
    // Copper-basin quarry ochre plates with dark basalt hazard stripes.
    float diag = fract((bossPoint.z * .68 + abs(bossPoint.x) * .52) * .85);
    float stripe = smoothstep(.42, .48, diag) * (1.0 - smoothstep(.76, .82, diag));
    paint = mix(paint, vec3(.36, .24, .16), .72);
    paint = mix(paint, vec3(.78, .40, .14), stripe * .72);
    float station = (bossPoint.z + .34 * abs(bossPoint.x)) / 1.24;
    paint *= 1.0 - .38 * bossJoint(station);
    wear = bossEdge(station) * (.56 + .20 * sin(bossPoint.x * 6.0));
  `,
  'boss-stage-4-whiteout': `
    // Polar glacier white armor with rescue-orange wingtips and rime-ice wear.
    float tip = smoothstep(2.40, 3.25, abs(bossPoint.x));
    float bellyMask = smoothstep(-.4, .25, bossPoint.y);
    paint = mix(vec3(.62, .73, .81), vec3(.78, .85, .90), bellyMask * .70);
    paint = mix(paint, vec3(.86, .34, .11), tip * .84);
    float station = (bossPoint.z + .18 * abs(bossPoint.x)) / 1.36;
    paint *= 1.0 - .30 * bossJoint(station);
    wear = bossEdge(station) * (.40 + .25 * tip);
  `,
  'boss-stage-5-daybreak': `
    // Royal guard bronze-gold and deep plum citadel armor plating.
    float spine = 1.0 - smoothstep(.35, 1.35, abs(bossPoint.x));
    float sweep = smoothstep(-.6, 1.6, bossPoint.z + .45 * abs(bossPoint.x));
    paint = mix(vec3(.24, .12, .16), vec3(.52, .35, .18), spine * .78);
    paint = mix(paint, vec3(.78, .62, .26), sweep * .38);
    float station = (bossPoint.z - .42 * abs(bossPoint.x)) / 1.32;
    paint *= 1.0 - .35 * bossJoint(station);
    wear = bossEdge(station) * .62;
  `,
  'boss-stage-6-downpour': `
    // Amphibious storm-teal hull with high-contrast yellow pontoon hazard stripes.
    float hull = smoothstep(1.30, 1.85, abs(bossPoint.x));
    float deck = smoothstep(.20, .65, bossPoint.y);
    paint = mix(vec3(.11, .28, .33), vec3(.18, .40, .44), deck * .65);
    paint = mix(paint, vec3(.78, .66, .16), hull * smoothstep(-.9, .6, bossPoint.z) * .68);
    float station = (bossPoint.z + .22 * abs(bossPoint.x)) / 1.25;
    paint *= 1.0 - .36 * bossJoint(station);
    wear = bossEdge(station) * .48;
  `,
  'boss-stage-7-firebrand': `
    // Scorched charcoal-titanium bomber plating with molten-amber wing chevrons.
    float chevron = abs(bossPoint.x) - .68 * bossPoint.z;
    float ember = smoothstep(.25, .65, chevron) * (1.0 - smoothstep(1.35, 1.85, chevron));
    paint = mix(vec3(.14, .11, .12), vec3(.22, .15, .14), .75);
    paint = mix(paint, vec3(.84, .28, .08), ember * .80);
    float station = (bossPoint.z - .72 * abs(bossPoint.x)) / 1.48;
    paint *= 1.0 - .40 * bossJoint(station);
    wear = bossEdge(station) * (.54 + .22 * ember);
  `,
  'boss-stage-8-borealis': `
    // Hypersonic forward-swept arctic silver-blue with aurora-cyan strakes.
    float fSweep = abs(bossPoint.x) + .62 * bossPoint.z;
    float strake = smoothstep(.45, .85, fSweep) * (1.0 - smoothstep(1.45, 1.95, fSweep));
    paint = mix(vec3(.26, .35, .44), vec3(.44, .56, .66), .68);
    paint = mix(paint, vec3(.22, .82, .74), strake * .76);
    float station = (bossPoint.z + .68 * abs(bossPoint.x)) / 1.46;
    paint *= 1.0 - .34 * bossJoint(station);
    wear = bossEdge(station) * .52;
  `,
  'boss-stage-9-tempest': `
    // Dreadnought obsidian-gunmetal with volcanic magma-orange citadel trim.
    float citadel = 1.0 - smoothstep(.55, 1.45, abs(bossPoint.x)) * (1.0 - smoothstep(.45, 1.15, bossPoint.y));
    float pod = smoothstep(2.35, 3.05, abs(bossPoint.x));
    paint = mix(vec3(.10, .11, .14), vec3(.20, .21, .25), citadel * .62);
    paint = mix(paint, vec3(.88, .32, .08), max(pod * .76, smoothstep(1.15, 1.65, bossPoint.y) * .55));
    float station = (bossPoint.z + .30 * abs(bossPoint.x)) / 1.38;
    paint *= 1.0 - .42 * bossJoint(station);
    wear = bossEdge(station) * (.58 + .24 * sin(bossPoint.z * 5.0));
  `
};

function finishArmor(material, key) {
  material.userData = material.userData || {};
  if (material.userData.bossArmorKey === key) return;
  material.userData.bossArmorKey = key;

  const prevCacheKey = material.customProgramCacheKey;
  const prevOnBeforeCompile = material.onBeforeCompile;
  const defaultCacheKey = Material.prototype.customProgramCacheKey;
  const defaultCompile = Material.prototype.onBeforeCompile;
  material.customProgramCacheKey = function () {
    const base = prevCacheKey && prevCacheKey !== defaultCacheKey ? prevCacheKey.call(this) : '';
    return (base ? base + '/' : '') + 'night-chopper-armor-v1-' + key;
  };
  material.onBeforeCompile = function (shader, renderer) {
    if (prevOnBeforeCompile && prevOnBeforeCompile !== defaultCompile) {
      prevOnBeforeCompile.call(this, shader, renderer);
    }
    if (shader.vertexShader.includes('varying vec3 bossPoint;')) return;
    shader.vertexShader = 'varying vec3 bossPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n bossPoint = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec3 bossPoint;
      float bossJoint(float station) {
        float pixel = max(fwidth(station), .001);
        float joint = abs(fract(station + .5) - .5);
        return (1.0 - smoothstep(.011, .018 + pixel, joint)) * (1.0 - smoothstep(.08, .24, pixel));
      }
      float bossEdge(float station) { return bossJoint(station - .039); }
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 paint = diffuseColor.rgb;
      float wear = 0.0;
      ${paintSchemes[key]}
      diffuseColor.rgb = mix(paint, vec3(.42, .46, .45), wear);
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, .28, wear);
    `);
  };
  attachHeroFresnelRim(material, { role: 'boss', warmMix: 0.34, rimScale: 1.08 });
}

export function finishBossMaterial(material, key, reflection) {
  switch (material.name) {
    case 'Enamel upper panels':
      material.roughness = .48;
      material.metalness = .32;
      if (paintSchemes[key]) finishArmor(material, key);
      else attachHeroFresnelRim(material, { role: 'boss', warmMix: 0.34, rimScale: 1.08 });
      break;
    case 'Carbon belly':
      material.color.set('#293944');
      material.roughness = .78;
      material.metalness = .16;
      attachHeroFresnelRim(material, { role: 'boss', warmMix: 0.25, rimScale: 0.85 });
      break;
    case 'Carbon alloy trim':
      attachHeroFresnelRim(material, { role: 'boss', warmMix: 0.25, rimScale: 0.85 });
      break;
    case 'Identity stripe':
      material.roughness = .36;
      material.metalness = .24;
      attachHeroFresnelRim(material, { role: 'boss', warmMix: 0.34, rimScale: 1.04 });
      break;
    case 'Machined alloy':
      material.color.set('#BDCDC9');
      material.roughness = .28;
      material.metalness = .64;
      break;
    case 'Laminated cockpit glass':
    case 'Reflected canopy glass':
      material.roughness = .16;
      material.metalness = .35;
      finishFlightGlass(material, reflection);
      break;
  }
}

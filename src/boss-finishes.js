import { finishFlightGlass } from './flight-glazing.js';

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
  `
};

function finishArmor(material, key) {
  material.customProgramCacheKey = () => 'night-chopper-armor-v1-' + key;
  material.onBeforeCompile = shader => {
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
}

export function finishBossMaterial(material, key, reflection) {
  switch (material.name) {
    case 'Enamel upper panels':
      material.roughness = .48;
      material.metalness = .32;
      if (paintSchemes[key]) finishArmor(material, key);
      break;
    case 'Carbon belly':
      material.color.set('#293944');
      material.roughness = .78;
      material.metalness = .16;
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

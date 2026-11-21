import { Color, Vector3 } from 'three';

// The canopy reflects a simple sky and horizon. All cockpit panes share the
// same mission lighting, even when the aircraft changes during a sortie.
export function makeFlightReflection() {
  return {
    ncSky: { value: new Color('#acbfd6') },
    ncHorizon: { value: new Color('#3e526a') },
    ncGround: { value: new Color('#5a433e') },
    ncKey: { value: new Color('#ffd3a4') },
    ncKeyDirection: { value: new Vector3(-88, 74, 42).normalize() }
  };
}

export function setReflectionLight(uniforms, profile) {
  uniforms.ncSky.value.set(profile.overhead);
  uniforms.ncHorizon.value.set(profile.haze);
  uniforms.ncGround.value.set(profile.bounce);
  uniforms.ncKey.value.set(profile.key);
  uniforms.ncKeyDirection.value.set(...profile.from).normalize();
}

export function finishFlightGlass(material, uniforms) {
  material.customProgramCacheKey = () => 'night-chopper-flight-glass-v2';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform vec3 ncSky, ncHorizon, ncGround, ncKey, ncKeyDirection;
    `).replace('#include <opaque_fragment>', `
      vec3 eye = normalize(vViewPosition);
      vec3 reflected = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
      vec3 lower = mix(ncGround * 0.24, ncHorizon, smoothstep(-0.34, 0.04, reflected.y));
      vec3 sky = mix(lower, ncSky, smoothstep(0.00, 0.44, reflected.y));
      float horizonGlow = exp(-abs(reflected.y) * 9.0) * 0.22;
      sky += ncHorizon * horizonGlow;
      float ndotv = clamp(dot(normal, eye), 0.0, 1.0);
      float edge = 0.04 + 0.96 * pow(1.0 - ndotv, 4.0);
      float sunDot = max(dot(reflected, ncKeyDirection), 0.0);
      float glint = pow(sunDot, 96.0) * 0.48 + pow(sunDot, 18.0) * 0.14;
      outgoingLight = mix(outgoingLight, sky, 0.16 + 0.56 * edge) + ncKey * glint;
      #include <opaque_fragment>
    `);
  };
}

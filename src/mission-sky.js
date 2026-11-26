import * as THREE from 'three';

// The PMREM probe and analytic fallback retain one authored radiance field.
// Optional photographic scenery decorates only the visible background. Its LDR
// pixel values do not replace the explicit mission radiance calibration.
export function createMissionSkyUniforms({ photoTexture = null } = {}) {
  return {
    zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
    glow: { value: new THREE.Color() }, strength: { value: 0 },
    bearing: { value: new THREE.Vector2() }, uTime: { value: 0 },
    sunDirection: { value: new THREE.Vector3(1, 1, 0).normalize() },
    sunColor: { value: new THREE.Color() }, ground: { value: new THREE.Color() },
    cloudLight: { value: new THREE.Color() }, cloudShade: { value: new THREE.Color() },
    cloudCover: { value: .45 }, cloudOpacity: { value: .82 },
    sunRadiance: { value: 22 }, skyDetail: { value: 1 },
    night: { value: 0 }, groundGlow: { value: 0 }, groundRadiance: { value: .23 },
    skyPhoto: { value: photoTexture }, skyPhotoMix: { value: 0 },
    skyPhotoHorizon: { value: .44 }, skyPhotoExposure: { value: .96 },
    backdropPhoto: { value: null }, backdropMix: { value: 0 },
    backdropExposure: { value: 1 }, backdropYaw: { value: 0 },
    backdropAzimuthRepeat: { value: 1 },
    backdropHorizonFade: { value: .055 }
  };
}

export function setMissionSkyUniforms(uniforms, profile, mapKind) {
  uniforms.zenith.value.set(profile.sky);
  uniforms.horizon.value.set(profile.haze);
  uniforms.glow.value.set(profile.glow);
  uniforms.strength.value = profile.glowStrength;
  uniforms.bearing.value.set(profile.from[0], profile.from[2]).normalize();
  // Retain compatibility with the small lighting rigs used by object review.
  if (!uniforms.sunDirection) return;
  const isNight = profile.stars > .2;
  uniforms.sunDirection.value.set(...profile.from).normalize();
  uniforms.sunColor.value.set(profile.key);
  uniforms.ground.value.set(profile.bounce);
  uniforms.cloudLight.value.set(profile.cloudLight ?? profile.overhead);
  uniforms.cloudShade.value.set(profile.cloudShade ?? profile.sky);
  uniforms.cloudCover.value = profile.cloudCover ?? .45;
  uniforms.cloudOpacity.value = profile.cloudOpacity ?? .84;
  uniforms.sunRadiance.value = profile.sunRadiance ?? (isNight ? 1.35 : (mapKind === 'rain' || mapKind === 'snow' ? 4 : 28));
  uniforms.groundRadiance.value = profile.groundRadiance ?? .23;
  uniforms.night.value = isNight ? 1 : 0;
  uniforms.groundGlow.value = mapKind === 'volcano' ? .14 : mapKind === 'wildfire' ? .065 : 0;
  uniforms.skyPhotoMix.value = mapKind === 'harbor' && uniforms.skyPhoto.value ? 1 : 0;
}

// The lighting probe is a stable mission-load capture. The background-only
// photograph is explicitly compiled out of that probe; it adds no render pass.
const radiance = `
  uniform vec3 zenith, horizon, glow, sunDirection, sunColor, ground;
  uniform vec3 cloudLight, cloudShade;
  uniform sampler2D skyPhoto;
  uniform vec2 bearing;
  uniform float strength, uTime, cloudCover, cloudOpacity, sunRadiance, skyDetail, night, groundGlow, groundRadiance;
  uniform float skyPhotoMix, skyPhotoHorizon, skyPhotoExposure;
  #ifndef SKY_ENVIRONMENT
    uniform sampler2D backdropPhoto;
    uniform float backdropMix, backdropExposure, backdropYaw, backdropHorizonFade, backdropAzimuthRepeat;
    vec3 photographicBackdrop(vec3 d) {
      // Full image height describes the upper hemisphere: bottom = horizon,
      // top = zenith. Camera translation never moves the infinite backdrop.
      float longitude = atan(d.z, d.x) - atan(sunDirection.z, sunDirection.x) + backdropYaw;
      float rawTile = longitude / 6.28318530718 * backdropAzimuthRepeat + .5;
      float tileIdx = floor(rawTile);
      float fTile = fract(rawTile);
      float u = backdropAzimuthRepeat > 1.05
        ? (mod(tileIdx, 2.0) > 0.5 ? 1.0 - fTile : fTile)
        : fTile;
      float v = asin(clamp(d.y, 0.0, 1.0)) / 1.57079632679;
      vec3 photo = texture2D(backdropPhoto, vec2(clamp(u, 0.0015, 0.9985), v)).rgb;
      // Match the wrap at single-tile seam with a continuous derivative; multi-tile
      // repeats already meet with C0 mirror symmetry at both u=0 and u=1.
      float seam = backdropAzimuthRepeat > 1.05 ? 0.0 : (1.0 - smoothstep(0.0, .018, min(u, 1.0 - u)));
      if (seam > 0.0) {
        vec3 edge = texture2D(backdropPhoto, vec2(.001, v)).rgb;
        edge += texture2D(backdropPhoto, vec2(.999, v)).rgb;
        photo = mix(photo, .5 * edge, seam);
      }
      // Remove polar pinching when banking up into the zenith. A small pole
      // cap converges to the same radiance for every azimuth.
      if (d.y > .97) {
        vec3 pole = texture2D(backdropPhoto, vec2(.125, .995)).rgb;
        pole += texture2D(backdropPhoto, vec2(.375, .995)).rgb;
        pole += texture2D(backdropPhoto, vec2(.625, .995)).rgb;
        pole += texture2D(backdropPhoto, vec2(.875, .995)).rgb;
        photo = mix(photo, pole * .25, smoothstep(.97, 1.0, d.y));
      }
      return mix(horizon, photo * backdropExposure,
        smoothstep(0.0, backdropHorizonFade, max(d.y, 0.0)));
    }
  #endif
  float skyHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float skyNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(skyHash(i), skyHash(i + vec2(1, 0)), f.x),
               mix(skyHash(i + vec2(0, 1)), skyHash(i + vec2(1, 1)), f.x), f.y);
  }
  float skyCloudField(vec2 p) {
    mat2 turn = mat2(.8, -.6, .6, .8);
    float n = skyNoise(p) * .56;
    p = turn * p * 2.03 + 7.17;
    n += skyNoise(p) * .27;
    p = turn * p * 2.01 + 3.41;
    n += skyNoise(p) * .12;
    if (skyDetail > .5) n += skyNoise(turn * p * 2.02) * .05;
    return n;
  }
  vec3 missionSkyRadiance(vec3 direction) {
    vec3 d = normalize(direction);
    vec3 result = vec3(0.0);
    bool resolved = false;
    #ifndef SKY_ENVIRONMENT
      // Photographic scenery never supplies energy to the lighting probe;
      // illumination is calibrated explicitly in the mission light profile.
      if (backdropMix > .5) {
        result = photographicBackdrop(d);
        resolved = true;
      }
    #endif
    #ifdef SKY_ENVIRONMENT
      if (!resolved && d.y < 0.0) {
        float below = smoothstep(0.0, .7, -d.y);
        float horizonBand = exp(-max(-d.y, 0.0) * 4.8);
        float sunReflect = pow(max(dot(vec3(d.x, -d.y, d.z), sunDirection), 0.0), 22.0);
        vec3 cloudHorizon = mix(horizon, mix(cloudShade, cloudLight, 0.52), cloudCover * cloudOpacity * 0.48);
        vec3 bounceCol = mix(cloudHorizon * 0.96, ground * (groundRadiance * 1.45) + glow * (groundGlow * 1.55), below);
        bounceCol += glow * strength * horizonBand * (0.20 + night * 0.16);
        bounceCol += sunColor * sunReflect * (0.26 + 0.14 * (1.0 - night)) * horizonBand;
        result = bounceCol;
        resolved = true;
      }
    #endif
    if (!resolved && skyPhotoMix > .5) {
      // The asset is an LDR photographic-style panorama, decoded from sRGB by
      // the texture. It is not a calibrated HDRI. Its light opening is rotated
      // to the mission key bearing; no second painted sun is introduced.
      float longitude = atan(d.z, d.x) - atan(sunDirection.z, sunDirection.x);
      float u = fract(longitude / 6.28318530718 + .5);
      float latitude = asin(clamp(max(d.y, 0.0), 0.0, 1.0)) / 1.57079632679;
      float photoV = skyPhotoHorizon + latitude * (1.0 - skyPhotoHorizon);
      vec3 photo = texture2D(skyPhoto, vec2(u, photoV)).rgb;
      // A narrow seam blend makes both panorama edges meet without editing
      // the source asset. Fade to the authored haze at the true horizon.
      float edgeBlend = 1.0 - smoothstep(0.0, .028, min(u, 1.0 - u));
      vec3 acrossSeam = texture2D(skyPhoto, vec2(1.0 - u, photoV)).rgb;
      photo = mix(photo, (photo + acrossSeam) * .5, edgeBlend);
      photo *= skyPhotoExposure;
      photo = mix(horizon, photo, smoothstep(0.0, .065, d.y));
      result = photo;
      resolved = true;
    }
    if (!resolved) {
      float altitude = pow(max(d.y, 0.0), .58);
      float towardLight = max(dot(d, sunDirection), 0.0);
      vec3 col = mix(horizon, zenith, clamp(altitude, 0.0, 1.0));
      float aureole = pow(towardLight, 10.0);
      float horizonGlow = exp(-max(d.y, 0.0) * 4.4) * pow(towardLight, 3.0);
      col += glow * strength * (horizonGlow * .27 + aureole * .14);

      float horizonFade = smoothstep(.018, .10, d.y);

      // Secondary high-altitude cirrus streaks drift faster above the main cloud deck
      if (skyDetail > .5) {
        vec2 cp = d.xz / max(.14, d.y + .16) * 3.4 + vec2(uTime * .0028, -uTime * .0011);
        float cWave = skyNoise(vec2(cp.x * 0.45 + skyNoise(cp * 0.6) * 0.8, cp.y * 1.9));
        float cirrus = smoothstep(.62, .90, cWave) * horizonFade * (1.0 - night * .55);
        vec3 cirrusCol = mix(cloudLight, sunColor, .22 + .35 * aureole);
        col = mix(col, cirrusCol, cirrus * .26);
      }

      // A horizontal cloud deck becomes smaller towards the horizon, giving the
      // sky a scale cue that does not rotate or slide when the aircraft moves.
      vec2 p = d.xz / max(.10, d.y + .11) * 1.9;
      p += vec2(uTime * .0016, uTime * .00052);
      float field = skyCloudField(p);
      float threshold = mix(.78, .24, cloudCover);
      float mass = smoothstep(threshold, threshold + .19, field);
      float fine = skyNoise(p * 11.2);
      mass *= .93 + .07 * fine * skyDetail;
      vec2 lightOffset = sunDirection.xz * .29;
      vec2 litPoint = p + lightOffset;
      float sunward = skyNoise(litPoint) * .56 +
        skyNoise(mat2(.8, -.6, .6, .8) * litPoint * 2.03 + 7.17) * .27 + .06 + .025 * skyDetail;
      float relief = clamp((field - sunward) * 3.1 + .48, .08, .94);
      float edge = pow(1.0 - mass, 2.0) * mass * 4.0;
      vec3 cloud = mix(cloudShade * .74, cloudLight * .77, relief);
      cloud += sunColor * edge * (.10 + .34 * aureole) * (1.0 - night * .72);
      // Cloud undersides catch city glow at night plus volcanic/wildfire heat bounce
      cloud += glow * (night * .065 + groundGlow * .42 + max(0.0, strength - .45) * .08) * (1.0 - relief);
      float opacity = mass * horizonFade * cloudOpacity;
      col = mix(col, cloud, opacity);

      // Approximate the real angular size of a sun/moon. The halo supplies a
      // soft highlight in rough reflections while the small disk stays HDR.
      float disk = smoothstep(cos(.0054), cos(.0045), dot(d, sunDirection));
      float halo = pow(towardLight, 180.0) * .12;
      col += sunColor * (disk * sunRadiance + halo) * (1.0 - opacity * .97);
      #ifdef SKY_ENVIRONMENT
        // Broad + crisp specular reflection lobes in the environment map catch airframe clearcoat & glazing.
        float specEnv = pow(towardLight, 64.0) * 1.15 + pow(towardLight, 14.0) * 0.24;
        col += sunColor * specEnv * clamp(sunRadiance * 0.095, 0.22, 1.85) * (1.0 - opacity * .58);
      #endif
      result = col;
    }
    return result;
  }
`;

export function createMissionSkyMaterial({ environment = false, uniforms = createMissionSkyUniforms() } = {}) {
  return new THREE.ShaderMaterial({
    name: environment ? 'Mission sky radiance probe' : 'Mission sky and cloud light',
    defines: environment ? { SKY_ENVIRONMENT: 1 } : {},
    side: THREE.BackSide, depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        ${environment
          ? 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);'
          : 'gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w;'}
      }`,
    fragmentShader: `
      varying vec3 vDir;
      ${radiance}
      void main() {
        gl_FragColor = vec4(missionSkyRadiance(vDir), 1.0);
        ${environment ? '' : '#include <tonemapping_fragment>\n#include <colorspace_fragment>'}
      }`
  });
}

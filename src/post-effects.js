import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export const sharedDepthUniforms = {
  uDepthTex: { value: null },
  uInvRes: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
  uCamNear: { value: 0.2 },
  uCamFar: { value: 700.0 },
  uHasDepth: { value: 0.0 }
};

export function syncSharedDepth(depthTexture, camera, width, height, pr = 1) {
  sharedDepthUniforms.uDepthTex.value = depthTexture ?? null;
  sharedDepthUniforms.uHasDepth.value = depthTexture ? 1.0 : 0.0;
  if (camera) {
    sharedDepthUniforms.uCamNear.value = camera.near || 0.2;
    sharedDepthUniforms.uCamFar.value = camera.far || 700.0;
  }
  const pxW = Math.max(1, Math.round((width || 1280) * pr));
  const pxH = Math.max(1, Math.round((height || 720) * pr));
  sharedDepthUniforms.uInvRes.value.set(1 / pxW, 1 / pxH);
}

export const SOFT_DEPTH_PARS_GLSL = `
uniform sampler2D uDepthTex;
uniform vec2 uInvRes;
uniform float uCamNear;
uniform float uCamFar;
uniform float uHasDepth;
float softLinearDepth(float rawD) {
  float zNdc = rawD * 2.0 - 1.0;
  return (2.0 * uCamNear * uCamFar) / max(0.0001, uCamFar + uCamNear - zNdc * (uCamFar - uCamNear));
}
float computeSoftDepthFade(float range) {
  if (uHasDepth < 0.5) return 1.0;
  float sceneRaw = texture2D(uDepthTex, clamp(gl_FragCoord.xy * uInvRes, 0.001, 0.999)).r;
  if (sceneRaw >= 0.9995) return 1.0;
  float sceneZ = softLinearDepth(sceneRaw);
  float fragZ = softLinearDepth(gl_FragCoord.z);
  return clamp((sceneZ - fragZ) / max(0.05, range), 0.0, 1.0);
}
`;

export class DepthAoPass extends Pass {
  constructor(camera, width = 640, height = 360) {
    super();
    this.camera = camera;
    this.needsSwap = false;
    this.hasAo = false;
    this.gradePass = null;
    const hw = Math.max(1, Math.floor(width * 0.5));
    const hh = Math.max(1, Math.floor(height * 0.5));
    const opts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false };
    this.aoTargetA = new THREE.WebGLRenderTarget(hw, hh, opts);
    this.aoTargetB = new THREE.WebGLRenderTarget(hw, hh, opts);
    this.aoTargetA.texture.name = 'HalfResGTAO_A';
    this.aoTargetB.texture.name = 'HalfResGTAO_B';

    this.aoMaterial = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDepth: { value: null },
        uInvProj: { value: new THREE.Matrix4() },
        uResolution: { value: new THREE.Vector2(hw, hh) },
        uCamNear: { value: camera.near || 0.2 },
        uCamFar: { value: camera.far || 700.0 }
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        uniform sampler2D tDepth;
        uniform mat4 uInvProj;
        uniform vec2 uResolution;
        uniform float uCamNear;
        uniform float uCamFar;
        varying vec2 vUv;

        vec3 getViewPos(vec2 uv, float rawD) {
          vec4 ndc = vec4(uv * 2.0 - 1.0, rawD * 2.0 - 1.0, 1.0);
          vec4 vp = uInvProj * ndc;
          return vp.xyz / vp.w;
        }

        float ign(vec2 p) {
          return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
        }

        void main() {
          float centerRaw = texture2D(tDepth, vUv).r;
          if (centerRaw >= 0.9994) {
            gl_FragColor = vec4(1.0);
            return;
          }
          vec3 P = getViewPos(vUv, centerRaw);
          float viewDist = -P.z;
          if (viewDist > 260.0) {
            gl_FragColor = vec4(1.0);
            return;
          }

          vec2 px = 1.0 / uResolution;
          float dL = texture2D(tDepth, vUv - vec2(px.x, 0.0)).r;
          float dR = texture2D(tDepth, vUv + vec2(px.x, 0.0)).r;
          float dD = texture2D(tDepth, vUv - vec2(0.0, px.y)).r;
          float dU = texture2D(tDepth, vUv + vec2(0.0, px.y)).r;

          vec3 pL = getViewPos(vUv - vec2(px.x, 0.0), dL);
          vec3 pR = getViewPos(vUv + vec2(px.x, 0.0), dR);
          vec3 pD = getViewPos(vUv - vec2(0.0, px.y), dD);
          vec3 pU = getViewPos(vUv + vec2(0.0, px.y), dU);

          vec3 dx = (abs(pR.z - P.z) < abs(P.z - pL.z)) ? (pR - P) : (P - pL);
          vec3 dy = (abs(pU.z - P.z) < abs(P.z - pD.z)) ? (pU - P) : (P - pD);
          vec3 N = normalize(cross(dx, dy));

          float noiseA = ign(gl_FragCoord.xy);
          float noiseB = ign(gl_FragCoord.xy + vec2(17.0, 31.0));
          float baseAngle = noiseA * 6.2831853;
          float worldRadius = clamp(viewDist * 0.058, 1.6, 8.0);
          vec2 uvRadius = vec2(worldRadius / max(0.5, viewDist * 0.65)) * vec2(uResolution.y / max(1.0, uResolution.x), 1.0);
          uvRadius = clamp(uvRadius, px * 2.0, vec2(0.08));

          float occ = 0.0;
          const int SAMPLES = 10;
          for (int i = 0; i < SAMPLES; i++) {
            float fi = float(i);
            float theta = baseAngle + fi * 2.3999632;
            float rFrac = (fi + 0.35 + 0.55 * noiseB) / float(SAMPLES);
            vec2 off = vec2(cos(theta), sin(theta)) * uvRadius * rFrac;
            vec2 sUv = clamp(vUv + off, 0.002, 0.998);
            float sRaw = texture2D(tDepth, sUv).r;
            if (sRaw >= 0.9996) continue;
            vec3 sPos = getViewPos(sUv, sRaw);
            vec3 v = sPos - P;
            float d2 = dot(v, v);
            float dist = sqrt(max(d2, 0.0001));
            float ndotv = dot(N, v / dist);
            float bias = 0.045 + viewDist * 0.0012;
            float rangeCheck = smoothstep(worldRadius * 1.45, worldRadius * 0.25, dist);
            occ += max(0.0, ndotv - bias) * rangeCheck;
          }
          float ao = clamp(1.0 - (occ / float(SAMPLES)) * 2.15, 0.18, 1.0);
          float distFade = 1.0 - smoothstep(170.0, 260.0, viewDist);
          ao = mix(1.0, ao, distFade);
          gl_FragColor = vec4(ao, clamp(viewDist / 300.0, 0.0, 1.0), 0.0, 1.0);
        }
      `
    });

    this.blurMaterial = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tAo: { value: null },
        uTexelStep: { value: new THREE.Vector2(1 / hw, 0) }
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        uniform sampler2D tAo;
        uniform vec2 uTexelStep;
        varying vec2 vUv;
        void main() {
          vec2 center = texture2D(tAo, vUv).rg;
          float sumAo = center.r * 0.28;
          float sumW = 0.28;
          for (int i = -2; i <= 2; i++) {
            if (i == 0) continue;
            float fi = float(i);
            vec2 sUv = clamp(vUv + uTexelStep * (fi * 1.35), 0.001, 0.999);
            vec2 s = texture2D(tAo, sUv).rg;
            float zDiff = abs(s.g - center.g) * 300.0;
            float edgeW = exp(-zDiff * 0.65);
            float weight = (abs(i) == 1 ? 0.22 : 0.14) * edgeW;
            sumAo += s.r * weight;
            sumW += weight;
          }
          gl_FragColor = vec4(sumAo / max(0.001, sumW), center.g, 0.0, 1.0);
        }
      `
    });

    this.aoQuad = new FullScreenQuad(this.aoMaterial);
    this.blurQuad = new FullScreenQuad(this.blurMaterial);
  }

  get aoTexture() {
    return this.aoTargetA.texture;
  }

  setSize(width, height) {
    const hw = Math.max(1, Math.floor(width * 0.5));
    const hh = Math.max(1, Math.floor(height * 0.5));
    this.aoTargetA.setSize(hw, hh);
    this.aoTargetB.setSize(hw, hh);
    this.aoMaterial.uniforms.uResolution.value.set(hw, hh);
  }

  render(renderer, writeBuffer, readBuffer) {
    const depthTex = readBuffer?.depthTexture;
    if (!this.enabled || !depthTex || !this.camera) {
      this.hasAo = false;
      if (this.gradePass?.uniforms) {
        this.gradePass.uniforms.uHasAo.value = 0;
        this.gradePass.uniforms.uHasDepth.value = depthTex ? 1 : 0;
        this.gradePass.uniforms.tDepth.value = depthTex ?? null;
      }
      return;
    }
    this.hasAo = true;
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;

    this.aoMaterial.uniforms.tDepth.value = depthTex;
    this.aoMaterial.uniforms.uInvProj.value.copy(this.camera.projectionMatrixInverse);
    this.aoMaterial.uniforms.uCamNear.value = this.camera.near || 0.2;
    this.aoMaterial.uniforms.uCamFar.value = this.camera.far || 700.0;

    renderer.setRenderTarget(this.aoTargetA);
    renderer.clear();
    this.aoQuad.render(renderer);

    const hw = Math.max(1, this.aoTargetA.width);
    const hh = Math.max(1, this.aoTargetA.height);

    this.blurMaterial.uniforms.tAo.value = this.aoTargetA.texture;
    this.blurMaterial.uniforms.uTexelStep.value.set(1 / hw, 0);
    renderer.setRenderTarget(this.aoTargetB);
    this.blurQuad.render(renderer);

    this.blurMaterial.uniforms.tAo.value = this.aoTargetB.texture;
    this.blurMaterial.uniforms.uTexelStep.value.set(0, 1 / hh);
    renderer.setRenderTarget(this.aoTargetA);
    this.blurQuad.render(renderer);

    renderer.autoClear = prevAutoClear;
    renderer.setRenderTarget(prevTarget);

    if (this.gradePass?.uniforms) {
      this.gradePass.uniforms.tAo.value = this.aoTargetA.texture;
      this.gradePass.uniforms.uHasAo.value = 1;
      this.gradePass.uniforms.tDepth.value = depthTex;
      this.gradePass.uniforms.uHasDepth.value = 1;
    }
  }

  dispose() {
    this.aoTargetA?.dispose();
    this.aoTargetB?.dispose();
    this.aoMaterial?.dispose();
    this.blurMaterial?.dispose();
    this.aoQuad?.dispose();
    this.blurQuad?.dispose();
    this.gradePass = null;
  }
}

export const EnhancedFilmGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tAo: { value: null },
    tDepth: { value: null },
    uHasAo: { value: 0 },
    uHasDepth: { value: 0 },
    uVignette: { value: 0.24 },
    uPulse: { value: 0 },
    uTime: { value: 0 },
    uWet: { value: 0 },
    uHeat: { value: 0 },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uAoStrength: { value: 0.22 },
    uSunScreen: { value: new THREE.Vector3(0.5, 0.78, 0.0) },
    uSunTint: { value: new THREE.Color('#ffd3a8') },
    uGodRay: { value: 0 },
    uBiomeTint: { value: new THREE.Color('#ffffff') },
    uBoostStreak: { value: 0 },
    uFrost: { value: 0 },
    uVisor: { value: 0 },
    uEmpPulse: { value: 0 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tAo;
    uniform sampler2D tDepth;
    uniform float uHasAo;
    uniform float uHasDepth;
    uniform float uVignette;
    uniform float uPulse;
    uniform float uTime;
    uniform float uWet;
    uniform float uHeat;
    uniform vec2 uTexel;
    uniform float uAoStrength;
    uniform vec3 uSunScreen;
    uniform vec3 uSunTint;
    uniform float uGodRay;
    uniform vec3 uBiomeTint;
    uniform float uBoostStreak;
    uniform float uFrost;
    uniform float uVisor;
    uniform float uEmpPulse;
    varying vec2 vUv;
    float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    float ignDither(vec2 p) {
      return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
    }
    void main() {
      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      float r2 = dot(centered, centered);
      if (uEmpPulse > 0.01) {
        float glitch = sin(uv.y * 90.0 + uTime * 28.0) * 0.008 * uEmpPulse;
        uv.x = clamp(uv.x + glitch, 0.001, 0.999);
      }
      vec4 base = texture2D(tDiffuse, uv);
      vec3 col = base.rgb;
      float ca = max(uPulse * 0.008, uBoostStreak * 0.0038 * smoothstep(0.08, 0.45, r2));
      if (ca > 0.0008) {
        vec2 shift = centered * ca;
        col.r = texture2D(tDiffuse, clamp(uv + shift, 0.001, 0.999)).r;
        col.b = texture2D(tDiffuse, clamp(uv - shift, 0.001, 0.999)).b;
      }
      // Real half-res bilateral GTAO when depth buffer is bound
      if (uHasAo > 0.5 && uAoStrength > 0.005) {
        float ao = texture2D(tAo, clamp(uv, 0.001, 0.999)).r;
        float aoMix = clamp((1.0 - ao) * uAoStrength * 2.15, 0.0, 0.58);
        col *= mix(vec3(1.0), vec3(0.68, 0.78, 0.92), aoMix);
      }
      // Depth-occluded crepuscular sun shafts + subtle horizontal anamorphic glint
      if (uGodRay > 0.005 && uSunScreen.z > 0.005) {
        vec2 rayDelta = (uSunScreen.xy - uv) * 0.062;
        float dither = ignDither(gl_FragCoord.xy);
        vec2 sampleUv = uv + rayDelta * dither;
        float illum = 0.0;
        float decay = 1.0;
        for (int i = 0; i < 12; i++) {
          sampleUv += rayDelta;
          vec2 clampedUv = clamp(sampleUv, 0.002, 0.998);
          float skyMask = uHasDepth > 0.5
            ? smoothstep(0.9972, 0.9996, texture2D(tDepth, clampedUv).r)
            : 1.0;
          float sampleL = luma(texture2D(tDiffuse, clampedUv).rgb);
          float shaft = smoothstep(0.32, 1.15, sampleL) * skyMask;
          illum += shaft * decay;
          decay *= 0.87;
        }
        float radialFade = exp(-length(uv - uSunScreen.xy) * 1.25);
        float centerSky = uHasDepth > 0.5
          ? smoothstep(0.9972, 0.9996, texture2D(tDepth, clamp(uSunScreen.xy, 0.002, 0.998)).r)
          : 1.0;
        float shimmer = 0.95 + 0.05 * sin(uTime * 1.4 + uv.x * 9.0 - uv.y * 6.0);
        float anamorphic = exp(-abs(uv.y - uSunScreen.y) * 44.0) * exp(-abs(uv.x - uSunScreen.x) * 3.8) * centerSky;
        col += uSunTint * ((illum * 0.020) * radialFade + anamorphic * 0.065) * uGodRay * uSunScreen.z * shimmer;
      }
      if (uWet > 0.01) {
        float edgeMask = smoothstep(0.16, 0.56, r2);
        float drops = pow(max(0.0, sin(uv.x * 42.0 + sin(uv.y * 19.0 - uTime * 2.4)) * cos(uv.y * 36.0 - uTime * 3.1)), 6.0);
        col += vec3(0.45, 0.72, 0.88) * drops * edgeMask * uWet * 0.14;
      }
      if (uBoostStreak > 0.01) {
        float ang = atan(centered.y, centered.x);
        float radialLine = pow(max(0.0, sin(ang * 38.0 + uTime * 9.0) * cos(ang * 23.0 - uTime * 6.0)), 4.0);
        float edgeZone = smoothstep(0.16, 0.48, r2);
        col += vec3(0.55, 0.90, 1.0) * radialLine * edgeZone * uBoostStreak * 0.16;
      }
      if (uFrost > 0.01) {
        float ang = atan(centered.y, centered.x);
        float crystal = 0.55 + 0.45 * sin(uv.x * 95.0 + sin(uv.y * 82.0) * 2.1) * cos(ang * 28.0 + uTime * 0.25);
        float rim = smoothstep(0.15, 0.50, r2);
        col = mix(col, vec3(0.76, 0.91, 1.0), clamp(rim * (0.20 + 0.18 * crystal) * uFrost, 0.0, 0.46));
      }
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.14);
      col *= mix(vec3(1.0), uBiomeTint, 0.22);
      if (uEmpPulse > 0.01) {
        col += vec3(0.32, 0.14, 0.55) * (0.28 + 0.35 * sin(uv.y * 120.0 + uTime * 20.0)) * uEmpPulse;
      }
      if (uVisor > 0.01) {
        float lum = luma(col);
        vec3 nvg = mix(vec3(0.06, 0.24, 0.14), vec3(0.32, 0.96, 0.62), clamp(lum * 1.45, 0.0, 1.0));
        float hot = smoothstep(0.75, 1.35, lum);
        nvg = mix(nvg, vec3(1.0, 0.86, 0.42), hot * 0.65);
        float scan = 0.94 + 0.06 * sin(uv.y * 420.0);
        col = mix(col, nvg * scan, clamp(uVisor, 0.0, 1.0));
      }
      col *= 1.0 - r2 * uVignette;
      gl_FragColor = vec4(max(col, 0.0), base.a);
    }
  `
};

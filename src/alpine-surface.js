import * as THREE from 'three';

// The existing mineral photograph contributes luminance only. Its orange
// pigment never replaces authored alpine colors or reaches unmasked objects.
export function attachAlpineSurface(material, { createImage } = {}) {
  const state = { status: 'fallback', shaderReady: false, tileMetres: 12, textureBytes: 214692,
    width: 768, height: 768, estimatedRgbaMipBytes: 3145728 };
  material.userData.alpineSurface = state;
  const previousHook = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => previousKey + '/masked-alpine-mineral-1';
  material.onBeforeCompile = function(shader, renderer) {
    previousHook.call(this, shader, renderer);
    const begin = '#include <begin_vertex>', map = '#include <map_fragment>';
    const roughness = '#include <roughnessmap_fragment>', normals = '#include <normal_fragment_maps>';
    if (!shader.vertexShader.includes(begin) || ![map, roughness, normals].every(h => shader.fragmentShader.includes(h))) {
      // A future chunk change must not apply ordinary orange UV mapping to
      // unrelated architecture. Leave the accepted vertex color fallback.
      shader.fragmentShader = shader.fragmentShader.replace(map, '');
      state.shaderReady = false;
      return;
    }
    const varyings = 'varying vec3 vAlpinePosition, vAlpineNormal;\nvarying float vAlpineTerrain, vAlpineSnow;\n';
    shader.vertexShader = 'attribute float alpineTerrain;\nattribute float alpineSnow;\n' + varyings +
      shader.vertexShader.replace(begin, begin + `
        vAlpinePosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vAlpineNormal = normalize(mat3(modelMatrix) * normal);
        vAlpineTerrain = alpineTerrain;
        vAlpineSnow = alpineSnow;
      `);
    shader.fragmentShader = varyings + `
      float alpineMineralLuma(sampler2D source, vec3 p, vec3 weights) {
        vec3 mineral = texture2D(source, p.zy + vec2(.23,.41)).rgb * weights.x
          + texture2D(source, p.xz + vec2(.57,.18)).rgb * weights.y
          + texture2D(source, p.xy + vec2(.11,.63)).rgb * weights.z;
        return dot(mineral, vec3(.2126,.7152,.0722));
      }
    ` + shader.fragmentShader
      .replace(map, `
        float alpineMask = clamp(vAlpineTerrain, 0.0, 1.0);
        float alpineSnowCover = clamp(vAlpineSnow, 0.0, 1.0);
        float alpineRockLuma = .2603;
        float alpineRelief = 0.0;
        #ifdef USE_MAP
          if (alpineMask > 0.0) {
            vec3 alpineWeights = pow(abs(normalize(vAlpineNormal)), vec3(4.0));
            alpineWeights /= max(dot(alpineWeights, vec3(1.0)), .0001);
            alpineRockLuma = alpineMineralLuma(map, vAlpinePosition / 12.0, alpineWeights);
            float alpineBroad = alpineMineralLuma(map, vAlpinePosition / 39.0 + vec3(.37,.16,.59), alpineWeights);
            // Measured mean linear luminance of this sRGB image is .2603.
            // Retain readable metre-scale mineral variation through the
            // existing fog; no fog, lighting or exposure term is changed.
            float alpineContrast = clamp(1.0 + (alpineRockLuma-.2603)*3.4 + (alpineBroad-.2603)*1.15, .32, 1.85);
            float alpineDetail = mix(.95, .18, alpineSnowCover);
            diffuseColor.rgb *= mix(1.0, alpineContrast, alpineMask * alpineDetail);
            alpineRelief = (alpineRockLuma-.2603) * mix(.16,.025,alpineSnowCover) * alpineMask;
          }
        #endif
      `)
      .replace(roughness, roughness + `
        #ifdef USE_MAP
          if (alpineMask > 0.0) {
            float alpineRoughness = clamp(.92 + (.2603-alpineRockLuma)*.22, .78, 1.0);
            roughnessFactor = mix(roughnessFactor, alpineRoughness, alpineMask);
          }
        #endif
      `)
      .replace(normals, normals + `
        #ifdef USE_MAP
          // Derivatives stay outside divergent terrain branches. Their shallow
          // perturbation fades before mineral texels become subpixel noise.
          vec3 alpineDx=dFdx(-vViewPosition), alpineDy=dFdy(-vViewPosition);
          vec3 alpineSx=cross(alpineDy,normal), alpineSy=cross(normal,alpineDx);
          float alpineDet=dot(alpineDx,alpineSx);
          vec3 alpineSlope=(alpineSx*dFdx(alpineRelief)+alpineSy*dFdy(alpineRelief))*sign(alpineDet)/max(abs(alpineDet),.00001);
          float alpineFade=1.0-smoothstep(100.0,250.0,length(vViewPosition));
          if (alpineMask > 0.0) normal=normalize(normal-alpineSlope*alpineFade/max(1.0,length(alpineSlope)));
        #endif
      `);
    state.shaderReady = true;
  };

  let image = null, texture = null, disposed = false, releasedTexture = false, resolveReady = null;
  const releaseTexture = () => {
    if (texture && !releasedTexture) { releasedTexture = true; texture.dispose(); }
  };
  const finish = result => { resolveReady?.(result); resolveReady = null; };
  material.userData.textureReady = new Promise(resolve => { resolveReady = resolve; });
  // Explicit owner teardown is distinct from material.dispose() during a GPU
  // context reset: retained CPU texture data must remain available for upload.
  const release = () => {
    if (disposed) return;
    disposed = true; state.status = 'disposed';
    if (image) { image.onload = null; image.onerror = null; }
    if (material.map === texture) material.map = null;
    finish(false); releaseTexture(); image = null; texture = null;
  };
  if (!createImage && typeof Image === 'undefined') {
    finish(false); return release;
  }
  try {
    texture = new THREE.Texture();
    texture.name = 'Alpine mineral luminance / terrain mask / 12 metre tile';
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 2;
    image = createImage ? createImage() : new Image();
    state.status = 'loading';
    image.onload = () => {
      if (disposed || state.status !== 'loading') return;
      texture.image = image; texture.needsUpdate = true;
      material.map = texture; material.needsUpdate = true;
      state.status = 'ready';
      finish(true);
    };
    image.onerror = () => {
      if (disposed || state.status !== 'loading') return;
      state.status = 'fallback';
      image.onload = null; image.onerror = null;
      releaseTexture(); finish(false);
    };
    image.src = new URL('./textures/copper-basin-rock.webp', import.meta.url).href;
  } catch {
    state.status = 'fallback';
    if (image) { image.onload = null; image.onerror = null; }
    releaseTexture(); finish(false);
  }
  return release;
}


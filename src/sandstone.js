// World-space sediment and erosion continue across the individually cut rock
// faces. The existing terrain draw supplies lighting and fog; texture detail stays within the
// same draw and follows the mission material lifecycle.
export function finishSandstone(material) {
  material.customProgramCacheKey = () => 'ember-sandstone-1';
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 rockPosition;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nrockPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = `
      varying vec3 rockPosition;
      float rockHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * .1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float rockNoise(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.0-2.0*f);
        return mix(mix(rockHash(i),rockHash(i+vec2(1,0)),f.x),
                   mix(rockHash(i+vec2(0,1)),rockHash(i+vec2(1,1)),f.x),f.y);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 p=rockPosition;
      vec2 face=vec2(p.x*.8+p.z*.29,p.y+p.z*.20);
      float erosion=rockNoise(face*.12);
      float grit=rockNoise(face*.81)+.35*rockNoise(face*2.4);
      float seam=p.y*.49+p.x*.045+1.1*erosion+.25*sin(p.z*.18);
      float ledge=smoothstep(.67,.91,sin(seam+1.25*grit));
      float crack=smoothstep(.70,.87,rockNoise(vec2(face.x*.36,face.y*.06)+erosion));
      diffuseColor.rgb *= (.68+.44*erosion+.28*grit-.21*ledge-.22*crack);
    `);
  };
}

// Share one mipmapped albedo between the cliffs and the ground. The world owns
// its materials, so disconnect them before disposing the mission's texture.
export function loadBasinRock(THREE, world, rock) {
  if (!rock || typeof Image === 'undefined') return () => {};
  const surfaceBatches = ['box:ground', 'box:valley', 'box:building', 'box:edge'];
  const surfaces = surfaceBatches.map(name => world.group.getObjectByName(name)?.material).filter(Boolean);
  const materials = [rock, ...surfaces];
  const building = world.group.getObjectByName('box:building')?.material;
  const image = new Image();
  const texture = new THREE.Texture();
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
  texture.anisotropy = 2;
  for (const mat of materials) {
    const previousHook = mat.onBeforeCompile;
    const previousKey = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => previousKey + '/copper-basin-albedo';
    mat.onBeforeCompile = function(shader, renderer) {
      previousHook.call(this, shader, renderer);
      shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
        #include <uv_vertex>
        #ifdef USE_MAP
          vec4 stoneWorld = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            stoneWorld = instanceMatrix * stoneWorld;
          #endif
          vec3 q = (modelMatrix * stoneWorld).xyz;
          vec3 n = abs(normal);
          vMapUv = n.y > .65 ? q.xz * .075 :
              vec2(n.x > n.z ? q.z : q.x, q.y) * .095;
        #endif
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec3 sediment = texture2D(map, vMapUv).rgb;
          diffuseColor.rgb *= mix(vec3(1.), clamp(sediment * 3.4, .15, 1.75), ${mat===rock?'0.83':mat===building?'0.29':'0.42'});
        #endif
      `);
    };
  }
  image.onload = () => {
    texture.image = image;
    texture.needsUpdate = true;
    for (const mat of materials) {
      mat.map = texture;
      mat.needsUpdate = true;
    }
  };
  image.src = new URL('./textures/copper-basin-rock.webp', import.meta.url).href;
  return () => {
    image.onload = null;
    for (const mat of materials) mat.map = null;
    texture.dispose();
  };
}

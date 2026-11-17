// The baked scene keeps discontinuous vertex colours for rock bands. Average
// coincident face normals across gentle bends while retaining sharp ledges and
// building corners. This happens once at mission load and adds no GPU buffers.
export function softenSandstoneNormals(geometry) {
  const positions=geometry.getAttribute('position'), normals=geometry.getAttribute('normal');
  const shared=new Map();
  for(let i=0;i<positions.count;i++){
    const key=positions.getX(i)+','+positions.getY(i)+','+positions.getZ(i);
    let indices=shared.get(key);
    if(!indices){indices=[];shared.set(key,indices);}
    indices.push(i);
  }
  const raw=normals.array, blended=new Float32Array(raw.length);
  for(const indices of shared.values()){
    for(const i of indices){
      const n=i*3, x=raw[n], y=raw[n+1], z=raw[n+2];
      let sx=0, sy=0, sz=0;
      for(const j of indices){
        const p=j*3;
        if(x*raw[p]+y*raw[p+1]+z*raw[p+2] < .53)continue;
        sx+=raw[p];sy+=raw[p+1];sz+=raw[p+2];
      }
      const magnitude=Math.hypot(sx,sy,sz)||1;
      blended[n]=sx/magnitude;blended[n+1]=sy/magnitude;blended[n+2]=sz/magnitude;
    }
  }
  raw.set(blended);
}
// World-space sediment and erosion continue across the individually cut rock
// faces. The existing terrain draw supplies lighting and fog; texture detail stays within the
// same draw and follows the mission material lifecycle.
export function finishSandstone(material) {
  material.customProgramCacheKey = () => 'ember-eroded-stone-2';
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
      vec2 face=vec2(p.x*.78+p.z*.46,p.y+p.z*.16);
      float bedding=rockNoise(face*.047);
      float drainage=rockNoise(vec2(face.x*.17,p.y*.042)+bedding*1.8);
      float strata=p.y*.42+p.x*.033-p.z*.055+bedding*3.2;
      float seam=abs(fract(strata*.42)-.5);
      float aa=max(.045,fwidth(strata)*.50);
      float beddingShadow=1.-smoothstep(.025,.065+aa,seam);
      float oxide=smoothstep(.36,.72,rockNoise(face*.117+drainage));
      float skyDistance=smoothstep(115.,195.,-p.z);
      vec3 minerals=mix(vec3(.67,.65,.59),vec3(1.18,1.06,.91),bedding);
      minerals*=mix(vec3(.86,.76,.67),vec3(1.17,1.07,.98),drainage);
      minerals+=vec3(.11,.042,-.015)*oxide;
      minerals*=1.-beddingShadow*.20;
      diffuseColor.rgb *= mix(minerals,mix(minerals,vec3(.69,.84,.92),.45),skyDistance);
    `);
  };
}

// Share one mipmapped albedo between the cliffs and the ground. The world owns
// its materials, so disconnect them before disposing the mission's texture.
export function loadBasinRock(THREE, world, rock) {
  if (!rock || typeof Image === 'undefined') return () => {};
  const surfaceBatches = ['box:ground', 'box:valley', 'box:building', 'box:edge', 'Copper ridge shoulder'];
  const surfaces = surfaceBatches.map(name => world.group.getObjectByName(name)?.material).filter(Boolean);
  const materials = [rock, ...surfaces];
  const shoulder = world.group.getObjectByName('Copper ridge shoulder')?.material;
  const building = world.group.getObjectByName('box:building')?.material;
  const image = new Image();
  const texture = new THREE.Texture();
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
  texture.anisotropy = 2;
  for (const mat of materials) {
    const previousHook = mat.onBeforeCompile;
    const previousKey = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => previousKey + '/basin-world-rock-3';
    mat.onBeforeCompile = function(shader, renderer) {
      previousHook.call(this, shader, renderer);
      // Project from the fragment's world position. Choosing a projection
      // per vertex stretches an entire texture through triangles on a fold.
      const varyings = 'varying vec3 basinP;\nvarying vec3 basinN;\n';
      shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec4 basinVertex = vec4(transformed, 1.0);
        vec3 basinNormal = normal;
        #ifdef USE_INSTANCING
          basinVertex = instanceMatrix * basinVertex;
          basinNormal = mat3(instanceMatrix) * basinNormal;
        #endif
        basinP = (modelMatrix * basinVertex).xyz;
        basinN = normalize(mat3(modelMatrix) * basinNormal);
      `);
      shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec3 weights = pow(abs(normalize(basinN)), vec3(5.0));
          weights /= max(dot(weights, vec3(1.0)), .0001);
          // Independent offsets break up repeated features at projection seams.
          vec3 grain = texture2D(map, basinP.zy * vec2(.112,.128) + vec2(.23,.41)).rgb * weights.x
                     + texture2D(map, basinP.xz * .094 + vec2(.57,.18)).rgb * weights.y
                     + texture2D(map, basinP.xy * vec2(.112,.128)).rgb * weights.z;
          float relief = dot(grain, vec3(.27,.58,.15));
          vec3 tint = clamp(grain * vec3(2.64,3.39,4.65), .22, 1.95);
          diffuseColor.rgb *= mix(vec3(1.0), tint, ${mat === rock || mat === shoulder ? '.78' : mat === building ? '.23' : '.37'});
        #endif
      `);
      if (mat === rock || mat === shoulder) {
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
          #include <normal_fragment_maps>
          #ifdef USE_MAP
            // Reuse the filtered mineral sample for shallow relief. Fade the
            // perturbation in the distance, where fine grooves fall below a pixel.
            vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
            vec3 sx = cross(dy, normal), sy = cross(normal, dx);
            float det = dot(dx, sx);
            vec3 tilt = (sx * dFdx(relief) + sy * dFdy(relief)) * sign(det) / max(abs(det), .00001);
            float strength = .65 * (1.0 - smoothstep(45.0,145.0,length(vViewPosition)));
            normal = normalize(normal - tilt * strength / max(1.0, length(tilt)));
          #endif
        `);
      }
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

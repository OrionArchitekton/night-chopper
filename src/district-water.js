// Rain adds local capillary normals to the same lit/reflected water shader used
// by the other waterfronts. It must not replace that shader with unlit color.
export function finishBasinWater(material) {
  material.uniforms.uRainMotion = { value: 1 };
  material.customProgramCacheKey = () => 'basin-physical-rain-water-v3';
  material.onBeforeCompile = shader => {
    shader.fragmentShader = `
      uniform float uRainMotion;
      float basinRainHash(vec2 p) {
        vec3 h=fract(vec3(p.xyx)*.1031);
        h+=dot(h,h.yzx+19.19);
        return fract((h.x+h.y)*h.z);
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('float t=uTime;', 'float t=uTime*uRainMotion;');
    shader.fragmentShader = shader.fragmentShader.replace('vec3 V=normalize(cameraPosition-vWorldPos);', `
      // Each cell has an independent impact time and location. Mip-scale
      // antialiasing prevents distant ripples turning into sparkling dots.
      // Cells are 48cm wide: a mature ring is about 32cm across, rather
      // than the metre-scale circles that made the basin read as a toy.
      vec2 rainP=vWorldPos.xz*2.1, rainCell=floor(rainP);
      float seed=basinRainHash(rainCell);
      vec2 center=vec2(.5)+.22*vec2(seed-.5,basinRainHash(rainCell.yx+9.)-.5);
      vec2 rainDelta=fract(rainP)-center;
      float radius=length(rainDelta*vec2(.91,1.13));
      float age=fract(t*(.58+.23*seed)+seed);
      float band=radius-(.035+.30*age);
      float aa=max(.012,fwidth(radius));
      float envelope=(1.-age)*smoothstep(0.,.14,age);
      float rainRing=(1.-smoothstep(aa,aa*2.+.012,abs(band)))*envelope;
      float rainSlope=sin(band*72.)*exp(-abs(band)*28.)*envelope;
      vec2 rainDir=rainDelta/max(length(rainDelta),.03);
      n=normalize(n+vec3(rainDir.x,0.,rainDir.y)*rainSlope*.10);
      vec3 V=normalize(cameraPosition-vWorldPos);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('col+=uSunColor*spec;', `
      col+=uSunColor*spec;
      col+=uHorizonColor*rainRing*.045;
    `);
  };
}

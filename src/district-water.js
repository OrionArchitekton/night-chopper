// Wind streaks and short capillary ripples use the water's existing draw.
// Per-cell phase and ellipse avoid marching, evenly spaced rings in the channel.
export function finishBasinWater(material) {
  material.uniforms.uRainMotion = { value: 1 };
  material.customProgramCacheKey=()=>'basin-crosswind-water';
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=`
      uniform float uTime;
      uniform float uRainMotion;
      uniform vec3 uDeep;
      uniform vec3 uLight;
      varying vec3 vPos;
      float hash(vec2 p) {
        vec3 h=fract(vec3(p.xyx)*.1031);
        h+=dot(h,h.yzx+19.19);
        return fract((h.x+h.y)*h.z);
      }
      void main(){
        vec2 p=vec2(vPos.x,-vPos.y);
        float t=uTime*.75*uRainMotion;
        vec2 wind=vec2(.96,-.28);
        float along=dot(wind,p),across=dot(vec2(-wind.y,wind.x),p);
        float shoal=.5+.5*sin(across*.15+along*.055+sin(along*.12));
        float chop=sin(along*.72-t*1.9+1.42*sin(across*.42+t*.25))
                   +.48*sin(along*1.71-t*2.7+sin(across*.93));
        float glint=smoothstep(.86,1.46,chop)*(.3+.7*shoal);
        vec2 q=p*.43,cell=floor(q);
        float seed=hash(cell);
        vec2 center=vec2(.5)+.22*vec2(seed-.5,hash(cell.yx+9.)-.5);
        vec2 delta=fract(q)-center;
        float radius=length(delta*vec2(.91,1.13));
        float age=fract(t*(.58+.23*seed)+seed);
        float band=abs(radius-(.035+.30*age));
        float aa=max(.011,fwidth(radius));
        float ring=(1.-smoothstep(aa,aa*2.+.012,band))*(1.-age)*smoothstep(0.,.14,age);
        vec3 base=mix(uDeep,uLight,.22+.17*shoal+.065*chop);
        vec3 tint=mix(vec3(.10,.22,.26),vec3(.51,.68,.66),shoal);
        gl_FragColor=vec4(base+tint*(glint*.38+ring*.21),1.);
      }
    `;
  };
}

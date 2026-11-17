// Wind streaks, shoreline foam, boat wakes and short capillary ripples use the water's existing draw.
// Per-cell phase and ellipse avoid marching, evenly spaced rings in the channel.
export function finishBasinWater(material) {
  material.uniforms.uRainMotion = { value: 1 };
  material.customProgramCacheKey=()=>'basin-crosswind-water-v2';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=`
      varying vec3 vPos;
      varying vec3 vWorldPos;
      void main(){
        vPos=position;
        vec4 wp=modelMatrix*vec4(position,1.);
        vWorldPos=wp.xyz;
        gl_Position=projectionMatrix*viewMatrix*wp;
      }
    `;
    shader.fragmentShader=`
      uniform float uTime;
      uniform float uRainMotion;
      uniform vec3 uDeep;
      uniform vec3 uLight;
      uniform sampler2D uShoreTex;
      uniform vec4 uBoatPos;
      varying vec3 vPos;
      varying vec3 vWorldPos;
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
        vec2 suv=vec2((vWorldPos.x+140.)/280.,(vWorldPos.z+120.)/240.);
        float inMap=step(0.,suv.x)*step(suv.x,1.)*step(0.,suv.y)*step(suv.y,1.);
        float shore=mix(1.,texture2D(uShoreTex,clamp(suv,0.,1.)).r,inMap);
        float shallow=1.-smoothstep(0.,.42,shore);
        float shoreFoam=(1.-smoothstep(.01,.11,shore))*(.6+.4*sin(shore*42.-uTime*3.1));
        float wake=0.;
        if(uBoatPos.w>.5){
          vec2 d=vWorldPos.xz-uBoatPos.xy;
          vec2 fwd=vec2(sin(uBoatPos.z),-cos(uBoatPos.z));
          vec2 rt=vec2(cos(uBoatPos.z),sin(uBoatPos.z));
          float aft=-dot(d,fwd),side=abs(dot(d,rt));
          if(aft>1.5&&aft<22.){
            float envelope=smoothstep(1.5,5.,aft)*(1.-smoothstep(11.,22.,aft));
            float arms=exp(-pow((side-aft*.34)*.9,2.));
            float churn=exp(-side*side*.45)*(1.-smoothstep(2.,12.,aft));
            wake=(arms*.65+churn*.75)*envelope*(.7+.3*sin(aft*2.4-uTime*6.));
          }
        }
        vec3 base=mix(uDeep,uLight,.22+.17*shoal+.065*chop+shallow*.24);
        vec3 tint=mix(vec3(.10,.22,.26),vec3(.51,.68,.66),shoal);
        vec3 col=base+tint*(glint*.38+ring*.21)+vec3(.66,.84,.84)*(shoreFoam*.34+wake*.42);
        gl_FragColor=vec4(col,1.);
      }
    `;
  };
}

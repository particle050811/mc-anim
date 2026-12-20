// 远眺和站在岛面时共用同一片菌床。采样跟着地形格心，只有侧壁再按层高偏移，避免垂直刷痕。
export const infectionPattern=/* glsl */ `
float colonyHash(vec2 xy){
  vec3 p=fract(xy.xyx*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float colonyValue(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(colonyHash(i),colonyHash(i+vec2(1.,0.)),f.x),
    mix(colonyHash(i+vec2(0.,1.)),colonyHash(i+1.),f.x),f.y);
}

float colonyBand(vec2 p,float frequency,float footprint){
  return .5+(colonyValue(p*frequency)-.5)*(1.-smoothstep(.27,.97,footprint*frequency));
}
vec3 mycelium(vec2 p,float spread,float footprint){
  vec2 offset=vec2(colonyBand(p+13.,.027,footprint),colonyBand(p.yx-137.,.034,footprint));
  vec2 path=p+(offset-.5)*17.;
  float hub=colonyBand(path,.018,footprint);
  float beds=colonyBand(path+3.8*hub,.069,footprint);
  float frost=colonyBand(path-.8*beds,.22,footprint);
  float veins=1.-smoothstep(.006,.101+.051*hub,abs(.49*beds+.34*hub+.17*frost-.46));
  float depth=1.-smoothstep(.125,.99,spread);
  float mask=.78*depth+.57*hub+.176*beds+.071*frost+.19*veins;
  float edge=smoothstep(.793,.99,mask)*(1.-smoothstep(.82,.994,spread));
  return vec3(edge,veins,.48*hub+.33*beds+.19*frost);
}
`;

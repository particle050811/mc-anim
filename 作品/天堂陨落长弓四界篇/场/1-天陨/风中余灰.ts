// 林地反拍时保留断口余火的原位。每处余火发出一条连续的弯管，用沿风向移动的三维密度场形成细丝和回卷。
// 管壳只限定采样区域，截面内部沿视线积灰；前景断壁用原场景深度裁掉根部。
export const ashVertex=/* glsl */ `
attribute vec4 smokeAt,smokeShape;
attribute vec2 smokeShade;
uniform vec2 wind;
uniform float ashTime,dawn;
varying vec3 shell,along;
varying vec4 cloud;
#include <common>
#include <logdepthbuf_pars_vertex>
#include <fog_pars_vertex>
void main(){
  float t=max(0.,ashTime-smokeAt.w);
  float u=position.y+.5;
  float phase=smokeShape.w;
  float growth=1.-exp(-1.9*t);
  float height=smokeShape.x*growth*(.83+.25*smokeShade.x+.19*sin(phase));
  float travel=(.37*growth+.91*t)*(.94+.34*sin(phase)+.27*smokeShade.x);
  vec3 plume=vec3(wind.x*travel,height,wind.y*travel);
  vec3 axis=normalize(plume+vec3(0.,.0001,0.));
  vec3 side=normalize(vec3(-wind.y,0.,wind.x));
  vec3 across=cross(side,axis);
  float curl=phase+u*(6.3+3.*smokeShade.x)-t*.87;
  float width=smokeShape.y*growth*(.71+.036*t);
  float span=width*(.18+.99*sqrt(u))*(1.+.18*sin(curl)+.115*cos(2.34*curl+phase));
  float depth=span*(.49+.28*smokeShade.x+.13*cos(curl));
  vec3 center=smokeAt.xyz+plume*u;
  center+=width*u*(side*.49*sin(curl)+across*.37*cos(.76*curl+phase));
  // 相对管轴的坐标让纹理随烟带一起飘，不随镜头平移。
  vec3 p=center+position.x*span*side+position.z*depth*across;
  vec4 mvPosition=modelViewMatrix*vec4(p,1.);
  vec3 sight=transpose(mat3(modelViewMatrix))*mvPosition.xyz;
  vec3 sizes=max(vec3(span,length(plume),depth),vec3(.001));
  along=transpose(mat3(side,axis,across))*sight/sizes;
  shell=vec3(position.x,u,position.z);
  float density=(.49+smokeShape.z*.76)*smokeShade.y*growth*(1.-.26*dawn);
  cloud=vec4(density,t,phase,smokeShade.x);
  gl_Position=projectionMatrix*mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;

export const ashFragment=/* glsl */ `
precision highp sampler3D;
uniform sampler3D rolls;
uniform float dawn,superheat;
varying vec3 shell,along;
varying vec4 cloud;
#include <common>
#include <logdepthbuf_pars_fragment>
#include <fog_pars_fragment>
void main(){
  #include <logdepthbuf_fragment>
  vec3 viewRay=along/max(.001,length(along.xz));
  float reach=max(0.,-2.*dot(shell.xz,viewRay.xz));
  float opacity=0.;
  vec3 scatter=vec3(0.);
  float phase=cloud.z;
  for(int i=0;i<7;i++){
    vec3 p=shell+viewRay*(reach*(float(i)+.5)/7.);
    float u=p.y;
    float loose=smoothstep(.0,.078,u)*(1.-smoothstep(.56+.17*cloud.w,1.,u));
    if(loose<.003)continue;
    vec3 uvw=vec3(.11*p.x,.55*u-.069*cloud.y,.136*p.z)+vec3(.317*phase,.121*phase,-.28*phase);
    vec4 eddy=textureLod(rolls,uvw,0.);
    vec4 folds=textureLod(rolls,2.37*uvw+.107*eddy.bgr,0.);
    vec3 grain=textureLod(rolls,uvw*5.7+.073*folds.rgb,0.).rgb;
    vec2 offset=.49*(eddy.rb-.5)+.21*(folds.ga-.5);
    float r=length(p.xz+offset);
    float edge=.57+.39*eddy.g+.17*(folds.a-.5);
    float shellFade=(1.-smoothstep(edge*.38,edge,r))*(1.-smoothstep(.71,.97,length(p.xz)));
    float holes=smoothstep(.22,.66,.51*eddy.a+.31*folds.r+.18*grain.b);
    float ash=loose*shellFade*holes*(.79+.34*grain.g);
    float stepOpacity=1.-exp(-ash*cloud.x*reach*.43);
    float rim=smoothstep(.11,.75,r)*(.41+.59*folds.b);
    vec3 soot=mix(vec3(.032,.023,.028),vec3(.231,.204,.206),.25*u+.24*grain.r+.28*eddy.g+.22*rim);
    soot=mix(soot,vec3(.46,.415,.376),dawn*(.21+.37*rim));
    soot+=vec3(.88,.57,.31)*superheat*(.13+.54*rim+.21*folds.g);
    scatter+=(1.-opacity)*stepOpacity*soot;
    opacity+=(1.-opacity)*stepOpacity;
  }
  if(opacity<.002)discard;
  gl_FragColor=vec4(scatter/opacity,opacity);
  #include <fog_fragment>
}`;

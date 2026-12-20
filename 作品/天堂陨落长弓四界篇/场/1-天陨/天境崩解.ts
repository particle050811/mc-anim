// 天境地形和云遮挡共用相同的断裂方程。第一波按同一张落点表开洞，失去支承的远处陆架稍后翻覆。
export const slabMotion=/* glsl */ `
attribute vec4 site,extent,slab,burst;
uniform float skyTime;
vec3 tilt(vec3 v,vec3 axis,float angle) {
  float c=cos(angle),s=sin(angle);
  return v*c+cross(axis,v)*s+axis*dot(axis,v)*(1.-c);
}
vec3 islandMotion(inout vec3 face,out float heat){
  float age=max(0.,skyTime-slab.w),seed=burst.x;
  vec3 local=position*extent.xyz;
  // 竖直花草用互相交叉的双面平面。盒体两对侧面各自负责正反面，水平面折为零面积。
  if(extent.w==5.){
    if(abs(normal.y)>.5)local=vec3(0.);
    else if(abs(normal.z)>.5)local.z=-local.x;
    else local.x=local.z;
  }
  vec3 p=site.xyz+local;
  heat=0.;
  if(age<=0.)return p;
  vec3 axis=normalize(vec3(sin(seed*63.11),.1+.37*seed,cos(21.91*seed)));
  float spin=age*(.13+.58*seed);
  vec3 velocity=vec3(22.*sin(51.*seed),-9.-seed*19.,22.*cos(17.*seed));
  float distance=age;
  if(burst.w>.5){
    // 射线剥离的薄片先被压力推开，再落入开口。抛走太远的碎块用烧蚀控制体积。
    spin=age*(.9+seed*5.);
    vec2 outwards=burst.yz*(12.+54.*seed);
    velocity=vec3(outwards.x,(seed-.43)*104.,outwards.y);
    velocity.y-=58.*step(.58,fract(39.7*seed));
    distance=(1.-exp(-age*1.38))/1.38;
    heat=exp(-age*4.2)*(.17+.83*seed);
    p=slab.xyz+(p-slab.xyz)*(1.-smoothstep(.15+seed*.43,1.07+seed*.31,age));
  }
  else heat=.071*exp(-4.31*age);
  face=tilt(face,axis,spin);
  p=slab.xyz+tilt(p-slab.xyz,axis,spin)+velocity*distance;
  p.y-=(32.+seed*48.)*age*age;
  return p;
}
`;

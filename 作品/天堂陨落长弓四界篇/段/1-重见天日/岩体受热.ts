// 岩块在原坐标上采样地牢与岩层，绕质心翻滚。迎风面和矿缝先热，背面留在云底的冷光中。
import { infectionPattern } from '../../场/1-天陨/菌床.ts';
import { tissueLayer } from '../../场/1-天陨/天境方块.ts';
import { shade } from './檐下遮蔽.ts';

const varyings = /* glsl */ `
varying vec3 tiled,rest,normalW,viewRay,motion,grid,local,facet;
varying vec4 layer;
varying vec4 burn;
`;
export const vertex = /* glsl */ `
${varyings}
attribute vec4 site,extent,skin;
uniform highp sampler2D poses;
void main(){
  int id=int(site.w);
  ivec2 uv=ivec2((id%128)*4,id/128);
  vec4 frame=texelFetch(poses,uv,0);
  if(frame.w<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec4 q=texelFetch(poses,uv+ivec2(1,0),0);
  vec4 drift=texelFetch(poses,uv+ivec2(2,0),0);
  burn=texelFetch(poses,uv+ivec2(3,0),0);
  vec3 p=position*extent.xyz+site.xyz;
  rest=p;
  // 以方块的原始格面为贴图起点。质心通常不在整格上，不能拿它当砖缝。
  vec3 corner=site.xyz-extent.xyz*.5;
  grid=p+floor(corner+.5)-corner;
  facet=normal;
  vec2 coord=abs(normal.y)>.5?grid.xz:abs(normal.z)>.5?vec2(grid.x,-grid.y):vec2(grid.z,-grid.y);
  tiled=vec3(coord,normal.y>.5?skin.y:normal.y<-.5?skin.z:skin.x);
  vec3 offset=p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);
  normalW=normal+2.*cross(q.xyz,cross(q.xyz,normal)+q.w*normal);
  local=frame.xyz+offset*frame.w;
  vec4 wp=modelMatrix*vec4(local,1.);
  viewRay=cameraPosition-wp.xyz;
  motion=drift.xyz;
  layer=vec4(extent.w,skin.w,drift.w,normal.y);
  gl_Position=projectionMatrix*viewMatrix*wp;
}`;

export const fragment = /* glsl */ `
${varyings}
${infectionPattern}
${shade}
uniform highp sampler2DArray tiles;
uniform vec3 sun;
uniform float day,flare,time;
uniform vec4 firefalls[4];
void main(){
  float kind=layer.x;
  float dist=layer.z;
  vec4 texel=texture(tiles,tiled);
  if(kind==3. && texel.a<.32)discard;
  vec3 color=texel.rgb/max(.48,texel.a);
  vec3 eye=normalize(viewRay),n=normalize(normalW);
  float light=max(dot(n,sun),0.);
  float leading=max(dot(n,motion),0.);
  float rim=pow(1.-clamp(dot(eye,n),0.,1.),3.);
  float footprint=length(fwidth(tiled.xy));
  float openness=cover(grid,facet,burn.y);
  vec3 cell=floor(grid-facet*.001);
  vec2 xy=cell.xz+cell.y*vec2(.61,.89)+burn.w*193.64;
  float rough=colonyBand(xy,.22,footprint);
  float noise=colonyBand(xy+rough*3.9,.113,footprint);
  float blocks=colonyHash(xy)*(1.-smoothstep(.36,1.1,footprint));
  float shell=clamp(length(rest)/burn.z,0.,1.);
  if(kind==1.&&layer.w>.5){
    vec3 turf=texture(tiles,vec3(tiled.xy,${tissueLayer+2}.0)).rgb;
    color=mix(color,turf*vec3(.74,.32,.27),.87);
  }
  float stone=step(.5,layer.y);
  vec3 sky=vec3(.045,.039,.114)+vec3(.14,.19,.31)*(.5+.5*n.y);
  vec3 fire=vec3(.73,.194,.061)*max(dot(n,normalize(vec3(.69,-.62,-.24))),0.);
  color*=mix(sky+fire+vec3(1.68,.56,.25)*light,vec3(.37,.32,.47)+1.81*light,day);
  color*=mix(.55,.92,stone)*(.76+.34*rough+.21*blocks)*openness;
  // 近处迎着四次地面爆光的岩底也会短暂返亮，沿用林地的衰减速度和冲击起点。
  if(dist<1550.){
    for(int i=0;i<4;i++){
      vec3 toFire=firefalls[i].xyz-local;
      float age=time-firefalls[i].w;
      float key=max(0.,dot(n,normalize(toFire)));
      float flash=step(-.000001,age)*exp(-3.55*max(0.,age)-.006*length(toFire));
      color+=flash*key*(.27+texel.rgb)*vec3(3.5,.67,.103);
    }
  }
  // 岩体的前缘与裂缝分开计热。远处像素不足以承载一条矿脉时并回均匀的暗面。
  vec2 uv=abs(fract(tiled.xy)-.5);
  float seam=smoothstep(.423-.09*footprint,.492,max(uv.x,uv.y))*(1.-smoothstep(.16,.7,footprint));
  float crack=seam*smoothstep(.51,.79,noise)*(.26+.74*blocks);
  float hot=smoothstep(.25,.87,noise*.67+rough*.33);
  float heat=burn.x*(.28+.72*shell)*(.38+.62*hot)*(.21+.79*openness);
  float flow=heat*(leading*(.084+.18*blocks+.085*hot)+rim*.46+.075*shell);
  color+=vec3(.97,.094,.011)*flow+vec3(1.8,.45,.065)*flow*flow*flow;
  color+=vec3(3.4,.73,.071)*heat*crack*(.23+.77*leading);
  if(kind==6.)color+=vec3(2.47,.81,.081)*mix(.57,1.,step(.5,burn.y));
  float air=1.-exp(-.00027*dist);
  vec3 fog=mix(vec3(.065,.014,.049),vec3(.42,.26,.32),day);
  fog+=vec3(.049,.012,.017)*smoothstep(-.21,.13,eye.y);
  color=mix(color,fog,.84*air);
  // 岛架太远时只留下朝来流的橙红棱线，体积较小的断片沉入雾色，避免满天黑点。
  float farHeat=smoothstep(1100.,3250.,dist)*burn.x;
  float glint=smoothstep(.47,.9,leading)*(.3+.7*rim)*(.27+.73*shell);
  color+=vec3(.94,.19,.038)*farHeat*glint;
  color+=vec3(.033,.009,.018)*smoothstep(3200.,6700.,dist);
  color+=flare*vec3(.95,.48,.22)*(.38+.62*light+.79*air);
  gl_FragColor=vec4(color,1.);
}`;

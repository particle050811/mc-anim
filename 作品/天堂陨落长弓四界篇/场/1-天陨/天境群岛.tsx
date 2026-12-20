import { summitRain } from './天境光雨.tsx';
import { DistantIslands } from './天境远岛.tsx';
// 同一批实地盒体供高空俯冲、岛群翻覆和林海再入使用。几何带局部初始坐标，爆开时岩纹和菌膜随方块运动。
import { useEffect,useMemo } from 'react';
import * as T from 'three';
import { area,center,islandBatch,islandSurface } from './天境断面.ts';
import { islandArt,tissueLayer } from './天境方块.ts';
import { slabMotion } from './天境崩解.ts';
import { infectionPattern } from './菌床.ts';
import { AirBreak } from './云下焰流.tsx';
import { shelfLayer } from './体积云.tsx';

const vary=/* glsl */ `
varying vec3 tileUv,initial,worldNormal,localFace,eyeVector;
varying vec4 info;
uniform float skyTime;
`;
const vertex=/* glsl */ `
${slabMotion}
attribute vec4 skin;
varying vec3 tileUv,initial,worldNormal,localFace,eyeVector;
varying vec4 info;
void main(){
  vec3 source=site.xyz+position*extent.xyz;
  localFace=normal;
  float layer=normal.y>.5?skin.y:normal.y<-.5?skin.z:skin.x;
  vec2 uv=abs(normal.y)>.5?source.xz:(abs(normal.z)>.5?vec2(source.x,-source.y):vec2(source.z,-source.y));
  vec3 n=normal;
  float heat=0.;
  vec3 hit=islandMotion(n,heat);
  initial=source;
  vec4 wp=modelMatrix*vec4(hit,1.);
  eyeVector=cameraPosition-wp.xyz;
  worldNormal=n;
  info=vec4(extent.w,site.w,heat,skin.w);
  tileUv=vec3(uv+vec2(.5,abs(normal.y)>.5?.5:0.),layer);
  gl_Position=projectionMatrix*viewMatrix*wp;
}`;

const fragment=/* glsl */ `
${vary}
${infectionPattern}
uniform highp sampler2DArray tiles;
uniform sampler2D rock;
const vec3 origin=vec3(${center.join(',')});
const vec2 corner=vec2(${area.x},${area.z}),span=vec2(${area.width},${area.height});
vec3 heightAt(vec2 p){
  return textureLod(rock,(p+origin.xz-corner)/span,0.).rgb*255.;
}
void main(){
  vec3 n=normalize(worldNormal),eye=normalize(eyeVector);
  vec3 ray=normalize(vec3(.44,.46,-.85));
  float dist=length(eyeVector);
  float f=length(fwidth(tileUv.xy));
  vec2 grid=floor(initial.xz-localFace.xz*.001+.5);
  vec3 cap=heightAt(grid);
  float dy=cap.x-origin.y-initial.y;
  vec4 paint=texture(tiles,tileUv);
  float kind=info.x;
  vec3 color=paint.rgb;
  float crystal=0.;
  if(kind==3.||kind==5.){
    // 镂空冠层按覆盖率收细。远处草丛低于一个像素时并回菌床，避免整片发黑或反复闪点。
    float coarse=smoothstep(.14,.82,f);
    if(paint.a<mix(.45,kind==3.?.32:.48,coarse))discard;
    color/=max(.48,paint.a);
  }
  if(kind==3.||kind==8.){
    // 孢子原图菌根附在寄染叶片和原木上，跟随初始格心翻覆。晶叶树的凋败木冠亮于周围的寄染木。
    float veinPatch=colonyBand(grid+17.,.068,f);
    vec4 roots=textureLod(tiles,vec3(tileUv.xy,${tissueLayer+1}.),clamp(log2(max(f*16.,1.)),0.,4.));
    float spot=smoothstep(.34,.79,veinPatch)*(.47+.23*step(7.5,kind));
    color=mix(color,roots.rgb/max(.32,roots.a),spot*roots.a);
    color*=mix(vec3(.75,.55,.61),vec3(1.19,.78,.77),veinPatch);
  }
  if(kind>3.5&&kind<4.5)color=mix(color,vec3(.28,.53,.81),.48)*.62;
  if(kind==6.)crystal=1.6;
  if(kind==7.)color=vec3(.06,.21,.61);
  float age=skyTime-1.4;
  float fold=smoothstep(2.67,5.15,skyTime);
  float exposed=dot(n,ray);
  float lit=max(0.,exposed);
  float direct=1.;
  float occlusion=0.;
  if(dist<1270.&&skyTime<3.14){
    // 从原位高度场朝日光取六个不同距离的样本。爆开的地块解除地形遮挡，断面对下层云海开放。
    for(int i=0;i<6;i++){
      float k=exp2(float(i));
      float tower=heightAt(initial.xz+k*ray.xz+n.xz*.16).z-origin.y;
      direct*=1.-.64*smoothstep(.05,.56+.075*k,tower-initial.y-ray.y*k);
    }
    vec2 probe=initial.xz+localFace.xz*.07;
    for(int i=0;i<4;i++){
      vec2 p=vec2(i<2?1.:0.,i<2?0.:1.)*(i%2==0?1.:-1.);
      float level=heightAt(probe+p).z-origin.y;
      occlusion+=.134*smoothstep(.05,1.42,level-initial.y);
    }
    direct=mix(direct,1.,smoothstep(1.4,3.14,skyTime));
    occlusion*=1.-smoothstep(1.4,2.85,skyTime);
  }
  if(kind>0.&&kind<2.5&&info.y==0.&&dy<2.6&&dy>-.05&&cap.y>1.){
    vec3 net=mycelium(grid,.32,f);
    float colonyMix=smoothstep(.26,.82,net.z);
    float nerve=net.y;
    float lod=clamp(log2(max(f*11.,1.)),0.,4.);
    vec3 muscle=textureLod(tiles,vec3(tileUv.xy,${tissueLayer+2}.),lod).rgb;
    vec3 fungus=textureLod(tiles,vec3(tileUv.yx,${tissueLayer}.),lod).rgb;
    vec4 lichen=textureLod(tiles,vec3(tileUv.xy,${tissueLayer+1}.),lod);
    vec3 core=mix(vec3(.043,.004,.018),vec3(.24,.021,.03),colonyMix);
    vec3 rind=mix(muscle*vec3(.8,.49,.85),core,.63);
    rind=mix(rind,fungus*vec3(1.25,.64,.58),.35*smoothstep(.5,.84,net.z));
    rind=mix(rind,lichen.rgb,.58*lichen.a*smoothstep(.36,.69,net.z));
    color=mix(color,rind,(.96-.35*smoothstep(0.,.8,dy))*(1.-smoothstep(.81,2.59,dy)));
    color+=vec3(.195,.018,.006)*nerve*(1.-.78*smoothstep(.27,2.6,dy));
  }
  vec3 ambient=mix(vec3(.095,.142,.225),vec3(.34,.43,.62),.49+.49*n.y);
  vec3 warm=vec3(1.68,1.33,1.05);
  vec3 sun=mix(warm,vec3(1.6,.384,.143),fold);
  vec3 light=(ambient+lit*direct*sun)*(1.-occlusion);
  vec3 c=color*(light+crystal);
  c+=pow(1.-max(0.,dot(n,eye)),4.)*vec3(.17,.31,.42)*direct*lit;
  c*=1.-fold*.57;
  // 岩层迎风侧先灼红，凸起的薄边和柱廊先被气焰照亮。
  float temper=smoothstep(3.53,5.27,skyTime);
  float plasma=temper*(.03+.93*max(0.,-n.y)+.26*max(dot(-ray,n),0.));
  float flame=.51+.49*colonyValue(floor(initial.xz)*.35);
  c+=vec3(.76,.141,.014)*flame*plasma*plasma;
  c+=info.z*vec3(.42,1.89,3.24);
  float range=length(initial.xz);
  float echo=exp(-abs(age)*6.1)*smoothstep(-.014,.019,age);
  c+=(1.44*echo+1.04*exp(-abs(age*207.-range)*.19)*step(0.,age))*vec3(.34,.77,1.52)/(1.+.0132*range*range);
  float seam=max(abs(initial.x-5.)/521.,abs(initial.z)/569.);
  float air=clamp(1.-exp(-.00000021*dist*dist),.015,.79);
  vec3 mist=mix(vec3(.13,.364,.74),vec3(.102,.022,.066),fold);
  float edge=smoothstep(.877,1.,seam);
  c=mix(c,mist,air*(.77+.23*edge));
  gl_FragColor=vec4(c,1.);
}`;

export function geometryOf(attrs:Record<string,Float32Array>){
  const cube=new T.BoxGeometry(),geometry=new T.InstancedBufferGeometry();
  geometry.setIndex(cube.index);
  geometry.setAttribute('position',cube.getAttribute('position'));
  geometry.setAttribute('normal',cube.getAttribute('normal'));
  for(const [name,buffer] of Object.entries(attrs))geometry.setAttribute(name,new T.InstancedBufferAttribute(buffer,4));
  geometry.instanceCount=attrs.site.length/4;
  return geometry;
}
function buildField(){
  const source=islandBatch();
  const geo=geometryOf(source);
  const tile=islandArt();
  const surface=islandSurface();
  const mask=new T.DataTexture(surface.surface,area.width,area.height,T.RGBAFormat);
  mask.needsUpdate=true;
  const skyTime={value:0};
  const material=new T.ShaderMaterial({uniforms:{skyTime,tiles:{value:tile},rock:{value:mask}},vertexShader:vertex,fragmentShader:fragment});
  const mesh=new T.Mesh(geo,material);
  mesh.frustumCulled=false;
  mesh.layers.enable(shelfLayer);
  const rain=summitRain(source,surface.surface,false);
  return {mesh,source,skyTime,rain,mask:surface.surface,dispose(){geo.dispose();material.dispose();mask.dispose();tile.dispose();}};
}
export function AetherField({sec}:{sec:number}){
  const field=useMemo(buildField,[]);
  useEffect(()=>()=>field.dispose(),[field]);
  field.skyTime.value=sec;
  return <>
    <primitive object={field.mesh} dispose={null}/>
    <DistantIslands mask={field.mask} surface={field.mesh.material} geometryOf={geometryOf}/>
    {sec>3.49&&<AirBreak peaks={field.rain.peaks} source={field.source} sec={sec}/>}
  </>;
}

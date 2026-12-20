// 同一组月壳始终留在日心附近。片尾相机面对原星体的 +Z 面，只换到地面的观测坐标。
import { useThree } from '@react-three/fiber';
import * as T from 'three';
import { rad, smoothstep } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import sunPng from 'asset:贴图/场景/天空/sun';
import { orbitRadius,sunArcseconds } from './天体.ts';
import { novaBearing,afterDay,daybreakStart,returnLight } from './耀变.ts';
import { moonAge } from './月壳动力.ts';
import { RemnantField } from './余辉.tsx';
import timeline from './时间线.ts';

export const eclipseDay=afterDay;
// 天幕用实距日心做散射，片尾大日面在同一条视线上单独投影，避免同时放大天空的光晕。
export const dawnSlope=Math.tan(rad(sunArcseconds/7200));
const sun=new T.Vector3(...novaBearing).normalize();
const right=sun.clone().cross(new T.Vector3(0,1,0)).normalize();
const up=right.clone().cross(sun);
const orientation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,sun.clone().negate()));

// 遗迹沿用固定等效长焦，地形和灯位保持原视角。
// 缩进远裁面时连同空间深度一起等比变换，壳层仍能彼此遮挡，位于地面云和坠岛后方。
const distance=2470;
const scale=distance*5.8/orbitRadius;
export function twilightShot(sec:number,eye:T.Vector3){
  const elapsed=moonAge(timeline.events.daybreak.sec*60)+(sec-daybreakStart);
  return {center:eye.clone().addScaledVector(sun,distance),orientation,scale,elapsed,groundSec:sec};
}

// 1.20.1 LevelRenderer.renderSky 将 60 格宽的太阳贴图放在 100 格外，中央 8×8 像素是日面。
// 在天幕深度测试，避免投影等比缩进远裁面时近侧的日光穿过背面的月壳。薄云和烟柱随后合成。
const sunSpan=distance*60/100;
const sunTile=entityTexture(png(sunPng));
const sunVertex=/* glsl */`
varying vec2 tileUv;
void main(){
  tileUv=uv;
  vec4 clip=projectionMatrix*modelViewMatrix*vec4(position,1.);
  gl_Position=clip.xyww;
}`;
const sunFragment=/* glsl */`
uniform sampler2D sunMap;
uniform float reveal,day,beam;
varying vec2 tileUv;
void main(){
  float sampleLight=texture2D(sunMap,tileUv).r;
  vec2 p=(tileUv-.5)*8.;
  vec2 a=abs(p);
  float edge=max(a.x,a.y);
  float aa=max(.0001,.6*fwidth(edge));
  float face=abs(edge-1.)<aa ? 1.-smoothstep(1.-aa,1.+aa,edge) : step(.5,sampleLight);

  // 金色外沿保留原贴图的格距，向中心收成暖白。渐变跟着日面转，避免相机摇动时游纹。
  vec2 cell=(floor(p*4.)+.5)*.25;
  vec2 q=mix(p,cell,.68);
  float rim=max(abs(q.x),abs(q.y));
  float core=1.-smoothstep(.16,1.,.68*rim+.32*length(q));
  vec3 gold=mix(vec3(1.91,.645,.069),vec3(2.42,1.14,.235),day);
  vec3 white=mix(vec3(3.33,1.91,.42),vec3(3.85,3.22,1.92),day);
  vec3 disc=mix(gold,white,core)*(.27+.38*reveal+.32*day+.19*beam);

  // 原版光晕逐格衰减。余光沿四边散开，返照强时在横向多留一线金光。
  float off=max(0.,edge-1.);
  float glare=3.8*min(.022,sampleLight)+.14*exp(-3.8*off);
  glare+=(.067+.063*beam)*exp(-1.28*off)*(exp(-9.*a.y)+.53*exp(-11.*a.x));
  vec3 halo=vec3(1.,.52,.155)*glare*(.54+.41*day+.68*beam)*(1.-smoothstep(2.7,4.,edge));
  gl_FragColor=vec4(mix(halo,disc,face)*reveal,face*reveal);
}`;

export function EclipseRemnants({sec}:{sec:number}){
  const camera=useThree(s=>s.camera);
  if(sec<daybreakStart)return null;
  const shot=twilightShot(sec,camera.position);
  // 余烬平原的头衔退出后才看清整块日面。返照与地面的亮起共用原来的时刻。
  const reveal=smoothstep(daybreakStart+1.3,7.78,sec);
  return <>
    {reveal>0&&<mesh position={shot.center} quaternion={orientation} renderOrder={-80} frustumCulled={false}>
      <planeGeometry args={[sunSpan,sunSpan]}/>
      <shaderMaterial transparent premultipliedAlpha depthWrite={false} depthTest
        vertexShader={sunVertex} fragmentShader={sunFragment}
        uniforms={{sunMap:{value:sunTile},reveal:{value:reveal},day:{value:afterDay(sec)},beam:{value:returnLight(sec)}}}/>
    </mesh>}
    <RemnantField {...shot}/>
  </>;
}

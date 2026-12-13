// 封面 1280×720。机位由双眼中心、原道具轴线和右上方月缘三个投影约束求得。
// 封面的持弓独立于正片。封面按 12 月 13 日的选择使用无尽贪婪原包的蓄力贴图，单独取酒狐睁眼时的表情。
import * as T from 'three';
import { gameToScene, type V3 } from '@engine/core/坐标.ts';
import { deg, mulberry32, rad } from '@engine/core/数学.ts';
import { fovToLens } from '@engine/core/机位.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { Lens } from '../../场/1-天陨/星幕.tsx';
import { WineFox, witchAt } from '../../场/1-天陨/酒狐.tsx';
import { Arrow, ARROW, heavenLength } from '../../场/1-天陨/星冠箭.tsx';
import { itemMesh } from '@engine/model/物品贴图.tsx';
import { bowAt } from '../../场/1-天陨/长弓.tsx';
import { castingTime, handoverSec } from '../../场/1-天陨/时间线.ts';
import { castProps } from '../../段/1-星之魔女/机位.ts';

type Shot={
  eye:V3; target:V3; fov:number; roll:number;
  film:number; gaze:[number,number]; tail:[number,number]; tilt:number; itemScale:number;
  reach:number; jewel:[number,number,number]; bearing:number; skyAngle:number;
};
const axis:Shot={
  eye:[2.4,1.08,-.87],target:[.06541942,1.13670966,-.31635973],fov:41,roll:.32170935,
  film:636,gaze:[2,-6],tail:[-8,64],tilt:4,itemScale:1.095,reach:.77541598,
  jewel:[253,90,4.62],bearing:rad(-24),skyAngle:rad(36),
};
const shots:readonly Shot[]=[
  {...axis,tilt:3,itemScale:1.053,skyAngle:rad(35.2)},
  axis,
  {...axis,tilt:1,itemScale:1.075},
];
const shotAt=(variant:number)=>shots[variant]??axis;

// at 返回 three 世界坐标。depth 是沿相机光轴的正视深，size 即这一深度上的像素尺度。
export function hunterRig(variant=0){
  const {eye,target,fov,roll}=shotAt(variant);
  const cam=placeCamera(new T.PerspectiveCamera(),{
    pos:gameToScene(eye),tgt:gameToScene(target),lens:fovToLens(fov,16/9),roll:deg(roll),
  },16/9,{near:.025,far:600});
  const rotation=cam.quaternion.clone();
  const size=(px:number,depth:number)=>px*depth/(360*cam.projectionMatrix.elements[5]);
  // 像素版弓梢比星河版长，平移机身，在左侧帽檐和下方题字处留出安全距离。
  const drift=new T.Vector3(-size(25,2.46),-size(13,2.46),0).applyQuaternion(rotation);
  cam.position.add(drift);
  cam.updateMatrixWorld();
  const at=(x:number,y:number,depth:number)=>new T.Vector3(size(x-640,depth),size(360-y,depth),-depth)
    .applyMatrix4(cam.matrixWorld);
  return {eye:cam.position.toArray(),target:new T.Vector3(...target).add(drift).toArray(),fov,roll,rotation,size,at};
}

type Rig=ReturnType<typeof hunterRig>;
const phase=(shot:Shot,rig:Rig)=>{
  const time=castingTime(shot.film/60);
  const aim={...castProps,bearing:shot.bearing,skyAngle:shot.skyAngle};
  const state=witchAt(time,aim);
  const open=witchAt(castingTime(550/60),castProps).pose;
  for(const key of ['RightEyelid','LeftEyelid','RightEyebrow','LeftEyebrow'])state.pose[key]=open[key];
  for(const [key,[pitch,yaw]] of [['Head',shot.gaze],['MTail',shot.tail]] as const){
    const bone=state.pose[key], [x,y,z]=bone.rot!;
    state.pose[key]={...bone,rot:[x+pitch,y+yaw,z]};
  }
  // 原版满弦图从握点到搭弦处相隔六个对角像素。保留举弓手和箭轴，只重新解拉弦的右臂。
  const reach=shot.itemScale*3*Math.SQRT2/8;
  const right=witchAt(time,{...aim,artScale:reach*state.artScale/state.hand.distanceTo(state.nock)});
  for(const key of ['RightArm','RightForeArm','RightHand'])state.pose[key]=right.pose[key];
  state.nock=right.nock;
  state.pull=right.pull;
  state.jewel=rig.at(...shot.jewel);
  // 双手保持与弓和弦的接触位置，只转动展示面，让弧线在眼睛和帽檐之外。
  state.bowRotation.premultiply(new T.Quaternion().setFromAxisAngle(state.forward,rad(shot.tilt)));
  // 只把箭尖推到月缘，向前的延长线仍穿过月面，保留侵染纹理。
  const tip=state.hand.clone().addScaledVector(state.forward,shot.reach*.602);
  return {time,state,tip};
};

const ice:Rgb=[.15,1.26,2.25],violet:Rgb=[.61,.17,1.96],pearl:Rgb=[1.6,1.91,2.15];
const gold:Rgb=[1.74,.72,.19];

// 光丝始终沿主体所在的三维直线收束，尖端悬在月缘前方。
function aura(actor:ReturnType<typeof phase>,rig:Rig){
  const {state,tip}=actor;
  const {hand,nock,forward,jewel}=state;
  const view=new T.Vector3(0,0,1).applyQuaternion(rig.rotation);
  const across=view.clone().cross(forward).normalize();
  const normal=forward.clone().cross(across);
  const items:GlowItem[]=[];
  const emit=(a:T.Vector3,b:T.Vector3|undefined,w:number,color:Rgb,alpha:number,hot=0)=>{
    if(alpha>.001)items.push({a:a.toArray(),b:b?.toArray(),w,color,alpha,hot});
  };
  const beam=(u:number)=>hand.clone().lerp(tip,u);
  const spark=(at:T.Vector3,size:number,c:Rgb)=>{
    emit(at,undefined,size,c,.38);
    emit(at,undefined,size*.28,pearl,2.4,.72);
    for(const axis of [across,forward]){
      const n=axis===forward?1.35:.68;
      emit(at.clone().addScaledVector(axis,-n*size),at.clone().addScaledVector(axis,n*size),.021*size,c,1.53,.45);
    }
  };
  emit(nock.clone().lerp(hand,.12),tip,.013,ice,.34);
  emit(beam(.08),tip,.056,ice,.19);
  emit(beam(.09),tip,.008,pearl,2.03,.58);
  emit(jewel,undefined,.23,violet,.13);
  spark(tip,.093,ice);
  spark(beam(.19),.055,violet);
  // 银边上的两枚星芒钉住原图的像素角点。保留弓臂的黑色中线和完整青弦。
  const unit=state.hand.distanceTo(state.nock)/(6*Math.SQRT2);
  const rim=(x:number,y:number)=>new T.Vector3(x-6,6-y,0).multiplyScalar(unit)
    .applyQuaternion(state.bowRotation).add(hand).addScaledVector(view,unit*.78);
  spark(rim(12.63,2.47),.043,ice);
  spark(rim(2.52,12.87),.032,gold);
  const random=mulberry32(4561);
  const filament=(u:number,k:number)=>{
    const angle=k*2.0944+u*8.1;
    const r=(.028+.018*k)*Math.sin(Math.PI*u);
    return beam(u).addScaledVector(across,r*Math.cos(angle)).addScaledVector(normal,r*Math.sin(angle));
  };
  for(let k=0;k<3;k++){
    const ink=k===0?ice:k===1?violet:gold;
    for(let j=0;j<46;j++){
      const u=j/46;
      const a=filament(u,k),b=filament(u+1/46,k);
      const gain=Math.sin(Math.PI*u)*(.69+.27*Math.sin(15*u+k));
      emit(a,b,.0049,ink,gain,.24);
      emit(a,b,.021,ink,.1*gain);
    }
  }
  for(let i=0;i<136;i++){
    const u=.08+.92*random(), g=Math.sin(Math.PI*u);
    const a=filament(u,i%3).addScaledVector(across,(random()-.5)*(.062+.32*g*random()))
      .addScaledVector(normal,(random()-.5)*.27);
    const b=a.clone().addScaledVector(forward,-.006-.07*random()**4);
    emit(a,b,.0017+.005*random()**3,i%7===0?gold:i%3===1?violet:ice,.21+1.31*random()**3,.26);
  }
  return items;
}

// 前后两面按原贴图最近邻读取。亮面不吃邻近水晶的点光，以免亮度把相邻的灰阶烧成一整片白。
const pixelBow=itemMesh([{tex:bowAt(0,3)}]);
const pixelVertex=/* glsl */ `
varying vec2 st;
varying float light;
void main(){
  st=uv;
  vec3 n=normalize(normalMatrix*normal);
  float diffuse=max(0.,dot(n,normalize(vec3(.36,.82,.42))));
  light=mix(.29+.37*diffuse,.81+.08*abs(n.z),abs(normal.z));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const pixelFragment=/* glsl */ `
uniform sampler2D sprite;
varying vec2 st;
varying float light;
void main(){
  vec4 texel=texture2D(sprite,st);
  if(texel.a<.5)discard;
  vec3 color=texel.rgb;
  float cyan=smoothstep(.08,.29,color.g-color.r);
  vec3 metal=color*light+vec3(.006,.008,.019)*(.28+.72*light);
  gl_FragColor=vec4(mix(metal,texel.rgb*light*1.58,cyan),1.);
}`;

export function StarHunter({variant}:{variant:number}){
  const shot=shotAt(variant),rig=hunterRig(variant);
  const actor=phase(shot,rig);
  const {state,time,tip}=actor;
  const turn=new T.Quaternion().setFromUnitVectors(new T.Vector3(1,0,0),state.forward);
  const length=tip.distanceTo(state.nock)/heavenLength;
  // pull_2 的握点和弦心在像素坐标 (6,6)、(12,12)。以双掌距离定物品尺度，逐像素挤出原贴图。
  const size=state.hand.distanceTo(state.nock)*16/(6*Math.SQRT2);
  const center=state.hand.clone().addScaledVector(state.forward,-size*Math.SQRT2/8);
  return <>
    <Lens eye={rig.eye} target={rig.target} fov={rig.fov} roll={rig.roll}/>
    <hemisphereLight args={['#cddfff','#854b75',.86]}/>
    <directionalLight position={[3,4,-4]} color="#ffddc4" intensity={1.62}/>
    <directionalLight position={[-3,2,-2]} color="#ff5965" intensity={3.65}/>
    <directionalLight position={[1,3,4]} color="#8bcbff" intensity={1.95}/>
    <pointLight position={rig.at(373,234,1.85)} color="#ffebdc" intensity={.24} distance={2.48}/>
    <pointLight position={state.hand.clone().addScaledVector(state.forward,.225)} color="#6eeaff" intensity={.34} distance={2.21}/>
    <pointLight position={rig.at(796,115,3.42)} color="#ff6354" intensity={2.25} distance={4}/>
    {/* 取正片交接起点尚未显出成品弓的物品层，人物仍取蓄满的姿势。封面只绘制这一张原物品。 */}
    <WineFox time={time} sceneSec={handoverSec} state={state}/>
    <group position={center} quaternion={state.bowRotation} scale={size}>
      <mesh geometry={pixelBow.g}>
        <shaderMaterial uniforms={{sprite:{value:pixelBow.tex}}} vertexShader={pixelVertex}
          fragmentShader={pixelFragment} side={T.DoubleSide}/>
      </mesh>
    </group>
    <group position={tip} quaternion={turn} scale={[length,.242,.242]}>
      <Arrow p={[-ARROW.tipAhead,0,0]} dir={[1,0,0]}/>
    </group>
    <GlowQuads items={aura(actor,rig)} nearFade={[.06,.22]}/>
  </>;
}

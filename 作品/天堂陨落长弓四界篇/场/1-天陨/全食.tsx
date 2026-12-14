// 固定方日按太阳平面上的真实坐标着色。用穿过月心附近的视线求交，避免把天文单位传给近景深度缓冲。
// 指定 3,474 km 为双月本体的边长。远景用连成一片的暗色寄生膜遮住方日，近景由实体月壳接管。
import * as T from 'three';
import { space } from './星幕.tsx';
import { trajectory } from './升空机位.ts';
import { escapeAge, orbitAt, spaceCut } from './轨道.ts';
import { novaLens as strikeLens } from './月爆机位.ts';
import { ascentClock, jumpSec } from './高空时标.ts';
import { eclipseScale,halfSide,solarDistance,sunHalf,viewTilt } from './天体.ts';

const skyVertex=/* glsl */`
varying vec3 eye,ray;
void main(){
  vec3 p=vec3(position.xy,0.);
  mat3 basis=mat3(modelViewMatrix);
  eye=-(modelViewMatrix[3].xyz*basis)/dot(basis[0],basis[0]);
  ray=p-eye;
  vec4 clip=projectionMatrix*modelViewMatrix*vec4(p,1.);
  gl_Position=clip.xyww;
}`;

// 立方体的六条轮廓边是三组对棱。由视线与三条棱轴的叉积，求它刚好擦过剪影时的半边长。
const skyFragment=space+/* glsl */`
varying vec3 eye,ray;
uniform mat3 inverseTilt;
uniform float age,sec;
void main(){
  vec3 d=normalize(ray);
  if(d.z>-.0001)discard;
  vec3 at=inverseTilt*eye, travel=inverseTilt*d;
  vec3 dist=abs(cross(at,travel))/max(vec3(.0000001),abs(travel.yzx)+abs(travel.zxy));
  float radius=sec<${spaceCut}?${halfSide*eclipseScale}:${halfSide};
  float r=max(dist.x,max(dist.y,dist.z))/radius;
  vec2 sun=(eye.xy+d.xy*((-${solarDistance}-eye.z)/d.z))/${sunHalf};
  float limb=max(abs(sun.x),abs(sun.y));
  vec2 p=eye.xy+d.xy*(-eye.z/d.z);
  vec2 a=p/max(length(p),.0001);
  float taper=smoothstep(.022,.48,age);
  float h=max(0.,r-1.);
  float resolution=clamp(fwidth(r),.001,.28);
  float inner=sec<${spaceCut}?.96:.913;
  float rim=(1.-smoothstep(1.8,2.6,r))*smoothstep(inner-resolution,1.,r);
  float gas=dust(a*6.4+vec2(.18,-.052)*sec+2.1*h);
  float fur=field(a*52.+.92*r+.074*sec)*.65+field(a*97.-r*1.47+.19*sec)*.35;
  float vivid=pow(.5+.5*dot(a,normalize(vec2(-.46,.76))),3.);
  float knot=exp(-h*(12.+gas*18.))*(.31+1.56*gas*gas+fur*.37);
  float hair=exp(-h*(3.8+2.9*gas))*(.07+1.14*fur*fur*gas+.65*vivid);
  float membrane=exp(-h*max(9.,59.-resolution*190.));
  // 只有日冕和外缘亮珠越过黑色轮廓，亮珠在有深度的体素边缘截断。
  float pearls=pow(max(0.,field(a*24.+.16*sec)-.63)*2.7,2.);
  vec3 c=vec3(1.46,.245,.047)*(knot+hair)*(.57+1.26*vivid);
  c+=vec3(1.92,.86,.38)*membrane*(.28+6.3*pearls+.79*fur);
  // 远处只剩十几个像素时保住最亮的一束光，近月只让左上缘透出弧状日珥。
  float farView=smoothstep(.013,.098,resolution);
  float plume=pow(max(.0,field(a*19.+.12*sec+.31*h)),2.);
  float keylight=smoothstep(.04,.84,vivid);
  float plasma=dust(a*9.047+3.82*h+.5*gas+.07*sec);
  float radial=dust(p*3.74+.35*gas+vec2(0.,.19)*sec);
  float filament=exp(-abs(h-.083-.115*plasma)*31.)*pow(plasma,3.);
  c=mix(c,vec3(1.65,.53,.156)*knot+vec3(.9,.25,.081)*hair,.43);
  c+=vec3(1.59,.28,.09)*(filament+.72*plasma*radial)*exp(-3.6*h);
  c*=rim*(1.-taper)*(.011+(.16+.63*plume+.53*radial*plasma)*keylight+.19*farView);
  c+=vec3(1.4,.68,.38)*membrane*rim*(.08+7.6*pearls+.4*fur)*smoothstep(.13,.72,vivid)*(1.-taper);
  c+=vec3(.48,.133,.041)*keylight*rim*exp(-h*2.7)*pow(fur,3.)*(1.-taper);

  float edge=max(.002,fwidth(limb)*.65);
  float face=1.-smoothstep(1.-edge,1.+edge,limb);
  float diffuse=exp(-max(limb-1.,0.)*.72);
  // 侧拍会先移出月影。日面由实体月壳遮挡，贯穿前的曝光只留一小点，和箭头分开。
  float exposed=sec<${spaceCut}?0.:mix(.252,1.,smoothstep(.018,.23,age));
  c+=vec3(1.,.64,.25)*(face*5.8+.59*diffuse+.07*exp(-.069*limb))*exposed;
  c+=vec3(1.,.14,.031)*exp(-1.33*length(p))*(.012+vivid*.28)*(1.-taper);
  gl_FragColor=vec4(c,1.-smoothstep(5.1,6.2,max(abs(p.x),abs(p.y))));
}`;

const coatVertex=/* glsl */`
varying vec3 shell;
void main(){
  shell=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const coatFragment=space+/* glsl */`
varying vec3 shell;
void main(){
  vec3 sq=floor(shell*60.+.5);
  float v=field(sq.xy+sq.z*.765);
  vec3 c=vec3(.016,.0014,.004)+vec3(.108,.009,.017)*v*v;
  gl_FragColor=vec4(c,1.);
}`;
const align=new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(viewTilt.clone().invert()));
const edge=2*halfSide*eclipseScale;
export function Eclipse({sec,age}:{sec:number;age:number}){
  return <>
    {/* 远处外膜遮住方日。近景只有日冕继续取膜的投影，薄膜背面不能穿出壳缘或先于实壳碎裂。 */}
    {sec<spaceCut&&<mesh quaternion={viewTilt} frustumCulled={false}>
      <boxGeometry args={[edge,edge,edge]}/>
      <shaderMaterial vertexShader={coatVertex} fragmentShader={coatFragment} side={T.BackSide}/>
    </mesh>}
    <mesh frustumCulled={false} renderOrder={-15}>
      <planeGeometry args={[12.6,12.6]}/>
      <shaderMaterial vertexShader={skyVertex} fragmentShader={skyFragment}
        uniforms={{sec:{value:sec},age:{value:age},inverseTilt:{value:align}}} depthWrite={false}
        transparent blending={T.AdditiveBlending} side={T.DoubleSide} forceSinglePass/>
    </mesh>
  </>;
}

// 星爆的白心跟随离开大气层的光点。两个镜头在光心掠镜时交换时钟，亮雾由冲击源向边缘铺开。
const jumpVertex=/* glsl */`
varying vec2 st;
void main(){
  st=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`;
const jumpFragment=space+/* glsl */`
varying vec2 st;
uniform float delta;
uniform vec2 gleam;
void main(){
  vec2 p=(st-gleam)*vec2(1.777777778,1.);
  vec2 d=normalize(p+vec2(.0001,0.));
  float r=length(p);
  float swell=smoothstep(-.102,-.001,delta)*(1.-smoothstep(.001,.106,delta));
  // 光心越过相机时保留边缘放射纹，四周随光心平滑增亮，避免孤立的整幅白帧。
  float front=smoothstep(-.066,-.003,delta)*(1.-smoothstep(.003,.07,delta));
  float ray=field(d*52.+.8*r+2.*delta);
  float beam=exp(-abs(p.y-.81*p.x)/(swell*.083+.004));
  float glow=exp(-2.86*r/(.035+swell));
  float curtain=1.-smoothstep(.03+.162*front,.34+.704*front,r);
  vec3 c=vec3(.16,.72,1.24)*(ray*ray+beam+.82)*glow*swell*4.;
  c+=vec3(.85,.97,1.12)*curtain*swell*(.13+2.63*front*front);
  c+=vec3(.48,.77,1.)*swell*swell*(.14+pow(ray,3.));
  gl_FragColor=vec4(c,1.);
}`;
// 跳切时箭尖的屏幕速度连续，闪光的可见边缘也要沿同一抛射轨迹走。
function flashPoint(delta:number){
  const sec=ascentClock(jumpSec+delta);
  const air=delta<0 ? trajectory(sec) : null;
  const lens=air??strikeLens(sec);
  const camera=new T.PerspectiveCamera(lens.fov,16/9,.025,600);
  if(air){
    camera.position.copy(air.eye);
    camera.lookAt(air.target);
  }else{
    const sky=strikeLens(sec);
    camera.position.set(...sky.eye);
    camera.lookAt(...sky.target);
  }
  camera.rotateZ(lens.roll);
  camera.updateMatrixWorld();
  const p=(air?.tip.clone()??orbitAt(sec+escapeAge).tip).project(camera);
  return new T.Vector2(.5+.5*p.x,.5+.5*p.y);
}
export function StarCut({delta}:{delta:number}){
  if(delta<-.125||delta>.13)return null;
  return <mesh renderOrder={400} frustumCulled={false}>
    <planeGeometry args={[2,2]}/>
    <shaderMaterial vertexShader={jumpVertex} fragmentShader={jumpFragment}
      uniforms={{delta:{value:delta},gleam:{value:flashPoint(delta)}}} depthTest={false} depthWrite={false} transparent blending={T.AdditiveBlending}/>
  </mesh>;
}

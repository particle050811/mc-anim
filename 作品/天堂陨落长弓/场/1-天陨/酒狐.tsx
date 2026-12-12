import * as T from 'three';
import { parseAnimationFile, type SkeletonTable } from '@engine/anim/基岩动画.ts';
import { animationPose, BedrockEntity } from '@engine/model/基岩实体.tsx';
import { boneGeometry, type BedrockModel } from '@engine/model/基岩模型.tsx';
import { boneMatrixTable } from '@engine/model/连续弯曲.ts';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { png } from '@engine/model/贴图.ts';
import { clamp, deg, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import raw from 'asset:模型/角色/星之魔女';
import skin from 'asset:贴图/角色/星之魔女';
import main from 'asset:动画/角色/星之魔女';
import arms from 'asset:动画/角色/星之魔女施法';
import crystal from 'asset:贴图/物品/梦云水晶';
import halo from 'asset:贴图/物品/梦云光环';
import { HeavenBow } from './长弓.tsx';
import { EdgeSweep } from './成弓.tsx';
import { releaseSec, poseOrigin } from './时间线.ts';

// 万法皆通 1.9.3 的 stellar_witch，按 maid_model.json 的 0.7 缩放。
const model = { ...(raw as unknown as object), texture: png(skin) } as BedrockModel;
const units = .7 / 16;
const tracks = { ...parseAnimationFile(main, 'TLM'), ...parseAnimationFile(arms, 'TLM') };
const gem = png(crystal), aura = png(halo);
const bones = new Map(model.bones.map(b => [b.name, b]));
const chains = ['Left', 'Right'].flatMap(side => [
  { bones: [side+'Arm', side+'ForeArm'], halfWidth: 1.45 },
  { bones: [side+'Leg', side+'LowerLeg'], halfWidth: 1.75 },
]);
const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const joint = (matrix: T.Matrix4) => new T.Vector3().setFromMatrixPosition(matrix).multiplyScalar(units);
const offset = (name: string) => {
  const b = bones.get(name)!;
  const from = bones.get(b.parent!)!.pivot;
  return vec(from[0]-b.pivot[0], b.pivot[1]-from[1], b.pivot[2]-from[2]).multiplyScalar(units);
};

// 每个臂段保留原骨长与轴心，在模型的右手系内转好，再按基岩的 ZYX 写回父骨骼局部角。
function poseLimb(pose: SkeletonTable, side: 'Left'|'Right', aim: T.Vector3, pole: T.Vector3, footYaw?: number) {
  const leg = footYaw!==undefined;
  const arm = side+(leg?'Leg':'Arm'), fore = side+(leg?'LowerLeg':'ForeArm'), hand = side+(leg?'Foot':'Hand');
  const parent = leg?'DownBody':'Arm';
  const base = boneMatrixTable(model.bones, [parent, arm], pose);
  const shoulder = joint(base(arm));
  const first = offset(fore), second = offset(hand);
  const a = first.length(), b = second.length();
  const ray = aim.clone().sub(shoulder);
  const d = clamp(ray.length(), Math.abs(a-b)+.002, a+b-.0004);
  const axis = ray.normalize();
  const along = (a*a-b*b+d*d)/(2*d);
  const across = pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const elbow = axis.clone().multiplyScalar(along).addScaledVector(across, Math.sqrt(Math.max(0, a*a-along*along)));
  const upper = new T.Quaternion().setFromUnitVectors(first.normalize(), elbow.clone().normalize());
  const lower = new T.Quaternion().setFromUnitVectors(second.normalize(), axis.multiplyScalar(d).sub(elbow).normalize());
  function local(name: string, parent: T.Quaternion, world: T.Quaternion) {
    const e = new T.Euler().setFromQuaternion(parent.clone().invert().multiply(world), 'ZYX');
    const r = bones.get(name)!.rotation ?? [0, 0, 0];
    pose[name] = { rot: [-deg(e.x)-r[0], -deg(e.y)-r[1], deg(e.z)-r[2]] };
  }
  local(arm, new T.Quaternion().setFromRotationMatrix(base(parent)), upper);
  local(fore, upper, lower);
  if (footYaw!==undefined) local(hand, lower, new T.Quaternion().setFromAxisAngle(vec(0,1,0),footYaw));
  else pose[hand] = { rot: [0, 0, 0] };
  return joint(boneMatrixTable(model.bones, [hand], pose)(hand));
}

type CastProps = { artScale: number; skyAngle: number; bearing: number; openingBow: T.Vector3Tuple };
const sole = (2.13148-.02398)*units;
const leftBoot = vec(-.158,sole,-.149), rightBoot = vec(.126,sole,.205);

export const witchAt = (time: number, props: CastProps) => {
  const { artScale, skyAngle, bearing } = props;
  const openingBow = vec(...props.openingBow);
  const gripOffset = Math.SQRT2*2/16*artScale;
  const sec = time-poseOrigin, age = time-releaseSec;
  const lock = smoothstep(4.97, 5.86, sec);
  const summon = smoothstep(1.52, 2.26, sec);
  const reach = smoothstep(2.05, 3.13, sec);
  const draw = smoothstep(3.12, 5.81, sec);
  const lift = smoothstep(2.12, 4.98, sec);
  const recoil = smoothstep(0, .095, age)*(1-.69*smoothstep(.1, .36, age));
  const power = smoothstep(2.07, 6.42, sec)*(1-smoothstep(0, .27, age));
  const pose = animationPose({
    file: tracks, 口径: 'TLM',
    env: { query: { health: 20, max_health: 20 }, external: { 'ysm.has_helmet': 1, 'ysm.head_pitch': -26*lift, 'ysm.head_yaw': 0 } },
    layers: [
      ...['pre_parallel0', 'pre_parallel1', 'pre_parallel2', 'pre_parallel3', 'idle'].map(name => ({ name })),
      { name: 'use_mainhand:bow', sec: draw, weight: .48*draw },
      { name: 'parallel3', blendMode: '叠加' },
    ],
  }, Math.max(0,sec));
  // 原包中两层常驻法阵独立于人物根节点，下方复用其网格和 UV 单独压暗。
  for (const name of ['Mweapon','weapon2','weapon3','mofazhang2','ysmGlowdamofazhen','ysmGlowdamofazhen2',
    'ysmGlowdamofazhen3','mofazhen_','MfazhenL','MfazhenR']) pose[name] = { scale: 0 };
  for (const name of ['AllHead','Arm','MAllbody','AllBody','DownBody','rightshou']) pose[name] = {};
  const catchWeight=smoothstep(-.08,.82,sec)*(1-smoothstep(.82,1.4,sec));
  const shock=smoothstep(.814,.915,sec)*(1-smoothstep(.92,1.25,sec));
  pose.UpBody = { rot: [-3-22*lift-6*recoil+6*catchWeight-6*shock, -6*catchWeight, 3*(1-draw)+3*shock] };
  pose.UpperBody = { rot: [0, 34+21*draw+8*recoil-8*catchWeight+9*shock, -4*draw] };
  pose.Head = { rot: [4+5*catchWeight-4*shock-13*smoothstep(1.36, 2.42, sec)-4*lift+4*recoil, 10-11*catchWeight-34*lift-41*lock-8*recoil, -3+3*lift] };
  // 原包 idle 将整个人抬起五像素。两个脚踝固定到草方块顶面，由膝盖消化重心变化。
  pose.Root = { pos:[0,-1.31-.38*draw-.55*recoil+.047*Math.sin(3.2*sec),.36*draw+.34*recoil] };
  poseLimb(pose,'Left',leftBoot,vec(-.31,0,-1),rad(7));
  poseLimb(pose,'Right',rightBoot,vec(.74,0,-1),rad(-31));
  pose.FrontSuit = { rot: [-7-13*lift, 0, 0] };
  pose.MTail = { rot: [12+26*lift+5*recoil+5*shock,0,0], pos:[0,1.1*lift,0] };
  pose.TailNine = { ...pose.TailNine, rot: [4*Math.sin(sec*2.4)-9*recoil, -12+37*draw+10*catchWeight-12*shock, 3*Math.sin(sec*2)] };
  pose.FLongRightHair = { rot: [(42+10*recoil)*draw, 14*draw, -18*draw] };
  pose.FLongLeftHair = { rot: [(34+10*recoil)*draw, -12*draw, 9*draw] };
  const base = boneMatrixTable(model.bones, ['Head','LeftArm','RightArm'], pose);
  const head = joint(base('Head'));
  const left = joint(base('LeftArm'));
  const right = joint(base('RightArm'));
  const pitch = lerp(rad(-13), skyAngle, lift) + rad(4)*recoil;
  const forward = vec(Math.sin(bearing)*Math.cos(pitch), Math.sin(pitch), -Math.cos(bearing)*Math.cos(pitch));
  const up = vec(-Math.sin(bearing)*Math.sin(pitch), Math.cos(pitch), Math.cos(bearing)*Math.sin(pitch));
  // 转腕时弓梢绕过帽檐，近景暂时回正，让出眼睛。
  const turn = smoothstep(1.72,2.2,sec)*(1-smoothstep(2.47,3.19,sec));
  up.applyAxisAngle(forward, rad(28-12*turn+5*lift+7*smoothstep(4.72,5.34,sec)));
  const normal = up.clone().cross(forward);
  const grip = left.clone().add(vec(
    .17+.065*catchWeight+.083*draw+.082*reach*(1-draw)+.11*lock,
    -.13+.114*catchWeight-.115*shock+.358*lift-.026*lock+.019*recoil,
    -.367-.093*catchWeight+.064*shock-.064*(1-reach)+.028*lift+.063*lock+.032*recoil,
  ));
  const hand = poseLimb(pose, 'Left', grip, vec(-.76,-1,.12));
  const phase = age>=0 ? 0 : draw>.77 ? 3 : draw>.44 ? 2 : draw>.13 ? 1 : 0;
  const nock = hand.clone().addScaledVector(forward, -Math.SQRT2*(3+3*draw)/16*artScale);
  const ready = right.clone().add(vec(.27-.09*summon, -.31+.24*summon, -.09-.24*summon));
  const pull = poseLimb(pose, 'Right', ready.lerp(nock, reach).add(vec(.045*recoil, -.021*recoil, .138*recoil)), vec(.92, .52, 1.46));
  // 物品正面的左上角顺时针转向右上。对角线两端互换，整段保持正面朝镜头。
  const x = up.clone().add(forward).normalize().negate(), y = forward.clone().sub(up).normalize();
  const held = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, normal.clone().negate()));
  const sweep = (t:number) => {
    const form=smoothstep(-2.66,-2.14,t);
    const caught=smoothstep(-.19,.883,t);
    const arc=Math.sin(caught*Math.PI);
    const swing=1-smoothstep(-.41,.74,t);
    const bowRotation=new T.Quaternion().setFromEuler(new T.Euler(
      .11*(1-form),Math.PI/2+1.32*(1-form)+.182*Math.sin(3.38*t+.8)*swing,
      -.07*swing+.033*Math.cos(2.94*t)*swing,'YXZ',
    )).slerp(held,smoothstep(-.148,.831,t));
    bowRotation.premultiply(new T.Quaternion().setFromAxisAngle(vec(0,1,0),-.24*arc));
    const center=openingBow.clone().add(vec(.042*Math.sin(t*2.1)*form,
      (.028+.018*Math.sin(3.9*t))*form,.426*form));
    center.lerp(hand.clone().addScaledVector(forward,-gripOffset),caught);
    center.y+=.142*arc;
    center.x+=.134*arc;
    return {center,bowRotation};
  };
  const {center,bowRotation}=sweep(sec);
  const wake=sec>-.19 && sec<1.28?Array.from({length:19},(_,i)=>sweep(sec-.011*i)):[];
  const jewel = vec(.11+.06*Math.sin(sec*.98), 1.62+.047*Math.sin(sec*2.75)+.035*summon, 1.03+.018*draw);
  return { pose, hand, head, center, bowRotation, phase, power, forward, up, normal, nock, pull, jewel, draw, recoil, artScale, wake };
};

// 软影压在脚底。草面整块同高，靠内的两块短影跟鞋底同向。
const shadowVertex = `
varying vec2 tile;
void main(){
  tile=uv*2.-1.;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const shadowPixel = `
varying vec2 tile;
uniform float shade;
void main(){
  float drop = max(0.,1.-dot(tile,tile));
  gl_FragColor=vec4(.003,.001,.009,drop*shade);
}`;
function GroundShadow({at,yaw,wide,long,shade}:{at:T.Vector3; yaw:number; wide:number; long:number; shade:number}) {
  return <group position={[at.x,.0026,at.z]} rotation={[0,yaw,0]}>
    <mesh rotation={[-Math.PI/2,0,0]}>
      <planeGeometry args={[wide,long]}/>
      <shaderMaterial vertexShader={shadowVertex} fragmentShader={shadowPixel} uniforms={{shade:{value:shade}}} transparent depthWrite={false}/>
    </mesh>
  </group>;
}

const sigils = ['ysmGlowdamofazhen3', 'ysmGlowmofazhen19'].map(name =>
  boneGeometry(bones.get(name)!, model.texW, model.texH)!.center());
const skinMap = entityTexture(model.texture);
// 九尾本身偏白，保留原来的材质图，让夜景的天光与逆光决定明暗。
const glowBone = (name: string) => name.startsWith('ysmGlow') && !name.includes('Tail');

export function WineFox({ time, state, armed = true }: { time: number; state: ReturnType<typeof witchAt>; armed?: boolean }) {
  const { pose, center, phase, power, bowRotation, jewel, artScale } = state;
  const sec = time-poseOrigin;
  const blade=smoothstep(5.337,5.818,time);
  const ignite = smoothstep(1.8, 2.14, sec)*(1-smoothstep(2.14, 2.75, sec));
  return <group>
    <GroundShadow at={leftBoot} yaw={rad(7)} wide={.35} long={.50} shade={.92}/>
    <GroundShadow at={rightBoot} yaw={rad(-31)} wide={.35} long={.50} shade={.92}/>
    <GroundShadow at={vec(-.09,0,.13)} yaw={-.4} wide={1.68} long={2.18} shade={.65}/>
    <GroundShadow at={vec(-.24,0,.45)} yaw={-.65} wide={.94} long={1.9} shade={.39}/>
    <group rotation={[-Math.PI/2, 0, 0]}>
      <BedrockEntity model={model} scale={units} bonePose={pose} bendChains={chains} isGlowSkeleton={glowBone}/>
    </group>
    {armed && blade>0 && <group position={center} quaternion={bowRotation} scale={artScale*blade}>
      <HeavenBow sec={time} phase={phase} charge={power*.32+.43*(1-blade)}/>
      {time<8.83&&<EdgeSweep time={time} scale={artScale*blade}/>}
    </group>}
    <group position={jewel} rotation={[0, 1.96+.23*Math.sin(sec*1.12), 0]}>
      <group scale={.43+.032*ignite} rotation={[0, .27*Math.sin(sec*2), .13*Math.cos(sec*2.3)]}>
        <ItemSprite layers={[{tex:gem}]} emissive={.22+.17*power}/>
      </group>
      <group scale={.92+.12*power} position={[0,0,-.07]} rotation={[0,0,.19*Math.sin(sec*1.41)]}>
        <ItemSprite layers={[{tex:aura}]} emissive={.52+.21*power} opacity={.72}/>
      </group>
      {sigils.map((g,i) => <mesh key={i} geometry={g} position={[0,0,-.11-i*.016]}
        scale={i ? .026 : .019+.003*power} rotation={[0,0,(i ? -.58 : .28)*sec]}>
        <meshBasicMaterial map={skinMap} transparent opacity={.17+.10*power+.11*ignite}
          color={i ? '#9afcff' : '#c1a8ff'} depthWrite={false} side={T.DoubleSide}/>
      </mesh>)}
      <GlowQuads items={[{a:[0,0,-.08], w:.43, color:[.064,.21,1.36], alpha:.16+.11*power+.18*ignite}]}/>
      <pointLight color="#68aaff" position={[.1,.075,-.48]} intensity={.13+.24*power+.27*ignite} distance={2.15}/>
    </group>
  </group>;
}

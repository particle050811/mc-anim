import * as T from 'three';
import { createContext, useContext } from 'react';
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
import { gripDepth,threadAt } from './神弓.tsx';
import { releaseSec, poseOrigin, grasp, receivePose, craftExtension, receiveSec } from './时间线.ts';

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
  const limit = a+b-.0004;
  const length = ray.length();
  // 左腕在最大伸展附近渐进减速，避免肘尖突然弹起。脚踝与另一只手保留原解。
  const margin = .018;
  const d = !leg && side==='Left' && Math.abs(length-limit)<margin
    ? length-(length-limit+margin)**2/(4*margin)
    : clamp(length, Math.abs(a-b)+.002, limit);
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

type CastProps = { artScale: number; skyAngle: number; bearing: number };
const sole = (2.13148-.02398)*units;
const leftBoot = vec(-.158,sole,-.149), rightBoot = vec(.126,sole,.205);

// 只在这套试镜中切换。前者退一步旋身，后者以低重心起势。
export type PoseMode = 'step' | 'coil';
export const poseMode: PoseMode = 'step';

function gestureAt(sec: number, age: number, mode: PoseMode) {
  const step = mode==='step';
  const beat = (start: number, crest: number, end: number) =>
    smoothstep(start,crest,sec)*(1-smoothstep(crest,end,sec));
  // 接弓和后撤同时开始，脚落地时右手已到位，不再单独作展示动作。
  const catchBeat = .30*beat(receivePose,2.54,2.82);
  const turn = .40*beat(receivePose,2.71,3.12);
  const plant = smoothstep(receivePose,3.05,sec);
  const rise = .42*(1-smoothstep(receivePose,3.04,sec));
  const arc = beat(1.96,2.82,3.80);
  const dip = beat(2.95,3.99,5.25);
  const sweep = beat(3.96,4.97,6.03);
  const spread = smoothstep(4.76,5.94,sec);
  const gather = beat(4.70,5.49,6.03);
  const brace = smoothstep(5.19,6.18,sec)*(1-smoothstep(.011,.137,age));
  const impulse = smoothstep(0,.071,age)*(1-.80*smoothstep(.065,.31,age));
  const follow = smoothstep(.007,.112,age)*(1-.85*smoothstep(.13,.36,age));
  const trail = .50*beat(2.52,2.91,3.58);
  const skirt = beat(3.44,4.36,5.52);
  const billow = beat(4.48,5.53,6.76);

  // 脚先落定，尾巴和衣摆依次跟上。
  const stride = step ? plant : 0;
  const air = step ? 4*plant*(1-plant) : 0;
  const boot = rightBoot.clone().add(vec(.070*stride,.079*air,.169*stride));
  const footYaw = rad(-31-12*stride);
  // 根骨位移用模型像素，腕部和靴子位置用场景米，基岩局部旋转均为度。
  const waist = step
    ? vec(.46*catchBeat-.50*turn+1.48*air-.55*stride-.58*spread,
        -.68*catchBeat-1.17*turn-.98*stride-.30*arc-1.42*dip-.62*impulse,
        .62*turn+.57*stride-.64*rise-.56*spread+.48*impulse)
    : vec(.60*catchBeat-.51*turn+.63*rise-1.22*dip-.57*spread-.28*impulse,
        -1.25*catchBeat-2.89*turn-1.26*rise-.55*arc-3.62*dip-1.28*sweep-1.33*spread-1.13*impulse,
        -.65*catchBeat+1.27*turn-.57*rise+1.12*dip-.92*sweep-.20*spread+.65*impulse);
  const body = step
    ? vec(5*catchBeat-9*turn+4*rise-7*arc+9*dip-12*sweep-6*spread-5*impulse,
        12*turn-5*rise-6*dip+6*sweep+5*spread+5*impulse,
        5*catchBeat-7*turn+4*rise-6*arc+6*dip-9*sweep-5*spread+4*impulse)
    : vec(9*catchBeat+11*turn-4*rise+5*arc+17*dip-5*sweep-4*spread-8*impulse,
        -8*turn+6*rise-11*dip+6*sweep-7*spread+5*impulse,
        -4*catchBeat+11*turn-4*rise+4*arc-10*dip+5*sweep-5*spread-3*impulse);
  const chest = step
    ? vec(-4*turn+2*arc-3*dip, 17*turn-10*rise+9*arc+11*dip+4*spread, 4*turn-4*dip+2*sweep)
    : vec(-6*turn-5*dip+2*sweep, -11*turn+16*rise+13*arc+14*dip-13*sweep+5*spread, -6*turn+7*dip-5*sweep);
  const glance = step
    ? vec(8*catchBeat+6*turn-13*rise-5*dip+6*sweep+3*spread,
        -18*turn+16*rise+6*arc+35*dip-11*sweep-6*spread,9*catchBeat+5*turn-3*rise+3*arc-3*dip+4*spread)
    : vec(6*catchBeat+3*turn-10*rise-5*arc-4*dip+2*sweep+2*spread,
        17*turn-12*rise-3*arc+5*dip+7*sweep+2*spread, 13*turn+9*rise+7*dip-7*sweep+6*spread);
  const wrist = step
    ? vec(-.07*turn+.039*arc+.001*dip+.066*sweep,
        -.035*catchBeat+.129*turn-.025*rise+.184*arc+.030*dip+.040*sweep,
        .043*turn+.018*rise+.013*arc-.093*dip-.025*sweep)
    : vec(.066*turn-.04*rise+.035*arc-.011*dip+.098*sweep,
        .061*catchBeat+.009*turn+.123*rise+.189*arc+.055*dip-.013*sweep,
        .036*turn+.048*rise+.012*arc-.071*dip-.045*sweep);
  const free = step ? vec(.005*turn,.155*turn+.088*rise,.198*turn+.122*rise)
    : vec(.063*turn,.217*turn-.031*rise,-.095*turn+.188*rise);
  wrist.x -= (step ? .034 : .018)*gather;
  wrist.y += (step ? -.030 : .023)*gather;
  wrist.z -= .038*gather;
  // 后撤时手腕消去部分转肩角，弓梢从腰饰外掠过。转轴穿过握点与弦心，交弓帧两端不动。
  const roll = step ? 15*turn-4*rise+7*arc-20*dip-8*sweep-6*spread-6*impulse-8*beat(receivePose,2.75,3.14)
    : -5*turn+10*rise-12*arc+19*dip-13*sweep-8*spread-9*impulse;
  const tail = step ? -17*trail+13*arc-16*skirt+10*billow : 14*trail-11*arc+10*skirt-9*billow;
  const wind = (step ? 9*trail+5*arc+12*skirt+16*billow : 14*trail+9*arc+18*skirt+11*billow)+13*follow;
  return { boot, footYaw, air, waist, body, chest, glance, wrist, free, roll, tail, wind, brace,
    elbow:step ? -.18*spread : -1.05*smoothstep(4.65,5.29,sec)-.51*impulse,
    bank: (step ? 0 : -7*trail-10*skirt)-7*smoothstep(.029,.18,age),
    hips:step ? 16*stride+4*turn-6*dip : -8*turn+6*rise+15*dip+9*spread,
    twist:step ? .72*turn-.39*rise+1.11*dip-.56*sweep-.39*spread : -.59*turn+.83*rise-.68*dip+.52*sweep+.62*spread,
    flare:step ? .82*stride+.27*dip : 1.16*turn+.86*dip+.49*spread,
    impulse,follow,
  };
}

export const witchAt = (time: number, props: CastProps, mode: PoseMode = poseMode) => {
  const { artScale, skyAngle, bearing } = props;
  const gripOffset = gripDepth*artScale;
  const sec = time-poseOrigin, age = time-releaseSec;
  const motion = gestureAt(sec,age,mode);
  const lock = smoothstep(4.97, 5.86, sec);
  const summon = smoothstep(receivePose-.12, 2.89, sec);
  const reach = smoothstep(receivePose-.21, 3.10, sec);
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
  // 原待机动作在四秒附近连续眨眼。举弓时把这一小段眼部采样放在张眼处，让持弓层单独完成瞄准。
  if(sec>3.8&&sec<4.60){
    pose.RightEyelid={...pose.RightEyelid,scale:[1,1,1]};
    pose.RightEyebrow={...pose.RightEyebrow,pos:[0,0,0]};
  }
  // 原包中两层常驻法阵独立于人物根节点，下方复用其网格和 UV 单独压暗。
  for (const name of ['Mweapon','weapon2','weapon3','mofazhang2','ysmGlowdamofazhen','ysmGlowdamofazhen2',
    'ysmGlowdamofazhen3','mofazhen_','MfazhenL','MfazhenR']) pose[name] = { scale: 0 };
  for (const name of ['AllHead','Arm','MAllbody','AllBody','DownBody','rightshou']) pose[name] = {};
  // 成形后直接落在手中。手腕承重下沉后抬眼，支撑脚始终贴地。
  const revealPose=.29*(1-smoothstep(receivePose,2.86,sec));
  const catchWeight=.18*(1-smoothstep(receivePose,2.91,sec));
  const shock=.14*smoothstep(receivePose,2.55,sec)*(1-smoothstep(2.55,2.86,sec));
  pose.UpBody = { rot: [-3-22*lift-6*recoil+6*catchWeight-6*shock, -6*catchWeight, 3*(1-draw)+3*shock] };
  pose.UpperBody = { rot: [0, 34+21*draw+8*recoil-8*catchWeight+9*shock, -4*draw] };
  pose.Head = { rot: [4+5*catchWeight-4*shock-13*smoothstep(1.36, 2.42, sec)-4*lift+4*recoil, 10-11*catchWeight-34*lift-41*lock-8*recoil+12*revealPose, -3+3*lift] };
  // 原包 idle 将整个人抬起五像素。把支撑脚固定到草方块顶面，由膝盖消化重心变化。
  pose.Root = { pos:[0,-1.31-.38*draw-.55*recoil+.047*Math.sin(3.2*sec),.36*draw+.34*recoil] };
  // 离弦点也是下一镜的光源和月球轨迹基点，先取未加表演层的世界坐标。
  const restLeft = motion.brace>0 ? joint(boneMatrixTable(model.bones,['LeftArm'],pose)('LeftArm')) : undefined;
  const { boot, footYaw, air, waist, body, chest, glance, wind, tail, flare, twist, impulse, follow } = motion;
  const addRotation = (name: string, offset: T.Vector3) => {
    const part = pose[name] ?? {};
    pose[name] = { ...part, rot:new T.Vector3().fromArray(part.rot ?? [0,0,0]).add(offset).toArray() };
  };
  pose.Root.pos = new T.Vector3().fromArray(pose.Root.pos!).add(waist).toArray();
  addRotation('UpBody',body);
  addRotation('UpperBody',chest);
  // 满势时收住过度的转头，侧前镜头才能越过鬓发看见两眼。肩膀和手的求解保持原值。
  if(mode==='step')glance.y+=19*smoothstep(4.81,5.86,sec);
  addRotation('Head',glance);
  pose.DownBody = {rot:[0,motion.hips,0]};
  poseLimb(pose,'Left',leftBoot,vec(-.31-.34*flare,0,-1),rad(7));
  poseLimb(pose,'Right',boot,vec(.74+.58*flare,0,-1),footYaw);
  pose.FrontSuit = { rot: [-7-13*lift, 0, 0] };
  pose.MTail = { rot: [12+26*lift+5*recoil+5*shock,0,0], pos:[0,1.1*lift,0] };
  pose.TailNine = { ...pose.TailNine, rot: [4*Math.sin(sec*2.4)-9*recoil, -12+37*draw+10*catchWeight-12*shock, 3*Math.sin(sec*2)] };
  pose.FLongRightHair = { rot: [(42+10*recoil)*draw, 14*draw, -18*draw] };
  pose.FLongLeftHair = { rot: [(34+10*recoil)*draw, -12*draw, 9*draw] };
  // 多尾、裙片和发梢先后摆动。尾根抵消躯干俯仰，给尾尖留出离地余量。
  addRotation('MTail',vec(-body.x+.68*wind+6*flare,-body.y,-body.z));
  addRotation('TailNine',vec(.34*wind,tail,3*twist+motion.bank));
  addRotation('FrontSuit',vec(-body.x-12*flare-5*follow,2*twist,-body.z*.48));
  addRotation('LeftSuit',vec(3*twist,tail*.20,-.46*wind-3*flare));
  addRotation('RightSuit',vec(-3*twist,tail*.20,.61*wind+5*flare));
  addRotation('FLongHair',vec(.88*wind,tail*.46,-4*twist));
  addRotation('FLongRightHair',vec(.54*wind,tail*.38,-3*follow));
  addRotation('FLongLeftHair',vec(.48*wind,tail*.34,3*follow));
  const base = boneMatrixTable(model.bones, ['Head','LeftArm','RightArm'], pose);
  const head = joint(base('Head'));
  const left = joint(base('LeftArm'));
  const right = joint(base('RightArm'));
  const closePose=1-smoothstep(2.50,4.05,sec);
  const pitch=lerp(rad(8),skyAngle,lift)+rad(4)*recoil+
    rad(2)*revealPose+rad(9)*smoothstep(receivePose,2.97,sec)*(1-smoothstep(3.13,3.73,sec));
  const yaw=bearing-rad(16)*closePose-rad(21)*revealPose;
  const forward=vec(Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw)*Math.cos(pitch));
  const up=vec(-Math.sin(yaw)*Math.sin(pitch), Math.cos(pitch), Math.cos(yaw)*Math.sin(pitch));
  // 握着弓时让出眼睛，举起后弓梢绕开帽檐。
  up.applyAxisAngle(forward,rad(motion.roll+28-7*closePose-6*revealPose+5*lift+7*smoothstep(4.72,5.34,sec)));
  const normal = up.clone().cross(forward);
  const grip = left.clone().add(vec(
    .17+.065*catchWeight+.083*draw+.082*reach*(1-draw)+.11*lock,
    -.13+.114*catchWeight-.115*shock+.358*lift-.026*lock+.019*recoil+.02*revealPose,
    -.367-.093*catchWeight+.064*shock-.064*(1-reach)+.028*lift+.063*lock+.032*recoil-.12*revealPose,
  ));
  if (restLeft) grip.addScaledVector(restLeft.sub(left), motion.brace);
  grip.add(motion.wrist);
  const hand = poseLimb(pose, 'Left', grip, vec(-.76-.17*twist,-1+.43*twist,.12+.41*twist));
  const phase = age>=0 ? 0 : draw>.77 ? 3 : draw>.44 ? 2 : draw>.13 ? 1 : 0;
  const nock = hand.clone().addScaledVector(forward, (threadAt(draw)-gripDepth)*artScale);
  const ready = right.clone().add(vec(.27-.09*summon, -.31+.24*summon, -.09-.24*summon));
  const sweepArm = smoothstep(1.7,2.4,sec)*(1-smoothstep(3.8,4.6,sec));
  const drift = vec(.045*recoil+.018*impulse, -.021*recoil-.028*impulse, .138*recoil+.033*impulse);
  const pole = vec(.92+.32*twist,.52+motion.elbow+.55*twist-1.3*sweepArm,1.46);
  const pull = poseLimb(pose, 'Right', ready.add(motion.free).lerp(nock, reach).add(drift), pole);
  // 物品正面的左上角顺时针转向右上。对角线两端互换，整段保持正面朝镜头。
  const x = up.clone().add(forward).normalize().negate(), y = forward.clone().sub(up).normalize();
  const held = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, normal.clone().negate()));
  const center=hand.clone().addScaledVector(forward,-gripOffset);
  const bowRotation=held;
  const jewel = vec(.11+.06*Math.sin(sec*.98), 1.62+.047*Math.sin(sec*2.75)+.035*summon, 1.03+.018*draw);
  return { pose, boot, footYaw, air, hand, head, center, bowRotation, phase, power, forward, up, normal, nock, pull, jewel, draw, recoil, artScale };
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

export { grasp };
// 正片直接沿用原弓，试镜段通过上下文替换，和正片共用机位、手势、光效与交接姿态。
export const HeldBow = createContext(HeavenBow);
export function WineFox({time,state,sceneSec,floating=false}:{floating?:boolean;time:number;state:ReturnType<typeof witchAt>;sceneSec:number}) {
  const Bow = useContext(HeldBow);
  const { pose, center, phase, power, bowRotation, jewel, artScale } = state;
  const sec = time-poseOrigin;
  const blade=smoothstep(5.335,5.63,sceneSec-craftExtension);
  const ignite = smoothstep(receivePose,2.72,sec)*(1-smoothstep(2.72,3.4,sec));
  // 水晶在接弓时让出帽檐，向星阵送光后回暗，法阵骨骼仍跟随同一中心。
  const quiet=smoothstep(4.38,5.83,sec);
  const gemScale=.77+.21*smoothstep(2.99,3.60,sec)-.32*quiet;
  const energy=.77+.23*smoothstep(2.99,3.60,sec)-.57*quiet;
  return <group>
    <group visible={time>=grasp}>
    {!floating&&<>
      <GroundShadow at={leftBoot} yaw={rad(7)} wide={.35} long={.50} shade={.92}/>
      <GroundShadow at={state.boot} yaw={state.footYaw} wide={.35} long={.50} shade={.92-.49*state.air}/>
      <GroundShadow at={vec(-.09,0,.13)} yaw={-.4} wide={1.68} long={2.18} shade={.65}/>
      <GroundShadow at={vec(-.24,0,.45)} yaw={-.65} wide={.94} long={1.9} shade={.39}/>
    </>}
    <group rotation={[-Math.PI/2, 0, 0]}>
      <BedrockEntity model={model} scale={units} bonePose={pose} bendChains={chains} isGlowSkeleton={glowBone}/>
    </group>
    <group position={jewel} scale={gemScale} rotation={[0, 1.96+.23*Math.sin(sec*1.12), 0]}>
      <group scale={.43+.032*ignite} rotation={[0, .27*Math.sin(sec*2), .13*Math.cos(sec*2.3)]}>
        <ItemSprite layers={[{tex:gem}]} emissive={(.22+.17*power)*energy}/>
      </group>
      <group scale={.92+.12*power} position={[0,0,-.07]} rotation={[0,0,.19*Math.sin(sec*1.41)]}>
        <ItemSprite layers={[{tex:aura}]} emissive={(.52+.21*power)*energy} opacity={.72*energy}/>
      </group>
      {sigils.map((g,i) => <mesh key={i} geometry={g} position={[0,0,-.11-i*.016]}
        scale={i ? .026 : .019+.003*power} rotation={[0,0,(i ? -.58 : .28)*sec]}>
        <meshBasicMaterial map={skinMap} transparent opacity={(.17+.10*power+.11*ignite)*energy}
          color={i ? '#9afcff' : '#c1a8ff'} depthWrite={false} side={T.DoubleSide}/>
      </mesh>)}
      <GlowQuads items={[{a:[0,0,-.08], w:.43*gemScale, color:[.064,.21,1.36], alpha:(.16+.11*power+.18*ignite)*energy}]}/>
      <pointLight color="#68aaff" position={[.1,.075,-.48]} intensity={.13+.24*power+.27*ignite} distance={2.15}/>
    </group>
    </group>
    {blade>0 && <group position={center} quaternion={bowRotation} scale={artScale*blade}>
      <Bow sec={sceneSec<receiveSec?Math.min(receiveSec,sceneSec+1/60):sceneSec} phase={phase} draw={state.draw} charge={power*.32+.43*(1-blade)}/>
    </group>}
  </group>;
}

// 余光中肩先松开，手腕随后下沉。握点取自解算后的左手，弓和手不会各走一条轨迹。
export function quietWitch(sec:number,props:CastProps){
  const seed=witchAt(grasp+.19,props);
  const {pose}=seed;
  const lower=smoothstep(.04,1.95,sec),relax=smoothstep(.37,2.62,sec);
  const breath=Math.sin(sec*2.44-.3),breeze=Math.sin(sec*1.7-.39);
  pose.UpBody={rot:[-12+10*relax+.52*breath,0,1.5-1.5*relax]};
  pose.UpperBody={rot:[0,32-18*relax,-4+3*relax]};
  pose.Head={rot:[-17-8*relax+1.15*breath,-28+14*relax,-3+2*relax]};
  pose.MTail={rot:[19+1.6*breath,2.7*breeze,-2+1.7*relax],pos:[0,.72,0]};
  pose.TailNine={...pose.TailNine,rot:[4*breeze,-5+7*Math.sin(sec*1.22),3*Math.cos(sec*1.62)]};
  pose.FLongHair={rot:[2.8*breeze,2.3*breath,-4*breeze]};
  pose.FLongRightHair={rot:[4+4*breath,4*breeze,-6-3*breath]};
  pose.FLongLeftHair={rot:[8+4*breeze,-3*breath,8+3*breeze]};
  // 双脚悬空，膝盖与垂足的摆动落后于躯干，不能沿用落地时的跨步和脚底投影。
  const sway=Math.sin(2.09*sec-1.12);
  poseLimb(pose,'Left',vec(-.13,.089+.034*sway,-.082),vec(-.34,0,-1),rad(3));
  poseLimb(pose,'Right',vec(.115,.155+.027*Math.sin(2.09*sec-1.88),.21),vec(.51,0,-1),rad(-8));
  pose.LeftFoot={rot:[17+3*sway,-3,0]};
  pose.RightFoot={rot:[25-2*sway,8,0]};
  const bonesAt=boneMatrixTable(model.bones,['LeftArm','RightArm','Head'],pose);
  const shoulder=joint(bonesAt('LeftArm'));
  const other=joint(bonesAt('RightArm'));
  const hand=poseLimb(pose,'Left',shoulder.add(vec(.28+.052*relax,-.075-.385*lower,-.425+.084*lower)),vec(-.26,-.72,.35));
  poseLimb(pose,'Right',other.add(vec(-.137,-.46,-.053+.012*breath)),vec(.78,-.14,.6));
  const forward=vec(.44,-.04-.86*lower,-1).normalize();
  const up=vec(0,1,0).addScaledVector(forward,-forward.y).normalize().applyAxisAngle(forward,rad(8-21*lower+1.5*breeze));
  const normal=up.clone().cross(forward);
  const x=up.clone().add(forward).normalize().negate(),y=forward.clone().sub(up).normalize();
  const bowRotation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,normal.clone().negate()));
  const center=hand.clone().addScaledVector(forward,-gripDepth*props.artScale);
  return {...seed,pose,hand,center,forward,normal,up,bowRotation,power:0,phase:0 as const,draw:0,
    jewel:vec(-.15+.055*breeze,2.08+.065*Math.sin(sec*2.1),.72+.035*breath)};
}

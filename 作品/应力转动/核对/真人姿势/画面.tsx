// 核对-真人姿势 的画面：中性灰底、一块地面、中性灯，视图给的机位和人（李樱带刀、黄叛拿弓、刘心忠；真人骨架画成细棍），
// 左上角写视图名、说明，下面一行一个人的关节角。视图表在 视图.ts，现状、方块风的姿势在 现状.ts、方块风.ts，真人动捕在 动捕.ts。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, CheckGround, CheckLabel, checkGrey, NeutralLights, useCheckView, ZUp } from '@engine/段/核对画面.tsx';
import { bladeInHand } from '@库/角色/骨架.tsx';
import { Banked } from '@库/角色/侧倾.tsx';
import { LiYing } from '@库/角色/李樱.tsx';
import type { HumanJoints } from '@库/角色/动捕换算.ts';
import { DrawnKatana, WornSheath } from '@库/物品/拔刀剑.tsx';
import { bowTextureFor } from '@库/物品/弓.tsx';
import { HuangPan, LiuXinzhong } from '../../角色/追兵.tsx';
import { mocapGripBlade, mocapHuman, mocapPose } from './动捕.ts';
import { filmPoses } from './现状.ts';
import { blockyPoses } from './方块风.ts';
import type { Actor, Posed, Who } from './类型.ts';
import { views } from './视图.ts';

/** 身高（格）：刘心忠 1.95，别的 1.875（同 库/角色/动捕换算.ts 的 height） */
const heightOf = (who: Who = '李樱') => (who === '刘心忠' ? 1.95 : 1.875);

/** 场上一个人这一格的姿势：朝向、脚底位置照视图给的，离地的抬 lift */
const resolve = (a: Actor): Posed & { label: string } => {
  const yaw = a.yaw ?? 180;
  const [x, y] = a.at ?? [0, 0];
  const lift = a.lift ?? 0;
  if ('mocap' in a) {
    const r = mocapPose(a.mocap, { height: heightOf(a.who), yaw, at: [x, y] });
    const blade = a.grip ? mocapGripBlade(a.mocap) : undefined;
    return { pose: { ...r.pose, loc: [x, y, r.pose.loc[2]! + lift] }, bank: r.bank, bankPivot: r.bankPivot, blade, bow: a.bow, label: '换算' };
  }
  const table = 'film' in a ? filmPoses : blockyPoses;
  const key = 'film' in a ? a.film : a.blocky;
  const src = table[key];
  if (!src) throw new Error(`核对-真人姿势：${'film' in a ? '现状.ts' : '方块风.ts'} 里没有「${key}」`);
  const p = src.get();
  // 现状的人离地就统一抬 lift（成片里的高度这里不要）；方块风的照它自己的高度再抬 lift
  const z = 'film' in a ? ((p.pose.ground ?? 1) < 1 ? lift : 0) : (p.pose.loc[2] ?? 0) + lift;
  return { ...p, pose: { ...p.pose, yaw, loc: [x, y, z] }, label: 'film' in a ? '现状' : '方块风' };
};

const Body: React.FC<{ who: Who; posed: Posed }> = ({ who, posed }) => {
  const { pose, blade, bow } = posed;
  if (who === '李樱')
    return (
      <LiYing
        pose={pose}
        hipL={<WornSheath sheathed={!blade} />}
        handR={
          blade ? (
            <group quaternion={bladeInHand(pose, blade.angle, blade.side)}>
              <DrawnKatana />
            </group>
          ) : undefined
        }
      />
    );
  if (who === '黄叛') return <HuangPan pose={pose} bow={bowTextureFor(bow?.nocked ?? false, bow?.pull ?? 0)} jointed />;
  return <LiuXinzhong pose={pose} jointed />;
};

// ---------- 真人骨架：关节点连成细棍，左边蓝、右边红、躯干白；按方块人身高缩放（真人身高 ≈ 站直髋高 ÷ 0.53） ----------
const BONES: [keyof HumanJoints, keyof HumanJoints, 'L' | 'R' | 'C'][] = [
  ['hipL', 'kneeL', 'L'], ['kneeL', 'ankleL', 'L'], ['ankleL', 'toeL', 'L'], ['hipR', 'kneeR', 'R'], ['kneeR', 'ankleR', 'R'], ['ankleR', 'toeR', 'R'],
  ['hipL', 'hipR', 'C'], ['shoulderL', 'shoulderR', 'C'], ['shoulderL', 'elbowL', 'L'], ['elbowL', 'wristL', 'L'], ['shoulderR', 'elbowR', 'R'], ['elbowR', 'wristR', 'R'], ['neck', 'headTop', 'C'],
];
const BONE_COLOR = { L: '#4f8de0', R: '#e05a4f', C: '#f2f2f2' } as const;
const UP = new THREE.Vector3(0, 1, 0);
const Stick: React.FC<{ a: THREE.Vector3; b: THREE.Vector3; color: string; r?: number }> = ({ a, b, color, r = 0.035 }) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
  return (
    <mesh position={a.clone().add(b).multiplyScalar(0.5)} quaternion={q}>
      <cylinderGeometry args={[r, r, d.length(), 10]} />
      <meshStandardMaterial color={color} roughness={0.6} />
    </mesh>
  );
};
const HumanSkeleton: React.FC<{ a: Extract<Actor, { mocap: unknown }>; height: number }> = ({ a, height }) => {
  const pts = useMemo(() => {
    const { human, floor } = mocapHuman(a.mocap);
    const r = mocapPose(a.mocap, { height });
    const s = (height * 0.53) / (r.info.legLength * 1.09);
    const turn = (((a.yaw ?? 180) - r.info.dataYaw) * Math.PI) / 180;
    const [c, sn] = [Math.cos(turn), Math.sin(turn)];
    const [mx, my] = [(human.hipL[0] + human.hipR[0]) / 2, (human.hipL[1] + human.hipR[1]) / 2];
    const [x0, y0] = a.at ?? [0, 0];
    const map = (p: readonly number[]) => {
      const [dx, dy] = [p[0]! - mx, p[1]! - my];
      return new THREE.Vector3(x0 + (dx * c - dy * sn) * s, y0 + (dx * sn + dy * c) * s, (p[2]! - floor) * s + (a.lift ?? 0));
    };
    const out = {} as Record<keyof HumanJoints, THREE.Vector3>;
    for (const k of Object.keys(human) as (keyof HumanJoints)[]) if (k !== 'face') out[k] = map(human[k]);
    // 脸朝向：头中间往脸前伸一截
    const headMid = out.neck.clone().lerp(out.headTop, 0.55);
    const f = human.face;
    out.face = headMid.clone().add(new THREE.Vector3(f[0] * c - f[1] * sn, f[0] * sn + f[1] * c, f[2]).multiplyScalar(0.16));
    return { out, headMid };
  }, [a, height]);
  const { out, headMid } = pts;
  const midHip = out.hipL.clone().lerp(out.hipR, 0.5);
  const midShoulder = out.shoulderL.clone().lerp(out.shoulderR, 0.5);
  return (
    <group>
      {BONES.map(([p, q, side], i) => (
        <Stick key={i} a={out[p]} b={out[q]} color={BONE_COLOR[side]} />
      ))}
      <Stick a={midHip} b={out.neck} color={BONE_COLOR.C} r={0.05} />
      <Stick a={midShoulder} b={out.neck} color={BONE_COLOR.C} />
      <Stick a={headMid} b={out.face} color="#f0c040" r={0.025} />
      <mesh position={headMid}>
        <sphereGeometry args={[0.11, 16, 12]} />
        <meshStandardMaterial color="#d8d8d8" roughness={0.6} transparent opacity={0.55} />
      </mesh>
    </group>
  );
};

const r0 = (v: number | undefined) => Math.round(v ?? 0);
/** 一个人的关节角一行（度）：前倾、拧、侧倾，两腿 抬/滚/转/膝，两臂 抬/滚/转/肘，头 */
const jointLine = (label: string, p: Posed) => {
  const s = p.pose;
  return `${label}：前倾 ${r0(s.pitch)} 拧 ${r0(s.twist)}${p.bank ? ` 侧倾 ${r0(p.bank)}` : ''} ｜ 右腿 ${r0(s.legR)}/${r0(s.legRRoll)}/${r0(s.legRYaw)} 膝 ${r0(s.kneeR)} ｜ 左腿 ${r0(s.legL)}/${r0(s.legLRoll)}/${r0(s.legLYaw)} 膝 ${r0(s.kneeL)} ｜ 右臂 ${r0(s.armR)}/${r0(s.armRRoll)}/${r0(s.armRYaw)} 肘 ${r0(s.elbowR)} ｜ 左臂 ${r0(s.armL)}/${r0(s.armLRoll)}/${r0(s.armLYaw)} 肘 ${r0(s.elbowL)} ｜ 头 ${r0(s.headPitch)}/${r0(s.headYaw)}`;
};

const picture: React.FC = () => {
  const v = useCheckView(views);
  const placed = useMemo(() => v.actors.map((a) => (a.who ? { a, who: a.who, posed: resolve(a) } : { a, who: undefined, posed: undefined })), [v]);
  return (
    <AbsoluteFill style={{ background: checkGrey.background }}>
      <CheckCanvas width={checkAspect.width} height={checkAspect.height} background={checkGrey.background}>
        <CheckCamera {...v} />
        <ZUp>
          <NeutralLights />
          <CheckGround size={16} />
          {placed.map(({ a, who, posed }, i) =>
            who && posed ? (
              <Banked key={i} pose={posed.pose} bank={posed.bank ?? 0} pivot={posed.bankPivot ?? 0}>
                <Body who={who} posed={posed} />
              </Banked>
            ) : 'mocap' in a ? (
              <HumanSkeleton key={i} a={a} height={heightOf()} />
            ) : null,
          )}
        </ZUp>
      </CheckCanvas>
      <CheckLabel title={v.name} note={v.note} fontSize={20} noteSize={14}>
        {placed.map(({ posed }, i) =>
          posed ? (
            <div key={i} style={{ fontSize: 12 }}>
              {jointLine((posed as { label: string }).label, posed)}
            </div>
          ) : null,
        )}
      </CheckLabel>
    </AbsoluteFill>
  );
};

export default picture;

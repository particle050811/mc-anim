// 世界裂开以后的样子：北半边原地不动（酒狐跟着它），南半边照 戏/世界斩.ts 的 southPose 往外让开。
// 每半边是一整套刚体：战场的地面和教堂、一直接到天边的樱花林和平地、头顶半个地狱天，断面上贴着一整张星空（断面窗.tsx）。东西两头都收进地平线的红雾里，看不到头。
// 星空退掉以后才画底下真正的方块：剖面、挂下去的岩浆、半根黑曜石柱。
import { useThree } from '@react-three/fiber';
import React, { useEffect, useMemo, useState } from 'react';
import { cancelRender, continueRender, delayRender } from 'remotion';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import type { SlabLook } from '../../../地点/下界剖面/材质.ts';
import { Endless, westward, WorldHalf } from '../../../地点/下界剖面/剖面.tsx';
import { slab } from '../../../地点/下界剖面/体素.ts';
import { carried, unmoved, type HalfPose, type Side } from '../../../地点/下界剖面/姿态.ts';
import { groundY, pillar } from '../../../地点/教堂外/战场.ts';
import { Pebbles } from '../../../地点/教堂外/碎石.tsx';
import { lightLamps } from '../../../地点/教堂外/战场景.tsx';
import { FarPlain } from '../../../地点/教堂外/远地.tsx';
import { Monolith } from '../../../物品/黑曜石柱.tsx';
import { aimGalaxy, loadGalaxy, type GalaxyAim } from '../../../特效/星空.ts';
import type { PetalFieldProps } from '../../../特效/花瓣.tsx';
import { buildUnderground } from '../地下洞.ts';
import { ageAt, drainAt, galaxyAt, gapAt, openAt, shotFrom, southPose } from '../戏/世界斩.ts';
import { domeMaterial, StarPane, type PaneLook } from './断面窗.tsx';
import { OpenShaft } from './剖开的井.tsx';
import { LavaFalls } from './岩浆瀑.tsx';
import { Overgrowth } from './过很久.tsx';
import { bigShell, SkyShell } from './天壳.tsx';

/** 天外：罩住全场，最先画。银河那两张图由它等着读完，这一镜怎么摆也由它写给天外和断面 */
export const VoidDome: React.FC<{ aim: GalaxyAim; ember: number }> = ({ aim, ember }) => {
  const m = useMemo(() => domeMaterial(), []), advance = useThree((s) => s.advance);
  const [handle] = useState(() => delayRender('取银河贴图'));
  useEffect(() => {
    let here = true;
    loadGalaxy().then(() => { if (here) advance(performance.now()); continueRender(handle); }, cancelRender);
    return () => { here = false; };
  }, [handle, advance]);
  aimGalaxy(aim);
  m.uniforms.ember!.value = ember;
  return <mesh material={m} frustumCulled={false} renderOrder={-90}><sphereGeometry args={[1, 48, 32]} /></mesh>;
};

const cutY = -slab.cutZ;
/** 断口上沿的亮边：一段段接起来，远近一样粗 */
export const rimGlows = (pose: HalfPose, eye: V3, heat: number): GlowItem[] => {
  if (heat <= 0.01) return [];
  const xs = [-2400, -1400, -800, -400, -200, -96, -40, 0, 16, 26, 32, 36, 40, 46, 56, 74, 104, 150, 224, 330, 500, 760, 1100, 1600, 2400], points = xs.map((x) => carried([x, cutY, slab.y1 + 0.03], pose));
  return points.slice(1).flatMap((b, i): GlowItem[] => {
    const a = points[i]!, d = Math.max(1.2, Math.hypot((a[0] + b[0]) / 2 - eye[0], (a[1] + b[1]) / 2 - eye[1], (a[2] + b[2]) / 2 - eye[2]));
    return [{ a, b, w: 0.012 + 0.0016 * d, color: [0.72, 0.86, 1], alpha: heat, hot: 1 }, { a, b, w: 0.09 + 0.008 * d, color: [0.20, 0.42, 1], alpha: 0.4 * heat, hot: 0 }];
  });
};

/** 半边世界的摆法写成矩阵：躺在那半边的东西乘上它就跟着走 */
const poseMatrix = (pose: HalfPose): THREE.Matrix4 => {
  const o = carried([0, 0, 0], pose), [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((e) => { const p = carried([...e], pose); return new THREE.Vector3(p[0] - o[0], p[1] - o[1], p[2] - o[2]); });
  return new THREE.Matrix4().makeBasis(x!, y!, z!).setPosition(...o);
};
export const southMatrix = (t: number): THREE.Matrix4 => poseMatrix(southPose(t));

/** 地上的花瓣（花瓣.tsx）：刀口南边的跟着那半块地走；过了很久，越积越厚 */
export const petals = (t: number): Pick<PetalFieldProps, 'carry' | 'pile'> => ({ carry: { edge: cutY, by: southMatrix(t) }, pile: ageAt(t) });

/** 地上断柱的碎块、砸坑的碎渣跟着哪半边走（柱群.tsx、地痕.tsx 的 carry）：各跟各的半边；正好压在断口沿上的滑进裂口里掉下去 */
export const rubbleCarry = (t: number): ((at: V3) => THREE.Matrix4 | null) => {
  const south = southMatrix(t), age = Math.max(0, t - openAt), slid = Math.min(1.6, 5 * age);
  const lost = (half: THREE.Matrix4 | null, y: number) => new THREE.Matrix4().makeTranslation(0, y, -11 * age * age).premultiply(half ?? new THREE.Matrix4());
  const [lostNorth, lostSouth] = [lost(null, -slid), lost(south, slid)];
  return ([, y]) => (y < cutY ? (cutY - y < 1.1 ? lostSouth : south) : y - cutY < 1.1 ? lostNorth : null);
};

const Lamps: React.FC = () => { lightLamps(); return null; };
/** 镜头从地底平着升到地面那一路：地面上照画（地面以下那一层不要），底下换成剖开的井。石头的灯和场地的灯共用几个数，镜头快出地面才换成场地那套 */
export const OpenGround: React.FC<{ t: number; eyeZ: number; church: React.ReactNode }> = ({ t, eyeZ, church }) => (
  <>
    {(['north', 'south'] as const).map((side) => <WorldHalf key={side} side={side} pose={unmoved} look={null} cave={buildUnderground}>{side === 'north' && church}<Pebbles half={side} /><FarPlain half={side} /></WorldHalf>)}
    <OpenShaft sec={t} eyeZ={eyeZ} />
    {eyeZ > 4 && <Lamps />}
  </>
);

/** 断面里的天对着裂开那一刻的镜头摆：那时候两面墙合着，是同一张图 */
const anchor: V3 = [30, cutY, groundY + 5];
export const SplitWorld: React.FC<{ t: number; eye: V3; church: React.ReactNode }> = ({ t, eye, church }) => {
  const age = ageAt(t), since = t - openAt, south = southPose(t), heat = 0.16 + 1.1 * Math.exp(-since / 0.8), drain = drainAt(t);
  const pane: PaneLook = { drain, heat, slip: -8 * Math.min(1, gapAt(t) / 32), anchor };
  // 星空一退，光从冷的星光换成底下岩浆映上来的红；墙越往远处越沉进红雾，和两墙中间那条缝接成一片
  const look: SlabLook | null = drain <= 0 ? null : { sec: t, cosmicSec: 0, reveal: 1, bare: 1.4, cover: 0, sear: 0, exterior: lerp(0.5, 0.16, drain), red: lerp(1.5, 2.6, drain), haze: lerp(0.0011, 0.0038, drain), hazeColor: [lerp(0.03, 0.24, drain), lerp(0.035, 0.044, drain), lerp(0.10, 0.028, drain)] };
  const west = t >= shotFrom.ages;
  lightLamps();
  const half = (side: Side, pose: HalfPose, extra?: React.ReactNode) => (
    <WorldHalf side={side} pose={pose} look={look} cave={buildUnderground} at={westward}>
      {extra}
      <Pebbles half={side} />
      <FarPlain half={side} />
      {west ? <Endless side={side} way="west" to={6} /> : <Endless side={side} way="east" to={20} />}
      <StarPane side={side} look={pane} />
      <SkyShell side={side} shape={bigShell} eye={eye} heat={heat} />
      {look && <LavaFalls side={side} since={t - shotFrom.ages - 1.8} sec={t} />}
      <Overgrowth side={side} age={age} />
      {look && <group position={[pillar.x, -pillar.z, pillar.y]}><Monolith sec={t} half={side === 'north' ? 1 : -1} glow={0.25} /></group>}
    </WorldHalf>
  );
  return (
    <>
      <VoidDome aim={galaxyAt(t)} ember={drain} />
      {half('north', unmoved, church)}
      {half('south', south)}
      <GlowQuads items={[...rimGlows(unmoved, eye, heat), ...rimGlows(south, eye, heat)]} />
    </>
  );
};

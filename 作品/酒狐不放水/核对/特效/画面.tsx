// 特效核对的画面：地狱顶上的天、一块基岩色的地，酒狐当比例尺，每一格连着放同一种特效。视图表在 视图.ts。
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { V3 } from '@engine/core/坐标.ts';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, CheckGround, CheckLabel, useCheckView, ZUp } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { NightfallBloom } from '@库/特效/夜幕刀光/泛光.tsx';
import { GirlYaBoLun } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { RevelationCageGlow } from '@库/特效/炼狱结界辉线.tsx';
import { FightingFox, foxBladeAt } from '../../角色/酒狐.tsx';
import { dualRunHands, foxPoses, foxRun, foxTrack } from '../../角色/酒狐姿势.ts';
import { FieldSky, fieldExposure } from '../../地点/教堂外/天光.tsx';
import { ColorTrail } from '../../特效/刀迹.tsx';
import { StreamRibbons } from '../../特效/流光.tsx';
import type { Ribbon, RibbonLook } from '../../特效/流光项.ts';
import { FireRocks } from '../../特效/火陨石.tsx';
import type { FireRock } from '../../特效/火陨石项.ts';
import { Whirls } from '../../特效/旋风.tsx';
import { Starbursts } from '../../特效/星芒.tsx';
import type { Starburst } from '../../特效/星芒项.ts';
import { cutArc, cutLine, dashStream, hues } from '../../特效/斩光.ts';
import { burnLights, CageFire, type CageShape } from '../../特效/炼狱火.tsx';
import { cageRise, type CageBurn } from '../../特效/炼狱火项.ts';
import { bladeSpark } from '../../场/1-教堂前/刀上电.ts';
import { headingOf } from '../../场/1-教堂前/轨.ts';
import { views, type EffectName } from './视图.ts';

const Exposure: React.FC = () => {
  useThree().gl.toneMappingExposure = fieldExposure;
  return null;
};
const arcs = (t: number): Ribbon[] => [
  ...cutArc({ sec: 0.12, center: [0, 0, 3.6], from: [-1, -0.2, -0.4], axis: [0.15, -0.8, 0.6], sweepDeg: 250, radius: 3, hue: hues.red }, t),
  ...cutArc({ sec: 0.62, center: [0, 0, 3.7], from: [1, 0.2, -0.5], axis: [-0.3, 0.7, 0.62], sweepDeg: 260, radius: 3.2, hue: hues.blue, tail: hues.purple }, t),
];
const lines = (t: number): Ribbon[] => [
  ...cutLine({ sec: 0.06, at: [0, 0, 3], dir: [1, 0.2, -0.25], hue: hues.purple }, t),
  ...cutLine({ sec: 0.56, at: [0, 0, 3], dir: [1, -0.3, 0.2], hue: hues.red }, t),
];
const sampleLooks: readonly (readonly [RibbonLook, keyof typeof hues])[] = [['blade', 'purple'], ['wind', 'jade'], ['comet', 'blue'], ['fire', 'gold'], ['beam', 'red'], ['bolt', 'purple']];
const looks = (): Ribbon[] => sampleLooks.map(([look, hue], i) => {
  const z = 5.6 - i * 0.98, path = Array.from({ length: 9 }, (_, k): V3 => [-4.2 + k * 1.1, 0, z + 0.28 * Math.sin(k * 0.8)]);
  return { path, width: look === 'bolt' ? 0.16 : 0.35, look, ...hues[hue], ...(look === 'fire' ? { core: [1, 0.95, 0.6], body: [1, 0.5, 0.08], edge: [0.6, 0.06, 0.02] } : look === 'bolt' ? { core: [0.02, 0, 0.05] } : {}), alpha: 1, seed: i + 1 };
});
const eight = (t: number): V3 => { const a = t * Math.PI * 2; return [8 * Math.sin(a), 3 * Math.sin(2 * a), 1.2 + 1.1 * Math.sin(a + 0.6)]; };

const hit = (t: number): Ribbon[] => [0.1, 0.6].flatMap((sec, i) => [
  ...cutLine({ sec, at: [0, 0, 3], dir: i ? [1, 0, 0.32] : [1, 0, -0.55], hue: i ? hues.red : hues.purple, width: 0.3 }, t),
  ...cutArc({ sec: sec + 0.02, center: i ? [2.6, 0, 3.6] : [-2.4, 0, 3], from: [0.4, 0, -1], axis: i ? [0.2, -0.75, 0.6] : [0.1, 0.8, 0.6], sweepDeg: 230, radius: 3.6, width: 0.7, hue: i ? hues.blue : hues.red, tail: i ? hues.purple : undefined }, t),
]);
const ribbonsOf: Partial<Record<EffectName, (t: number) => Ribbon[]>> = { arcs, lines, looks, hit, stream: (t) => dashStream({ at: eight }, t) };
const burstsOf: Partial<Record<EffectName, readonly Starburst[]>> = {
  burst: [{ sec: 0.05, at: [0, 0, 2.4], strength: 1, seed: 3 }, { sec: 0.55, at: [-1.5, 0, 2.4], dir: [1, 0, 0.2], strength: 1, seed: 8 }],
  hit: [{ sec: 0.1, at: [0, 0, 3], strength: 2, seed: 5 }, { sec: 0.6, at: [0, 0, 3], strength: 2, seed: 6 }],
};

/** 跑的那一格：人一直往右跑，场景整个往左挪，镜头不用动 */
const runAt = (t: number): V3 => [26 * t, 0.6 * Math.sin(t * 5), 0.15];
const flyBy = (p: V3, v: V3) => (t: number): V3 => [p[0] + v[0] * t, p[1] + v[1] * t, p[2] + v[2] * t];
const rocks: Partial<Record<EffectName, readonly FireRock[]>> = {
  rock: [
    { from: -1, to: 2, at: flyBy([7, 3, 7], [-11, -3, -6]), size: 3.2, seed: 2, ground: 0 },
    { from: -1, to: 2, at: flyBy([-1, 1, 6.6], [-6, -2, -7]), size: 1.8, seed: 3, ground: 0 },
    { from: -1, to: 2, at: flyBy([3.5, -2, 4.6], [-7, -1, -5]), size: 1.2, seed: 4, ground: 0 },
  ],
  rockCut: [{ from: -1, to: 2, at: flyBy([0.2, 15.5, 6.2], [-0.3, -30, -9.6]), size: 2.4, seed: 7, cutAt: 0.45, cutDir: [0.15, 0, -1], ground: 0 }],
};
const whirl = (at: (t: number) => V3) => ({ from: -1, to: 2, at, radius: 1.5, height: 3.4, color: '#5fe8b8', seed: 4, ground: 0 });

/** 两刀：横斩、双刀剪，照正片的写法（预备、甩出去、收势） */
const swings = foxTrack([{ t: 0, pose: 'sweepWind' }, { t: 0.1, pose: 'sweepWind' }, { t: 0.24, pose: 'sweepEnd', ease: 'snap' }, { t: 0.4, pose: 'sweepEnd' }, { t: 0.54, pose: 'crossWind', ease: 'out' }, { t: 0.6, pose: 'crossWind' }, { t: 0.74, pose: 'crossEnd', ease: 'snap' }, { t: 1, pose: 'crossEnd' }]);
const Swings: React.FC<{ t: number }> = ({ t }) => (
  <>
    <FightingFox loc={[0, 0, 0]} yaw={165} pose={swings(t)} hold="both" />
    {([[0.1, 'R', '#b266ff'], [0.6, 'R', '#b266ff'], [0.6, 'L', '#46b4ff']] as const).map(([from, hand, color], i) => <ColorTrail key={i} sec={t} from={from} to={from + 0.16} color={color} visibleSec={0.13} bladeAt={(x) => foxBladeAt([0, 0, 0], 165, swings(x), hand)} />)}
  </>
);

/** 两把刀都缠着电，脚底离地 0.9 格 */
const openPose = { ...foxPoses.dualOpen, ground: 0 };
const sparks = (t: number): Ribbon[] => (['R', 'L'] as const).flatMap((hand) => { const e = foxBladeAt([0, 0, 0.9], 180, openPose, hand); return bladeSpark(e.root, e.tip, t, hand === 'R' ? [0.7, 0.36, 1] : [0.24, 0.68, 1], 1, 0); });

/** 冲进结界、挨着烧、被弹飞：0.1 秒碰到面，0.6 秒飞出去 */
const raidAt = (t: number): V3 => {
  if (t < 0.6) { const k = Math.min(1, Math.max(0, (t - 0.1) / 0.2)); return [-1.35, t < 0.1 ? 4.75 + 33 * (0.1 - t) : 1.45 + 3.3 * (1 - k) ** 2, 0.1]; }
  const a = t - 0.6, s = (1 - Math.exp(-1.2 * a)) / 1.2;
  return [-1.35 - 44 * s, 1.45 + 25 * s, 0.1 + 9 * a - 9 * a * a];
};
const raidPoses = foxTrack([{ t: 0, pose: 'sweepWind' }, { t: 0.2, pose: 'sweepWind' }, { t: 0.32, pose: 'sweepEnd', ease: 'snap' }, { t: 0.44, pose: 'riseWind', ease: 'out' }, { t: 0.54, pose: 'riseEnd', ease: 'snap' }, { t: 0.64, pose: 'skid', ease: 'snap' }, { t: 1, pose: 'skid' }]);
const raid: readonly CageBurn[] = [{ who: raidAt, sec: 0.1, out: 0.6, chase: 0.35, surges: [0.32, 0.54], seed: 3 }];
const cageShape = (sec: number): CageShape => ({ center: [0, 0, cageRise], factor: 3.4, spinSec: sec + 3 });
const Raid: React.FC<{ t: number }> = ({ t }) => {
  const p = raidAt(t), { center, factor, spinSec } = cageShape(t);
  return (
    <>
      <GirlYaBoLun pose={{ loc: [0, 0, 0], yaw: 40 }} sec={t} holdWand />
      <FightingFox loc={p} yaw={headingOf(-p[0], -p[1])} pose={raidPoses(t)} hold="R" />
      <group position={center}><RevelationCageGlow sec={spinSec} radiusFactor={factor} opacity={0.55} thicknessScale={0.4} /></group>
      <CageFire burns={raid} shapeAt={cageShape} sec={t} ground={0} />
      <FxLightPool lights={burnLights(raid, t)} />
    </>
  );
};

const picture: React.FC = () => {
  const v = useCheckView(views), sec = useCurrentSec(), t = sec - Math.floor(sec + 1e-9);
  return (
    <AbsoluteFill>
      <CheckCanvas width={checkAspect.width} height={checkAspect.height} shadows="percentage" gl={{ logarithmicDepthBuffer: true }}>
        <FieldSky ember={0.6} dim={0.2} sec={sec} />
        <CheckCamera eye={v.eye} target={v.target} fov={v.fov} far={4000} />
        <Exposure />
        <ScreenAo />
        <NightfallBloom drawsScene={false} />
        <ZUp>
          <CheckGround size={400} color="#3b3a3e" />
          {v.fox && <FightingFox loc={[v.fox[0], v.fox[1], 0]} yaw={150} pose={foxPoses.guard} hold="both" />}
          {v.effect === 'whirl' && <><FightingFox loc={[0, 0, 0.9]} yaw={180} pose={{ ...foxPoses.dualOpen, ground: 0 }} hold="both" /><Whirls items={[{ ...whirl(() => [0, 0, 0.9]), from: 0 }]} sec={t} /></>}
          {v.effect === 'whirlRun' && <group position={[-26 * t, 0, 0]}><FightingFox loc={runAt(t)} yaw={-90} pose={foxRun(t * 4, 26, dualRunHands)} hold="both" /><Whirls items={[whirl(runAt)]} sec={t} /></group>}
          {v.effect === 'trail' && <Swings t={t} />}
          {v.effect === 'stream' && <FightingFox loc={eight(t)} yaw={headingOf(eight(t + 0.01)[0] - eight(t)[0], eight(t + 0.01)[1] - eight(t)[1])} pose={foxRun(t * 4, 30, dualRunHands)} hold="both" />}
          {(v.effect === 'spark' || v.effect === 'sparkRun') && <><FightingFox loc={[0, 0, 0.9]} yaw={180} pose={openPose} hold="both" /><StreamRibbons items={sparks(t)} sec={sec} /></>}
          {v.effect === 'spark' && <Whirls items={[whirl(() => [0, 0, 0.9])]} sec={t} />}
          {(v.effect === 'cage' || v.effect === 'cageNear') && <Raid t={t} />}
          <FireRocks items={rocks[v.effect] ?? []} sec={t} />
          <StreamRibbons items={ribbonsOf[v.effect]?.(t) ?? []} sec={sec} />
          <Starbursts items={burstsOf[v.effect] ?? []} sec={t} />
        </ZUp>
      </CheckCanvas>
      <CheckLabel title={v.name} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;

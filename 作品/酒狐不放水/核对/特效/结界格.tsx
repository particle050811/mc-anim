// 特效核对里和炼狱结界有关的几格：有人闯进来挨烧；结界的轨连着演一场（套在她身上 → 收到杖尖 → 甩出去罩住人 → 人没了自己烧 → 灭）；套回来收紧再被一刀切开。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { GirlYaBoLun, holdWandPose, raisedPose, stand } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { DustPuffs } from '@库/特效/烟尘团.tsx';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { RevelationCageGlow } from '@库/特效/炼狱结界辉线.tsx';
import { herTrack, type HerKey } from '../../角色/亚波伦招式.ts';
import { slideOf } from '../../角色/亚波伦骨架.ts';
import { wearMoves } from '../../角色/亚波伦着装.ts';
import { FightingFox } from '../../角色/酒狐.tsx';
import { foxPoses, foxTrack } from '../../角色/酒狐姿势.ts';
import { headingOf } from '../../场/1-教堂前/轨.ts';
import { CageBody } from '../../特效/结界身.tsx';
import { cageBeats, cageLights, cagePuffs, cageTrack, caughtSec, type CageAnchors, type CageMove, type CageShape } from '../../特效/结界轨.ts';
import { burnLights, CageFire } from '../../特效/炼狱火.tsx';
import { cageRise, type CageBurn } from '../../特效/炼狱火项.ts';

/** 冲进结界、挨着烧、被弹飞：0.1 秒碰到面，0.6 秒飞出去 */
const raidAt = (t: number): V3 => {
  if (t < 0.6) { const k = Math.min(1, Math.max(0, (t - 0.1) / 0.2)); return [-1.35, t < 0.1 ? 4.75 + 33 * (0.1 - t) : 1.45 + 3.3 * (1 - k) ** 2, 0.1]; }
  const a = t - 0.6, s = (1 - Math.exp(-1.2 * a)) / 1.2;
  return [-1.35 - 44 * s, 1.45 + 25 * s, 0.1 + 9 * a - 9 * a * a];
};
const raidPoses = foxTrack([{ t: 0, pose: 'sweepWind' }, { t: 0.2, pose: 'sweepWind' }, { t: 0.32, pose: 'sweepEnd', ease: 'snap' }, { t: 0.44, pose: 'riseWind', ease: 'out' }, { t: 0.54, pose: 'riseEnd', ease: 'snap' }, { t: 0.64, pose: 'skid', ease: 'snap' }, { t: 1, pose: 'skid' }]);
const raid: readonly CageBurn[] = [{ who: raidAt, sec: 0.1, out: 0.6, chase: 0.35, surges: [0.32, 0.54], seed: 3 }];
const raidShape = (sec: number): CageShape => ({ center: [0, 0, cageRise], factor: 3.4, spinSec: sec + 3 });
export const Raid: React.FC<{ t: number }> = ({ t }) => {
  const p = raidAt(t), { center, factor, spinSec } = raidShape(t);
  return (
    <>
      <GirlYaBoLun pose={{ loc: [0, 0, 0], yaw: 40 }} sec={t} holdWand />
      <FightingFox loc={p} yaw={headingOf(-p[0], -p[1])} pose={raidPoses(t)} hold="R" />
      <group position={center}><RevelationCageGlow sec={spinSec} radiusFactor={factor} opacity={0.55} thicknessScale={0.4} /></group>
      <CageFire burns={raid} shapeAt={raidShape} sec={t} ground={0} />
      <FxLightPool lights={burnLights(raid, t)} />
    </>
  );
};

/** 她站在原点朝北；一场戏：她的招式、结界的动作、谁被罩住 */
const stage = (keys: readonly HerKey[], moves: readonly CageMove[], fox: { at: V3; gone?: number; lingers?: number } | null) => {
  const pose = { loc: [0, 0, 0], yaw: 0 }, moveAt = herTrack(keys), bonesAt = (t: number) => moveAt(t, raisedPose.站, pose);
  const anchors: CageAnchors = { her: () => [0, 0, 0], wand: (t) => { const bonePose = bonesAt(t); return holdWandPose({ pose, sec: t, act: stand, bonePose, gripOffset: slideOf(bonePose) }).tip; } };
  const track = cageTrack(moves, anchors), beats = cageBeats(moves, anchors), puffs = cagePuffs(beats, 0), caught = fox && caughtSec(track, () => fox.at, 0, 9);
  const burns: readonly CageBurn[] = fox && caught !== null && caught !== undefined ? [{ who: () => fox.at, sec: caught, out: fox.gone ?? 9, lingers: fox.lingers, seed: 5 }] : [];
  const Stage: React.FC<{ t: number }> = ({ t }) => (
    <>
      <GirlYaBoLun {...wearMoves({ pose, sec: t, act: stand }, bonesAt(t))} holdWand />
      {fox && t < (fox.gone ?? 9) && <FightingFox loc={fox.at} yaw={180} pose={foxPoses.skid} hold="both" />}
      <CageBody stateAt={track} beats={beats} sec={t} ground={0} />
      <CageFire burns={burns} shapeAt={track} sec={t} ground={0} />
      <DustPuffs puffs={puffs} sec={t} />
      <FxLightPool lights={[...cageLights(track(t), beats, t), ...burnLights(burns, t)]} />
    </>
  );
  return Stage;
};
/** 甩出去：0.3 秒收、0.72 秒甩、1.06 秒罩严、1.75 秒人没了、2.9 秒开始灭 */
export const Throw = stage(
  [{ t: 0.22, pose: 'spread' }, { t: 0.62, pose: 'castWind', ease: 'out' }, { t: 0.69, pose: 'castWind' }, { t: 0.76, pose: 'castEnd', ease: 'snap' }, { t: 1.5, pose: 'castEnd' }, { t: 2, pose: 'spread' }],
  [{ t: -9, act: 'wear' }, { t: 0.3, act: 'gather' }, { t: 0.72, act: 'throw', to: [0, 12, 0] }, { t: 2.9, act: 'fade', sec: 1 }],
  { at: [0, 12, 0], gone: 1.75, lingers: 2.2 },
);
/** 收紧到三格、切开：0.2 秒套回来，1.15 秒一刀 */
export const Snap = stage(
  [{ t: 0, pose: 'free' }, { t: 0.18, pose: 'startle', ease: 'snap' }, { t: 2, pose: 'startle' }],
  [{ t: 0.2, act: 'wear', size: 3, from: 9.5, bright: 0.8 }, { t: 1.15, act: 'split', normal: [1, 0, 0] }],
  null,
);

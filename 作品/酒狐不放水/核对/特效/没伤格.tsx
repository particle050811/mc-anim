// 特效核对里「没伤」的几格：酒狐贴着亚波伦砍，单看三刀、连剁十四刀、真打中的一刀当对照。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { GirlYaBoLun } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { FightingFox } from '../../角色/酒狐.tsx';
import { foxTrack, type FoxKey, type FoxPoseName } from '../../角色/酒狐姿势.ts';
import { UnhurtHits } from '../../特效/没伤.tsx';
import type { Unhurt } from '../../特效/没伤项.ts';
import { Starbursts } from '../../特效/星芒.tsx';

/** 几种砍法：预备、收势、刀往哪边去（她朝南，酒狐在南边朝北） */
const strokes: readonly (readonly [FoxPoseName, FoxPoseName, V3])[] = [
  ['sweepWind', 'sweepEnd', [1, 0.15, 0.12]],
  ['riseWind', 'riseEnd', [-0.35, 0.3, 1]],
  ['chopWind', 'chopEnd', [0.1, -0.5, -1]],
  ['crossWind', 'crossEnd', [-1, 0.1, -0.35]],
];
const hitsOf = (times: readonly (readonly [sec: number, stroke: number, power: number])[]): Unhurt[] => times.map(([sec, n, power], i) => ({ sec, at: [0.16 * Math.sin(i * 2.4), -0.3, 1.12 + 0.2 * Math.sin(i * 1.7)], dir: strokes[n]![2], power, seed: i + 1 }));
const posesOf = (times: readonly (readonly [sec: number, stroke: number, power: number])[]) => foxTrack(times.flatMap(([sec, n]): FoxKey[] => [{ t: sec - 0.05, pose: strokes[n]![0], ease: 'out' }, { t: sec + 0.03, pose: strokes[n]![1], ease: 'snap' }]));

const single = [[0.1, 0, 1], [0.5, 1, 1], [0.85, 3, 1]] as const;
/** 照第 13、14 小节的疏密：先三下重的，再八下一阵乱剁，最后三下 */
const flurry = ([[0.1, 0, 1], [0.24, 1, 1], [0.38, 2, 1], ...Array.from({ length: 8 }, (_, i) => [0.62 + 0.107 * i, [0, 3, 1, 0, 2, 3, 0, 1][i]!, 0.7] as const), [1.55, 0, 1], [1.7, 3, 1], [1.84, 1, 1.5]] as const);
const face: V3 = [0, -0.2, 1.62], foxFace: V3 = [0, -1.45, 1.5];

const pair = (times: readonly (readonly [number, number, number])[], real = false): React.FC<{ t: number }> => {
  const hits = hitsOf(times), pose = posesOf(times);
  const Pair: React.FC<{ t: number }> = ({ t }) => (
    <>
      <GirlYaBoLun pose={{ loc: [0, 0, 0], yaw: 180 }} sec={t} holdWand />
      <FightingFox loc={[0, -1.6, 0]} yaw={0} pose={pose(t)} hold="both" />
      {real ? <Starbursts items={hits.map(({ sec, at, dir, seed = 1 }) => ({ sec, at, dir, strength: 1, seed }))} sec={t} /> : <UnhurtHits items={hits} sec={t} faces={[face, foxFace]} ground={0} />}
    </>
  );
  return Pair;
};
export const Single = pair(single), Flurry = pair(flurry), Real = pair(single, true);

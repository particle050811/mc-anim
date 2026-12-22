// S05～S07 对峙：主角背后那台机位（镜头/对峙机位.ts）前方黑暗里排开的敌人。坐标是舞台坐标：主角在原点背对镜头，+y 往画面里。
// 排法照参考片 10.5 秒起那几镜：两边近处各一只被画框切掉一半，中间往后退、大小错开，最后一排只剩红眼。
// 敌人和主角用同一个摆动信号，因为面对面，画面上正好反着摆。ground 给地面高度，每只都落在自己那一格的顶面上。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, deg, lerp, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { beatSec } from '../../手书/节拍.ts';
import { giantAt, giantMouth } from '../补光.ts';
import type { Ground } from '../血肉植被.tsx';
import { Livestock, type LivestockKind } from '../血肉家畜.tsx';
import { FleshBlob, GiantFleshBlob, type BlobSkin } from '../血肉块.tsx';
import { CorruptedGolem } from '../染血雪傀儡.tsx';
import { DarkEyes, scatterEyes } from '../孢子.tsx';

export type FaceOffProps = { film: number; ground?: Ground };
export const flatGround: Ground = () => 0;
const stand = (ground: Ground, x: number, y: number): V3 => [x, y, ground(Math.floor(x), Math.floor(y)) ?? 0];
/** 站在 (x, y) 朝主角看要转几度，turn 0～1 是身子转过去多少 */
const towardHero = (x: number, y: number, amount: number) => deg(Math.atan2(-x, y)) * amount;

const herd: readonly (readonly [LivestockKind, number, number, number])[] = [
  // 种类、x、y、倍数。前排
  ['cow', -3.45, 1.9, 1.06],
  ['pig', -2.02, 2.9, 1.08],
  ['chicken', -1.28, 1.75, 1],
  ['sheep', 1.78, 3.0, 1.06],
  ['chicken', 1.16, 2.1, 0.94],
  ['pig', 2.98, 2.2, 1.1],
  ['cow', 4.35, 3.7, 1.1],
  // 二排
  ['sheep', -3.0, 5.6, 1.05],
  ['cow', -1.5, 6.4, 1.08],
  ['cow', 2.75, 5.8, 1.06],
  ['pig', 0.95, 5.3, 1.05],
  // 三排
  ['sheep', -5.2, 9.0, 1.05],
  ['pig', -2.9, 9.8, 1.05],
  ['cow', 0.6, 10.2, 1.05],
  ['sheep', 4.6, 9.2, 1.05],
];
const farEyes = scatterEyes([-9, 9.5, 13, 20, 0.7, 1.9], 14, 5);

/** S05 肉畜 */
export const HerdLine: React.FC<FaceOffProps> = ({ film, ground = flatGround }) => (
  <>
    {herd.map(([kind, x, y, scale], i) => (
      <Livestock key={i} kind={kind} at={stand(ground, x, y)} yaw={towardHero(x, y, 0.62) + (hash2(i, 2) - 0.5) * 16} scale={scale} film={film} seed={i * 5 + 2} eyes={lerp(1.7, 2.1, clamp01(y / 10))} lookAt={[0, 0, 1.4]} look={0.9} ink={6 + (i % 9)} />
    ))}
    <DarkEyes pairs={farEyes} film={film} glow={0.9} lid={1} />
  </>
);

const blobs: readonly (readonly [BlobSkin, number, number, number])[] = [
  ['hostile', -3.5, 1.9, 1.5],
  ['watcher', -2.0, 3.0, 1.15],
  ['primordial', -1.22, 1.9, 0.72],
  ['watcher', 1.2, 2.3, 0.78],
  ['hostile', 1.95, 3.5, 1.3],
  ['primordial', 3.35, 2.3, 1.35],
  ['hostile', -4.3, 5.6, 1.7],
  ['primordial', -2.5, 6.4, 1.5],
  ['watcher', 3.4, 6.2, 1.7],
  ['hostile', 4.9, 5.0, 1.2],
  ['primordial', -6.3, 9.4, 2.1],
  ['hostile', 6.2, 9.8, 2.2],
  ['watcher', -4.0, 10.8, 1.5],
  ['primordial', 4.2, 11.2, 1.5],
];
/** S06 肉块：openAt 是张嘴那一拍（全片秒） */
export const BlobLine: React.FC<FaceOffProps & { openAt: number }> = ({ film, ground = flatGround, openAt }) => {
  const mouth = giantMouth(film, openAt);
  return (
    <>
      {blobs.map(([skin, x, y, scale], i) => (
        <FleshBlob key={i} skin={skin} at={stand(ground, x, y)} yaw={towardHero(x, y, 0.8) + (hash2(i, 8) - 0.5) * 14} scale={scale} film={film} seed={i * 3 + 1} eyes={skin === 'watcher' ? 2.2 : 1.5} ink={6 + (i % 8)} />
      ))}
      <GiantFleshBlob at={giantAt} film={film} mouth={mouth} throat={0.5 + 1.1 * mouth} ink={15} />
    </>
  );
};

const victims: readonly (readonly [number, number, number])[] = [
  // x、y、哪一副烂法
  [-3.3, 1.8, 1],
  [-1.95, 3.1, 2],
  [-3.0, 5.2, 3],
  [1.65, 2.8, 4],
  [3.0, 2.0, 5],
  [2.75, 5.0, 6],
  [-1.15, 6.6, 7],
  [4.6, 4.2, 8],
];
/** 一起歪头：第 1 拍往一边歪过去，第 2 拍歪到另一边，第 3 拍起回正。start 是这一镜第 1 拍（全片秒） */
export const headTilt = (film: number, start: number) => {
  const at = (beat: number) => smoothstep(-0.1, 0.1, film - start - beat * beatSec);
  return 20 * at(0) - 38 * at(1) + 18 * at(2);
};
/** S07 同类：tilt 是一起歪头的度数，用 headTilt */
export const VictimLine: React.FC<FaceOffProps & { tilt?: number }> = ({ film, ground = flatGround, tilt = 0 }) => (
  <>
    {victims.map(([x, y, seed], i) => (
      <CorruptedGolem key={i} at={stand(ground, x, y)} yaw={towardHero(x, y, 0.75) + (hash2(i, 4) - 0.5) * 14} film={film} seed={seed} eyes={1.05} tilt={tilt * (0.8 + 0.4 * hash2(i, 6))} ink={6 + i} />
    ))}
  </>
);

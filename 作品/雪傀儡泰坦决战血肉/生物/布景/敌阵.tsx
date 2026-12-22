// S05～S07 对峙：主角背后那台机位（镜头/对峙机位.ts）前方黑暗里排开的敌人。坐标是舞台坐标：主角在原点背对镜头，+y 往画面里。
// 排法照参考片 10.5 秒起那几镜：两边近处各一只被画框切掉一半，中间往后退、大小错开，最后一排只剩红眼。
// 敌人和主角用同一个摆动信号，因为面对面，画面上正好反着摆。ground 给地面高度，每只都落在自己那一格的顶面上。
// 真地形从主角脚下往前一路低下去，敌人只露到主角腰上；所以两边垫起血肉台阶，越往后越高，中间留一条谷，主角正好在谷口。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, deg, lerp, smoothstep } from '@engine/core/数学.ts';
import { fbm, hash2, simplex2 } from '@engine/core/噪声.ts';
import { beatSec } from '../../手书/节拍.ts';
import { Ink } from '../../手书/画布.tsx';
import { BlockPile, columnBlocks, Swarm, type Area } from '../方块群.tsx';
import { front, giantAt, giantLean, giantMouth, maw } from '../补光.ts';
import type { Ground } from '../血肉植被.tsx';
import { Livestock, type LivestockKind } from '../血肉家畜.tsx';
import { FleshBlob, GiantFleshBlob, type BlobSkin } from '../血肉块.tsx';
import { CorruptedGolem } from '../染血雪傀儡.tsx';
import { blinkAt, DarkEyes, scatterEyes } from '../孢子.tsx';

export type FaceOffProps = { film: number; ground?: Ground };
export const flatGround: Ground = () => 0;

const edge = simplex2(12), patch = simplex2(33);
const fleshPick = (i: number, j: number, k: number) => {
  const n = fbm(patch, i, j + k * 2, 9, 3);
  return n > 0.24 ? 'biomancy:primal_flesh' : n > -0.18 ? 'biomancy:malignant_flesh' : hash2(i, j, k) > 0.5 ? 'biomancy:fibrous_flesh' : 'biomancy:porous_primal_flesh';
};
const arena: Area = [-12, -2, 13, 26];
/** 垫到多高：没垫的地方是 null */
const tierAt = (i: number, j: number): number | null => {
  const away = Math.abs(i + 0.5) + 0.9 * edge(i / 3, j / 3), back = j + 1.2 * edge(i / 4 + 9, j / 4);
  if (j >= 14) return Math.abs(i) < 9 ? 0 : null;
  if (j < 1) return i >= 2 ? 0 : null;
  return back > 8 ? (away > 3.6 ? 2 : away > 2.2 ? 1 : 0) : back > 4.2 ? (away > 2 ? 1 : 0) : 0;
};
/** 垫过的地面，和垫上去的方块 */
const useArena = (ground: Ground) =>
  useMemo(() => {
    const raised: Ground = (i, j) => {
      const own = ground(i, j) ?? 0, tier = i >= arena[0] && i < arena[2] && j >= arena[1] && j < arena[3] ? tierAt(i, j) : null;
      return tier === null ? own : Math.max(own, tier);
    };
    const blocks = columnBlocks(arena, (i, j) => (raised(i, j)! > (ground(i, j) ?? 0) ? raised(i, j) : null), fleshPick, -3);
    return { raised, blocks };
  }, [ground]);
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
  ['cow', 3.5, 6.8, 1.1],
  ['pig', 0.95, 5.3, 1.05],
  // 三排
  ['sheep', -5.2, 9.0, 1.05],
  ['pig', -2.9, 9.8, 1.05],
  ['cow', 0.6, 10.2, 1.05],
  ['sheep', 6.3, 9.6, 1.1],
];
const farEyes = scatterEyes([-9, 9.5, 14, 21, 3, 6.2], 16, 5);

/** S05 肉畜 */
export const HerdLine: React.FC<FaceOffProps> = ({ film, ground = flatGround }) => {
  const { raised, blocks } = useArena(ground);
  return (
  <>
    <BlockPile blocks={blocks} />
    {herd.map(([kind, x, y, scale], i) => (
      <Livestock key={i} kind={kind} at={stand(raised, x, y)} yaw={towardHero(x, y, 0.62) + (hash2(i, 2) - 0.5) * 16} scale={scale} film={film} seed={i * 5 + 2} groove={1.55} eyes={lerp(1.7, 2.1, clamp01(y / 10))} lookAt={[0, 0, 1.4]} look={0.9} ink={6 + (i % 9)} />
    ))}
    <DarkEyes pairs={farEyes} film={film} glow={1.3} lid={blinkAt(film, 3)} groove={1.6} />
  </>
  );
};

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
const spit = ['#ff3a2c', '#ff8a4a', '#8c0f22', '#ffe2c0'].map((c) => new THREE.Color(c));
/** 张嘴那一下喷出来的碎肉和牙渣：朝镜头散开，先快后慢，掉下去 */
const MawBurst: React.FC<{ from: V3; sec: number }> = ({ from, sec }) => {
  if (sec < 0 || sec > 1.2) return null;
  const turn = new THREE.Quaternion(), axis = new THREE.Vector3();
  return (
    <Ink id={16} weight={0.6} reach={2}>
      <Swarm
        max={130}
        kind="light"
        write={(put) => {
          for (let i = 0; i < 130; i++) {
            const r = (k: number) => hash2(i, 907, k), life = 0.5 + 0.7 * r(1);
            if (sec > life) continue;
            const a = r(2) * Math.PI * 2, wide = 0.25 + 1.1 * Math.sqrt(r(3)), speed = lerp(9, 24, r(4)), gone = (1 - Math.exp(-3.2 * sec)) / 3.2;
            const p = [from[0] + Math.cos(a) * wide * (1.2 + speed * 0.42 * gone), from[1] - speed * gone, from[2] + Math.sin(a) * wide * (1.2 + speed * 0.42 * gone) - 3.4 * sec * sec];
            // 飞到主角前面就别再来了，挡脸
            if (p[1]! < 3) continue;
            const s = lerp(0.07, 0.3, r(5) ** 2) * (1 - (sec / life) ** 3), c = r(6);
            axis.set(r(7) - 0.5, r(8) - 0.5, r(9) - 0.5).normalize();
            put(p, s, spit[c > 0.85 ? 3 : c > 0.5 ? 2 : c > 0.25 ? 1 : 0]!, turn.setFromAxisAngle(axis, 5 * r(10) + 9 * sec));
          }
        }}
      />
    </Ink>
  );
};
/** S06 肉块：openAt 是张嘴那一拍（全片秒） */
export const BlobLine: React.FC<FaceOffProps & { openAt: number }> = ({ film, ground = flatGround, openAt }) => {
  const mouth = giantMouth(film, openAt), { raised, blocks } = useArena(ground);
  return (
    <>
      <BlockPile blocks={blocks} />
      {blobs.map(([skin, x, y, scale], i) => (
        <FleshBlob key={i} skin={skin} at={stand(raised, x, y)} yaw={towardHero(x, y, 0.8) + (hash2(i, 8) - 0.5) * 14} scale={scale} film={film} seed={i * 3 + 1} groove={1.4} eyes={skin === 'watcher' ? 2.2 : 1.5} ink={6 + (i % 8)} />
      ))}
      <GiantFleshBlob at={giantAt} film={film} mouth={mouth} throat={0.35 + 2.6 * mouth ** 2} groove={1.35} lean={giantLean(film, openAt)} ink={15} />
      <MawBurst from={[giantAt[0], giantAt[1] + front + 1.5, giantAt[2] + maw.z]} sec={film - openAt} />
    </>
  );
};

const victims: readonly (readonly [number, number, number])[] = [
  // x、y、哪一副烂法
  // 左右各一只凑得最近，比主角还高
  [-2.6, 0.9, 12],
  [2.45, 0.4, 5],
  [-4.1, 2.9, 1],
  [-1.9, 3.4, 2],
  [-3.1, 5.6, 3],
  [1.5, 3.9, 4],
  [4.2, 2.4, 13],
  [2.9, 5.6, 6],
  [-1.2, 7.2, 7],
  [5.0, 4.6, 8],
  [-5.4, 8.6, 9],
  [1.3, 8.8, 10],
  [4.6, 9.4, 11],
];
/** 一起歪头：第 1 拍往一边歪过去，第 2 拍歪到另一边，第 3 拍起回正。start 是这一镜第 1 拍（全片秒） */
export const headTilt = (film: number, start: number) => {
  const at = (beat: number) => smoothstep(-0.1, 0.1, film - start - beat * beatSec);
  return 20 * at(0) - 38 * at(1) + 18 * at(2);
};
/** S07 同类：tilt 是一起歪头的度数，用 headTilt */
export const VictimLine: React.FC<FaceOffProps & { tilt?: number }> = ({ film, ground = flatGround, tilt = 0 }) => {
  const { raised, blocks } = useArena(ground);
  return (
  <>
    <BlockPile blocks={blocks} />
    {victims.map(([x, y, seed], i) => (
      <CorruptedGolem key={i} at={stand(raised, x, y)} yaw={towardHero(x, y, 0.75) + (hash2(i, 4) - 0.5) * 14} film={film} seed={seed} scale={y < 1 ? 1.2 : y < 4 ? 1.1 : 1.05} groove={1.5} eyes={1.15} tilt={tilt * (0.8 + 0.4 * hash2(i, 6))} ink={6 + i} />
    ))}
  </>
  );
};

// S02～S04 漫行里主角以外的东西：远处的血肉牛、一半变成肉的云杉、爬上台坎的脉络、酸液池、触须草、肉柱和黑暗里的红眼。
// 舞台坐标：主角沿 y = 0 往 +x 走，镜头在 −y 一侧胸口高，y 小于 3 的平地落在画框下面，看得见的是台坎侧面和 3 米以外的地。
// ground 是地面高度（真地形上由镜头给），density 之类的疏密写死在这里，照这几镜的构图定。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import type { PlacedBlock } from '@engine/model/方块拼搭.tsx';
import { beatSquash, sway } from '../../手书/摆动.ts';
import { Ink } from '../../手书/画布.tsx';
import type { ShotFrame } from '../../手书/镜头.ts';
import { beatAt } from '../../手书/节拍.ts';
import { rotPool } from '../补光.ts';
import { AcidPool } from '../酸液池.tsx';
import { BlockPile, type Area } from '../方块群.tsx';
import { Livestock } from '../血肉家畜.tsx';
import { FleshBlob } from '../血肉块.tsx';
import { DarkEyes, Spores, type EyePair } from '../孢子.tsx';
import { FleshGrowth, SnowPrints, type Footprint, type Ground } from '../血肉植被.tsx';
import { fleshSkin, tileCount, tileOf } from '../肉皮.ts';
import { makeVoxels, noise3 } from '../像素体.ts';
import { flatGround } from './敌阵.tsx';

export type WalkSceneProps = { film: number; frame: ShotFrame; /** 主角现在的 x */ heroX: number; ground?: Ground };
const topAt = (ground: Ground, x: number, y: number) => ground(Math.floor(x), Math.floor(y)) ?? 0;

// ---------- 云杉 ----------
/** 一棵云杉，rot 是从哪一边烂过来（度）、烂到几成。烂掉的树干、叶子换成血肉方块 */
export const spruceBlocks = ([x, y, z]: V3, height: number, seed: number, rot: { from: number; share: number }): PlacedBlock[] => {
  const out: PlacedBlock[] = [];
  const [dx, dy] = [Math.cos(rad(rot.from)), Math.sin(rad(rot.from))];
  const eaten = (i: number, j: number, k: number) => (i * dx + j * dy) / 3 + 0.5 - k / (height * 2.2) + 0.35 * (hash2(i * 5 + k, j, seed) - 0.5) > 1 - rot.share;
  for (let k = 0; k < height - 1; k++) out.push({ state: eaten(0, 0, k) ? 'biomancy:fibrous_flesh' : 'minecraft:spruce_log[axis=y]', 位: [x, y, z + k] });
  for (let k = 2; k <= height; k++) {
    const step = height - k, r = k === height ? 0 : k === height - 1 ? 1 : 1 + (step % 2) + (step > 5 ? 1 : 0);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.abs(i) + Math.abs(j) > r + (r > 1 ? 1 : 0) || (!i && !j && k < height - 1)) continue;
      const bad = eaten(i, j, k);
      out.push({ state: bad ? (hash2(i + k, j, seed) > 0.4 ? 'biomancy:malignant_flesh' : 'biomancy:smooth_primal_flesh') : 'minecraft:spruce_leaves', 位: [x + i, y + j, z + k] });
      if (!bad && (step < 2 || Math.abs(i) + Math.abs(j) >= r) && hash2(i, j * 3 + k, seed) > 0.35 && !out.some((b) => b.位[0] === x + i && b.位[1] === y + j && b.位[2] === z + k + 1)) out.push({ state: 'minecraft:snow[layers=1]', 位: [x + i, y + j, z + k + 1] });
    }
  }
  // 上一层的叶子可能落在下一层放过雪的格子里：同一格只留后放的实心方块
  const seen = new Map<string, PlacedBlock>();
  for (const block of out) {
    const key = block.位.join();
    const old = seen.get(key);
    if (!old || old.state.startsWith('minecraft:snow[')) seen.set(key, block);
  }
  return [...seen.values()];
};

// ---------- S02 初染 ----------
const stainArea: Area = [-3, 1, 9, 9];
/** 右边（它要去的方向）更密 */
const stainDensity = (x: number, y: number) => 0.3 + 0.26 * smoothstep(-1, 6, x) - 0.05 * smoothstep(3, 8, y);
const cowSpot: readonly [number, number] = [3.9, 8.6];
export const StainScene: React.FC<WalkSceneProps & { /** 几棵半边变肉的云杉；真地形上有树就关掉 */ trees?: boolean }> = ({ film, frame, heroX, ground = flatGround, trees = true }) => {
  const [cx, cy] = cowSpot;
  const turn = smoothstep(beatAt(2, 3) - 0.2, beatAt(2, 3) + 0.02, film);
  const wood = useMemo(
    () => [[-7, 24, 9, 1, 0, 0.1], [-1, 31, 11, 2, 10, 0.42], [6, 27, 9, 3, 190, 0.6], [13, 25, 11, 4, 180, 0.8], [18, 34, 12, 6, 180, 0.7], [-15, 33, 11, 5, 0, 0.2]].map(([x, y, h, seed, from, share]) => spruceBlocks([x!, y!, topAt(ground, x!, y!)], h!, seed!, { from: from!, share: share! })),
    [ground],
  );
  return (
    <>
      <FleshGrowth area={stainArea} ground={ground} density={stainDensity} film={film} seed={3} grass={0.45} sprouts={0.5} height={0.8} acid={0} inkReach={0.9} />
      {/* 牛本来朝画面右边啃着，第 3 拍转过头来盯住它，眼睛跟着红起来 */}
      <Livestock kind="cow" at={[cx, cy, topAt(ground, cx, cy)]} yaw={-52} film={film} seed={4} lookAt={[heroX, 0, 1.5]} look={turn} eyes={2.2 * turn} ink={7} inkReach={0.3} />
      {trees && wood.map((blocks, i) => <BlockPile key={i} blocks={blocks} />)}
      <Spores center={[heroX + 0.6, 3, 1.8]} size={[9, 10, 4]} film={film} cam={frame.cam} count={62} snow={0.72} />
    </>
  );
};

// ---------- S03 侵蚀 ----------
const rotArea: Area = [-3, 1, 10, 11];
/** 主角背后稀，两边和远处略密；池子和它前面空出来，看得见一整汪液面 */
const rotDensity = (x: number, y: number) => (Math.abs(x - rotPool.at[0]) < 2.3 && y > 1 && y < rotPool.at[1] + 1.5 ? 0 : 0.26 + 0.12 * smoothstep(5, 9, y));
export const RotScene: React.FC<WalkSceneProps & { prints: readonly Footprint[] }> = ({ film, frame, heroX, ground = flatGround, prints }) => (
  <>
    <AcidPool {...rotPool} at={[rotPool.at[0], rotPool.at[1], topAt(ground, rotPool.at[0], rotPool.at[1])]} film={film} bubbles={0.6} inkReach={0.9} />
    <FleshGrowth area={rotArea} ground={ground} density={rotDensity} film={film} seed={9} veins={2} sprouts={0.8} height={1.05} acid={0} inkReach={0.9} />
    <SnowPrints prints={prints} z={topAt(ground, 0, 0)} film={film} />
    <Livestock kind="pig" at={[-1.6, 8.2, topAt(ground, -1.6, 8.2)]} yaw={60} film={film} seed={8} lookAt={[heroX, 0, 1.4]} eyes={1.6} ink={8} inkReach={0.3} />
    <FleshBlob skin="watcher" at={[6.4, 8.8, topAt(ground, 6.4, 8.8)]} yaw={-25} film={film} scale={1.5} seed={3} eyes={1.3} ink={9} inkReach={0.3} />
    <Spores center={[heroX + 0.6, 2, 1.8]} size={[9, 9, 4]} film={film} cam={frame.cam} count={104} snow={0.35} />
  </>
);

// ---------- S04 深处 ----------
const pillarCell = 0.25;
/** 肉柱：上下粗、中间细，一圈圈肉褶，缠着筋 */
const pillarGeometry = (radius: number, height: number, seed: number) => {
  const v = makeVoxels(), lumpy = noise3(seed * 13 + 5);
  const reach = Math.ceil((radius * 1.9) / pillarCell);
  for (let k = 0; k < height / pillarCell; k++) {
    const z = (k + 0.5) * pillarCell, t = z / height;
    const waist = 0.72 + 0.75 * Math.abs(t - 0.45) ** 1.5 * 2, fold = 0.16 * ((z / 0.9 + 0.3 * lumpy(z, seed, 0)) % 1);
    for (let i = -reach; i < reach; i++) for (let j = -reach; j < reach; j++) {
      const [x, y] = [(i + 0.5) * pillarCell, (j + 0.5) * pillarCell];
      const r = Math.hypot(x, y) / (radius * (waist + fold) * (1 + 0.42 * lumpy(x / 0.9, y / 0.9, z / 0.9)));
      if (r > 1) continue;
      const cord = Math.abs(((Math.atan2(y, x) / 6.283 + z * 0.11) * 3 + 9) % 1 - 0.5) > 0.4;
      v.set(i, j, k, cord ? tileOf.smooth : fold < 0.05 ? tileOf.throat : lumpy(x + 9, y, z / 2) > 0.1 ? tileOf.malignant : tileOf.primal);
    }
  }
  return v.tileGeometry(pillarCell, [0, 0, 0], tileCount);
};
const pillarCache = new Map<string, THREE.BufferGeometry>();
/** 一根肉柱：随拍跟着歪，脚不动 */
export const FleshPillar: React.FC<{ at: V3; radius?: number; height?: number; seed?: number; film: number; ink?: number; inkReach?: number }> = ({ at, radius = 0.6, height = 6, seed = 1, film, ink = 17, inkReach = 0.2 }) => {
  const key = `${radius}|${height}|${seed}`;
  let geometry = pillarCache.get(key);
  if (!geometry) pillarCache.set(key, (geometry = pillarGeometry(radius, height, seed)));
  const s = sway(film, { delay: 0.05 * hash2(seed, 3), overshoot: 0.2 }) * 0.035, puff = 1 - beatSquash(film, 0.05);
  const matrix = new THREE.Matrix4().set(puff, 0, s, at[0], 0, puff, 0, at[1], 0, 0, 1, at[2], 0, 0, 0, 1);
  return (
    <Ink id={ink} weight={1} reach={inkReach}>
      <mesh geometry={geometry} material={fleshSkin()} matrixAutoUpdate={false} matrix={matrix} castShadow receiveShadow />
    </Ink>
  );
};
const pillars: readonly (readonly [number, number, number, number])[] = [
  // x、y、半径、种子。头两根在镜头和主角之间，贴着画框两边滑过去
  [-0.42, -1.7, 0.3, 1],
  [2.35, -1.9, 0.3, 2],
  [-2.5, 5.2, 0.6, 3],
  [5.2, 6.4, 0.75, 4],
  [-6.4, 13, 1.3, 6],
  [9.5, 14, 1.3, 7],
];
/** 黑暗里的眼睛一双双按画面摆：镜头中段（机位 x 约 0.6）在画面横几分之几、竖几分之几、离镜头几米、一只眼占画面宽的几分之几。远近、大小、开合都错开 */
const deepLook: readonly (readonly [number, number, number, number])[] = [
  [0.2, 0.31, 9, 0.021],
  [0.81, 0.21, 8.6, 0.025],
  [0.915, 0.39, 10, 0.014],
  [0.32, 0.12, 13, 0.011],
  [0.7, 0.4, 13, 0.011],
  [0.075, 0.15, 8.2, 0.015],
  [0.31, 0.42, 15, 0.008],
  [0.94, 0.12, 14, 0.009],
  [0.6, 0.07, 16, 0.008],
];
const deepEyes = (ground: Ground): EyePair[] =>
  deepLook.map(([u, v, dist, wide], i) => {
    const x = 0.6 + (u - 0.5) * 0.783 * dist, y = dist - 4.3, z = 1.18 + 0.056 * dist + (0.5 - v) * 0.44 * dist;
    return { at: [x, y, Math.max(z, topAt(ground, x, y) + 0.6)], size: wide * 0.783 * dist, gap: lerp(2, 2.9, hash2(i, 5)), slant: lerp(2, 22, hash2(i, 6)), open: lerp(0.55, 0.95, hash2(i, 7)), yaw: 0 };
  });
const deepArea: Area = [-4, 1, 9, 9];
const deepDensity = () => 0.4;
export const DeepScene: React.FC<WalkSceneProps> = ({ film, frame, heroX, ground = flatGround }) => {
  const eyes = useMemo(() => deepEyes(ground), [ground]);
  return (
    <>
      {pillars.map(([x, y, radius, seed], i) => (
        <FleshPillar key={seed} at={[x, y, topAt(ground, x, y)]} radius={radius} height={lerp(5.5, 7.5, hash2(seed, 8))} seed={seed} film={film} ink={17 + (i % 5)} />
      ))}
      <FleshGrowth area={deepArea} ground={ground} density={deepDensity} film={film} seed={14} veins={0} height={1.2} sprouts={0.9} acid={0} inkReach={0.7} />
      <DarkEyes pairs={eyes} film={film} glow={1.6} />
      <Spores center={[heroX + 0.4, 1, 1.7]} size={[8, 8, 4]} film={film} cam={frame.cam} count={84} snow={0.15} />
    </>
  );
};

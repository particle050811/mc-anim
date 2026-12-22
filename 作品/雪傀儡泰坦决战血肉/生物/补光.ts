// 生物和小景带来的光：建议加进各镜头布光里的灯和改动。全是纯函数，镜头文件（镜头.ts）能直接引，套在 frame 的 look 外面，坐标是舞台坐标。
// 点光一镜最多 8 盏，下面每个函数写明加几盏。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { mixLook, type Lamp, type Look } from '../手书/布光.ts';
import { beatPulse, beatSec, hitPulse } from '../手书/节拍.ts';
import { beatIn, perform, type Cue } from './戏.ts';

// ---------- 漫行 ----------
/** S02～S04：焦点在 4.3 米、前后 1.8 米清楚，描边到 5 米起就收、8 米收没，虚掉的地形、树、牛才不带黑线 */
export const softWalk = (look: Look): Look => mixLook(look, { ink: { fadeFrom: 5, fadeTo: 8 } });

// ---------- 酸液池 ----------
export type AcidPoolSpec = {
  /** 池子中心，z 是周围地面的高度 */
  at: V3;
  /** 东西、南北大约多长（米） */
  size: readonly [number, number];
  seed?: number;
  /** 液面比地面高多少（米）。地面平的时候用正的小数，靠一圈肉唇兜住；真挖了坑就给负数，并把 lip 关小 */
  level?: number;
  /** 肉唇多高（米） */
  lip?: number;
};
/** 两盏灯。一汪池子配两盏绿灯：一盏贴着液面照近处，一盏抬高些照到旁边的人和草。strength 1 适合昏暗的场 */
export const acidLamps = ({ at, size, level = 0.1 }: AcidPoolSpec, film: number, strength = 1): Lamp[] => {
  const throb = 0.85 + 0.3 * beatPulse(film, 3.5), reach = Math.max(size[0], size[1]);
  return [
    { pos: [at[0], at[1], at[2] + level + 0.35], radius: reach * 0.75 + 1, color: '#8dff1e', strength: 1.9 * strength * throb, wrap: 0.3 },
    { pos: [at[0], at[1], at[2] + level + 1.1], radius: reach * 0.9 + 2.4, color: '#9dff3a', strength: 0.7 * strength * throb, wrap: 0.5 },
  ];
};
/** 酸液池：在主角身后 2 米外的平地上，胸口高的机位刚好看得到液面 */
export const rotPool: AcidPoolSpec = { at: [2.9, 3.4, 0], size: [3.8, 2.8], seed: 2, level: 0.18, lip: 0.32 };
/** S03 脚边的肉皮垫高多少：地形上盖着八分之一格的薄雪，垫高了才压得住。主角、脚印、镜头都跟着抬到 creepTop */
export const creepLift = 0.1, creepTop = 0.23;
/** S03 用的两盏绿灯，换掉原来那盏 */
export const rotLamps = (film: number) => acidLamps(rotPool, film, 0.8);

// ---------- 对峙 ----------
// 原来的光只有主角一团白和一侧红，敌人正面全黑，只剩眼睛；这里给阴影加一档冷蓝、左前一道冷的侧光，红蓝各占一边，轮廓和皮肉才看得出来。
const cold: Parameters<typeof mixLook<Look>>[1] = {
  shade: { up: '#3f55a6', down: '#2c1a3c', strength: 0.42 },
  kick: { dir: [-0.62, -0.6, 0.35], color: '#4a6fd6', strength: 0.2 },
};
const lightEnemies = (look: Look, strength = 1): Look =>
  mixLook(look, {
    ...cold,
    lamps: [
      ...(look.lamps ?? []),
      // 右后方压过来的红，把近处几只的边勾出来
      { pos: [5.2, 5.5, 2.6], radius: 9, color: '#ff2230', strength: 1.5 * strength, wrap: 0.05 },
      { pos: [-5.6, 6.5, 2.4], radius: 7, color: '#ff2a3c', strength: 0.75 * strength, wrap: 0.05 },
    ],
  });
/** S05、S07：左前、右前再各补一盏，台子上的、谷底的在干什么才看得清。远处肉壁不描边，黑里不留一格格的细线。加 4 盏 */
const lightActors = (color: string, left: number, right: number) => (look: Look): Look => {
  const lit = lightEnemies(look);
  return mixLook(lit, {
    ink: { fadeFrom: 16, fadeTo: 22 },
    lamps: [...(lit.lamps ?? []), { pos: [-3.6, -1, 2.8], radius: 6.8, color, strength: left, wrap: 0.1 }, { pos: [3.4, -1, 3.2], radius: 7, color, strength: right, wrap: 0.1 }],
  });
};
export const lightHerd = lightActors('#ff7a68', 0.85, 1);
/** 冷白，身上没烂掉的雪才看得出是雪 */
export const lightVictims = lightActors('#d3c9ff', 1.35, 1.25);
/** 大肉块的嘴：中心高、口子最大半径、唇肉合到最小的半径、口子边、喉咙多深（米）；front 是身子正面的 y */
export const maw = { z: 4.7, open: 3.3, shut: 1.25, rim: 3.6, depth: 4.6 };
export const front = -4.6;
/** 大肉块喉咙里那盏红灯（写进 look.lamps），照亮一圈圈牙朝里的面 */
export const giantBlobLamp = (at: V3, yaw: number, scale: number, mouth: number, film: number): Lamp => {
  const a = rad(yaw), reach = (front + 1.6) * scale;
  return { pos: [at[0] - reach * Math.sin(a), at[1] + reach * Math.cos(a), at[2] + maw.z * scale], radius: 6.5 * scale, color: '#ff2430', strength: (0.5 + 2.2 * mouth) * (0.8 + 0.4 * beatPulse(film, 3)), wrap: 0.35 };
};
/** 大肉块站的地方 */
export const giantAt: V3 = [0.25, 19.5, 0];
type GiantPose = { /** 嘴张开 0～1 */ mouth: number; /** 每高 1 米往前扑几米，负的是后仰 */ lean: number; /** 吸气鼓起来几成 */ swell: number };
const giantCues: readonly Cue<GiantPose>[] = [
  // 前两拍往后仰着一口一口吸气，越鼓越大，嘴越抿越小
  [1, { mouth: 0.42, lean: -0.03, swell: 0.3 }],
  [1.5, { mouth: 0.24, swell: 0.22 }, { soft: true }],
  [2, { mouth: 0.4, lean: -0.08, swell: 0.75 }],
  [2.45, { mouth: 0.2, swell: 0.68 }, { soft: true }],
  [2.86, { mouth: 0.13, lean: -0.13, swell: 1.05 }, { soft: true, lead: 0.36 }],
  // 第 3 拍整个扑出来吼
  [3, { mouth: 1, lean: 0.19, swell: -0.12 }, { lead: 0.13, wind: 0, over: 0.12 }],
  [3.6, { mouth: 0.86, lean: 0.15 }, { soft: true }],
  // 第 4 拍一口咬上，牙咬在一起；松一点，反拍上再咬一口。再往里收牙就叠成一个圆饼，看不出是牙
  [4, { mouth: 0.17, lean: 0.12, swell: 0.12 }, { lead: 0.2, wind: 0.2, over: 0 }],
  [4.3, { mouth: 0.36, lean: 0.08 }, { lead: 0.2, soft: true }],
  [4.5, { mouth: 0.16, lean: 0.14 }, { lead: 0.14, wind: 0, over: 0 }],
];
/** S06 大肉块这一刻的样子，openAt 是张嘴那一拍（这一镜的第 3 拍） */
export const giantAct = (film: number, openAt: number) => perform<GiantPose>({ mouth: 0.42, lean: 0, swell: 0 }, giantCues, beatIn(film, openAt) + 2);

/** S06：正面一盏暗红把大肉块的牙和唇肉照出来，喉咙里那盏也在里头。张嘴以后主角身上的白光收一截，全画面最亮的是那张嘴 */
export const lightGiant = (look: Look, film: number, openAt: number): Look => {
  const { mouth } = giantAct(film, openAt), hit = hitPulse(film, openAt, 0.2);
  // 吼的那一拍亮，咬上就暗回去
  const roar = smoothstep(openAt - 0.05, openAt + 0.05, film) * (1 - 0.8 * smoothstep(openAt + beatSec - 0.06, openAt + beatSec + 0.04, film));
  return mixLook(look, {
    ...cold,
    // 二十米外的大肉块不能被压黑，远处的墙还是黑的
    fog: { color: '#10040a', near: 17, far: 62, max: 0.93 },
    focus: { dist: 13, depth: 11, blur: 5 },
    lamps: [
      ...(look.lamps ?? []).map((lamp) => ({ ...lamp, strength: lamp.strength * (1 - 0.3 * roar) })),
      { ...giantBlobLamp(giantAt, 0, 1, mouth, film), strength: 0.6 + 4.2 * Math.max(0, mouth) ** 2 + 2.5 * hit, color: '#ff4a34' },
      { pos: [giantAt[0] - 3, giantAt[1] - 12.5, 9.5], radius: 21, color: '#ff8a7a', strength: 1.5 * (0.9 + 0.2 * beatPulse(film, 3)), wrap: 0.1 },
      // 嘴里的光泼到谷底，照亮两边肉块朝里的面
      { pos: [0.2, 9, 3.4], radius: 11, color: '#ff3a26', strength: 0.5 + 2.4 * roar + 1.8 * hit, wrap: 0.1 },
      { pos: [7.5, 6, 4], radius: 9, color: '#ff2230', strength: 1.2, wrap: 0.05 },
    ],
  });
};

// ---------- 地缝 ----------
/** S13：天光落地弹起来的一团冷光照出两边的墙，尽头的一线天在后面勾边。加 3 盏 */
export const lightCrevice = (look: Look): Look =>
  mixLook(look, {
    sun: { strength: 1.5 },
    shade: { up: '#31488c', down: '#231a3a', strength: 0.5 },
    lamps: [
      { pos: [0.1, -0.5, 0.9], radius: 4.2, color: '#a9c8ff', strength: 0.75, wrap: 0.6 },
      { pos: [-1, 5.6, 2.4], radius: 6, color: '#7fb0ff', strength: 1.7, wrap: 0.3 },
      { pos: [-1.5, 1.4, 1.5], radius: 2.6, color: '#ff5468', strength: 0.7, wrap: 0.4 },
    ],
  });

// ---------- 双果 ----------
/** S14：原来两盏灯太亮，雪和果子都吃白了；换成浓一点、暗一点的，雪地左边映绿、右边映紫。再加背后一盏把肉丘勾出来，描边只留两株和手 */
export const lightFruits = (look: Look, film: number, start: number): Look => {
  const t = film - start, lit = clamp01(t / 0.09) * (1 + 0.5 * Math.exp(-t / 0.3)) * (0.88 + 0.28 * beatPulse(film, 3));
  return mixLook(look, {
    sun: { strength: 0.34 },
    ink: { fadeFrom: 2, fadeTo: 2.7 },
    lamps: [
      { pos: [-0.3, -0.16, 0.42], radius: 1.15, color: '#1dff7c', strength: 1.5 * lit, wrap: 0.35 },
      { pos: [0.27, -0.18, 0.4], radius: 1.15, color: '#a02bff', strength: 1.7 * lit, wrap: 0.35 },
      { pos: [0, 1.5, 0.95], radius: 1.8, color: '#ff4a78', strength: 0.8, wrap: 0.3 },
    ],
  });
};
/** S15：灯淡一点、别贴着脸，南瓜才还是橙的。glow 是南瓜里的光 0～1 */
export const lightEating = (look: Look, glow: number): Look =>
  mixLook(look, {
    sun: { strength: 0.8 },
    lamps: [
      { pos: [0.95, -0.75, 1.35], radius: 1.7, color: '#a8ffca', strength: 0.45 + 1.1 * glow, wrap: 0.35 },
      { pos: [0.95, 0.15, 1.35], radius: 1.7, color: '#c48bff', strength: 0.6 + 1.6 * glow, wrap: 0.4 },
    ],
  });
export type FruitKind = 'pleasant' | 'malgrum';
export const fruitLight: Record<FruitKind, string> = { pleasant: '#3dffa0', malgrum: '#e04bff' };
/** 两株（或两颗）各一盏灯，照亮脚下的雪和伸过来的手 */
export const fruitLamps = (list: readonly { kind: FruitKind; at: V3; height?: number; reach?: number }[], film: number, strength = 1): Lamp[] =>
  list.map(({ kind, at, height = 0.75, reach = 1.7 }) => ({ pos: [at[0], at[1] - 0.12, at[2] + height], radius: reach, color: fruitLight[kind], strength: 2.1 * strength * (0.88 + 0.28 * beatPulse(film, 3)), wrap: 0.4 }));

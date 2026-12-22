// 血肉那边会发光的东西照亮周围用的灯：画布里不放灯，把这里给的写进镜头的 look.lamps。
// 单独一个文件，不引组件也不引素材：镜头文件要能被 node 直接加载。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp } from '@engine/core/数学.ts';
import { onMountain, type StageName } from '../地点/巨山.ts';
import { chest } from '../地点/肌理.ts';
import { stages } from '../地点/舞台表.ts';
import type { Lamp } from '../手书/布光.ts';
import { beatPulse } from '../手书/节拍.ts';

/** 酸液团、酸液池：size 是团的直径或池子宽（米） */
export const acidLamp = (at: V3, size: number, strength = 1): Lamp => ({ pos: at, radius: 3 + size * 2.2, color: '#a6ff3a', strength: 1.5 * strength, wrap: 0.45, glow: 0.6 });

/** 光束打中处、沿途：参数和 Beam 的同名参数一样 */
export const beamLamps = (from: V3, to: V3, width: number, power = 1): Lamp[] => [
  { pos: to, radius: width * 9, color: '#ff62cf', strength: 2.2 * power, wrap: 0.35, glow: 0.5 },
  { pos: [lerp(from[0], to[0], 0.4), lerp(from[1], to[1], 0.4), lerp(from[2], to[2], 0.4)], radius: width * 7, color: '#ff4fc4', strength: 1.1 * power, wrap: 0.35 },
];

/** 山腰孔洞透出来的光（喷孢.tsx 的 Vent）：at 是洞口往外一点的地方，level 平常 1、喷的那一下 2～3 */
export const ventLamp = (at: V3, size: number, level = 1): Lamp => ({ pos: at, radius: size * 4.6, color: '#ff36b8', strength: 1.5 * level, wrap: 0.35 });

/** 肋骨里那颗心（肉身.tsx）一跳一跳的光，照亮肋骨里侧；level 和 FleshBody 的 pulse 一样，平常 1 */
export const heartLamp = (stage: StageName, film: number, level = 1): Lamp => ({ pos: onMountain(stage, chest.turn - stages[stage].heading, chest.height, 5.5), radius: 27, color: '#ff3cc0', strength: level * (0.7 + 1.5 * beatPulse(film, 4.5)), wrap: 0.35 });

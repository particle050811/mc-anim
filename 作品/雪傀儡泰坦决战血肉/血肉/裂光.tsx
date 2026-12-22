// 从一道缝里往外喷的品红光：一排长短不一的硬边光刺，根粉尖紫，沿着缝张成一把扇子，跟着拍子一伸一缩。
// S08 眼皮刚裂开、S21b 眼睛被冰枪劈开都用它。光刺是实心的方块锥，不是雾；照亮周围的灯写在镜头的 look.lamps。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { beatPulse } from '../演出/节拍.ts';
import { Ink } from '../演出/画布.tsx';
import { PropCloud, type PutProp } from './块云.tsx';
import { bakeBoxes, fangBoxes } from './盒子.ts';

const bladeRamp = [[0, '#ffe3fa'], [0.18, '#ff8ee4'], [0.5, '#ee2fc8'], [0.8, '#9c0f9c'], [1, '#4d0a70']] as const;
const blade = bakeBoxes(fangBoxes({ length: 1, width: 0.12, bend: 0, steps: 9, tip: 0.12, ramp: bladeRamp, taper: 'even' }).map((box) => ({ ...box, tile: 'plainGrey' as const, glow: 0.85 })));

export type LightBladesProps = {
  film: number;
  /** 缝的中点 */
  at: V3;
  /** 从中点到缝的一头 */
  along: V3;
  /** 光往哪边喷 */
  out: V3;
  /** 0 没有，1 平常，可以再大：乘在长度上 */
  power: number;
  /** 最长的有多长（米） */
  length: number;
  count?: number;
  /** 离开 out 最多张开几度 */
  spread?: number;
  /** 粗细的倍数 */
  thick?: number;
  seed?: number;
  id?: number;
};
export const LightBlades: React.FC<LightBladesProps> = ({ film, at, along, out, power, length, count = 22, spread = 74, thick = 1, seed = 0, id = 27 }) => {
  if (power <= 0.01) return null;
  const line = new THREE.Vector3(...along), z = new THREE.Vector3(...out).normalize(), run = line.clone().normalize(), side = new THREE.Vector3().crossVectors(run, z).normalize();
  const up = new THREE.Vector3(0, 0, 1), m = new THREE.Matrix4(), pulse = 0.82 + 0.36 * beatPulse(film, 4);
  const write = (put: PutProp) => {
    for (let i = 0; i < count; i++) {
      const [h, g, k] = [hash2(i, 1, seed + 200), hash2(i, 2, seed + 200), hash2(i, 3, seed + 200)], s = ((i + 0.5 + 0.8 * (h - 0.5)) / count) * 2 - 1;
      // 两边轮着张：靠中间的最长，越往两头越斜
      const open = (((i % 2 ? 1 : -1) * lerp(0.2, 1, g) * spread) / 180) * Math.PI;
      const dir = z.clone().multiplyScalar(Math.cos(open)).addScaledVector(side, Math.sin(open)).addScaledVector(run, s * 0.75 + (k - 0.5) * 0.3).normalize();
      const long = length * power * pulse * lerp(0.4, 1, k * k) * (1 - 0.45 * s * s) * (1 + 0.1 * Math.sin(film * 26 + i * 2.1)), fat = length * (0.55 + 0.6 * h) * thick * Math.min(1, power * 1.4);
      m.makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir)).setPosition(at[0] + line.x * s, at[1] + line.y * s, at[2] + line.z * s);
      put(m.scale(new THREE.Vector3(fat, fat, long)), { seed: h });
    }
  };
  return (
    <Ink id={id} weight={0.7} reach={8} unit={length * 0.06}>
      <PropCloud geometry={blade} capacity={count} write={write} castShadow={false} />
    </Ink>
  );
};

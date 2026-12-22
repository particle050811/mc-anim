// 空气里飘的东西：暗红的孢子和雪混在一起；黑暗里一双双红眼睛。
// 每一粒的位置只跟全片秒有关，飘出盒子就从对面补进来，进出时缩小，不会凭空冒出来。
// 离镜头远的按 minPixels 放大，不会细到一两个像素发闪。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mod, rad } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { beatPulse, beatsAt } from '../手书/节拍.ts';
import { sway } from '../手书/摆动.ts';
import { Swarm } from './方块群.tsx';

export type SporesProps = {
  /** 飘在哪个盒子里：中心、三边长（米）。把镜头前到主角后面几米都包进来 */
  center: V3;
  size: V3;
  film: number;
  cam: Cam;
  count?: number;
  /** 雪占几成 0～1 */
  snow?: number;
  /** 风，每秒几米 */
  wind?: V3;
  /** 粒子多大（米） */
  grain?: readonly [number, number];
  /** 最小在 1080P 画面上占几个像素 */
  minPixels?: number;
  seed?: number;
  spore?: string;
  opacity?: number;
};
/** 离镜头 dist 米处，1080P 画面上一个像素是几米 */
const pixelAt = (cam: Cam, dist: number) => (dist * 36) / (cam.lens * 1920);

export const Spores: React.FC<SporesProps> = ({ center, size, film, cam, count = 160, snow = 0.4, wind = [0.35, 0, -0.25], grain = [0.014, 0.036], minPixels = 3, seed = 1, spore = '#d01f38', opacity = 0.9 }) => {
  const [red, dark, white] = useMemo(() => [new THREE.Color(spore), new THREE.Color(spore).multiplyScalar(0.35), new THREE.Color('#eaf4ff')], [spore]);
  const puff = 0.05 * beatPulse(film, 3);
  const drift = 0.09 * sway(film, { delay: 0.05 });
  return (
    <Swarm
      max={count}
      kind="float"
      opacity={opacity}
      write={(put) => {
        for (let i = 0; i < count; i++) {
          const r = (k: number) => hash2(i, seed * 53, k);
          const flake = r(1) < snow;
          const speed = flake ? 1 : 0.55, bob = r(2) * 6.28;
          const u = [mod(r(3) + (film * wind[0] * speed) / size[0], 1), mod(r(4) + (film * wind[1] * speed) / size[1], 1), mod(r(5) + (film * (wind[2] - (flake ? 0.45 : -0.1)) * speed) / size[2], 1)];
          const p: V3 = [
            center[0] + (u[0]! - 0.5) * size[0] + 0.16 * Math.sin(film * 0.9 + bob) + drift,
            center[1] + (u[1]! - 0.5) * size[1],
            center[2] + (u[2]! - 0.5) * size[2] + 0.1 * Math.sin(film * 1.3 + bob * 2) + puff,
          ];
          const dist = Math.hypot(p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]);
          if (dist < 1.6) continue;
          // 到盒子边上缩没
          const edge = Math.min(...u.map((v) => Math.min(v, 1 - v)));
          const s = Math.max(lerp(grain[0], grain[1], r(6) ** 2), minPixels * pixelAt(cam, dist)) * clamp01(edge * 9);
          put(p, s, flake ? white : r(7) > 0.55 ? red : dark);
        }
      }}
    />
  );
};

export type EyePair = {
  /** 两眼中间那一点 */
  at: V3;
  /** 一只眼多宽（米） */
  size: number;
  /** 两眼相隔几个眼宽，默认 2.2 */
  gap?: number;
  /** 眼角往里压几度，正 = 凶 */
  slant?: number;
  /** 眼高是宽的几倍 */
  open?: number;
  /** 朝哪看，同雪傀儡的 yaw */
  yaw?: number;
};
/** 一片黑暗里撒一批眼睛：box 是 [x0, x1, y0, y1, z0, z1]。互相不挨着，远的不会更小（真比例，靠距离变小） */
export const scatterEyes = (box: readonly [number, number, number, number, number, number], count: number, seed = 1): EyePair[] => {
  const out: EyePair[] = [];
  for (let k = 0; out.length < count && k < count * 30; k++) {
    const r = (n: number) => hash2(k, seed * 71, n);
    const at: V3 = [lerp(box[0], box[1], r(1)), lerp(box[2], box[3], r(2)), lerp(box[4], box[5], r(3) ** 1.4)];
    if (out.some((e) => Math.hypot(e.at[0] - at[0], (e.at[2] - at[2]) * 1.6) < 1.1)) continue;
    out.push({ at, size: lerp(0.1, 0.2, r(4) ** 1.6), gap: lerp(1.8, 2.8, r(5)), slant: lerp(-4, 20, r(6)), open: lerp(0.5, 1, r(7)), yaw: (r(8) - 0.5) * 30 });
  }
  return out;
};
/** 眨眼：第几拍眨（小节内 0～3），眼皮 0 = 全闭、1 = 全睁。合得快、睁得慢一点，和重音一起 */
export const blinkAt = (film: number, onBeat = 1, everyBeats = 4) => {
  const f = mod(beatsAt(film) - onBeat, everyBeats);
  const before = everyBeats - f;
  if (before < 0.14) return before / 0.14;
  if (f < 0.12) return 0;
  return clamp01((f - 0.12) / 0.2);
};

export type DarkEyesProps = { pairs: readonly EyePair[]; film: number; /** 亮度，1 = 平常；泛光靠它 */ glow?: number; /** 眼皮 0～1，默认按拍一起眨 */ lid?: number; groove?: number; flip?: boolean; /** 第 i 双自己的戏：挪开几米、眼皮 0～1（不给就跟大家一起眨） */ act?: (i: number) => { move?: V3; lid?: number } };
export const DarkEyes: React.FC<DarkEyesProps> = ({ pairs, film, glow = 1, lid, groove = 1, flip = false, act }) => {
  const together = lid ?? blinkAt(film);
  const colors = useMemo(() => ({ rim: new THREE.Color(1.5, 0.04, 0.03), core: new THREE.Color(3.4, 0.55, 0.28), slit: new THREE.Color(0.05, 0, 0) }), []);
  const turn = new THREE.Quaternion(), euler = new THREE.Euler();
  return (
    <Swarm
      max={pairs.length * 6}
      kind="light"
      write={(put) => {
        pairs.forEach((pair, i) => {
          const own = act?.(i), shut = own?.lid ?? together, move = own?.move ?? [0, 0, 0];
          const late = 0.05 * hash2(i, 3);
          const s = sway(film, { delay: late, flip }) * groove, a = rad((pair.yaw ?? 0) + s * 3);
          const w = pair.size, h = Math.max(0.12, (pair.open ?? 0.8) * clamp01(shut * 1.2 - late * 2)) * w;
          if (shut < 0.04) return;
          const roll = rad(s * 9), gap = ((pair.gap ?? 2.2) * w) / 2;
          for (const side of [-1, 1]) {
            const [ox, oz] = [side * gap * Math.cos(roll), -side * gap * Math.sin(roll)];
            const p = [pair.at[0] + move[0] + ox * Math.cos(a) + s * 0.12, pair.at[1] + move[1] + ox * Math.sin(a), pair.at[2] + move[2] + oz];
            turn.setFromEuler(euler.set(0, rad(-side * (pair.slant ?? 8)) + roll, a, 'ZYX'));
            const lit = glow * (0.85 + 0.35 * beatPulse(film - late, 3.5));
            put(p, [w, 0.05, h], colors.rim.clone().multiplyScalar(lit), turn);
            if (h > w * 0.3) {
              const [fx, fy] = [0.03 * Math.sin(a), -0.03 * Math.cos(a)];
              put([p[0]! + fx - side * w * 0.1 * Math.cos(a), p[1]! + fy - side * w * 0.1 * Math.sin(a), p[2]!], [w * 0.42, 0.05, h * 0.62], colors.core.clone().multiplyScalar(lit), turn);
            }
          }
        });
      }}
    />
  );
};

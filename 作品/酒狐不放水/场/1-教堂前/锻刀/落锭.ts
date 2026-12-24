// 四个无尽锭从天上掉下来，一个个砸在神匠锻铸之砧的台面上，弹一下、躺平；界面一开又从台面上提起来，换成界面底下那一排（工具台.tsx 接着画）。
// 纯函数：时间进、位置出。锻冶场的机位也在这里，二维那排锭要照它算从屏幕哪里提起来。
import * as THREE from 'three';
import { fovToLens, type Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInOutCubic, easeOutCubic, lerp, lerpV, mulberry32, rad } from '@engine/core/数学.ts';
import { makeCamera, projectToPicture } from '@engine/core/three换算.ts';
import { Glow } from '@库/特效/光片项.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { level } from '../../../地点/基地/布局.ts';
import { barAt as b } from '../../../配乐/雨爱.ts';
import { landAt, openAt, smithyAt } from './时刻.ts';

export const floor = level.court + 1;
/** 锻铸之砧占的那一格（场景坐标，x 东、y 北、z 上） */
export const table: V3 = [19.5, 9.5, floor];
const top = floor + 1;

// ── 锭 ──
/** 镜头从西南往东北看：画面的右、上在台面上各是哪个方向 */
const right: V3 = [Math.SQRT1_2, -Math.SQRT1_2, 0], ahead: V3 = [Math.SQRT1_2, Math.SQRT1_2, 0];
/** 躺在台面上的位置（离正中往右、往里多远）和歪几度：图案正对着镜头，躺平了也看得出是锭 */
const layout = [[-0.27, 0.13, 7], [0.24, 0.2, -9], [-0.2, -0.24, -5], [0.3, -0.16, 11]] as const;
const seats = layout.map(([x, y, turn]) => [right[0] * x + ahead[0] * y, right[1] * x + ahead[1] * y, turn - 45] as const);
/** 一个锭多大（格）；厚是原来一像素的几倍 */
const ingotSize = 0.5;
export const ingotThick = 3.4;
/** 从多高掉下来、掉多久 */
const height = 2.6, fallSec = 0.24;
/** 又从台面上提起来：从几时到界面弹开 */
const liftFrom = openAt - 0.13;
export type IngotPose = { at: V3; turn: THREE.Quaternion; size: number };
const spin = new THREE.Quaternion(), yaw = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1);
export const ingotPose = (i: number, t: number): IngotPose | null => {
  const age = t - landAt[i]!, [dx, dy, turn] = seats[i]!;
  if (age < -fallSec || t >= openAt) return null;
  const k = clamp01((age + fallSec) / fallSec), lift = easeInOutCubic((t - liftFrom) / (openAt - liftFrom));
  // 弹两下，一下比一下矮
  const bounce = age <= 0 ? 0 : age < 0.13 ? 0.17 * Math.sin((Math.PI * age) / 0.13) : age < 0.2 ? 0.05 * Math.sin((Math.PI * (age - 0.13)) / 0.07) : 0;
  const tumble = age < 0 ? (1 - k) * 5.2 : age < 0.13 ? 0.5 * Math.sin((Math.PI * age) / 0.13) : 0;
  // 掉的时候翻着跟头，提起来的时候面朝镜头立起来
  spin.setFromAxisAngle(new THREE.Vector3(...right), tumble + 1.05 * lift);
  yaw.setFromAxisAngle(up, rad(turn) + (age < 0 ? (1 - k) * 2 : 0));
  return { at: [table[0] + dx, table[1] + dy, top + (ingotSize * ingotThick) / 32 + 0.004 + height * (1 - k * k) + bounce + (0.5 + 1.1 * layout[i]![1]) * lift], turn: spin.clone().multiply(yaw), size: ingotSize };
};
/** 刚砸下来那几下合起来的劲：砧子一沉、炉火一亮、镜头一抖 */
export const landing = (t: number, decay = 13) => landAt.reduce((sum, at, i) => sum + (t >= at ? Math.exp(-(t - at) * decay) * (i === 3 ? 1.5 : 1) : 0), 0);

const wheel = new THREE.Color();
const hue = (h: number): Rgb => { wheel.setHSL(h - Math.floor(h), 0.95, 0.62); return [wheel.r, wheel.g, wheel.b]; };
/** 掉下来拖的光、砸中那一下的亮、贴着台面荡开的一圈、迸起来又落下去的火星 */
export const landingGlows = (t: number): Glow[] => {
  const out: Glow[] = [];
  landAt.forEach((at, i) => {
    const age = t - at, [dx, dy] = seats[i]!, heavy = i === 3 ? 1.35 : 1, hit: V3 = [table[0] + dx, table[1] + dy, top + 0.03];
    if (age > -fallSec && age < 0.1) {
      const z = top + 0.05 + height * (1 - clamp01((age + fallSec) / fallSec) ** 2), fade = age > 0 ? 1 - age / 0.1 : 1;
      out.push(new Glow([hit[0], hit[1], z + 1.3], [hit[0], hit[1], z], 0.1, hue(0.55 + 0.12 * i), 0.4 * fade), new Glow([hit[0], hit[1], z + 0.8], [hit[0], hit[1], z], 0.022, [0.95, 0.98, 1], 0.9 * fade, 0.6));
    }
    if (age < 0 || age > 0.75) return;
    out.push(new Glow(hit, undefined, 0.62 * heavy, hue(0.55 + 0.12 * i), 0.7 * Math.exp(-age * 12), 0.2, 1.2), new Glow(hit, undefined, 0.16 * heavy, [1, 1, 1], 1.1 * Math.exp(-age * 24), 0.8, 0.5));
    if (age < 0.26) {
      const r = lerp(0.12, 0.95 * heavy, easeOutCubic(age / 0.26)), w = 0.03 * (1 - age / 0.26) + 0.004;
      // 每截两头缩进半个圆头，接起来才不起珠子
      for (let k = 0; k < 40; k++) { const gap = (0.55 * w) / r, a = (k / 40) * 2 * Math.PI + gap, c = ((k + 1) / 40) * 2 * Math.PI - gap; out.push(new Glow([hit[0] + r * Math.cos(a), hit[1] + r * Math.sin(a), hit[2]], [hit[0] + r * Math.cos(c), hit[1] + r * Math.sin(c), hit[2]], w, hue(k / 40 + 0.1 * i), 0.9 * (1 - age / 0.26), 0.3)); }
    }
    const rand = mulberry32(2600 + i);
    for (let k = 0; k < Math.round(64 * heavy); k++) {
      const a = rand() * 2 * Math.PI, flat = 0.7 + 2.9 * rand() ** 1.5, rise = 1 + 3.6 * rand(), life = 0.24 + 0.48 * rand(), w = 0.005 + 0.011 * rand(), color: Rgb = k % 3 ? hue(rand()) : [1, 0.8, 0.45];
      if (age > life) continue;
      const go = (s: number): V3 => { const far = (flat * (1 - Math.exp(-3 * s))) / 3; return [hit[0] + Math.cos(a) * far, hit[1] + Math.sin(a) * far, hit[2] + Math.max(0, rise * s - 7.5 * s * s)]; };
      out.push(new Glow(go(Math.max(0, age - 0.022)), go(age), w, color, 1.3 * (1 - age / life) ** 0.7, 0.45));
    }
  });
  return out;
};

// ── 机位 ──
const cam = (pos: V3, tgt: V3, fov: number, roll = 0): Cam => ({ pos, tgt, lens: fovToLens(fov, 16 / 9), roll });
/** 先蹲在砧子跟前，砸一下抖一下；第四下砸完往后退，退到界面后面那个位置：前面是锻铸之砧，后面是烧着的冶炼炉和浇铸台 */
export const rigAt = (t: number): Cam => {
  const near = clamp01((t - smithyAt) / (landAt[3] - smithyAt)), back = easeInOutCubic((t - b(26, 0.3)) / 0.62), push = easeInOutCubic((t - openAt) / 0.6);
  const settled = lerpV([16.9, 7, floor + 1.95] as V3, [17.55, 7.5, floor + 1.6] as V3, push), aim = lerpV([20, 9.5, floor + 1] as V3, [20.2, 9.6, floor + 1.05] as V3, push);
  const close = lerpV([17.8, 7.8, floor + 2.42] as V3, [18.02, 8.02, floor + 2.3] as V3, near), look = lerpV([19.62, 9.62, floor + 1.22] as V3, [19.56, 9.56, floor + 1.06] as V3, near);
  const jolt = 0.02 * landing(t, 15), shake: V3 = [jolt * Math.sin(t * 131), jolt * Math.sin(t * 157 + 1), -0.9 * jolt * Math.cos(t * 97)];
  const pos = lerpV(close, settled, back), tgt = lerpV(look, aim, back);
  return cam([pos[0]! + shake[0], pos[1]! + shake[1], pos[2]! + shake[2]], [tgt[0]! + 0.5 * shake[0], tgt[1]! + 0.5 * shake[1], tgt[2]! + shake[2]], lerp(40, 48, back));
};
/** 界面弹开那一刻，第 i 个锭在画面上哪里（1280×720）、多大 */
export const liftedSpots = [0, 1, 2, 3].map((i) => {
  const eye = makeCamera(rigAt(openAt), 1280, 720), pose = ingotPose(i, openAt - 1e-4)!, at = projectToPicture(eye, pose.at, 1280, 720), edge = projectToPicture(eye, [pose.at[0], pose.at[1], pose.at[2] + ingotSize], 1280, 720);
  return { x: at.x, y: at.y, size: Math.abs(edge.y - at.y) };
});

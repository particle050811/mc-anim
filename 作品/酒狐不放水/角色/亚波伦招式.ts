// 亚波伦近身的招式（纯数据、纯函数）：架刀、抡杖、戳、推、拄地召柱子、背后的蛛腿……共用的演出系统只有悬停、施法、躲这些，近身的都在这里摆，盖在它给的姿势上面。
// 角度照这个模型（库/角色/亚波伦/说明.md）：腿、手臂 x 负 = 往前抬；UpBody、Head x 正 = 往前低；右臂 z 正 = 往外抬，左臂 z 负 = 往外抬。
import { clamp01, easeOutQuad, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';

export type HerPose = Readonly<Record<string, BonePose>>;
const arm = (x: number, y: number, z: number, elbow: number, hand: readonly [number, number, number] = [0, 70, 0]): HerPose => ({ RightArm: { rot: [x, y, z] }, RightForeArm: { rot: [elbow, 0, 0] }, RightHand: { rot: [...hand] } });
const left = (x: number, y: number, z: number, elbow: number): HerPose => ({ LeftArm: { rot: [x, y, z] }, LeftForeArm: { rot: [elbow, 0, 0] } });
const body = (x: number, y: number, z = 0): HerPose => ({ UpBody: { rot: [x, y, z] } });
export const herPoses = {
  /** 横杖架住砍过来的刀 */
  block: { ...arm(-70, 30, 0, -40), ...left(-70, -20, 0, -30), ...body(4, 0) },
  /** 横抡：杖拉到右后，抡过身前 */
  sweepWind: { ...arm(-30, -40, 60, -20), ...left(-20, 0, -30, -30), ...body(0, -45) },
  sweepEnd: { ...arm(-70, 50, -10, -5), ...left(20, 0, -50, -20), ...body(6, 50) },
  /** 抡圆了往下砸 */
  slamWind: { ...arm(-165, 10, 10, -30), ...left(-150, 0, -10, -30), ...body(-16, 0) },
  slamEnd: { ...arm(-50, 0, 0, 0), ...left(-40, 0, -10, -10), ...body(34, 0) },
  /** 杖尾往前一戳 */
  butt: { ...arm(-80, 20, 0, -10), ...left(10, 0, -40, -20), ...body(8, -30) },
  /** 左手往前一推，气浪出去 */
  push: { ...arm(20, 0, 40, -30), ...left(-92, 0, 0, 0), ...body(6, 30) },
  /** 杖尾拄地，柱子从地里顶出来 */
  stomp: { ...arm(-40, 0, 20, -60), ...left(-20, 0, -60, -30), ...body(10, 0) },
  /** 左手抬起来打个响指 */
  snap: { ...arm(10, 0, 40, -30), ...left(-120, 0, -20, -60), ...body(0, -10) },
  /** 两手摊开 */
  spread: { ...arm(-20, 0, 80, -10), ...left(-20, 0, -80, -10), ...body(-8, 0) },
  /** 掸掸肩膀上的灰 */
  dust: { ...arm(10, 0, 30, -30), ...left(-60, 40, 20, -110), ...body(2, 8) },
  /** 低头瞥一眼 */
  glance: { ...body(4, 0), Head: { rot: [26, 10, 0] } },
  /** 冲对面勾勾手指 */
  beckon: { ...arm(10, 0, 40, -30), ...left(-84, 0, -6, -20), ...body(-4, 16) },
  /** 挨刀往后仰 */
  reel: { ...arm(-30, 0, 70, -20), ...left(-40, 0, -70, -20), ...body(-34, 10), Head: { rot: [-20, 0, 0] } },
  /** 背后的蛛腿往前刺、合拢挡在身前 */
  legStab: { ...body(10, 0) },
  legShield: { ...body(6, 0) },
} as const satisfies Record<string, HerPose>;
export type HerPoseName = keyof typeof herPoses;

/** free 是交还给演出系统：按正常悬停、施法来 */
export type HerKey = { t: number; pose: HerPoseName | HerPose | ((t: number) => HerPose) | 'free'; ease?: 'inOut' | 'linear' | 'snap' | 'out' };
const eases = { inOut: smoothstep01, linear: (x: number) => x, snap: (x: number) => 1 - (1 - x) ** 4, out: easeOutQuad } as const;
/** 给动作的钟和演出系统这一刻的骨骼，返回盖上招式以后的骨骼 */
export const herTrack = (keys: readonly HerKey[]) => (t: number, base: HerPose): HerPose => {
  let i = -1;
  while (i + 1 < keys.length && keys[i + 1]!.t <= t) i++;
  if (i < 0) return base;
  const at = (p: HerKey['pose']): HerPose => (p === 'free' ? base : typeof p === 'string' ? herPoses[p] : typeof p === 'function' ? p(t) : p);
  const now = keys[i]!, next = keys[i + 1], a = at(now.pose), c = next ? at(next.pose) : a, k = next ? eases[next.ease ?? 'inOut'](clamp01((t - now.t) / Math.max(1e-6, next.t - now.t))) : 0;
  const out: Record<string, BonePose> = { ...base };
  for (const bone of new Set([...Object.keys(a), ...Object.keys(c)])) {
    const rest = base[bone]?.rot ?? [0, 0, 0], p = a[bone]?.rot ?? rest, q = c[bone]?.rot ?? rest;
    out[bone] = { ...base[bone], rot: [0, 1, 2].map((j) => lerp(p[j]!, q[j]!, k)) };
  }
  return out;
};

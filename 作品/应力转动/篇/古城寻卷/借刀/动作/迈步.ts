// 迈步：腿照脚底在世界里的位置反解，脚撑地时钉在那一点、换脚时抬起来走一段弧。起跑、急停、落地以后走到箱前用：
// 关键帧直接插腿的角，脚会贴着地滑（anim verify pose 的脚滑看的就是脚底这一点），起跑、急停一帧换姿势、落地倒着滑都是脚和身子对不上（用户 12-05 要方块人像真人）。
// 身子（髋正下方那一点、朝向、前倾、髋离地多高）由编排给，腿按 ground 0 摆（loc 的 z = 地面 + 髋高 − 12 像素），同 库/角色/疾跑.ts 的 sprintPose，两者能直接混。纯函数。
import { clamp, clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { footIK } from '@库/角色/疾跑.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';

const D2R = Math.PI / 180;

/** 身子：loc 的 xy 是髋正下方那一点、z 是地面高；hipPx 是髋离地面多高（像素，两腿伸直 12） */
export type Body = { loc: readonly number[]; yaw: number; pitch: number; hipPx: number };

/** 骨架.tsx 的髋高（像素）：ground 1 时伸得更低的那只脚贴地（同 库/角色/着地.ts 里没导出的 hipHeightPx） */
export const hipPxOf = (p: FigurePose) => {
  const reach = (a: number, knee: number) => 6 * Math.cos((a + p.pitch) * D2R) + 6 * Math.cos((a + p.pitch - knee) * D2R);
  return 12 + (p.ground ?? 1) * (Math.max(3, reach(p.legR, p.kneeR ?? 0), reach(p.legL, p.kneeL ?? 0)) - 12);
};

/** 一个姿势的身子（地面高 groundZ）：ground 1 的按骨架算髋高，和 placeFeet 摆出来的 ground 0 姿势接得上 */
export const bodyOf = (p: FigurePose, groundZ: number, height = 1.875): Body => ({
  loc: [p.loc[0]!, p.loc[1]!, groundZ],
  yaw: p.yaw ?? 0,
  pitch: p.pitch,
  hipPx: (p.ground ?? 1) > 0 ? hipPxOf(p) : 12 + ((p.loc[2]! - groundZ) * 32) / height,
});

/**
 * 一条腿把脚底（小腿方盒底面中心，同 着地.ts 的 pointAt）放到 sole（场景坐标）：大腿角、膝弯（往后折）、roll（正 = 往中线收）。
 * 照 骨架.tsx 那串变换倒推：髋关节在髋中心左右 2 像素，腿先抬（绕 X）、再侧摆（绕 Y），整个再以髋为轴前倾。够不着就伸直了指过去
 */
export const legTo = (b: Body, side: 'R' | 'L', sole: readonly number[], height = 1.875) => {
  const k = height / 32;
  const s = side === 'R' ? 1 : -1;
  const [c, sn] = [Math.cos(b.yaw * D2R), Math.sin(b.yaw * D2R)];
  // 髋关节到脚底（世界，格）→ 身子坐标（右、前、上；像素）
  const wx = sole[0]! - (b.loc[0]! + c * 2 * s * k);
  const wy = sole[1]! - (b.loc[1]! + sn * 2 * s * k);
  const x = (wx * c + wy * sn) / k;
  const y = (-wx * sn + wy * c) / k;
  const z = (sole[2]! - b.loc[2]!) / k - b.hipPx;
  // 扣掉前倾
  const [cp, sp] = [Math.cos(b.pitch * D2R), Math.sin(b.pitch * D2R)];
  const fwd = y * cp + z * sp;
  const up = -y * sp + z * cp;
  const { thigh, knee } = footIK(fwd, Math.hypot(x, up));
  return { leg: thigh, knee, roll: (Math.atan2(-x, -up) / D2R) * s };
};

/**
 * 两条腿按脚底摆好：别的关节照 base，腿、位置、朝向、前倾换掉。有一只脚踩在地上（离地 1 厘米以内）就 ground 1、loc 在地上，骨架自己让那只脚贴地；
 * 两脚都离地就 ground 0、loc 的 z 换成髋高。脚撑着地还要 ground 1：戏/全场.ts 去突跳时前后几帧都腾空（ground 0）才平滑前倾，前倾一平滑撑地的脚就被带着挪
 */
export const placeFeet = (base: FigurePose, b: Body, soleR: readonly number[], soleL: readonly number[], height = 1.875): FigurePose => {
  const r = legTo(b, 'R', soleR, height);
  const l = legTo(b, 'L', soleL, height);
  const planted = Math.min(soleR[2]!, soleL[2]!) - b.loc[2]! < 0.01;
  return {
    ...base,
    loc: [b.loc[0]!, b.loc[1]!, planted ? b.loc[2]! : b.loc[2]! + ((b.hipPx - 12) * height) / 32],
    yaw: b.yaw,
    pitch: b.pitch,
    squash: 1,
    ground: planted ? 1 : 0,
    legR: r.leg, kneeR: r.knee, legRRoll: r.roll, legRYaw: 0,
    legL: l.leg, kneeL: l.knee, legLRoll: l.roll, legLYaw: 0,
  };
};

/** 一只脚的一段撑地：t0～t1 钉在 at（场景坐标，z 是脚底高）；给了 slide 就是铲地滑，t 秒时脚底在 slide(t)；lift 是迈到这一段那一步抬多高（不给用 footPath 的） */
export type Plant = { t0: number; t1: number; at: readonly number[]; slide?: (t: number) => readonly number[]; lift?: number };
/**
 * 一只脚的路线：撑地那几段钉住，段与段之间抬起来走一段弧，最高抬 lift 格；抬、放各占两成半、至少两帧（一帧就抬满、放平，膝盖一帧抽一下）。
 * 抬起的头半截不平挪、放下的末半截已挪完：贴着地（离地 0.12 格以内）平挪的那几帧体检算脚滑。
 * 给了 carrier（身子 t 秒时的位置）：脚相对身子从起脚那一刻的位置挪到落脚那一刻的位置，身子跑得快也不会前半截落在身后越拖越远、后半截一下甩上来；
 * 起脚、落脚那一头渐回地上两点间的直线（脚是停着离地、停着落地的），落进铲地滑的那头一路跟着身子落地接着滑（落地前脚停住、身子照走，体检算脚滑）。
 * 第一段之前停在第一段、最后一段之后停在最后一段
 */
export const footPath = (plants: readonly Plant[], lift = 0.15, carrier?: (t: number) => readonly number[]) => (t: number): number[] => {
  const at = (p: Plant, x: number): number[] => [...(p.slide ? p.slide(Math.min(p.t1, Math.max(p.t0, x))) : p.at)];
  if (t <= plants[0]!.t1) return at(plants[0]!, t);
  for (let i = 1; i < plants.length; i++) {
    const [a, b] = [plants[i - 1]!, plants[i]!];
    if (t < b.t0) {
      const dur = Math.max(1e-6, b.t0 - a.t1);
      const u = clamp01((t - a.t1) / dur);
      const [p, q] = [at(a, a.t1), at(b, b.t0)];
      // 抬、放各占 ramp：一般两成半，一步很快时至少两帧（0.035 秒），最多四成半
      const ramp = clamp(0.035 / dur, 0.25, 0.45);
      const w = smoothstep01(clamp01((u - ramp / 2) / (1 - ramp)));
      const z = lerp(p[2]!, q[2]!, w) + (b.lift ?? lift) * smoothstep01(clamp01(u / ramp)) * smoothstep01(clamp01((1 - u) / ramp));
      if (!carrier) return [lerp(p[0]!, q[0]!, w), lerp(p[1]!, q[1]!, w), z];
      const e = smoothstep01(clamp01((u - 0.1) / 0.25)) * (b.slide ? 1 : smoothstep01(clamp01((0.9 - u) / 0.25)));
      const [c0, c, c1] = [carrier(a.t1), carrier(t), carrier(b.t0)];
      const xy = [0, 1].map((k) => lerp(lerp(p[k]!, q[k]!, w), c[k]! + p[k]! - c0[k]! + w * (q[k]! - c1[k]! - p[k]! + c0[k]!), e));
      return [xy[0]!, xy[1]!, z];
    }
    if (t <= b.t1) return at(b, t);
  }
  return at(plants[plants.length - 1]!, t);
};

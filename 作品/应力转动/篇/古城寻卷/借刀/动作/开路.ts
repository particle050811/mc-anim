// 强者冲撞开路（用户 12-01：「强者不绕方块，直接撞碎方块」）：给一条身子走的路线，生成方块崩碎的胶囊 BreakDef，路上的墙在身子前沿撞上它的那一刻碎。纯函数，戏/*.ts 能用。
// 崩碎计划（库/特效/方块崩碎计划.ts）里胶囊碎一格的时刻 = 胶囊中心走到这一格（投到路线上）的时刻；身子中心走到时前沿早已插进墙里 radius + 半格，
// 所以整条胶囊顺着走的方向往前挪 radius + 0.5 格（再提前 leadSec 秒），碎的时刻就落在前沿碰到格面那一刻。代价是终点前方会多碎 radius 格（胶囊的圆头）：要刚好停在墙里就把 to 往回收 radius。
// 撞上的时刻（补打中、声音）用 古城戏台/古城碰撞.ts 的 routeContacts 按方块算。
import type { V3 } from '@engine/core/坐标.ts';
import { add3, dist3, norm3, scale3, sub3 } from './关键帧.ts';
import type { BreakDef } from '../戏/类型.ts';

/** 脚底从 from 匀速走到 to（场景坐标，动作秒 t0 → t1）；身子截面宽 2·radius、高 height（监守者 0.45～0.6、2.9，人 0.3～0.4、1.8） */
export type ChargeRoute = { from: V3; to: V3; t0: number; t1: number; radius: number; height: number };
export type ChargeLook = {
  seed: number;
  push?: V3;
  maxDebris?: number;
  /** 比前沿碰上再早碎多少秒（默认一帧 1/60，免得身子先插进墙一帧） */
  leadSec?: number;
  /** 'mountain' 是爆墙级（库/特效/方块崩碎预设.ts 文件头）：洞比身子大一圈、锯齿边、洞口压斜方块与金色亮线；默认 'normal' 兼容旧段 */
  tier?: 'normal' | 'mountain';
  /** mountain 档洞口半径、高度：不给是身子 radius + 0.6、height + 0.8，给大了也按这个收（爆墙级，用户 12-05 定） */
  breachRadius?: number;
  breachHeight?: number;
};

export const chargeBreaks = (route: ChargeRoute, look: ChargeLook): Extract<BreakDef, { kind: 'capsule' }> => {
  const len = dist3(route.from, route.to);
  const dir = len > 1e-6 ? norm3(sub3(route.to, route.from)) : ([0, 0, 0] as V3);
  const speed = len / Math.max(1e-6, route.t1 - route.t0);
  const isMountain = look.tier === 'mountain';
  const radius = isMountain ? Math.min(look.breachRadius ?? Infinity, route.radius + 0.6) : route.radius;
  const height = isMountain ? Math.min(look.breachHeight ?? Infinity, route.height + 0.8) : route.height;
  const lead = len > 1e-6 ? route.radius + 0.5 + speed * (look.leadSec ?? 1 / 60) : 0;
  // 胶囊中心在身子中心（脚底往上半个高度），截面的底贴齐脚底：脚下地板格不碎
  const lift: V3 = [0, 0, height / 2];
  return {
    t: route.t0,
    kind: 'capsule',
    from: add3(add3(route.from, lift), scale3(dir, lead)),
    to: add3(add3(route.to, lift), scale3(dir, lead)),
    t1: route.t1,
    radius,
    height,
    seed: look.seed,
    ...(isMountain ? { preset: 'wallBreach' as const } : {}),
    ...(look.push ? { push: look.push } : {}),
    ...(look.maxDebris !== undefined ? { maxDebris: look.maxDebris } : {}),
  };
};

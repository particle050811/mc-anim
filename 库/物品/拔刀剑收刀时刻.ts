// 拔刀剑精确收刀的纯数据定义与归一化进度曲线（不引 three、react，戏与时间线等纯模块可直接引用）。
// 完整四阶段：甩刀（血振）→ 回引找鞘口（迎刀、刀尖对准鞘口）→ 推刀入鞘（沿鞘弧滑入）→ 合锷「咔」与微回弹 → 松手鞘回腰。
import { clamp01, smoothstep01 } from '../../engine/core/数学.ts';

/** 合锷「咔」前的两段式推入：先滑进大部分刀身留出刀根与鎺稍顿，再短促发力一推磕上鞘口 */
export type SheathClickSnap = {
  /** 最后发力一推从入鞘进度的哪一比例开始（0～1，如 0.72 表示前 72% 时刻滑入、后 28% 短促发力合锷） */
  snapAt: number;
  /** 发力前滑到了全长几成（0～1，如 0.85 留出最后约 2～3 像素亮刃与金色鎺） */
  pauseFrac: number;
};

/** 合锷「咔」瞬间鞘身与右手的微小轴向回弹（MC 像素，沿鞘 +Z 往鞘尾方向） */
export type SheathClickRecoil = {
  /** 最大回弹位移（MC 像素，如 0.55） */
  px: number;
  /** 回弹衰减总时长（与 SheathTiming 同单位，如秒制下 0.12） */
  dur: number;
};

/** 迎刀几何微调（髋坐标系 MC 像素；不给则照 6-斩娜迦 默认值，保证已有段画面不变） */
export type SheathGeometry = {
  /** 迎刀时鞘口目标位置（默认 [-5.3, 4.4, 13.4]） */
  receiveMouth?: readonly [number, number, number];
  /** 刀尖落进鞘口那一刻右手握持点（默认 [12.5, 6.5, 19.5]） */
  tipInGrip?: readonly [number, number, number];
  /** 迎刀时沿鞘轴向鞘尾回抽的距离（默认 1.5） */
  pullBack?: number;
  /** 左手扶鞘位置（鞘本地 [x, y, z]，默认 [0, 0.8, 3.3]） */
  holdLocal?: readonly [number, number, number];
  /** 入鞘末段右手顺刀柄向柄头滑动上限（默认 3.3） */
  maxGripSlide?: number;
};

/**
 * 收刀约束时刻表（单位由调用方 perSec 定，新代码统一用秒 perSec = 1；6-斩娜迦 旧代码按 1/24 秒格传 perSec = 24）：
 * - start：刀从甩刀收势交由鞘约束引导的起点；
 * - sheathStart（可选）：左手更早开始扶鞘迎刀的时刻（默认同 start；早于 start 时可在甩刀同时迎鞘）；
 * - side（可选）：刀先横在身体右侧停一下的起止（6-斩娜迦 新版用）；
 * - tipIn：刀尖精准落进鞘口、刀弧与鞘弧重合；
 * - sheathed：护手严丝合缝贴住鞘口（「咔」，与收刀音效对齐）；
 * - release：右手松开、鞘连着刀转回左腰挂法的起止。
 */
export type SheathTiming = {
  start: number;
  sheathStart?: number;
  side?: [number, number];
  tipIn: number;
  sheathed: number;
  release: [number, number];
  /** 找鞘口那一段握持点二次贝塞尔的鼓出向量（髋坐标系像素；不给按默认 [3, 6, 0]） */
  bulge?: readonly [number, number, number];
  /** 找鞘口那一段刀尖朝向经过的中间方向（髋坐标系；不给按默认 [0, 1, 0]） */
  via?: readonly [number, number, number];
  /** 两段式推入与最后短促发力合锷（不给则单段 smoothstep01，保持 6-斩娜迦 原样） */
  clickSnap?: SheathClickSnap;
  /** 合锷「咔」后鞘身沿轴向后的微小回弹（不给则无回弹，保持 6-斩娜迦 原样） */
  clickRecoil?: SheathClickRecoil;
  /** 迎刀几何微调（不给则按 6-斩娜迦 默认值） */
  geometry?: SheathGeometry;
};

export type SheathPhase = 'before' | 'prepare' | 'align' | 'insert' | 'hold' | 'return' | 'after';

/** 入鞘阶段（tipIn → sheathed）的归一化滑入进度（0 = 刀尖刚进鞘口，1 = 护手贴死鞘口） */
export const sheathInsertProgress = (u: number, clickSnap?: SheathClickSnap): number => {
  const c = clamp01(u);
  if (!clickSnap) return smoothstep01(c);
  const { snapAt, pauseFrac } = clickSnap;
  if (c <= snapAt) {
    // 前段匀减速滑进大半刀身，到刀根留出金色鎺微微一顿，制造合锷前的张力
    const t = snapAt > 0 ? c / snapAt : 1;
    return pauseFrac * (1 - (1 - t) ** 2.2);
  }
  // 后段短促加速一推，最高速正好撞在 c = 1（护手磕上鞘口「咔」）
  const t = snapAt < 1 ? (c - snapAt) / (1 - snapAt) : 1;
  return pauseFrac + (1 - pauseFrac) * (t * t);
};

/** 合锷「咔」后经过 elapsed（与 timing 同单位）时，鞘沿自身 +Z 轴向后的微小回弹位移（MC 像素） */
export const sheathRecoilOffset = (elapsed: number, recoil?: SheathClickRecoil): number => {
  if (!recoil || elapsed <= 0 || elapsed >= recoil.dur) return 0;
  const u = elapsed / recoil.dur;
  // 起跳极快（1～2 帧到峰值）、随后干脆阻尼归零，手感像护手磕实鲤口的瞬间反震
  return recoil.px * Math.sin(Math.PI * Math.pow(u, 0.55)) * (1 - u);
};

/** 当前时刻落在收刀的哪一阶段（便于测试与编排核对） */
export const sheathPhaseAt = (t: number, timing: SheathTiming): SheathPhase => {
  const sStart = timing.sheathStart ?? timing.start;
  if (t <= sStart) return 'before';
  if (t < timing.start) return 'prepare';
  if (t < timing.tipIn) return 'align';
  if (t < timing.sheathed) return 'insert';
  if (t < timing.release[0]) return 'hold';
  if (t < timing.release[1]) return 'return';
  return 'after';
};

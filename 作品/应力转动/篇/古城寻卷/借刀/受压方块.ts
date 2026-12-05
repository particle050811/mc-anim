// 古城借刀各段的受压倾斜方块与原版挖掘裂纹汇总（库/特效/受压方块计划.ts）：
// 1. 收集各段戏里显式配置的 pressedBlocks（如 6-追兵落城 915 帧 11364 同款连块地壳）；
// 2. 自动将全片 14 段 env 里的重落地（landing）、砸地（smash）与强者重脚印（steps strong）推导为 MC 风格连块压斜方块 / 原版 destroy_stage 表面裂纹，
//    配合 借刀/环境.ts 默认关闭 2D 黑条纹，实现全片 40+ 处黑条纹一键清零替换而无需逐段改戏；
// 3. 复用 借刀/崩碎.ts 硬保护区（isProtectedBlock）硬锁所有箱子、尖啸体、感测体及下方承托柱，同时避让 SlamGround 挪走格、已碎格及爆山 rimTilt 格。
import { clamp } from '@engine/core/数学.ts';
import {
  planPressedBlocks,
  pressedHideBoxes,
  pressedHideBoxesAt,
  type PressedBlockWorld,
  type PressedImpact,
} from '@库/特效/受压方块计划.ts';
import { actionAreaBlocks, actionAreaOrigin } from '../../../地点/古城4x/动作区方块.ts';
import { slamHideBlocks } from '../边城砸地/震地.tsx';
import { isProtectedBlock, storyBreakPlan } from './崩碎.ts';
import { segmentPlan } from './时钟.ts';
import { allWool, beats, storyOf } from './戏/全场.ts';

const [ox, oy, oz] = actionAreaOrigin;
const grid = actionAreaBlocks();

// 剧情中李樱铺设的羊毛格及其正下方承托格：防止下方地砖翻起穿插进白羊毛或令站立羊毛悬空
const woolSupportKeys = new Set<string>();
for (const w of allWool) {
  const [wx, wy, wz] = w.cell;
  woolSupportKeys.add(`${wx},${wy},${wz}`);
  woolSupportKeys.add(`${wx},${wy - 1},${wz}`);
}

// 把 SlamGround 挪走的藏格盒还原成游戏整数格集合，避免受压方块重复选取已挪空原位
const slamRemovedKeys = new Set<string>();
for (const b of slamHideBlocks) {
  const gx = Math.floor((b[0]! + b[3]!) * 0.5 + ox);
  const gz = Math.floor(oz - (b[1]! + b[4]!) * 0.5);
  const gy = Math.floor((b[2]! + b[5]!) * 0.5 + oy);
  slamRemovedKeys.add(`${gx},${gy},${gz}`);
}

// 已被第 7 条爆山底座 rimTilt 接管压斜的格（key → 最早接管故事秒），避免与本组件重复藏格重影
const rimTiltedSec = new Map<string, number>();
for (const tc of storyBreakPlan.tiltedCells ?? []) {
  const k = `${tc.game[0]},${tc.game[1]},${tc.game[2]}`;
  const prev = rimTiltedSec.get(k);
  if (prev === undefined || tc.sec < prev) rimTiltedSec.set(k, tc.sec);
}

const world: PressedBlockWorld = {
  grid,
  origin: actionAreaOrigin,
  // 硬保护所有剧情箱子、尖啸体、感测体及其下方承托柱，以及剧情羊毛与承托格，绝不翻起也不藏格
  protect: (gx, gy, gz) => isProtectedBlock(gx, gy, gz) || woolSupportKeys.has(`${gx},${gy},${gz}`),
  // 跳过 SlamGround 已挪走格、本次冲击当时及之前已碎格、或已被爆山 rimTilt 接管的格；
  // 后续较晚段落（如 7-撤）才炸到的格照常先压斜，到 vanishAt 那一刻自动隐藏交棒给方块崩碎
  exclude: (gx, gy, gz, sec) => {
    const k = `${gx},${gy},${gz}`;
    if (slamRemovedKeys.has(k)) return true;
    const tiltSec = rimTiltedSec.get(k);
    if (tiltSec !== undefined && tiltSec <= sec + 0.5) return true;
    const idx = grid.indexOf(gx, gy, gz);
    if (idx < 0) return false;
    const brokenSec = storyBreakPlan.breakSecOf.get(idx);
    return brokenSec !== undefined && brokenSec <= sec + 0.5;
  },
  vanishAt: (gx, gy, gz) => {
    const idx = grid.indexOf(gx, gy, gz);
    const brokenSec = idx >= 0 ? (storyBreakPlan.breakSecOf.get(idx) ?? Infinity) : Infinity;
    const tiltSec = rimTiltedSec.get(`${gx},${gy},${gz}`) ?? Infinity;
    return Math.min(brokenSec, tiltSec);
  },
};

// 1. 显式手配的 pressedBlocks（优先级最高）
const explicitImpacts: PressedImpact[] = segmentPlan.flatMap((s) =>
  (beats[s.key].pressedBlocks ?? []).map(({ t, ...rest }): PressedImpact => ({
    ...rest,
    sec: storyOf(s.key, t),
  })),
);

const coveredByExplicit = (at: readonly [number, number, number], sec: number): boolean =>
  explicitImpacts.some(
    (ex) =>
      Math.hypot(ex.at[0] - at[0], ex.at[1] - at[1]) < 2.5 &&
      Math.abs(ex.at[2] - at[2]) < 1.2 &&
      sec >= ex.sec - 0.5 &&
      sec <= ex.sec + 3.5,
  );

// 2. 自动把古城各段 env 里的 landing / smash / steps(strong) 推导为 MC 风格受压倾斜方块与原版裂纹
const derivedImpacts: PressedImpact[] = [];
for (const s of segmentPlan) {
  const env = beats[s.key].env ?? [];
  for (const e of env) {
    if (e.kind === 'landing') {
      const sec = storyOf(s.key, e.t);
      if (coveredByExplicit(e.at, sec)) continue;
      const str = e.strength ?? 1;
      if (str >= 1.3) {
        const radius = clamp(1.8 + 0.9 * str, 2.4, 3.8);
        derivedImpacts.push({
          sec,
          at: e.at,
          radius,
          crackRadius: radius + 1.6,
          strength: str,
          clusterMode: 'slab',
          clusterSizeRange: [2, 5],
          keepCenterStandable: true,
          popSec: 0.14,
          tiltRangeDeg: [18, 35],
          reliefScale: 0.92,
          crackStageRange: [3, 7],
          wedgeCount: 5,
          seed: e.seed * 17 + 3,
        });
      } else if (str >= 0.75) {
        const radius = clamp(1.3 + 0.7 * str, 1.8, 2.5);
        derivedImpacts.push({
          sec,
          at: e.at,
          radius,
          crackRadius: radius + 1.2,
          strength: str,
          clusterMode: 'slab',
          clusterSizeRange: [2, 3],
          keepCenterStandable: true,
          popSec: 0.12,
          tiltRangeDeg: [14, 28],
          reliefScale: 0.85,
          crackStageRange: [3, 6],
          wedgeCount: 2,
          seed: e.seed * 17 + 3,
        });
      } else {
        derivedImpacts.push({
          sec,
          at: e.at,
          radius: 1.3,
          crackRadius: 2.3,
          strength: str,
          clusterMode: 'single',
          keepCenterStandable: true,
          popSec: 0.1,
          tiltRangeDeg: [8, 18],
          reliefScale: 0.5,
          crackStageRange: [2, 5],
          wedgeCount: 0,
          seed: e.seed * 17 + 3,
        });
      }
    } else if (e.kind === 'smash') {
      const sec = storyOf(s.key, e.t);
      if (coveredByExplicit(e.at, sec)) continue;
      const radius = clamp((e.radius ?? 3) * 0.95, 1.8, 4.4);
      const str = clamp((e.strength ?? 1) * 1.45, 1.0, 2.4);
      derivedImpacts.push({
        sec,
        at: e.at,
        radius,
        crackRadius: radius + 1.8,
        strength: str,
        clusterMode: radius >= 2.2 ? 'slab' : 'single',
        clusterSizeRange: [2, 5],
        keepCenterStandable: false,
        popSec: 0.15,
        tiltRangeDeg: [20, 42],
        reliefScale: 1.15,
        crackStageRange: [4, 8],
        wedgeCount: radius >= 2.5 ? 6 : 3,
        seed: e.seed * 19 + 5,
      });
    } else if (e.kind === 'steps' && e.strong) {
      const isWarden = e.by === '监守者';
      e.steps.forEach((st, idx) => {
        derivedImpacts.push({
          sec: storyOf(s.key, st.t),
          at: st.at,
          radius: 0.6,
          crackRadius: isWarden ? 1.5 : 1.05,
          surfaceOnly: true,
          crackStageRange: isWarden ? [4, 7] : [2, 5],
          seed: e.seed * 101 + idx * 13,
        });
      });
    }
  }
}

const impacts: readonly PressedImpact[] = [...explicitImpacts, ...derivedImpacts].sort((a, b) => a.sec - b.sec);

export const storyPressedPlan = planPressedBlocks(world, impacts);
export const storyPressedHide: number[][] = pressedHideBoxes(storyPressedPlan);
/** 按故事秒分阶段取藏格盒子（冲击前不提前藏格、冲击后同阶段返回稳定引用） */
export const storyPressedHideAt = (sec: number): number[][] => pressedHideBoxesAt(storyPressedPlan, sec);

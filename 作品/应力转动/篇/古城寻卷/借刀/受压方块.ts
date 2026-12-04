// 古城借刀各段的受压倾斜方块与原版挖掘裂纹汇总（库/特效/受压方块计划.ts）：
// 各段戏里记的 pressedBlocks（段内动作秒）换成故事秒，自动避让 6-举锤砸穿 SlamGround 挪走的格（slamHideBlocks）与全场崩碎计划炸掉的格（storyBreakPlan），
// 避免同一格既压斜又被崩碎或重影。由 借刀/画面.tsx 挂载并把 hideBoxes 并入画布 hideBlocks。
import { planPressedBlocks, pressedHideBoxes, type PressedBlockWorld, type PressedImpact } from '@库/特效/受压方块计划.ts';
import { actionAreaBlocks, actionAreaOrigin } from '../../../地点/古城4x/动作区方块.ts';
import { slamHideBlocks } from '../边城砸地/震地.tsx';
import { storyBreakPlan } from './崩碎.ts';
import { segmentPlan } from './时钟.ts';
import { beats, storyOf } from './戏/全场.ts';

const [ox, oy, oz] = actionAreaOrigin;
const grid = actionAreaBlocks();

// 把 SlamGround 挪走的藏格盒还原成游戏整数格集合，避免受压方块重复选取已挪空原位
const slamRemovedKeys = new Set<string>();
for (const b of slamHideBlocks) {
  const gx = Math.floor((b[0]! + b[3]!) * 0.5 + ox);
  const gz = Math.floor(oz - (b[1]! + b[4]!) * 0.5);
  const gy = Math.floor((b[2]! + b[5]!) * 0.5 + oy);
  slamRemovedKeys.add(`${gx},${gy},${gz}`);
}

const world: PressedBlockWorld = {
  grid,
  origin: actionAreaOrigin,
  // 仅跳过已被 6-举锤砸穿 SlamGround 挪走的格，以及本次冲击当时或之前已被崩碎炸飞的格；
  // 后续较晚段落（如 7-撤）才会被炸到的格照常先压斜，并在 vanishAt 那一刻自动隐藏交棒给方块崩碎
  exclude: (gx, gy, gz, sec) => {
    if (slamRemovedKeys.has(`${gx},${gy},${gz}`)) return true;
    const idx = grid.indexOf(gx, gy, gz);
    if (idx < 0) return false;
    const brokenSec = storyBreakPlan.breakSecOf.get(idx);
    return brokenSec !== undefined && brokenSec <= sec + 0.5;
  },
  vanishAt: (gx, gy, gz) => {
    const idx = grid.indexOf(gx, gy, gz);
    return idx >= 0 ? (storyBreakPlan.breakSecOf.get(idx) ?? Infinity) : Infinity;
  },
};

const impacts: readonly PressedImpact[] = segmentPlan
  .flatMap((s) =>
    (beats[s.key].pressedBlocks ?? []).map(({ t, ...rest }): PressedImpact => ({
      ...rest,
      sec: storyOf(s.key, t),
    })),
  )
  .sort((a, b) => a.sec - b.sec);

export const storyPressedPlan = planPressedBlocks(world, impacts);
export const storyPressedHide: number[][] = pressedHideBoxes(storyPressedPlan);

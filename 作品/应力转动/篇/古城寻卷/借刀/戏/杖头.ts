// 刘心忠的法术、炮从杖头出：照 角色/追兵.tsx 渲染时的挂法（liuHoldStaff 压右臂、liuStaffQuat 定杖的朝向）算杖头的世界坐标。
//   用户 12-05（发布版 2587）：原来按脚底往上 2.4 格估，绿光冒在头顶上方、杖头在另一边。
//   不 import 追兵.tsx（带 React、贴图，戏文件在 Node 里跑）：照它的数重算，手上的点用 着地.ts 的 heldPointAt（= handMatrix × bladeInHand）；杖头.test.ts 和 追兵.tsx 逐点比
import type { V3 } from '@engine/core/坐标.ts';
import { heldPointAt } from '@库/角色/着地.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { liuHeight, liuHoldStaff, liuStaffLean } from '../../../../角色/追兵姿势.ts';

/** = 库/物品/匠师之杖.tsx 的 ARTIFICER_CANE_GRIP_Y（握点在模型 y 几像素） */
export const CANE_GRIP_Y = -2;
/** 杖头两片金盖夹的晶体中心（模型 y 17～24） */
const HEAD_Y = 20.5;
/** 杖尖在握点下面多少像素（同 追兵.tsx 的 staffTailPx） */
const TAIL_PX = CANE_GRIP_Y + 15;

/** 杖身轴线上离握点 z 像素那一点（世界坐标）。st 是戏交给画面的 LiuState：借刀里刘心忠都画成 jointed（右臂过 liuHoldStaff、肘照编排）、不拎杖跑 */
const staffPoint = (st: { pose: FigurePose; staffSide?: number }, z: number): V3 => {
  const held: FigurePose = { ...liuHoldStaff(st.pose), elbowR: st.pose.elbowR };
  const side = st.staffSide ?? 0;
  const at = (lean: number, z: number) => heldPointAt(held, { angle: -lean, side }, [0, 0, z], liuHeight, 'handR') as unknown as V3;
  // 杖尖扎进地里就再往前倾到刚好点地（同 liuStaffQuat）
  const tail = (lean: number) => at(lean, -TAIL_PX)[2] - held.loc[2]!;
  let lean = liuStaffLean(held.armR, held.pitch);
  if (tail(lean) < -0.005) {
    let lo = lean, hi = 90;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      if (tail(mid) >= 0) hi = mid;
      else lo = mid;
    }
    lean = hi;
  }
  return at(lean, z);
};

/** 杖头晶体中心（世界坐标） */
export const liuStaffHead = (st: { pose: FigurePose; staffSide?: number }): V3 => staffPoint(st, HEAD_Y - CANE_GRIP_Y);

/** 炮、法术出膛的点：顺着杖身出了晶体再往外 MUZZLE_PX。炮是 8 像素见方的方块，从晶体中心出会和杖头叠在一起（用户 12-05 看 6-迫击炮 470「应该在法杖尖端再往前面一点」；铁魔法原版也是眼前 1 格出炮） */
const MUZZLE_PX = 9;
export const liuStaffMuzzle = (st: { pose: FigurePose; staffSide?: number }): V3 => staffPoint(st, HEAD_Y - CANE_GRIP_Y + MUZZLE_PX);

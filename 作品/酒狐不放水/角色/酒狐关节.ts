// 酒狐一个姿势由哪些数组成（纯类型）。角度的正负、坐标见 酒狐姿势.ts 文件头。
import type { V3 } from '@engine/core/坐标.ts';

/** 大臂 x、y、z 三个转角加肘弯 */
export type Arm = readonly [number, number, number, number];
/** 大腿往前抬（正）、膝弯、往外张。脚踝不用写：踩着地就放平，悬着就自然垂，悬得不高的那只会自己踩到地上（酒狐腿.ts）。
 *  后两个数是跑步自己定脚踝用的：脚尖往下绷几度、听它的几成 */
export type Leg = readonly [number, number, number, number?, number?];
/** 刀尖方向和刃口方向 */
export type Aim = readonly [number, number, number, number, number, number];
export type FoxPose = {
  /** 整个身子绕髋倒（负 = 前倾） */
  pitch: number;
  /** 绕前后那根轴侧翻（度） */
  roll: number;
  /** 绕身体长轴自转（度） */
  drill: number;
  /** 踩地的程度：1 = 髋高按伸得低的那条腿算，两只脚都落在地上；0 = 腾空，髋停在站直的高度。再加 lift（格） */
  ground: number;
  lift: number;
  /** 上身：往前弯、往左拧、往右歪 */
  bend: number;
  twist: number;
  lean: number;
  /** 头：抬（正）、往左转、往右歪 */
  head: V3;
  armR: Arm;
  armL: Arm;
  legR: Leg;
  legL: Leg;
  aimR: Aim;
  aimL: Aim;
  /** 耳朵往后塌多少（0～1）、嘴张不张 */
  ears: number;
};

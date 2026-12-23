// 裹着酒狐的旋风：一缕缕笔触绕着她往上卷，跑起来就拖成一道流光，照参考片里那团青绿色的风。画在 旋风.tsx。纯类型。
import type { V3 } from '@engine/core/坐标.ts';

export type Whirl = {
  /** 从几秒到几秒（场里的秒），两头自己长出来、散掉 */
  from: number;
  to: number;
  /** 脚底在哪：人在动，风跟着人走，跑快了往后拖长 */
  at: (sec: number) => V3;
  /** 半径、高（格） */
  radius: number;
  height: number;
  /** '#rrggbb'，参考片是青绿 */
  color: string;
  /** 这一刻多猛（0～1），不给就一直是 1 */
  power?: (sec: number) => number;
  /** 地面高：人浮在空中时风从地上卷起来，不从脚底起；不给是战场的基岩顶面 */
  ground?: number;
  seed: number;
};

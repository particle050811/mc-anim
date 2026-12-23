// 流光带的数据：一条带子沿一串点铺开，有宽、有芯、有边、沿着流动。刀光、旋风、拖尾、流星尾巴都用它，画在 流光.tsx。纯类型。坐标是场景坐标，颜色是 sRGB 数值。
import type { V3 } from '@engine/core/坐标.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';

/** 质感：blade 刀光（一边锋利一边散）、wind 旋风（一缕一缕的笔触）、comet 拖尾（头粗尾细）、fire 火舌 */
export type RibbonLook = 'blade' | 'wind' | 'comet' | 'fire';
export type Ribbon = {
  /** 中心线，从尾到头，至少两个点 */
  path: readonly V3[];
  /** 半宽（格）：一个数，或每个点一个 */
  width: number | readonly number[];
  /** 带子的宽往哪边摊：每个点一个方向（刀身的方向、旋风的竖直方向）；不给就正对镜头 */
  spread?: V3 | readonly V3[];
  look: RibbonLook;
  /** 芯、身、边的颜色 */
  core: Rgb;
  body: Rgb;
  edge: Rgb;
  alpha: number;
  /** 纹理沿带子流的速度（格/秒，正 = 往尾巴流）和种子 */
  flow?: number;
  seed?: number;
  /** 从尾巴往头烧掉几成（0 完整、1 没了） */
  burn?: number;
};

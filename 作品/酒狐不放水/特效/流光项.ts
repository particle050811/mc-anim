// 流光带的数据：一条带子沿一串点铺开，有宽、有芯、有边、沿着流动。刀光、旋风、拖尾、流星尾巴都用它，画在 流光.tsx。纯类型。坐标是场景坐标，颜色是 sRGB 数值。
// 常用的几样（斩线、大圆弧刀光、跑成一道流光）在 斩光.ts 里有现成的函数，不用自己铺点。
import type { V3 } from '@engine/core/坐标.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';

/** 质感：blade 刀光（一边锋利一边散）、wind 旋风（一缕一缕的笔触）、comet 拖尾（头粗尾细）、fire 火舌、beam 长直的斩线（两边一样、两头收尖）、bolt 黑电（芯用 core 的颜色盖住背景，外面一圈光） */
export type RibbonLook = 'blade' | 'wind' | 'comet' | 'fire' | 'beam' | 'bolt';
export type Ribbon = {
  /** 中心线，从尾到头，至少两个点；疏密随意，画的时候重新取匀、连成弧 */
  path: readonly V3[];
  /** 半宽（格）：一个数，或每个点一个。给一个数时按质感自己收尖（刀光两头尖、拖尾头粗尾细）；给一串就照给的画 */
  width: number | readonly number[];
  /** 带子的宽往哪边摊：每个点一个方向（刀身的方向、旋风的竖直方向）；不给就正对镜头。刀光锋利的那条边在这个方向上，不给就在弯的外侧 */
  spread?: V3 | readonly V3[];
  look: RibbonLook;
  /** 芯、身、边的颜色 */
  core: Rgb;
  body: Rgb;
  edge: Rgb;
  alpha: number;
  /** 纹理沿带子流的速度（格/秒，正 = 往尾巴流）和种子。流速别随时间变，变了纹会跳 */
  flow?: number;
  seed?: number;
  /** 从尾巴往头烧掉几成（0 完整、1 没了） */
  burn?: number;
  /** 外面那圈柔光几成，默认 1；紧贴着人的调小，免得把人照糊 */
  glow?: number;
  /** 一批里远的先画；叠在一起的想让它盖在上面，给它往镜头这边多算几格 */
  lift?: number;
  /** 别糊住这个人（几个人就给一串）：带子挡在他（中心 at、半径 radius）和镜头之间的那一截淡到 keep 成，默认 0.25；绕到他后面的一截暗到 back 成，默认不暗 */
  veil?: Veil | readonly Veil[];
};
export type Veil = { at: V3; radius: number; keep?: number; back?: number };

// 双刀的尺寸、弯度、锚点。纯模块，不引 three、react：戏里算刀位（时间线.ts 的闭包）要在 Node 里直接执行它。
// 魔刀「泪之华」（yakumoblade:hundred_curses，右手，紫）、真•「閻魔刀」（yakumoblade:vergil，左手，蓝）。只沿用原模型的名字、主色、长短弧度和握点，造型重新设计。
// 坐标和 库/物品/拔刀剑刀身.ts 一样，单位 MC 像素：
//   出鞘：握点在原点（镡靠柄那面往柄尾 2 像素），刀身沿 +Z，刃口朝 −Y，刀尖往 +Y 弯。
//   入鞘：鞘口中心在原点，鞘沿 +Z、往 +Y 弯，刃口朝 −Y；完全入鞘 = 出鞘坐标沿 Z 平移 −tsuba。
// 长短照原模型 × 0.0744（库里旧模组网格换成像素的倍数）：镡到刀尖原来是 19.5、20.9，柄 5.1、5.3；柄加长到 6 上下，握住以后还露得出一截菱格。
import type { V3 } from '@engine/core/坐标.ts';

export type DualBladeKey = 'hundredCurses' | 'vergil';
export const dualBladeKeys: readonly DualBladeKey[] = ['hundredCurses', 'vergil'];

export type BladeSpec = {
  name: string;
  /** 主色：幻影剑的颜色照模组的 summon_sword_color（0x7C00FF、0x1E90FF），这里提亮一档，发光时读得出色相 */
  accent: string;
  /** 各段的 Z：柄头末端、柄卷起止、缘止、镡靠刀身一面、鎺末端、刀尖 */
  z: { kashira: number; wrap0: number; wrap1: number; fuchi: number; tsubaHilt: number; tsuba: number; habaki: number; tip: number };
  /** 刀身中心线的半径：从镡起、切线沿柄轴，往刀背弯。单一圆弧，收刀时才能在鞘里滑 */
  arcR: number;
  /** 刀宽（刀根、横手）、镐筋处厚度（刀根、横手）、切先长 */
  width: readonly [number, number];
  thick: readonly [number, number];
  kissaki: number;
};

export const bladeSpecs: Record<DualBladeKey, BladeSpec> = {
  hundredCurses: {
    name: '魔刀「泪之华」',
    accent: '#9a4dff',
    z: { kashira: -4.0, wrap0: -3.4, wrap1: 1.48, fuchi: 1.92, tsubaHilt: 2.0, tsuba: 2.46, habaki: 3.62, tip: 21.86 },
    arcR: 116,
    width: [1.06, 0.76],
    thick: [0.27, 0.19],
    kissaki: 1.36,
  },
  vergil: {
    name: '真•「閻魔刀」',
    accent: '#3d9bff',
    z: { kashira: -4.4, wrap0: -3.78, wrap1: 1.48, fuchi: 1.92, tsubaHilt: 2.0, tsuba: 2.46, habaki: 3.56, tip: 23.06 },
    arcR: 128,
    width: [1.02, 0.74],
    thick: [0.27, 0.19],
    kissaki: 1.62,
  },
};

/** 鞘比刀身（镡到刀尖）长多少：刀尖到鞘尾的余量加鞘尾金具的壁厚 */
const sheathMargin = 1.0;
export const sheathLength = (key: DualBladeKey) => bladeSpecs[key].z.tip - bladeSpecs[key].z.tsuba + sheathMargin;

/** 从镡（或鞘口）往前 s 像素处，中心线往刀背（+Y）偏多少；鞘和刀身同一段圆弧 */
const arcRise = (key: DualBladeKey, s: number) => {
  const r = bladeSpecs[key].arcR;
  return r - Math.sqrt(r * r - s * s);
};
/** 刀身中心线在出鞘坐标 z 处的 Y（镡以内是柄轴线 0） */
export const dualBladeCenterY = (key: DualBladeKey, z: number) => (z <= bladeSpecs[key].z.tsuba ? 0 : arcRise(key, z - bladeSpecs[key].z.tsuba));

/** 中心线 s 处、往刀背偏 y 的点（截面垂直于中心线） */
const onBladeArc = (key: DualBladeKey, s: number, y: number): readonly [y: number, z: number] => {
  const r = bladeSpecs[key].arcR;
  const sin = s / r;
  const cos = Math.sqrt(1 - sin * sin);
  return [arcRise(key, s) + y * cos, s - y * sin];
};

/** 刀尖前后，刀光拖尾的根取刀尖的几分之几：照 库/特效/夜幕刀光/刀位点.ts 的 yamato.rootRatio */
const trailRootRatio = 0.5 / 2.05;

export type BladeAnchors = {
  /** 握点 */
  grip: V3;
  /** 刀根：刀身从鎺里露出来的地方（中心线上） */
  root: V3;
  /** 刀尖：切先的尖（在刀背那条线上） */
  tip: V3;
  /** 刀光拖尾的根（中心线上，比例同库里的夜幕刀光）；尖用 tip */
  trailRoot: V3;
};

/** 出鞘坐标里的锚点（像素） */
export const bladeAnchors = (key: DualBladeKey): BladeAnchors => {
  const { z, width } = bladeSpecs[key];
  const [tipY, tipS] = onBladeArc(key, z.tip - z.tsuba, width[1] / 2);
  const trailZ = z.tip * trailRootRatio;
  return {
    grip: [0, 0, 0],
    root: [0, dualBladeCenterY(key, z.habaki), z.habaki],
    tip: [0, tipY, z.tsuba + tipS],
    trailRoot: [0, dualBladeCenterY(key, trailZ), trailZ],
  };
};

// 拔刀剑出鞘坐标系（MC 像素，刀身沿 +Z、刀尖往 +Y 弯）里各段的位置和刀身中心线的弯：拔刀剑.tsx 建几何、库/特效/拔刀剑剑技/刀位.ts 算刀根刀尖共用这一份。
// 单放纯模块（不引 three、react），因为刀位.ts 要在戏里用，戏在 场/<场>/时间线.ts 的闭包里，pipeline 在 Node 里直接执行它。尺寸、弯度的来历见 拔刀剑.tsx 文件头。

export const PART_Z = {
  kashira: -3.68, // 柄头末端（和旧模型同一位置）
  kashiraGold: -3.26, // 柄头铁盖到这里，接着金箍
  wrap0: -3.02, // 柄卷起止
  wrap1: 1.75,
  fuchi: 2.0, // 缘（金色柄口）到这里，接着是护手；握刀的拳头盖到 z = 2，护手不能再往柄这边挪
  tsuba: 2.6, // 护手靠刀身一面
  habaki: 3.3, // 鎺（金色刀镡座）末端：参考图透视里露出的鎺长约是鎺高的 0.7 倍
  tip: 21.2, // 刀尖：护手到刀尖 18.6
};
// 刀身中心线：护手那面中心起、切线沿柄轴线，按半径 r 往刀背弯成一段圆弧。圆弧不截在护手：sweep 要在刀根两边取切线
export const BLADE_ARC = { r: 112 };
const arc = (z: number) => BLADE_ARC.r - Math.sqrt(BLADE_ARC.r ** 2 - (z - PART_Z.tsuba) ** 2);
// 刀尖前 2 像素比圆弧再往刀背多翘 0.06（参考图切先一带弯得更急）；鞘只按圆弧，刀尖那点余量在鞘里放得下
const TIP_LIFT = { z0: 19.1, len: 1.5, dy: 0.06 };
export const bend = (z: number) => {
  const t = Math.min(1, Math.max(0, (z - TIP_LIFT.z0) / TIP_LIFT.len));
  return arc(z) + TIP_LIFT.dy * t * t * (3 - 2 * t);
};
// 刀身中心线在出鞘坐标 z 处的 Y（护手以内是柄轴线 0）
export const bladeCenterY = (z: number) => (z <= PART_Z.tsuba ? 0 : bend(z));

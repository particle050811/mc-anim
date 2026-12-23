// 亚波伦的几种嘴型（纯数据）：脸的贴图上只有一条细线，别的嘴型在这里按格子画，格子大小和贴图上那条线一样。画成网格在 亚波伦嘴.tsx。
import type { HerMouth } from './亚波伦表情.ts';

/** 一格多大（模型像素）；贴图上那条线的中心在头骨骼坐标的哪儿 */
export const mouthCell = 0.03, mouthCenter = [-0.09, 0.78, -3.05] as const;
const line = 0x9f636e, corner = 0x86505c, dark = 0x4b1826, deep = 0x34101b, tongue = 0xb95c6c, teeth = 0xf1e8e4, gap = 0xb9a3a6;
/** wide × high 格，drop 是中心比那条线低几格；at 给第几列（0 = 画面左边，她的右边）、第几行的颜色，null 不画 */
export type MouthArt = { wide: number; high: number; drop: number; at: (col: number, row: number) => number | null };
/** 椭圆的口：外圈一层唇线，里面深，舌头在下面 */
const round = (wide: number, high: number, drop: number): MouthArt => ({
  wide, high, drop,
  at: (col, row) => {
    const x = (col + 0.5 - wide / 2) / (wide / 2), y = (row + 0.5 - high / 2) / (high / 2), r = Math.hypot(x, y), rim = 1 - 2.6 / Math.min(wide, high);
    return r > 1 ? null : r > rim ? line : y > 0.36 && Math.hypot(x / 0.7, (y - 0.95) / 0.62) < 1 ? tongue : y < -0.35 ? deep : dark;
  },
});
/** 一道弯的线，三格粗（比原来那条粗一格，隔几格远还看得出弯）：bend 给这一列往上抬几格 */
const stroke = (wide: number, high: number, bend: (u: number) => number): MouthArt => ({
  wide, high, drop: 0,
  at: (col, row) => { const u = col / (wide - 1), top = Math.round(high - 3 - bend(u)); return row >= top && row < top + 3 ? (u > 0.86 || u < 0.08 ? corner : line) : null; },
});
export const mouthArt: Readonly<Record<Exclude<HerMouth, 'line'>, MouthArt>> = {
  smirk: stroke(34, 14, (u) => 10.6 * u ** 2.2),
  frown: stroke(26, 9, (u) => 5.6 * (1 - (2 * u - 1) ** 2)),
  gasp: round(19, 25, 6),
  yawn: round(27, 33, 7),
  /** 咬着牙：一排牙，中间一道缝 */
  grit: {
    wide: 28, high: 12, drop: 1,
    at: (col, row) => {
      const edge = Math.min(col, 27 - col), round2 = edge < 1 ? 3 : edge < 2 ? 2 : edge < 3 ? 1 : 0;
      if (row < round2 || row > 11 - round2) return null;
      return row <= round2 + 0 || row >= 11 - round2 || edge < 1 ? line : row === 5 || row === 6 ? deep : col % 5 === 2 ? gap : teeth;
    },
  },
};

// 亚波伦脸上要另画的（纯数据）：几种嘴型、瞪大的眼。贴图上嘴只有一条细线，眼白在红光底下又和皮肤一个颜色，瞪大了也看不出来，所以按格子画，格子大小和贴图上那条线一样。贴到脸上在 亚波伦贴脸.tsx。
import type { HerMouth } from './亚波伦表情.ts';

/** 一格多大（模型像素）；贴图上嘴那条线的中心在头骨骼坐标的哪儿 */
export const faceCell = 0.03, mouthCenter = [-0.09, 0.78, -3.05] as const;
const line = 0x9f636e, corner = 0x86505c, dark = 0x4b1826, deep = 0x34101b, tongue = 0xb95c6c, teeth = 0xf1e8e4, gap = 0xb9a3a6;
/** wide × high 格；at 给第几列（0 = 画面左边，她的右边）、第几行的颜色，null 不画 */
export type FaceArt = { wide: number; high: number; at: (col: number, row: number) => number | null };
/** drop 是中心比原来那条线低几格；牙单独一张，自己带一点亮，红光底下还是白的 */
export type MouthArt = FaceArt & { drop: number; teeth?: FaceArt['at'] };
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
/** 露着牙的嘴：edge 给这一列（−1～1）从第几行到第几行，一圈唇线，里面是牙，中间一道缝，每颗 pitch 格宽 */
const teethIn = (wide: number, high: number, drop: number, pitch: number, edge: (u: number) => readonly [number, number]): MouthArt => {
  const zone = (col: number, row: number) => { const [top, bottom] = edge(((col + 0.5) / wide) * 2 - 1), y = row + 0.5; return y < top || y > bottom ? 'out' : y < top + 1.3 || y > bottom - 1.3 || col < 1 || col > wide - 2 ? 'lip' : Math.abs(y - (top + bottom) / 2) < 0.6 ? 'gap' : (col + 0.5 - wide / 2 + pitch * 20) % pitch < 1 ? 'seam' : 'tooth'; };
  return { wide, high, drop, at: (col, row) => { const z = zone(col, row); return z === 'lip' ? line : z === 'gap' ? deep : null; }, teeth: (col, row) => { const z = zone(col, row); return z === 'tooth' ? teeth : z === 'seam' ? gap : null; } };
};
export const mouthArt: Readonly<Record<Exclude<HerMouth, 'line'>, MouthArt>> = {
  smirk: stroke(34, 14, (u) => 10.6 * u ** 2.2),
  frown: stroke(26, 9, (u) => 5.6 * (1 - (2 * u - 1) ** 2)),
  gasp: round(19, 25, 6),
  yawn: round(27, 33, 7),
  /** 咬着牙：一排牙，中间一道缝 */
  grit: teethIn(28, 12, 1, 5, (u) => { const inset = Math.max(0, Math.abs(u) * 14 - 11); return [inset, 12 - inset]; }),
  /** 呲着牙笑：嘴角往两边咧上去，一口白牙 */
  grin: teethIn(74, 31, 2, 9, (u) => { const sag = 1 - u * u; return [1 + 7.5 * sag, 5.5 + 25 * sag ** 0.7]; }),
};

/** 瞪大的右眼（左眼镜像）：中心在头骨骼坐标的哪儿，离鼻梁 bend 以外脸往后拐，每往外一像素退 slope */
export const wideEye = { center: [1.98, 2.24, -3.085], bend: 2.02, slope: 0.155, wide: 66, high: 56 } as const;
const lash = 0x211624, rim = 0xa8707a;
/** 眼眶：上宽下窄，上边平一点。0～1 是从正中到边上 */
const eyeRing = (col: number, row: number) => {
  const x = Math.abs(col + 0.5 - wideEye.wide / 2) / (wideEye.wide / 2), y = (row + 0.5 - wideEye.high / 2) / (wideEye.high / 2), across = x / (y > 0 ? 1 - 0.2 * y * y : 1);
  return y > 0 ? (across ** 2.2 + y ** 2.2) ** (1 / 2.2) : (across ** 3 + (-y) ** 3) ** (1 / 3);
};
/** 上面一道粗的睫毛，下面只在眼底描一段细线：围一整圈就成了眼镜 */
export const eyeRim: FaceArt = { wide: wideEye.wide, high: wideEye.high, at: (col, row) => { const r = eyeRing(col, row), y = row / wideEye.high; return r > 1 ? null : y < 0.34 && r > 0.79 ? lash : y > 0.8 && r > 0.945 ? rim : null; } };
/** 眼白：靠上眼皮那条是影子 */
export const eyeWhite: FaceArt = { wide: wideEye.wide, high: wideEye.high, at: (col, row) => { const r = eyeRing(col, row), y = row / wideEye.high; return r > (y > 0.8 ? 0.95 : 1) || (y < 0.34 && r > 0.8) ? null : y < 0.3 ? 0xc2bdd2 : 0xefecf5; } };
/** 眼珠上再提一层亮：把原来的颜色乘上去 1 + gain，亮的更亮、瞳孔还是黑的；离得远、天压得黑也认得出她在看哪。中心按两只眼各自骨骼的轴心量（X 往她右边），half 是半宽、半高 */
export const irisGlow = { R: [-0.73, 0.355], L: [0.63, 0.355], half: [0.7, 0.72], z: -0.065, gain: [0.62, 0.8, 0.55] } as const;

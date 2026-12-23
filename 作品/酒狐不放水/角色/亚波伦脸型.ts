// 亚波伦脸上要另画的（纯数据）：几种嘴型、瞪大的眼、呲牙时那双 Q 版的眼。贴图上嘴只有一条细线，眼白在红光底下又和皮肤一个颜色，瞪大了也看不出来，所以按格子画，格子大小和贴图上那条线一样。贴到脸上在 亚波伦贴脸.tsx。
import type { HerMouth } from './亚波伦表情.ts';

/** 一格多大（模型像素）；贴图上嘴那条线的中心在头骨骼坐标的哪儿 */
export const faceCell = 0.03, mouthCenter = [-0.09, 0.78, -3.05] as const;
const line = 0x9f636e, corner = 0x86505c, dark = 0x4b1826, deep = 0x34101b, tongue = 0xb95c6c, teeth = 0xf1e8e4, gap = 0xb9a3a6, ink = 0x45152c, ivory = 0xffefdc, ivoryShade = 0xe4c6b2;
/** wide × high 格；at 给第几列（0 = 画面左边，她的右边）、第几行的颜色，null 不画 */
export type FaceArt = { wide: number; high: number; at: (col: number, row: number) => number | null };
/** drop 是中心比原来那条线低几格。牙单独一张：小嘴型里的牙自己带一点亮，红光底下还是白的；matte 的只吃场里的光，和脸一起亮一起暗 */
export type MouthArt = FaceArt & { drop: number; teeth?: FaceArt['at']; matte?: boolean };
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
/** 呲牙，照用户指的那张表情包量的比例：宽是脸宽的三成、高是露出来的脸高的三成半，上边一条平线、下边半个圆，一排四颗大牙、三道竖线，中间没有横缝。牙和脸一个色相、只亮一点点，线是酒红：纯白、纯黑和脸色不搭（用户 12-23） */
const grinning = (wide: number, high: number, drop: number): MouthArt => {
  const thick = 3, corner = 5, half = wide / 2;
  /** 往里收 inset 格以后还在不在嘴里 */
  const inside = (col: number, row: number, inset: number) => {
    const x = Math.abs(col + 0.5 - half), y = row + 0.5 - inset, a = half - inset, h = high - 2 * inset;
    if (y < 0 || y > h || x > a) return false;
    return y < corner ? x <= a - corner || Math.hypot(x - a + corner, y - corner) <= corner : (x / a) ** 2.3 + ((y - corner) / (h - corner)) ** 2 <= 1;
  };
  const zone = (col: number, row: number) => {
    if (!inside(col, row, 0)) return 'out';
    const pitch = (wide - 2 * thick) / 4, off = Math.abs(col + 0.5 - half) % pitch;
    return !inside(col, row, thick) || ((off < thick / 2 || off > pitch - thick / 2) && Math.abs(col + 0.5 - half) < pitch * 1.5) ? 'ink' : row < thick + 3 ? 'shade' : 'tooth';
  };
  return { wide, high, drop, matte: true, at: (col, row) => (zone(col, row) === 'ink' ? ink : null), teeth: (col, row) => { const z = zone(col, row); return z === 'tooth' ? ivory : z === 'shade' ? ivoryShade : null; } };
};
export const mouthArt: Readonly<Record<Exclude<HerMouth, 'line'>, MouthArt>> = {
  smirk: stroke(34, 14, (u) => 10.6 * u ** 2.2),
  frown: stroke(26, 9, (u) => 5.6 * (1 - (2 * u - 1) ** 2)),
  gasp: round(19, 25, 6),
  yawn: round(27, 33, 7),
  /** 咬着牙：一排牙，中间一道缝 */
  grit: teethIn(28, 12, 1, 5, (u) => { const inset = Math.max(0, Math.abs(u) * 14 - 11); return [inset, 12 - inset]; }),
  grin: grinning(62, 37, -4),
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

/** 呲牙时换上的 Q 版右眼（左眼镜像）：大一圈的椭圆，上眼皮一条粗的、平着切在四成处，眼珠上深下浅两块色，没有瞳孔和高光。眼底和嘴的上沿齐平。数照用户指的那张表情包量 */
export const toonEye = { center: [1.6, 2.42, -3.085], bend: 2.02, slope: 0.2, wide: 104, high: 66 } as const;
const toonLid = 0x2b1a35, toonShine = 0x6d4a86, toonFoot = 0x7b4a78, irisDeep = 0x7a2fa0, irisPale = 0xc873e6;
/** 离椭圆正中横竖几格；椭圆横竖半径 28、31.5 格 */
const toonAt = (col: number, row: number) => ({ x: col + 0.5 - toonEye.wide / 2, y: row + 0.5 - toonEye.high / 2 });
const lidLine = -6, lidThick = 14;
/** 眼皮和眼眶：画面左边是她的外侧 */
export const toonRim: FaceArt = { wide: toonEye.wide, high: toonEye.high, at: (col, row) => {
  const { x, y } = toonAt(col, row), r = Math.hypot(x / 28, y / 31.5), inner = Math.hypot(x / 24.5, y / 28);
  // 眼皮：里头齐眼眶，外头伸到脸边上、收成尖往下撇一点
  const tail = Math.max(0, -x - 33) / 15, top = lidLine - lidThick + 9 * tail ** 1.5 + Math.max(0, x - 24) ** 2 * 0.12, bottom = lidLine + 5 * tail ** 2;
  if (y < bottom && y > top && x < 30 && tail < 1) return y > lidLine - 10 && y < lidLine - 5 && x > -21 && x < 17 ? toonShine : toonLid;
  return y >= lidLine && r <= 1 && inner > 1 ? (y > 21 ? toonFoot : toonLid) : null;
} };
/** 眼珠 */
export const toonIris: FaceArt = { wide: toonEye.wide, high: toonEye.high, at: (col, row) => { const { x, y } = toonAt(col, row); return y >= lidLine && Math.hypot(x / 24.5, y / 28) <= 1 ? (y < lidLine + 14 ? irisDeep : irisPale) : null; } };

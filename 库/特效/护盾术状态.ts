// 铁魔法「护盾术」的护盾在哪、什么形状（纯模块，画在 护盾术.tsx，裂纹、碎片在 护盾裂纹.ts）。照 irons_spellbooks-1.20.1-3.16.3.jar 反汇编：
// - 朝向：ShieldRenderer 先转 Ry(−yRot)、再 Rx(xRot)（施法者视线），再缩放 width × 0.65 = 3.25 倍；渲染器不翻 y，模型 y 就是朝上。
// - 形状：ShieldModel 7 块 0.1 像素厚的薄板（每块的位置、大小、贴图偏移照 createBodyLayer），拼成 12 宽、14 高的阶梯八角形：x −6～6，y −7～7（上头收得尖、下头四级台阶）。
// - 贴图：每块薄板正面（模型 −z 那面）取 shield_overlay.png（64×32）里 [贴图偏移 + 0.1, + 宽高] 那一块，u 随 x、v 随 y 增。
// 坐标：模型空间单位是像素（1/16 格，再乘 3.25）；场景坐标 Z 朝上。world = at + ex·x + ey·y + ez·z（ex、ey、ez 已乘缩放）。
import type { V3 } from '../../engine/core/坐标.ts';

export const SHIELD = { width: 5, scale: 5 * 0.65, castRange: 3, lifeTicks: 400, tint: 0.65 };
/** 一像素多少格 */
export const SHIELD_PX = SHIELD.scale / 16;

/** 7 块薄板：[x0, y0, x1, y1]（像素）、贴图偏移 [u, v] */
export const SHIELD_PLATES: readonly { rect: readonly [number, number, number, number]; tex: readonly [number, number] }[] = [
  { rect: [-6, -3, 6, 5], tex: [4, 8] },
  { rect: [-3, 5, 3, 6], tex: [7, 7] },
  { rect: [-1, 6, 1, 7], tex: [9, 6] },
  { rect: [-5, -4, 5, -3], tex: [5, 16] },
  { rect: [-3, -6, 3, -5], tex: [7, 18] },
  { rect: [-4, -5, 4, -4], tex: [6, 17] },
  { rect: [-2, -7, 2, -6], tex: [8, 19] },
];
/** 这一点（像素）在护盾里面 */
export const insideShield = (x: number, y: number) => SHIELD_PLATES.some(({ rect: [x0, y0, x1, y1] }) => x >= x0 && x <= x1 && y >= y0 && y <= y1);

const swirlNoise = (x: number) => (Math.sin(x / 4) + 2 * Math.sin(x / 3) + 3 * Math.sin(x / 2) + 4 * Math.sin(x)) * 0.25;
/** 贴图漂移（ShieldRenderer.getEnergySwirlOffset）：f = 刻 × 0.02，偏移 = (噪声(1.2f), 噪声(f + 456)) */
export const shieldSwirlOffset = (tick: number): [number, number] => {
  const phase = tick * 0.02;
  return [swirlNoise(phase * 1.2), swirlNoise(phase + 456)];
};

/** 施法者视线方向（场景坐标）→ 原版的 yRot / xRot（度） */
export const lookAngles = (dir: readonly number[]) => {
  const gx = dir[0]!;
  const gy = dir[2]!;
  const gz = -dir[1]!;
  const yRot = (Math.atan2(-gx, gz) * 180) / Math.PI;
  const xRot = (-Math.atan2(gy, Math.hypot(gx, gz)) * 180) / Math.PI;
  return { yRot, xRot };
};

export type ShieldFrame = { at: V3; dir: V3 };
/** 模型三根轴在场景里的方向（已乘一像素多少格）：同 护盾术.tsx 的 group 嵌套 Rz(−yRot)·Rx(xRot)·Rx(90°)·缩放 */
export const shieldBasis = (f: ShieldFrame): { ex: V3; ey: V3; ez: V3 } => {
  const { yRot, xRot } = lookAngles(f.dir);
  const cz = Math.cos((-yRot * Math.PI) / 180);
  const sz = Math.sin((-yRot * Math.PI) / 180);
  const cx = Math.cos((xRot * Math.PI) / 180);
  const sx = Math.sin((xRot * Math.PI) / 180);
  // 模型 (x, y, z) → Rx(90°)：(x, −z, y) → Rx(xRot)：(x, y·cx − z·sx, y·sx + z·cx) → Rz：(x·cz − y·sz, x·sz + y·cz, z)
  const apply = (v: V3): V3 => {
    const a: V3 = [v[0], -v[2], v[1]];
    const b: V3 = [a[0], a[1] * cx - a[2] * sx, a[1] * sx + a[2] * cx];
    return [(b[0] * cz - b[1] * sz) * SHIELD_PX, (b[0] * sz + b[1] * cz) * SHIELD_PX, b[2] * SHIELD_PX];
  };
  return { ex: apply([1, 0, 0]), ey: apply([0, 1, 0]), ez: apply([0, 0, 1]) };
};
/** 模型空间（像素）→ 场景 */
export const shieldToWorld = (f: ShieldFrame, x: number, y: number, z = 0.05): V3 => {
  const { ex, ey, ez } = shieldBasis(f);
  return [f.at[0] + ex[0] * x + ey[0] * y + ez[0] * z, f.at[1] + ex[1] * x + ey[1] * y + ez[1] * z, f.at[2] + ex[2] * x + ey[2] * y + ez[2] * z];
};
/** 场景里一点投到护盾面上（模型空间像素 x、y）：三根轴互相垂直，各自点乘再除以长度² */
export const shieldToLocal = (f: ShieldFrame, p: readonly number[]): [number, number] => {
  const { ex, ey } = shieldBasis(f);
  const d = [p[0]! - f.at[0], p[1]! - f.at[1], p[2]! - f.at[2]];
  const dot = (a: V3) => (a[0] * d[0]! + a[1] * d[1]! + a[2] * d[2]!) / (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
  return [dot(ex), dot(ey)];
};
/** 护盾面朝施法者视线那一面的法线（单位向量，场景） = 模型 −z */
export const shieldFacing = (f: ShieldFrame): V3 => {
  const { ez } = shieldBasis(f);
  const n = Math.hypot(...ez);
  return [-ez[0] / n, -ez[1] / n, -ez[2] / n];
};

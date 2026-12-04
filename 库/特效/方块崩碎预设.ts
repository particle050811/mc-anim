// 方块崩碎事件类型与爆山级破坏预设（零 asset: 纯模块，不引 react、three、真实方块表，可供纯模块时间线/声音/环境交互安全导入）。
// 爆山级四档预设（mortarBig、wallBreach、wardenSlam、sonicTrench）对标《设身处地10》0:48、6:12、10:04、11:26.5（用户 12-04 第 7 条）。
// 重击/爆山级大碎块默认留金色/冷青色亮线（用户 12-04 拍板第 6 条）。
import type { V3 } from '../../engine/core/坐标.ts';
import type { Rgb } from './烟尘计划.ts';

/** 爆山级破坏尺度档位：normal 保持原样（兼容旧段）；mountain 开启多尺度成片飞石、大碎块亮线与高速飞散 */
export type BreakScaleMode = 'normal' | 'mountain';

/** 坑沿/洞口受压倾斜翘起方块：破洞外沿暴露的实心表面方块被震歪翘起后永久卡在原地（对标《设身处地10》6:12.5 与 12-04 第 2 条） */
export type RimTiltOptions = {
  /** 波及坑沿宽度（格），默认 2.0 */
  width?: number;
  /** 最大倾斜角（度），默认 28 */
  maxDeg?: number;
  /** 最大上翘高度（格），默认 0.45 */
  maxLift?: number;
  /** 挑中比例 0～1，默认 0.65 */
  density?: number;
  /** 单事件最多翘几块，默认 100 */
  maxCount?: number;
};

export type BreakTrailOptions = {
  count: number;
  dur?: number;
  color?: Rgb;
  width?: number;
  len?: number;
  fall?: number;
  /** 也从大碎块里挑亮线（用户 12-04 拍板第 6 条：重击/爆山级大碎块留金色亮线），默认 false 兼容旧段 */
  includeDebris?: boolean;
};

/** 路径上的一点：场景坐标、这一刻（秒） */
export type PathPoint = { sec: number; p: V3 };

export type BreakEventCommon = {
  /** 随机种子（默认按事件序号） */
  seed?: number;
  /** 最多几块大碎块（整块和半块）飞，默认见各形状（球 900、胶囊 300、锥 500） */
  maxDebris?: number;
  /** 小碎渣（边长 0.07～0.24）几块：默认 大碎块数 × 1.4，最多见各形状 */
  chips?: number;
  /** 碎块初速度（格/秒）：push 沿冲击方向推、spread 从冲击点往外散、lift 往上抬 */
  push?: number;
  spread?: number;
  lift?: number;
  /** 球形爆炸碎块速度封顶（格/秒），默认 1.45 × push（mountain 模式默认 1.85 × push） */
  maxSpeed?: number;
  /** 边缘抖多少（格） */
  jitter?: number;
  /** 边缘锯齿缺口增强（格，默认 0）：> 0 时在洞口/坑沿叠加多瓣撕裂起伏 */
  ragged?: number;
  /** 破坏尺度档位，默认 normal（保持原样）；mountain 启用多尺度成片飞石与高速锥幕 */
  scaleMode?: BreakScaleMode;
  /** 坑沿受压倾斜翘起方块：true 用默认参数；仅 sphere / capsule / cone 生效 */
  rimTilt?: RimTiltOptions | boolean;
  /** 破坏粒子最多几颗（默认见各形状） */
  maxParticles?: number;
  /** 原版 poof、explosion 烟多少（倍数，默认 0 = 不出；烟尘团见 dust） */
  smoke?: number;
  /** 烟尘团多少（倍数，默认 1；0 = 不出） */
  dust?: number;
  /** 尘的颜色（sRGB），默认古城深板岩灰 */
  dustColor?: Rgb;
  /** 碎块停住以后多久开始缩（秒，默认 2.5） */
  linger?: number;
  /** 边长 ≥ 0.33 的碎块落地时速度超过它（格/秒）就再碎成几块小渣；0 = 不碎 */
  shatter?: number;
  /** 小碎渣边长范围（格），默认球 0.05～0.2、其余 0.07～0.24 */
  chipSize?: readonly [number, number];
  /** 拖发光亮线的碎渣/碎块 */
  trails?: BreakTrailOptions;
  /** 碎格冒的尘晚几秒起（默认 0） */
  dustDelay?: number;
};

/** 炸坑：中心、半径（格）；verticalScale 压扁竖直深度（默认 1） */
export type SphereBreak = BreakEventCommon & { kind: 'sphere'; sec: number; center: V3; radius: number; spreadSpeed?: number; verticalScale?: number };
/** 撞穿：带时刻的路径，截面圆或椭圆 */
export type CapsuleBreak = BreakEventCommon & { kind: 'capsule'; path: readonly PathPoint[]; radius?: number; width?: number; height?: number };
/** 音爆隧道：起点到终点、起点半径 r0 到终点半径 r1 */
export type ConeBreak = BreakEventCommon & { kind: 'cone'; sec: number; from: V3; to: V3; r0: number; r1: number; speed?: number };
/** 飞溅：不碎格，只从方块表面崩出碎渣 */
export type SprayBreak = BreakEventCommon & {
  kind: 'spray';
  sec: number;
  at: V3;
  count: number;
  normal?: V3;
  radius?: number;
  ring?: number;
  spreadSpeed?: number;
  speed?: number;
  cone?: number;
  size?: readonly [number, number];
  kick?: V3;
};
/** 吸：不碎格，地上碎块成串卷进一点 */
export type SuckBreak = BreakEventCommon & { kind: 'suck'; sec0: number; sec1: number; to: V3; radius: number; ground: number; count: number; streams?: number; size?: readonly [number, number]; swirl?: number };
export type BreakEvent = SphereBreak | CapsuleBreak | ConeBreak | SprayBreak | SuckBreak;

export type MountainBreakPreset = 'mortarBig' | 'wallBreach' | 'wardenSlam' | 'sonicTrench';

const GOLD_TRAIL: Rgb = [1, 0.82, 0.38];
const SONIC_TRAIL: Rgb = [0.55, 0.95, 1];

export const MOUNTAIN_BREAK_PRESETS: Record<
  MountainBreakPreset,
  {
    radius?: number;
    verticalScale?: number;
    width?: number;
    height?: number;
    r0?: number;
    r1?: number;
    scaleMode: BreakScaleMode;
    jitter: number;
    ragged: number;
    push: number;
    spread: number;
    lift: number;
    maxSpeed?: number;
    maxDebris: number;
    chips: number;
    maxParticles: number;
    shatter: number;
    linger: number;
    rimTilt: RimTiltOptions;
    trails: BreakTrailOptions;
  }
> = {
  /** 迫击炮爆山级炸坑：半径 5.2 格（直径 ~10.4 格）、深 3.5～4.5 格、满屏多尺度飞石与金色亮线 */
  mortarBig: {
    radius: 5.2,
    verticalScale: 0.65,
    scaleMode: 'mountain',
    jitter: 0.75,
    ragged: 0.95,
    push: 34,
    spread: 16,
    lift: 18,
    maxSpeed: 54,
    maxDebris: 520,
    chips: 1500,
    maxParticles: 4200,
    shatter: 12,
    linger: 2.2,
    rimTilt: { width: 2.3, maxDeg: 28, maxLift: 0.48, density: 0.68, maxCount: 95 },
    trails: { count: 72, dur: 0.48, color: GOLD_TRAIL, width: 0.028, fall: 1.05, includeDebris: true },
  },
  /** 强者撞穿整面厚墙：宽 6.2 格 × 高 5.2 格锯齿状贯穿大洞、成片砖墙向前喷涌翻滚 */
  wallBreach: {
    width: 6.2,
    height: 5.2,
    scaleMode: 'mountain',
    jitter: 0.65,
    ragged: 1.15,
    push: 34,
    spread: 18,
    lift: 11,
    maxDebris: 460,
    chips: 1300,
    maxParticles: 3600,
    shatter: 12,
    linger: 2.2,
    rimTilt: { width: 2.0, maxDeg: 26, maxLift: 0.4, density: 0.62, maxCount: 80 },
    trails: { count: 68, dur: 0.44, color: GOLD_TRAIL, width: 0.026, fall: 1.1, includeDebris: true },
  },
  /** 监守者灾变级砸地：半径 7.5 格（直径 15 格）震塌巨坑 + 宽阔压斜翘起地表带 */
  wardenSlam: {
    radius: 7.5,
    verticalScale: 0.56,
    scaleMode: 'mountain',
    jitter: 0.85,
    ragged: 1.15,
    push: 38,
    spread: 20,
    lift: 22,
    maxSpeed: 60,
    maxDebris: 680,
    chips: 2000,
    maxParticles: 4800,
    shatter: 12,
    linger: 2.4,
    rimTilt: { width: 2.8, maxDeg: 32, maxLift: 0.56, density: 0.72, maxCount: 140 },
    trails: { count: 88, dur: 0.5, color: GOLD_TRAIL, width: 0.03, fall: 1.0, includeDebris: true },
  },
  /** 监守者音爆贯通巨沟：宽 5.4～8.4 格（r0=2.7 → r1=4.2）、深 4～6 格长数十米贯通沟 + 青色亮线与沟沿翘块 */
  sonicTrench: {
    r0: 2.7,
    r1: 4.2,
    scaleMode: 'mountain',
    jitter: 0.55,
    ragged: 0.85,
    push: 30,
    spread: 24,
    lift: 16,
    maxDebris: 640,
    chips: 1800,
    maxParticles: 4200,
    shatter: 12,
    linger: 2.2,
    rimTilt: { width: 2.1, maxDeg: 26, maxLift: 0.42, density: 0.58, maxCount: 120 },
    trails: { count: 85, dur: 0.5, color: SONIC_TRAIL, width: 0.03, len: 0.11, fall: 1.0, includeDebris: true },
  },
};

/** 取出某个爆山级预设对应的通用 BreakEventCommon 参数，调用方显式传的项优先生效 */
export const mountainPresetCommon = (preset: MountainBreakPreset): BreakEventCommon => {
  const p = MOUNTAIN_BREAK_PRESETS[preset];
  return {
    scaleMode: p.scaleMode,
    jitter: p.jitter,
    ragged: p.ragged,
    push: p.push,
    spread: p.spread,
    lift: p.lift,
    ...(p.maxSpeed !== undefined ? { maxSpeed: p.maxSpeed } : {}),
    maxDebris: p.maxDebris,
    chips: p.chips,
    maxParticles: p.maxParticles,
    shatter: p.shatter,
    linger: p.linger,
    rimTilt: p.rimTilt,
    trails: p.trails,
  };
};

/** 快捷生成爆山级迫击炮/砸地巨坑 SphereBreak */
export const mountainSphereBreak = (o: Omit<SphereBreak, 'kind' | 'radius'> & { preset?: 'mortarBig' | 'wardenSlam'; radius?: number }): SphereBreak => {
  const preset = o.preset ?? 'mortarBig';
  const p = MOUNTAIN_BREAK_PRESETS[preset];
  const { preset: _p, ...rest } = o;
  return {
    kind: 'sphere',
    radius: p.radius!,
    verticalScale: p.verticalScale,
    ...mountainPresetCommon(preset),
    ...rest,
  };
};

/** 快捷生成爆山级撞穿整面厚墙 CapsuleBreak */
export const mountainWallBreach = (o: Omit<CapsuleBreak, 'kind'>): CapsuleBreak => {
  const p = MOUNTAIN_BREAK_PRESETS.wallBreach;
  return {
    kind: 'capsule',
    width: p.width,
    height: p.height,
    ...mountainPresetCommon('wallBreach'),
    ...o,
  };
};

/** 快捷生成爆山级音爆贯通巨沟 ConeBreak */
export const mountainSonicTrench = (o: Omit<ConeBreak, 'kind' | 'r0' | 'r1'> & { r0?: number; r1?: number }): ConeBreak => {
  const p = MOUNTAIN_BREAK_PRESETS.sonicTrench;
  return {
    kind: 'cone',
    r0: p.r0!,
    r1: p.r1!,
    ...mountainPresetCommon('sonicTrench'),
    ...o,
  };
};

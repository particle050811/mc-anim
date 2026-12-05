// 方块崩碎事件类型与 'mountain' 档的破坏预设（零 asset: 纯模块，不引 react、three、真实方块表，可供纯模块时间线/声音/环境交互安全导入）。
// 'mountain' 这一档现在是爆墙级（用户 12-05 定：「我们的画面应该只能做出爆墙级，做不出爆山级，所以以爆墙级为目标去做」；名字发布后再改）：
// - 人被打飞、强者冲撞撞墙：撞出比身子大一圈的洞（洞最大约 3 × 3.8 格），墙薄就撞穿；洞沿压斜翘起（rimTilt）；碎块顺冲击方向飞出去、落地。
// - 砸地、炮落地：坑跟力度走，最重到原版 TNT（威力 4）炸在土里那么大（半径 3 格上下，最大 3.6）；坑沿崩开、压斜。
// - 监守者撞墙、音爆：路径上的墙开洞、打穿，沟宽 3～5 格，不扫平整条街。
// - 碎块读得清：整块、半块为主（不过一格大，看得出是哪种方块），一下一两百块以内、飞 10～25 格/秒；不要满屏成片的飞石幕，不要贴镜头一闪一闪的大块。
// 四档（mortarBig 炮坑、wallBreach 撞墙洞、wardenSlam 监守者砸地、sonicTrench 音爆沟）是默认量，调用处显式给的优先。重击大碎块留金色/冷青色亮线（用户 12-04 拍板第 6 条）。
import type { V3 } from '../../engine/core/坐标.ts';
import type { Rgb } from './烟尘计划.ts';

/** 破坏尺度档位：normal 保持原样（兼容旧段）；mountain 是爆墙级（见文件头）：整块、半块为主的碎法、大碎块可留亮线 */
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
  /** 也从大碎块里挑亮线（用户 12-04 拍板第 6 条：重击大碎块留金色亮线），默认 false 兼容旧段 */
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
  /** 球形爆炸碎块速度封顶（格/秒），默认 1.45 × push */
  maxSpeed?: number;
  /** 边缘抖多少（格） */
  jitter?: number;
  /** 边缘锯齿缺口增强（格，默认 0）：> 0 时在洞口/坑沿叠加多瓣撕裂起伏 */
  ragged?: number;
  /** 破坏尺度档位，默认 normal（保持原样）；mountain 是爆墙级（见 BreakScaleMode） */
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
  /** 炮坑：半径 3 格（TNT 量级）、深 2 格上下，碎块往上往外一个锥面飞 10～25 格/秒、落地 */
  mortarBig: {
    radius: 3.0,
    verticalScale: 0.7,
    scaleMode: 'mountain',
    jitter: 0.6,
    ragged: 0.6,
    push: 15,
    spread: 6,
    lift: 9,
    maxSpeed: 24,
    maxDebris: 150,
    chips: 280,
    maxParticles: 1800,
    shatter: 12,
    linger: 2.2,
    rimTilt: { width: 1.6, maxDeg: 24, maxLift: 0.35, density: 0.6, maxCount: 36 },
    trails: { count: 22, dur: 0.4, color: GOLD_TRAIL, width: 0.024, fall: 1.1, includeDebris: true },
  },
  /** 撞墙洞：宽 2.4 × 高 3.4 格（比身子大一圈，调用处给了照给的），碎块顺冲击方向往前喷 */
  wallBreach: {
    width: 2.4,
    height: 3.4,
    scaleMode: 'mountain',
    jitter: 0.5,
    ragged: 0.6,
    push: 15,
    spread: 5,
    lift: 4,
    maxDebris: 130,
    chips: 260,
    maxParticles: 1600,
    shatter: 12,
    linger: 2.2,
    rimTilt: { width: 1.4, maxDeg: 22, maxLift: 0.3, density: 0.55, maxCount: 30 },
    trails: { count: 18, dur: 0.38, color: GOLD_TRAIL, width: 0.022, fall: 1.15, includeDebris: true },
  },
  /** 监守者砸地：半径 3.6 格的坑（比 TNT 略大），坑沿压斜翘起一圈 */
  wardenSlam: {
    radius: 3.6,
    verticalScale: 0.6,
    scaleMode: 'mountain',
    jitter: 0.6,
    ragged: 0.7,
    push: 16,
    spread: 7,
    lift: 10,
    maxSpeed: 26,
    maxDebris: 170,
    chips: 320,
    maxParticles: 2000,
    shatter: 12,
    linger: 2.4,
    rimTilt: { width: 1.8, maxDeg: 26, maxLift: 0.4, density: 0.62, maxCount: 48 },
    trails: { count: 26, dur: 0.42, color: GOLD_TRAIL, width: 0.026, fall: 1.05, includeDebris: true },
  },
  /** 音爆沟：宽 3～5 格（r0 1.5 → r1 2.4），碎块往两边翻、拖青色亮线 */
  sonicTrench: {
    r0: 1.5,
    r1: 2.4,
    scaleMode: 'mountain',
    jitter: 0.45,
    ragged: 0.5,
    push: 15,
    spread: 9,
    lift: 8,
    maxDebris: 160,
    chips: 340,
    maxParticles: 2000,
    shatter: 12,
    linger: 2.2,
    rimTilt: { width: 1.5, maxDeg: 22, maxLift: 0.32, density: 0.52, maxCount: 40 },
    trails: { count: 30, dur: 0.45, color: SONIC_TRAIL, width: 0.026, len: 0.1, fall: 1.05, includeDebris: true },
  },
};

/** 取出某个预设对应的通用 BreakEventCommon 参数，调用方显式传的项优先生效 */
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

/** 快捷生成炮坑、砸地坑 SphereBreak */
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

/** 快捷生成撞墙洞 CapsuleBreak */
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

/** 快捷生成音爆沟 ConeBreak */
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

// 一个镜头的画面参数：天空、灯、雾、描边、景深、泛光、调色、亮光、转场。纯数据和纯函数，不碰 three，镜头文件（镜头/<名>/镜头.ts）里写，画布照它画。
// 颜色写 sRGB 的十六进制，strength 是线性倍数；方向是场景坐标（Z 朝上）、指向光源；像素数按 1080P 写，画布照输出倍数放大。
import type { V3 } from '@engine/core/坐标.ts';

/** 点光：像素化的光斑，照亮角色和近处方块。wrap 0 = 只照正对着的面，1 = 背面也照到；glow 是灯本身在风雪里晕开的亮度，默认 0（补光灯看不见），眼睛、核心这类真在发光的东西给 1 */
export type Lamp = { pos: V3; radius: number; color: string; strength: number; wrap?: number; glow?: number };

export type Look = {
  sky: {
    top: string;
    horizon: string;
    /** 地平线以下 */
    bottom: string;
    /** 渐变多快从地平线色变到天顶色，越小越快 */
    spread: number;
    strength: number;
    /** 星星密度 0～1 */
    stars?: number;
    /** 方块月亮（或太阳）：方向、边长（弧度）、颜色、亮度 */
    moon?: { dir: V3; size: number; color: string; strength: number };
    /** 像素云：遮住多少天 0～1、颜色 */
    clouds?: { cover: number; color: string; strength: number; drift: number };
  };
  /** 主光：受光面一档、背光面一档，带像素化的影子 */
  sun: { dir: V3; color: string; strength: number };
  /** 影子里的颜色：朝天的面、朝地的面 */
  shade: { up: string; down: string; strength: number };
  /** 不投影的侧光，勾出背光那侧的边 */
  kick?: { dir: V3; color: string; strength: number };
  lamps?: readonly Lamp[];
  /** 树影：从主光方向投下来的像素化斑驳，amount 0～1，scale 是斑块大小（米）；edge 是影子的边：过了 at 往 dir 那边 soft 米就全在阳光里 */
  dapple?: { amount: number; scale: number; edge?: { at: V3; dir: V3; soft: number } };
  fog: { color: string; strength: number; near: number; far: number; max: number; /** 贴地的雾：离地 height 米衰减到 1/e */ low?: { base: number; height: number; density: number } };
  /**
   * 风雪。density 0～1.5：1 = clear 之外再走三十米就只剩轮廓，1.5 接近白茫茫；wind 每秒几米（正 = 往画面右边吹），fall 每秒落几米，
   * color × strength 是被照亮的雪的颜色，streak 是雪粒顺风拉多长。镜头到 clear 米以内是主体，雪雾不盖、雪粒和雪幕只留一点
   */
  storm?: {
    density: number; wind: number; fall: number; color: string; strength: number; streak: number; clear?: number;
    /** 出了 clear 再走多少米雾就满，默认 30。大全景放长，远处的山才留得住影子 */
    reach?: number;
    /** 最远处最多盖住多少 0～1，默认照 density 算（1 → 0.9） */
    veil?: number;
    /** 雪幕之间暗处的颜色，默认是 color 压到很暗的蓝 */
    deep?: string;
    /** 阵风 0～1，默认 0.5：风快一截、雪幕浓一截，几秒一阵，不跟拍子 */
    surge?: number;
    /** 贴地吹的雪沫：底高、多高散完（米）、浓度。low.base 和 eye.center 是场景坐标，镜头里用 舞台.ts 的 onStage 换过来 */
    low?: { base: number; height: number; amount: number };
    /** 风眼：雪绕着一根竖轴转。radius 是 base 高度上最里一圈的半径，flare 是每升高 1 米半径加几米（漏斗），spin 是外缘每秒几米，amount 是浓度 */
    eye?: { center: V3; radius: number; height: number; flare: number; spin: number; amount: number };
  };
  /**
   * 整座山跟着摆（场景坐标，换舞台时不动它）：at 是山脚中心，往上 tall 米摆满 shift（米），离山轴 inner 米以内全摆、outer 米以外不动；swell 是往外鼓多少米。
   * 在着色器里挪顶点，地形和插在山上的东西一起动；影子和光斑仍按没动时算，不会跟着闪
   */
  heave?: { at: V3; tall: number; inner: number; outer: number; shift: V3; swell: number };
  ink: { width: number; color: string; /** 从几米开始变细、到几米没有 */ fadeFrom: number; fadeTo: number; /** 面与面交界的细线 0～1 */ crease: number; /** 描边外的暗晕 0～1 */ halo: number };
  occlusion: number;
  focus: { dist: number; /** 焦点前后多少米内是清楚的 */ depth: number; blur: number; nearBlur?: number };
  bloom: { strength: number; threshold: number; tint?: string };
  grade: {
    exposure: number;
    contrast: number;
    saturation: number;
    /** 暗部、亮部各偏什么色（乘上去，白 = 不偏） */
    shadowTint: string;
    lightTint: string;
    vignette: number;
    aberration: number;
    /** 压到黑 0～1 */
    black: number;
  };
  /** 亮一下 0～1。at 是光在画面上哪儿（画面比例，左上角原点），reach 照多远（画面高的几倍）；两样都不给就是整屏蒙一层色 */
  flash?: { amount: number; color?: string; at?: readonly [number, number]; reach?: number };
  /**
   * 切镜时挡在镜头前的东西，转场.ts 的切口表给，镜头文件不写。长度都以画面高为 1、画面中心为原点。
   * slab 整根的东西掠过（树干、肉柱），chunks 成团的方块掠过，burst 方块从中间往外炸开，gale 横风卷着雪扫过，haze 雪雾漫上来，jaws 上下合拢（眼皮、两排牙）
   */
  wipe?: {
    kind: 'slab' | 'chunks' | 'burst' | 'gale' | 'haze' | 'jaws';
    /** 暗、中、亮三档色 */
    tones: readonly [string, string, string];
    /** 往哪边走（单位向量，y 朝上）；jaws 是合在哪条高度、一颗牙多宽 */
    way: readonly [number, number];
    /** 前沿、后沿走到哪。burst 的 back 是炸开的半径；haze 是盖住几成、飘了多远；jaws 是离合拢还差多少、两头弯多少 */
    front: number;
    back: number;
    /** 方块多大、边上碎进去多深（jaws 是牙多长）、边糊多宽 */
    grid: number;
    rag: number;
    soft: number;
    seed: number;
  };
  /** 甩镜：整幅画面挪多少、顺着糊多长，都是画面宽高的几成（x 朝右、y 朝上） */
  whip?: { shift: readonly [number, number]; smear: readonly [number, number] };
  /** 漫画速度线：从画面边往里扎的尖线，center 是汇聚点（画面比例，左上角原点），seed 每拍换一次、不逐帧换 */
  rays?: { amount: number; center: readonly [number, number]; color: string; inner: number; seed: number };
};

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object | undefined ? (T[K] extends readonly unknown[] | undefined ? T[K] : DeepPartial<NonNullable<T[K]>>) : T[K] };

/** 在一份布光上改几项，嵌套的只改写到的字段；数组（灯、方向）整个换掉 */
export const mixLook = <T extends object>(base: T, change: DeepPartial<T>): T => {
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [key, value] of Object.entries(change)) {
    if (value === undefined) continue;
    const old = out[key];
    out[key] = value && typeof value === 'object' && !Array.isArray(value) && old && typeof old === 'object' && !Array.isArray(old) ? mixLook(old as object, value as object) : value;
  }
  return out as T;
};

/** 晴天雪原：受光面推到近白，影子是饱和的蓝 */
export const clearSnow: Look = {
  sky: { top: '#2f8fe8', horizon: '#b9f0ff', bottom: '#d8f2ff', spread: 0.42, strength: 1.05, clouds: { cover: 0.25, color: '#ffffff', strength: 1.1, drift: 0.4 } },
  sun: { dir: [-0.6, -0.62, 0.5], color: '#fff0c8', strength: 1.2 },
  shade: { up: '#a3c0f2', down: '#7f9be0', strength: 0.56 },
  fog: { color: '#a9d8ff', strength: 1, near: 60, far: 420, max: 0.75 },
  ink: { width: 6.5, color: '#0d0f16', fadeFrom: 9, fadeTo: 26, crease: 0.35, halo: 0.45 },
  occlusion: 0.8,
  focus: { dist: 6, depth: 2.5, blur: 9 },
  bloom: { strength: 0.35, threshold: 0.95 },
  grade: { exposure: 1, contrast: 1.12, saturation: 1.22, shadowTint: '#f2f4ff', lightTint: '#fffaf2', vignette: 0.62, aberration: 0.6, black: 0 },
};

/** 对峙：几乎全黑，只有主角一团光，敌人在红光里露半边 */
export const redDark: Look = {
  sky: { top: '#05060d', horizon: '#1a0b14', bottom: '#0a0508', spread: 0.5, strength: 0.7, stars: 0.35 },
  sun: { dir: [0.8, 0.45, 0.4], color: '#ff2a2a', strength: 0.55 },
  shade: { up: '#1b2140', down: '#1a0a10', strength: 0.22 },
  fog: { color: '#12060c', strength: 1, near: 20, far: 160, max: 0.9 },
  ink: { width: 6.5, color: '#050305', fadeFrom: 14, fadeTo: 60, crease: 0.35, halo: 0.5 },
  occlusion: 0.9,
  focus: { dist: 8, depth: 6, blur: 6 },
  bloom: { strength: 0.85, threshold: 0.8 },
  grade: { exposure: 1, contrast: 1.18, saturation: 1.25, shadowTint: '#eef0ff', lightTint: '#fff4ea', vignette: 0.75, aberration: 0.8, black: 0 },
};

/** 决战夜暴雪：深蓝底，冷白雪雾，血肉一侧发暗红 */
export const stormNight: Look = {
  sky: { top: '#0a1430', horizon: '#3b5b93', bottom: '#1a2748', spread: 0.7, strength: 0.8 },
  sun: { dir: [-0.6, -0.5, 0.65], color: '#cfe6ff', strength: 0.95 },
  shade: { up: '#3f63b8', down: '#2b2f63', strength: 0.42 },
  kick: { dir: [0.85, 0.35, 0.15], color: '#ff2f57', strength: 0.5 },
  fog: { color: '#3d5f9c', strength: 0.8, near: 30, far: 380, max: 0.85 },
  storm: { density: 0.7, wind: 26, fall: 9, color: '#a9c9ff', strength: 0.75, streak: 1 },
  ink: { width: 6, color: '#060812', fadeFrom: 60, fadeTo: 260, crease: 0.35, halo: 0.45 },
  occlusion: 0.8,
  focus: { dist: 90, depth: 120, blur: 5 },
  bloom: { strength: 0.6, threshold: 0.9 },
  grade: { exposure: 1.05, contrast: 1.18, saturation: 1.18, shadowTint: '#eaf0ff', lightTint: '#fbfdff', vignette: 0.6, aberration: 0.8, black: 0 },
};

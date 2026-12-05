// 环境交互的零件（纯模块）：重落地、疾跑踩地、人和怪撞墙、砸地冲击。用户 12-02「打斗的反馈包括……3. 对于环境的交互」，12-01「强者……直接撞碎方块」。
// 每个给一包 `EnvFx`：breaks（方块崩碎计划.ts 的事件：碎格的坑、洞，不碎格的飞溅），调用处并进画布那份崩碎计划（planBreaks 的 events，画布的 breaks 画碎块、碎渣、洞壁）；
// puffs（烟尘计划.ts，烟尘团.tsx 画）；cracks（裂纹计划.ts，裂纹.tsx 画）；shocks（冲击扭曲）；impacts（震屏）。
// 撞墙接「打击反馈」那一路的撞墙事件（位置、法线、速度）：at 是身体中心碰到墙的那一点、那一刻，normal 是墙面朝外（朝撞过来的那边），velocity 是身体速度。
// clip：给了就让裂纹停在表面到头的地方（方块崩碎计划.ts 的 exposedSurface(world, 法线)）。坐标：场景坐标（Z 朝上，格）；时间：秒。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp } from '../../engine/core/数学.ts';
import { mountainSphereBreak, mountainWallBreach, type BreakEvent } from './方块崩碎预设.ts';
import type { Shock } from './冲击扭曲状态.ts';
import { crackDecal, type CrackDecal } from './裂纹计划.ts';
import { dustColors, dustJet, dustRing, type Puff, type Rgb } from './烟尘计划.ts';
import type { Impact } from './震屏.ts';

/** 破坏规模档位：normal 保持旧段默认；mountain 是爆墙级（方块崩碎预设.ts 文件头）：洞比身子大一圈（最大 3 × 3.8 格）、坑到 TNT 量级、坑沿压斜方块 */
export type EnvTier = 'normal' | 'mountain';

export type EnvFx = { breaks: BreakEvent[]; puffs: Puff[]; cracks: CrackDecal[]; shocks: Shock[]; impacts: Impact[] };
export const emptyEnvFx = (): EnvFx => ({ breaks: [], puffs: [], cracks: [], shocks: [], impacts: [] });
/** 几包并成一包（崩碎事件按顺序接起来：并进计划的事件数组要是同一个对象，各帧才只算一次计划） */
export const mergeEnvFx = (...list: readonly EnvFx[]): EnvFx => ({
  breaks: list.flatMap((f) => f.breaks),
  puffs: list.flatMap((f) => f.puffs),
  cracks: list.flatMap((f) => f.cracks),
  shocks: list.flatMap((f) => f.shocks),
  impacts: list.flatMap((f) => f.impacts),
});

const up: V3 = [0, 0, 1];
const norm = (v: readonly number[]): V3 => {
  const n = Math.hypot(v[0]!, v[1]!, v[2]!);
  return n < 1e-9 ? [0, 0, 1] : [v[0]! / n, v[1]! / n, v[2]! / n];
};
const add = (a: readonly number[], b: readonly number[], k = 1): V3 => [a[0]! + b[0]! * k, a[1]! + b[1]! * k, a[2]! + b[2]! * k];
type Clip = (p: V3) => boolean;

/** 重落地：一圈碎渣崩起来、尘浪贴地推开、地上一圈放射裂纹和压暗的浅坑；strength 1 ≈ 几格高跳下来，2 ≈ 从十几格砸下来；crater 再炸掉脚下一两格。
 *  tier: 'mountain'（爆墙级）落地砸出半径 1.8～3.2 格的坑、坑沿压斜翘块；cracks: false 可关掉黑条纹贴花 */
export const heavyLanding = (o: { sec: number; at: V3; strength?: number; crater?: boolean; tier?: EnvTier; cracks?: boolean; dustColor?: Rgb; seed?: number; clip?: Clip }): EnvFx => {
  const s = o.strength ?? 1;
  const seed = o.seed ?? 1;
  const color = o.dustColor ?? dustColors.deepslate;
  const isMountain = o.tier === 'mountain';
  const showCracks = o.cracks ?? !isMountain;
  if (isMountain) {
    const r = clamp(1.4 + 0.8 * s, 1.8, 3.2);
    const breaks: BreakEvent[] = [
      mountainSphereBreak({
        preset: 'mortarBig',
        sec: o.sec,
        center: [o.at[0], o.at[1], o.at[2] - 0.5],
        radius: r,
        verticalScale: 0.55,
        push: 11 + 3 * s,
        spread: 5 + 2 * s,
        lift: 7 + 2.5 * s,
        maxDebris: Math.round(50 + 35 * s),
        chips: Math.round(120 + 70 * s),
        rimTilt: { width: 1.6, maxDeg: 24, maxLift: 0.36, density: 0.62, maxCount: 34 },
        dustColor: color,
        seed: seed * 7 + 2,
      }),
      { kind: 'spray', sec: o.sec, at: o.at, count: Math.round(60 + 50 * s), radius: r + 1.2, ring: Math.max(1.0, r * 0.5), spreadSpeed: 28, speed: 6 + 3 * s, cone: 0.7, size: [0.08, 0.24 + 0.06 * s], dust: 0, dustColor: color, seed: seed * 7 + 1 },
    ];
    return {
      breaks,
      puffs: [
        ...dustRing({ sec: o.sec, at: o.at, radius: r * 1.9, height: 0.55 + 0.3 * s, count: Math.round(40 + 22 * s), color, floor: o.at[2], seed: seed * 7 + 3 }),
        ...dustJet({ sec: o.sec, at: add(o.at, up, 0.3), dir: up, speed: 4 + 2 * s, count: Math.round(10 + 7 * s), cone: 1.1, size: 0.6 + 0.25 * s, life: 1.8, color, floor: o.at[2], seed: seed * 7 + 4 }),
      ],
      cracks: showCracks ? [crackDecal({ sec: o.sec, at: o.at, normal: up, radius: r * 1.4, inner: r * 0.55, branches: Math.round(10 + 3 * s), width: 0.08 + 0.03 * s, rings: 2, dent: { radius: r * 0.8, alpha: 0.25 }, growSpeed: 45 + 15 * s, seed: seed * 7 + 5, clip: o.clip })] : [],
      shocks: [
        { at: add(o.at, up, 0.4), sec: o.sec, radius: r * 1.6, strength: 1.1, chroma: 0.13, blur: 0.035, rim: 0.18, rimColor: [0.95, 0.88, 0.78] },
      ],
      impacts: [{ sec: o.sec, strength: 0.012 * s, dir: [0, 0, -1], durationSec: 0.38 }],
    };
  }
  const breaks: BreakEvent[] = [
    { kind: 'spray', sec: o.sec, at: o.at, count: Math.round(30 + 50 * s), radius: 0.7 + 1.3 * s, ring: 0.25, spreadSpeed: 22, speed: 4 + 4 * s, cone: 0.8, size: [0.06, 0.18 + 0.08 * s], dust: 0, dustColor: color, seed: seed * 7 + 1 },
  ];
  if (o.crater) breaks.push({ kind: 'sphere', sec: o.sec, center: [o.at[0], o.at[1], o.at[2] - 0.55], radius: 0.75 + 0.25 * s, jitter: 0.35, push: 9, lift: 6, dustColor: color, seed: seed * 7 + 2 });
  return {
    breaks,
    puffs: [
      ...dustRing({ sec: o.sec, at: o.at, radius: 2 + 2.6 * s, height: 0.35 + 0.25 * s, count: Math.round(24 + 18 * s), color, floor: o.at[2], seed: seed * 7 + 3 }),
      ...dustJet({ sec: o.sec, at: add(o.at, up, 0.2), dir: up, speed: 2 + 1.5 * s, count: Math.round(4 + 4 * s), cone: 1.2, size: 0.4 + 0.2 * s, life: 1.4, color, floor: o.at[2], seed: seed * 7 + 4 }),
    ],
    cracks: showCracks
      ? [crackDecal({ sec: o.sec, at: o.at, normal: up, radius: 1 + 2 * s, inner: 0.25, branches: Math.round(7 + 3 * s), width: 0.065 + 0.03 * s, rings: s >= 1 ? 1 : 0, dent: { radius: 0.7 + 0.4 * s, alpha: 0.22 + 0.1 * s }, growSpeed: 35 + 15 * s, seed: seed * 7 + 5, clip: o.clip })]
      : [],
    shocks: [{ at: add(o.at, up, 0.3), sec: o.sec, radius: 1.2 + 1.6 * s, strength: 0.9, chroma: 0.1, blur: 0.03 }],
    impacts: [{ sec: o.sec, strength: 0.006 * s, dir: [0, 0, -1], durationSec: 0.3 }],
  };
};

export type Footstep = { sec: number; at: V3; dir: V3 };
/** 疾跑踩地：每步往后踢一小撮碎渣和尘（dir 是跑的方向）；strong（强者）每步再压一个带细裂纹的浅坑；cracks 为 false 时不出 2D 黑条纹脚印贴花 */
export const footstepsFx = (o: { steps: readonly Footstep[]; strong?: boolean; cracks?: boolean; dustColor?: Rgb; seed?: number; clip?: Clip }): EnvFx => {
  const seed = o.seed ?? 1;
  const strong = o.strong ?? false;
  const showCracks = o.cracks ?? true;
  const color = o.dustColor ?? dustColors.deepslate;
  const fx = emptyEnvFx();
  o.steps.forEach((st, i) => {
    const d = norm([st.dir[0], st.dir[1], 0]);
    const back: V3 = [-d[0], -d[1], 0];
    const k = seed * 101 + i * 13;
    fx.breaks.push({ kind: 'spray', sec: st.sec, at: st.at, count: strong ? 24 : 8, radius: 0.35, speed: strong ? 6 : 3.5, cone: 0.7, size: [0.05, strong ? 0.18 : 0.12], kick: [back[0] * (strong ? 4 : 2.5), back[1] * (strong ? 4 : 2.5), 0.8], dust: 0, seed: k });
    fx.puffs.push(...dustJet({ sec: st.sec, at: add(st.at, up, 0.12), dir: [back[0], back[1], 0.5], speed: strong ? 4 : 2.6, count: strong ? 7 : 3, cone: 0.7, size: strong ? 0.5 : 0.32, life: strong ? 1.4 : 1.0, alpha: 0.55, color, floor: st.at[2], seed: k + 1 }));
    if (strong) {
      // 强者每步一个浅坑：坑口一圈细裂纹、压暗，坑边贴地冒一小撮尘
      if (showCracks) fx.cracks.push(crackDecal({ sec: st.sec, at: st.at, normal: up, radius: 1.15, inner: 0.15, branches: 7, width: 0.06, growSpeed: 30, dent: { radius: 0.75, alpha: 0.45 }, seed: k + 2, clip: o.clip }));
      fx.puffs.push(...dustRing({ sec: st.sec, at: st.at, radius: 1.0, height: 0.22, count: 6, color, floor: st.at[2], seed: k + 3 }));
    }
  });
  return fx;
};

export type WallCrack = { width?: number; glowCool?: number; reach?: number; branches?: number; rim?: number };
/** 撞墙：penetrate（默认速度 ≥ 10 格/秒）撞穿一个身体大小的洞、碎块和尘往前喷；撞不穿就在墙上砸一个坑、碎块往回崩。洞口一圈放射裂纹
 *  exit：撞穿时墙多厚（格）和出口那面的裁剪；给了出口那面也崩一圈碎渣、长一圈裂纹（从出口那边看才看得见洞口裂开）
 *  crater：撞不穿时砸不砸坑（默认砸）；墙只有 1 格厚就别砸，砸掉一格就是个透亮的洞
 *  crack：洞口那圈裂纹的缝宽（格，默认 0.12）、裂纹头那一下热光几秒褪完（默认 0.12，裂纹计划.ts 的 glow.cool）：细柱子上粗缝加一路橙光，读成一根根藤蔓；
 *  reach 裂纹最远到哪（格，默认 洞口 + 2.4 + 0.05 × 速度）、branches 几条主裂纹（默认 10）、rim 黑缝两边新茬浅边多不透明（默认 0.4，裂纹计划.ts 的 rim）：
 *  长墙上裂纹爬满四五格、浅边被打中的暖光一照，一条条金线像树根（6-风矢借道 撞广场西墙） */
export const wallImpact = (o: { sec: number; at: V3; normal: V3; velocity: V3; width?: number; height?: number; penetrate?: boolean; depth?: number; exit?: { depth: number; clip?: Clip }; crater?: boolean; crack?: WallCrack; tier?: EnvTier; cracks?: boolean; dustColor?: Rgb; seed?: number; clip?: Clip }): EnvFx => {
  const seed = o.seed ?? 1;
  const color = o.dustColor ?? dustColors.deepslate;
  const speed = Math.max(1, Math.hypot(o.velocity[0], o.velocity[1], o.velocity[2]));
  const dir = norm(o.velocity);
  const n = norm(o.normal);
  const isMountain = o.tier === 'mountain';
  const showCracks = o.cracks ?? !isMountain;
  const width = o.width ?? (isMountain ? 2.4 : 1), height = o.height ?? (isMountain ? 3.4 : 2);
  const penetrate = o.penetrate ?? speed >= 10;
  const breaks: BreakEvent[] = [];
  const puffs: Puff[] = [];
  if (isMountain) {
    // 爆墙级：洞比身子大一圈，给大了也按 3 × 3.8 格收
    const holeW = clamp(width, 1.6, 3.0);
    const holeH = clamp(height, 2.4, 3.8);
    if (penetrate) {
      const depth = Math.max(o.depth ?? 3, 1.5);
      breaks.push(
        mountainWallBreach({
          path: [
            { sec: o.sec - 1.5 / speed, p: add(o.at, dir, -1.5) },
            { sec: o.sec + depth / speed, p: add(o.at, dir, depth) },
          ],
          width: holeW,
          height: holeH,
          push: clamp(speed * 0.7, 12, 22),
          spread: 5,
          lift: 4,
          dustColor: color,
          seed: seed * 11 + 1,
        }),
      );
      puffs.push(...dustJet({ sec: o.sec + 0.02, at: add(o.at, dir, 1.2), dir, speed: Math.max(9, speed * 0.4), count: 22, cone: 0.75, size: 0.85, life: 2.0, color, seed: seed * 11 + 2, spreadSec: 0.12 }));
    } else if (o.crater ?? true) {
      breaks.push(
        mountainSphereBreak({
          preset: 'mortarBig',
          sec: o.sec,
          center: add(o.at, n, -0.5),
          radius: Math.max(holeW, holeH) * 0.55,
          verticalScale: 0.85,
          push: clamp(speed * 0.55, 10, 18),
          spread: 6,
          lift: 4,
          dustColor: color,
          seed: seed * 11 + 3,
        }),
      );
    }
    const rimR = Math.max(holeW, holeH) * 0.5;
    breaks.push({ kind: 'spray', sec: o.sec, at: o.at, normal: n, count: 90, ring: rimR * 0.7, radius: rimR + 1.4, spreadSpeed: 44, speed: 10, cone: 0.75, size: [0.06, 0.24], kick: [dir[0] * 3, dir[1] * 3, dir[2] * 3], dust: 0, dustColor: color, seed: seed * 11 + 4 });
    puffs.push(...dustJet({ sec: o.sec, at: add(o.at, n, 0.4), dir: [n[0], n[1], n[2] + 0.3], speed: 6, count: 14, cone: 1.0, size: 0.75, life: 1.8, alpha: 0.6, color, seed: seed * 11 + 5 }));
    const cracks: CrackDecal[] = [];
    if (showCracks) {
      const inner = rimR + 0.2;
      const reach = o.crack?.reach ?? inner + 3.5 + 0.06 * speed;
      const glow = o.crack?.glowCool !== undefined ? { cool: o.crack.glowCool } : undefined;
      const rim = o.crack?.rim !== undefined ? { rim: o.crack.rim } : {};
      cracks.push(crackDecal({ sec: o.sec, at: o.at, normal: n, radius: reach, inner, branches: o.crack?.branches ?? 12, width: o.crack?.width ?? 0.14, rings: 1, growSpeed: 70, seed: seed * 11 + 6, clip: o.clip, ...(glow ? { glow } : {}), ...rim }));
    }
    if (penetrate && o.exit) {
      const out = add(o.at, n, -o.exit.depth);
      const m: V3 = [-n[0], -n[1], -n[2]];
      const t = o.sec + o.exit.depth / speed;
      breaks.push({ kind: 'spray', sec: t, at: out, normal: m, count: 140, ring: rimR * 0.7, radius: rimR + 1.8, spreadSpeed: 44, speed: 13, cone: 0.65, size: [0.06, 0.26], kick: [dir[0] * 9, dir[1] * 9, dir[2] * 9], dust: 0, dustColor: color, seed: seed * 11 + 7 });
    }
    return {
      breaks,
      puffs,
      cracks,
      shocks: [
        { at: o.at, sec: o.sec, radius: 3.6, strength: 1.2, chroma: 0.14, blur: 0.05, rim: 0.18, rimColor: [1, 0.9, 0.72] },
        { at: add(o.at, dir, 1.2), sec: o.sec + 0.05, radius: 5.2, ringSec: 0.4, strength: 0.6, chroma: 0.1 },
      ],
      impacts: [{ sec: o.sec, strength: clamp(0.0009 * speed, 0.008, 0.022), dir, durationSec: 0.4 }],
    };
  }
  if (penetrate) {
    const depth = o.depth ?? 3;
    breaks.push({
      kind: 'capsule',
      path: [
        { sec: o.sec - 1.2 / speed, p: add(o.at, dir, -1.2) },
        { sec: o.sec + depth / speed, p: add(o.at, dir, depth) },
      ],
      width: width + 0.3,
      height: height + 0.2,
      // 碎块喷得多、喷得远：往前推快一倍，两边也散开
      push: clamp(speed * 0.85, 12, 30),
      spread: 8,
      lift: 4,
      chips: 320,
      dustColor: color,
      seed: seed * 11 + 1,
    });
    puffs.push(...dustJet({ sec: o.sec + 0.02, at: add(o.at, dir, 1.0), dir, speed: speed * 0.35, count: 14, cone: 0.6, size: 0.6, life: 1.8, color, seed: seed * 11 + 2, spreadSec: 0.1 }));
  } else if (o.crater ?? true) {
    breaks.push({ kind: 'sphere', sec: o.sec, center: add(o.at, n, -0.35), radius: Math.max(width, height) * 0.45 + 0.2, jitter: 0.35, push: clamp(speed * 0.5, 6, 14), lift: 2, dustColor: color, seed: seed * 11 + 3 });
  }
  // 撞上那一面：一圈碎渣往外崩、一股尘往回喷
  breaks.push({ kind: 'spray', sec: o.sec, at: o.at, normal: n, count: 70, ring: Math.max(width, height) * 0.5, radius: Math.max(width, height) * 0.5 + 1.1, spreadSpeed: 40, speed: 8, cone: 0.7, size: [0.05, 0.2], kick: [dir[0] * 2, dir[1] * 2, dir[2] * 2], dust: 0, seed: seed * 11 + 4 });
  // 撞不穿的那股尘小一点、散一点，别一团糊在撞点上挡住裂纹
  puffs.push(...dustJet({ sec: o.sec, at: add(o.at, n, 0.3), dir: [n[0], n[1], n[2] + 0.3], speed: penetrate ? 3 : 4, count: penetrate ? 7 : 9, cone: penetrate ? 0.9 : 1.2, size: penetrate ? 0.5 : 0.32, life: 1.4, alpha: penetrate ? 0.6 : 0.45, color, seed: seed * 11 + 5 }));
  // 撞穿：裂纹从洞口（身子大小）起；撞不穿：从撞点附近起，撞点压暗一块
  const inner = penetrate ? Math.max(width, height) * 0.5 + 0.2 : 0.3;
  // 墙上的裂纹比地上的粗、长（原片 8:11 墙上那种又黑又粗、爬满一面墙）
  const reach = o.crack?.reach ?? inner + 2.4 + 0.05 * speed;
  const crackWidth = o.crack?.width ?? 0.12;
  const branches = o.crack?.branches ?? 10;
  const glow = o.crack?.glowCool !== undefined ? { cool: o.crack.glowCool } : undefined;
  const rim = o.crack?.rim !== undefined ? { rim: o.crack.rim } : {};
  const cracks = showCracks ? [crackDecal({ sec: o.sec, at: o.at, normal: n, radius: reach, inner, branches, width: crackWidth, rings: 1, growSpeed: 60, dent: penetrate ? undefined : { radius: 0.8, alpha: 0.4 }, seed: seed * 11 + 6, clip: o.clip, ...(glow ? { glow } : {}), ...rim })] : [];
  if (penetrate && o.exit) {
    const out = add(o.at, n, -o.exit.depth);
    const m: V3 = [-n[0], -n[1], -n[2]];
    const t = o.sec + o.exit.depth / speed;
    breaks.push({ kind: 'spray', sec: t, at: out, normal: m, count: 140, ring: Math.max(width, height) * 0.5, radius: Math.max(width, height) * 0.5 + 1.6, spreadSpeed: 40, speed: 13, cone: 0.6, size: [0.05, 0.22], kick: [dir[0] * 9, dir[1] * 9, dir[2] * 9], dust: 0, seed: seed * 11 + 7 });
    if (showCracks) cracks.push(crackDecal({ sec: t, at: out, normal: m, radius: reach, inner, branches: o.crack?.branches ?? 11, width: crackWidth, rings: 1, growSpeed: 60, seed: seed * 11 + 8, clip: o.exit.clip, ...(glow ? { glow } : {}), ...rim }));
  }
  return {
    breaks,
    puffs,
    cracks,
    shocks: [{ at: o.at, sec: o.sec, radius: 2.2, strength: 1, chroma: 0.12, blur: 0.05 }],
    impacts: [{ sec: o.sec, strength: clamp(0.0006 * speed, 0.004, 0.015), dir }],
  };
};

/** 砸地冲击（监守者跳起来砸、锤子砸地）：砸点炸一个小坑，一圈碎渣按 16 格/秒往外一路被掀起来，地上一大圈放射裂纹，尘浪推开；
 *  tier: 'mountain'（爆墙级）监守者砸地：默认半径 3.6 格的坑（给大了按 4 格收）、坑沿压斜翘起、两层尘浪 */
export const groundSmash = (o: { sec: number; at: V3; radius?: number; strength?: number; tier?: EnvTier; cracks?: boolean; dustColor?: Rgb; seed?: number; clip?: Clip }): EnvFx => {
  const isMountain = o.tier === 'mountain';
  const r = isMountain ? Math.min(o.radius ?? 3.6, 4) : (o.radius ?? 4);
  const s = o.strength ?? 1;
  const seed = o.seed ?? 1;
  const color = o.dustColor ?? dustColors.deepslate;
  const showCracks = o.cracks ?? !isMountain;
  if (isMountain) {
    return {
      breaks: [
        mountainSphereBreak({
          preset: 'wardenSlam',
          sec: o.sec,
          center: [o.at[0], o.at[1], o.at[2] - 0.5],
          radius: r,
          verticalScale: 0.55,
          push: 14 + 3 * s,
          spread: 6 + 2 * s,
          lift: 8 + 3 * s,
          dustColor: color,
          seed: seed * 13 + 1,
        }),
        { kind: 'spray', sec: o.sec, at: o.at, count: Math.round(140 * s + 30 * r), ring: Math.max(1.2, r * 0.5), radius: r * 1.3, spreadSpeed: 24, speed: 7 + 2 * s, cone: 0.5, size: [0.08, 0.3], dust: 0, dustColor: color, seed: seed * 13 + 2 },
      ],
      puffs: [
        ...dustRing({ sec: o.sec, at: o.at, radius: r * 1.7, height: 0.8 + 0.25 * s, count: 64, color, floor: o.at[2], seed: seed * 13 + 3 }),
        ...dustRing({ sec: o.sec + 0.08, at: o.at, radius: r * 2.3, height: 0.5 + 0.2 * s, count: 44, color, floor: o.at[2], seed: seed * 13 + 6 }),
        ...dustJet({ sec: o.sec, at: add(o.at, up, 0.4), dir: up, speed: 6 + 2 * s, count: 18, cone: 1.0, size: 0.9, life: 2.2, color, floor: o.at[2], seed: seed * 13 + 4 }),
      ],
      cracks: showCracks ? [crackDecal({ sec: o.sec, at: o.at, normal: up, radius: r * 1.4, inner: r * 0.85, branches: 14, width: 0.12, rings: 2, growSpeed: 55, dent: { radius: r * 0.9, alpha: 0.25 }, seed: seed * 13 + 5, clip: o.clip })] : [],
      shocks: [
        { at: add(o.at, up, 0.5), sec: o.sec, radius: r * 1.5, strength: 1.25, chroma: 0.15, blur: 0.05, rim: 0.2, rimColor: [0.65, 0.96, 1] },
        { at: add(o.at, up, 0.5), sec: o.sec + 0.07, radius: r * 2.1, ringSec: 0.5, strength: 0.65, chroma: 0.1 },
      ],
      impacts: [{ sec: o.sec, strength: 0.02 * Math.min(1.6, s), dir: [0, 0, -1], durationSec: 0.55 }],
    };
  }
  return {
    breaks: [
      { kind: 'sphere', sec: o.sec, center: [o.at[0], o.at[1], o.at[2] - 0.4], radius: 1.1 + 0.4 * s, jitter: 0.4, push: 12, lift: 8, dustColor: color, seed: seed * 13 + 1 },
      { kind: 'spray', sec: o.sec, at: o.at, count: Math.round(140 * s + 30 * r), ring: 1.0, radius: r, spreadSpeed: 16, speed: 6 + 2 * s, cone: 0.45, size: [0.08, 0.32], dust: 0, seed: seed * 13 + 2 },
    ],
    puffs: [
      ...dustRing({ sec: o.sec, at: o.at, radius: r * 1.4, height: 0.6 + 0.2 * s, count: 50, color, floor: o.at[2], seed: seed * 13 + 3 }),
      ...dustJet({ sec: o.sec, at: add(o.at, up, 0.3), dir: up, speed: 4 + 2 * s, count: 10, cone: 0.9, size: 0.7, life: 2, color, floor: o.at[2], seed: seed * 13 + 4 }),
    ],
    cracks: showCracks ? [crackDecal({ sec: o.sec, at: o.at, normal: up, radius: r * 1.3, inner: 1.2 + 0.3 * s, branches: 12, width: 0.1, rings: 2, growSpeed: 40, dent: { radius: 1.8, alpha: 0.25 }, seed: seed * 13 + 5, clip: o.clip })] : [],
    shocks: [{ at: add(o.at, up, 0.4), sec: o.sec, radius: r * 1.2, strength: 1.1, chroma: 0.14, blur: 0.05 }],
    impacts: [{ sec: o.sec, strength: 0.014 * s, dir: [0, 0, -1], durationSec: 0.45 }],
  };
};

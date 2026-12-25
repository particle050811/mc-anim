// 第二镜（教堂里，亚波伦望向门外）几版共用的形状和小工具（纯数据、纯函数）。一版一个文件 `殿内-<主意>.ts`，选哪一版在 殿内.ts。
// 切口（cue.hall、cue.yard）、门外的酒狐、她眼睛几时亮（cue.lit）都归 开头-走位.ts，这里不改。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import type { StevePose } from '@库/角色/史蒂夫姿势.ts';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { Puff } from '@库/特效/烟尘计划.ts';
import { crownEye } from '../../../角色/亚波伦头顶眼.ts';
import type { HerFacePose, HerFaceKey } from '../../../角色/亚波伦表情.ts';
import { stance, type HerKey, type HerPose, type Stance } from '../../../角色/亚波伦招式.ts';
import type { WingShape } from '../../../角色/亚波伦翅膀.ts';
import type { Lamp } from '../../../特效/逐帧件.ts';
import { headingOf, type PosAt } from '../轨.ts';
import { foxSpot } from './开头-走位.ts';
import { add, progress, row } from './小工具.ts';
import type { SceneSound, Shot } from './类型.ts';

/** 教堂地毯顶面（库/地点/粉色教堂.tsx 的 dancePos；那边带着网格，纯数据引不得） */
export const floorZ = 9.0625;
/** 史蒂夫躺着的样子：at 是两脚跟中间那一点，头朝 head 那边（度，0 朝北、正 = 往左转） */
export type SteveLying = { at: V3; head: number; /** 往左歪、头往下沉几度 */ roll?: number; dip?: number; pose?: Partial<StevePose> };
export type HallCut = {
  her: { at: PosAt; /** 换镜头时直接出现在新位置的时刻 */ cuts?: readonly number[]; /** 度，0 朝北、180 朝南 */ yaw: (t: number) => number; moves: readonly HerKey[]; faces: readonly HerFaceKey[] };
  steve: (t: number) => SteveLying;
  shots: readonly Shot[];
  /** 离镜头几格以内不画：镜头退到墙外头时，中间隔着的墙靠它切掉 */
  near: (t: number) => number;
  /** 她转过来和门外对上的时刻：那双眼睛再亮一下 */
  met: number;
  /** 从这一刻起人没了，只剩烟 */
  gone: number;
  /** 场里压暗几成、教堂里的灯亮几成 */
  dim: number;
  indoor: number;
  /** 门外的花瓣雨亮几成 */
  rain?: number;
  lights: (t: number) => readonly Lamp[];
  puffs: readonly Puff[];
  glows?: (t: number) => readonly GlowItem[];
  sounds: readonly SceneSound[];
};

/** 史蒂夫原来躺的地方和样子（同上一部结算舞那个摆法，用户认可） */
export const sprawl = { armR: 0, armRRoll: -80, armL: 0, armLRoll: -80, legL: 0, legLRoll: -28, legR: 0, legRRoll: -28, headPitch: -20, headYaw: 14 } as const satisfies Partial<StevePose>;

// ── 转身 ──
/** 从 at 望向门外酒狐的朝向（度，0 朝北、180 朝南） */
export const toFox = (at: V3) => (headingOf(foxSpot[0] - at[0], foxSpot[1] - at[1]) + 360) % 360;
/** 身上一处的朝向随时刻怎么变：几个 [秒, 度]，中间两头缓 */
export type Turning = (t: number) => number;
export const turning = (...keys: readonly (readonly [sec: number, deg: number])[]): Turning => (t) => {
  let i = 0;
  while (i + 2 < keys.length && keys[i + 1]![0] <= t) i++;
  const p = keys[i]!, q = keys[i + 1] ?? p;
  return p === q ? p[1] : lerp(p[1], q[1], smoothstep01(progress(t, p[0], q[0])));
};
/** 头顶那只眼、头、上身、脚各朝哪：写的都是场景里的朝向 */
export type Turn = { crown: Turning; head: Turning; chest: Turning; feet: Turning };
/** 姿势照「正对着脚尖站」写，头、上身比脚多转的度数加在上面；open 是头顶那只眼睁开几成 */
export const turned = (turn: Turn, open: (t: number) => number = () => 1) => (s: Stance | ((t: number) => Stance)) => (t: number): HerPose => {
  const p = typeof s === 'function' ? s(t) : s, feet = turn.feet(t), head = turn.head(t) - feet, chest = turn.chest(t) - feet;
  return { ...stance({ ...p, torso: { ...p.torso, turn: (p.torso?.turn ?? 0) - chest }, hip: (p.hip ?? 0) - 0.5 * chest, look: [(p.look?.[0] ?? 0) - head, p.look?.[1] ?? 0, p.look?.[2] ?? 0] }), ...crownEye(turn.crown(t) - feet, open(t)) };
};
/** 头顶那只眼先眨一下、瞪圆，再眯起来 */
export const crownBlink = (from: number, narrow: number) => (t: number) => 1 - 0.88 * smoothstep01(progress(t, from, from + 0.03)) + 1.16 * smoothstep01(progress(t, from + 0.04, from + 0.09)) - 0.5 * smoothstep01(progress(t, narrow, narrow + 0.2));

// ── 样子 ──
/** 炸毛：两边翅膀往上支棱成一个 V */
export const hackles: WingShape = { lift: 77, sweep: 24, wrist: 29, fan: 0.48, curl: 0.5, wrap: 0, shiver: 0 };
/** 左手背在身后 */
export const behindBack = { left: [-0.14, -0.24, 0.98], elbowL: [-1, -0.4, 0] } as const satisfies Partial<Stance>;
export const face = (f: Partial<HerFacePose>): HerFacePose => ({ lid: 0, look: [0, 0], iris: 1, slant: 0, mouth: 'line', blink: false, ...f });

// ── 化烟 ──
const violet: Rgb = [0.46, 0.2, 0.62], dusk: Rgb = [0.2, 0.08, 0.3], wine: Rgb = [0.44, 0.07, 0.2];
/** 杖一顿，烟从脚底下绕着人往上卷，把人裹没 */
export const veilAt = (at: V3, sec: number, tall = 1.85): Puff[] => row(64, (i) => {
  const r = mulberry32(8100 + i * 17), h = i / 64, a = r() * Math.PI * 2, out = 0.24 + 0.22 * r(), k = r(), color = k < 0.5 ? violet : k < 0.8 ? dusk : wine;
  return new Puff({ sec: sec + 0.115 * h + 0.03 * r(), p: add(at, Math.cos(a) * out, Math.sin(a) * out, 0.05 + tall * h), v: [-Math.sin(a) * 2.4, Math.cos(a) * 2.4, 1.4 + 1.8 * r()], drag: 2.4, rise: 1.2, r0: 0.2 + 0.1 * r(), r1: 0.5 + 0.28 * r(), grow: 0.1, life: 0.4 + 0.35 * r(), alpha: 0.9, fadeIn: 0.03, color, colorEnd: dusk, heat: 0.16 * r(), cool: 0.12, angle: r() * 6.28, spin: (r() - 0.5) * 5, tex: i % 4 });
});
/** 地上蹭起来的一小片灰 */
export const scuff = (at: V3, sec: number, seed: number, n = 7): Puff[] => row(n, (i) => {
  const r = mulberry32(seed + i * 31), a = r() * Math.PI * 2, v = 0.6 + 0.9 * r();
  return new Puff({ sec: sec + 0.03 * r(), p: add(at, Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.08), v: [Math.cos(a) * v, Math.sin(a) * v, 0.4 + 0.5 * r()], drag: 3.5, r0: 0.09, r1: 0.3 + 0.16 * r(), grow: 0.2, life: 0.45 + 0.3 * r(), alpha: 0.3, color: [0.74, 0.6, 0.68], angle: r() * 6.28, spin: (r() - 0.5) * 3, tex: i % 4, floor: at[2] });
});

export const sfx = (asset: string, sec: number, peakDb: number, name: string, rate = 1, lenSec?: number): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name: `殿内-${name}`, ...(rate === 1 ? {} : { 速率: rate }), ...(lenSec === undefined ? {} : { end: { 长秒: lenSec }, fadeOutSec: Math.min(0.25, lenSec / 2) }) });
/** 杖顿地、化烟 */
export const vanishSounds = (tap: number): SceneSound[] => [sfx('item.trident.hit_ground.2', tap, -17, '杖顿地', 1.15), sfx('诡厄巫法/goety.apostle_teleport.1', tap + 0.02, -15, '化烟')];

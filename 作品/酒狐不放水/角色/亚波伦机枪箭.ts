// 亚波伦的「机枪箭」（纯数据、纯函数）：脚下涌起一团黑烟，杖没了、天启长弓在手上，追着目标连射，射完在烟里换回杖。
//   const v = herVolley({ target, feet, from, to }); her: { moves: [...v.moves], faces: [...v.faces] }, puffs: v.puffs
// 每支箭从 bowAt（她的演出.ts）给的弓口出去，松弦的时刻在 v.releases。
// 手里拿什么跟着姿势走，场景里的 holdWand 照旧开着：自己拼的时候用 holding(姿势, 'wand' | 'nothing' | 'bow')，换的那一刻配一团 swapSmoke。
// 镜头离她不到 4.6 格时烟别放进 puffs：场景.tsx 那一层近处会淡掉，遮不住手。照 戏/看穿-画面.tsx 单独画一层 DustPuffs，外面套松一点的 ParticleNearFade。
import type { V3 } from '@engine/core/坐标.ts';
import { mulberry32 } from '@engine/core/数学.ts';
import { vScale, vSub } from '@库/特效/拔刀剑剑技/共用.ts';
import { Puff } from '@库/特效/烟尘计划.ts';
import { herPoses, spotAt, type HerPose, type Spot } from './亚波伦招式.ts';
import type { HerGesture } from './亚波伦小动作.ts';

/** 弦来回拉一遍多久：115.4 的曲子里 16 分音符（0.1065 秒） */
const pullSec = 0.1065;
/** 一遍里松弦占几成：一眨眼松开，剩下的慢慢拉回来 */
const loosing = 0.2;
type Burst = {
  /** 射谁（场景里的一点）：上身、头和两只手整套跟着转，她自己的朝向不动，左右各能扫六十来度。给慢半拍的位置，弓口就总追在他后面 */
  target: Spot;
  /** 第一支箭离弦的时刻；最后一支不晚于 to */
  from: number;
  to: number;
  every?: number;
  /** 重拍的时刻：那一帧弓整把烧起来 */
  flashes?: readonly number[];
};
const lastPull = ({ from, to, every = pullSec }: Burst) => Math.max(0, Math.floor((to - from) / every + 1e-6));
/** 弓在手里连着射的姿势：from 以前拉满了等着，最后一支射完弦松着 */
export const bowFire = (burst: Burst) => (t: number): HerPose => {
  const { target, from, every = pullSec, flashes = [] } = burst, pulls = Math.max(0, (t - from) / every), last = lastPull(burst), u = pulls - Math.min(Math.floor(pulls), last), half = 1 / 120;
  const draw = t < from ? 1 : u < loosing ? 1 - u / loosing : pulls > last ? 0 : (u - loosing) / (1 - loosing);
  return { ...herPoses.bowDraw, string: { pos: [draw, flashes.some((f) => t > f - half && t <= f + half) ? 1 : 0] }, bow: { pos: [...spotAt(target, t), 1] } };
};

/** 换家伙的黑烟：从脚下涌上来，at 那一刻把她和手里的东西整个吞掉，两手空着的那一两帧藏在里面，再过三分之一秒散开。
 *  feet 是她的脚底，在动就给函数，烟跟着带一截；toward 是她对着谁（弓往那边伸，烟也多堆一些过去）；floor 是地面多高，她悬着的时候烟从地上冒，不给就从脚底冒 */
export const swapSmoke = ({ at, feet, toward, floor, seed = 40 }: { at: number; feet: Spot; toward: Spot; floor?: number; seed?: number }): Puff[] => {
  const rand = mulberry32(seed), drag = 6, there = spotAt(feet, at), [dx, dy] = vSub(spotAt(toward, at), there), far = Math.hypot(dx, dy) || 1, ahead = [dx / far, dy / far] as const;
  /** 往右、往前、往上各多少 → 场景 */
  const beside = (x: number, y: number, z: number): V3 => [there[0] + ahead[1] * x + ahead[0] * y, there[1] - ahead[0] * x + ahead[1] * y, there[2] + z], spread = (half: number) => half * (2 * rand() - 1);
  /** at 那一刻各团烟在哪：六十团裹着身子，二十团在身前弓要出现的地方，十六团在右手边杖的四周（杖头高过帽檐） */
  const spots: readonly (() => V3)[] = [
    ...Array.from({ length: 60 }, (_, i) => () => { const a = 2.4 * i + rand(), r = 0.15 + 0.5 * Math.sqrt(rand()); return beside(r * Math.cos(a), r * Math.sin(a), 0.1 + 1.9 * ((i + rand()) / 60) ** 0.8); }),
    ...Array.from({ length: 20 }, (_, i) => () => beside(0.1 + spread(0.28), 0.74 + spread(0.3), 0.65 + (1.4 * (i + rand())) / 20)),
    ...Array.from({ length: 16 }, (_, i) => () => beside(0.58 + spread(0.24), 0.2 + spread(0.3), 0.9 + (1.4 * (i + rand())) / 16)),
  ];
  return spots.map((spot, i) => {
    const sec = at - 0.24 + 0.13 * rand(), here = spotAt(feet, sec), ground = floor ?? here[2], a = 6.28 * rand(), r = 0.35 * rand(), from: V3 = [here[0] + r * Math.cos(a), here[1] + r * Math.sin(a), ground + 0.08], reach = (1 - Math.exp(-drag * (at - sec))) / drag;
    // 弓和杖跟前的先散，好让新拿的家伙露出来
    return new Puff({
      sec, p: from, v: vScale(vSub(spot(), from), 1 / reach), drag, r0: 0.18, r1: 0.6 + 0.18 * rand(), grow: 0.14, life: i < 60 ? 0.44 + 0.28 * rand() : at - sec + 0.14 + 0.16 * rand(),
      alpha: 0.92, fadeIn: 0.03, fadeOut: 0.6, color: [0.06, 0.05, 0.06], colorEnd: [0.16, 0.13, 0.16], angle: 6.28 * rand(), spin: 5 * (rand() - 0.5), tex: i % 4, floor: ground, stretch: 0.025,
    });
  });
};

export type HerVolley = HerGesture & { /** 两头换家伙的烟 */ puffs: Puff[]; /** 每次松弦的时刻：箭这一刻从弓口出去，射箭声也对着它 */ releases: number[] };
/** 一整套：换弓、连射、换回杖。from 前 0.24 秒开始动，to 后 0.32 秒交还给演出系统。要接别的收尾（翅膀裹住自己、弓碎掉）就只拿 bowFire 和 swapSmoke 自己拼 */
export const herVolley = ({ feet, floor, seed = 40, ...burst }: Burst & { feet: Spot; floor?: number; seed?: number }): HerVolley => {
  const { from, to, every = pullSec } = burst, fire = bowFire(burst);
  // 过渡到一半的那一刻两手空着，烟就对着它
  const [out, taken, letting, back] = [from - 0.24, from - 0.06, to + 0.1, to + 0.32];
  return {
    moves: [{ t: out, pose: 'free' }, { t: taken, pose: fire }, { t: letting, pose: fire }, { t: back, pose: 'free' }],
    faces: [{ t: out + 0.04, face: 'glare', sec: 0.12 }, { t: letting + 0.06, face: 'calm', sec: 0.15 }],
    puffs: [(out + taken) / 2, (letting + back) / 2].flatMap((at, i) => swapSmoke({ at, feet, toward: burst.target, floor, seed: seed + i })),
    releases: Array.from({ length: lastPull(burst) + 1 }, (_, i) => from + i * every), until: back,
  };
};

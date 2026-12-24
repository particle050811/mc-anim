// 幻影剑这一刻各在哪、身上带着什么光（纯函数）：各段写的 phantoms（戏/类型.ts）换成一把把剑的位置、朝向、多亮，出手、扎中、碎掉那几下的光在 特效/幻影剑光.ts。扎在翅膀上、攥在她手里那两种要用她的骨骼，所以不放在 全场.ts。画在 幻影剑.tsx。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, lerpV, rad } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { SwordState } from '@库/特效/拔刀剑剑技/幻影剑状态.ts';
import { vAddScaled, vDist, vDot, vNorm, vScale, vSub } from '@库/特效/拔刀剑剑技/共用.ts';
import { toScene, wandLine } from '../../角色/亚波伦骨架.ts';
import { type Lights, noLights, swordBorn, swordBreak, swordGrow, swordHalo, swordHit, swordQuiver, swordTip, swordTrail } from '../../特效/幻影剑光.ts';
import { Lamp } from '../../特效/逐帧件.ts';
import { lamps } from '../../特效/颜色.ts';
import { flightsOf } from './动作声.ts';
import { girlAt, limbTipsAt } from './她的演出.ts';
import type { BladePose, BladeStage, Phantom } from './戏/类型.ts';

/** 模型缩到一半：整把约 1.9 格，她拿在手里、扎在翅膀上才不嫌大。剑尖离护手 tip 格，扎进去 sink 格 */
const size = 0.5, tip = swordTip * size, sink = 0.35;
const turned = ([x, y, z]: V3, deg: number): V3 => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return [x * c - y * s, x * s + y * c, z]; };
/** 剑尖扎进 at 时护手在哪 */
const planted = (at: V3, dir: V3): BladePose => { const d = vNorm(dir); return { at: vAddScaled(at, d, sink - tip), dir: d }; };
/** 她一扇翅膀上挨剑的那一点：背上到中间那根翅骨的梢，靠外一点 */
const wingSpot = (side: 'L' | 'R', t: number): V3 => { const { loc } = girlAt(t).pose; return lerpV([loc[0]!, loc[1]!, loc[2]! + 1.35], limbTipsAt(t)[side].middle, 0.55); };

/** 从 start 飞过来扎上翅膀的样子：从外侧斜着扎进去，剑身露在翅膀外头，不从她身上穿过去 */
const intoWing = (side: 'L' | 'R', start: V3, t: number): BladePose => {
  const { loc } = girlAt(t).pose, spot = wingSpot(side, t), out = vNorm([spot[0] - loc[0]!, spot[1] - loc[1]!, 0]), d = vNorm(vSub(spot, start)), dir = vNorm(vAddScaled(d, out, -Math.max(0, vDot(d, out) + 0.45)));
  return { at: vAddScaled(spot, dir, 0.45 - tip), dir };
};

/** 第 i 条在 t 这一刻：扎穿翅膀的记着扎上去时的方向，跟着她转 */
const poseOf = (stages: readonly BladeStage[], i: number, t: number): BladePose => {
  const s = stages[i]!;
  switch (s.how) {
    case 'free': return s.pose(t);
    case 'stuck': return planted(s.at, s.dir);
    case 'wing': {
      const before = i > 0 ? poseOf(stages, i - 1, s.from - 1e-4).dir : ([0, 0, -1] as V3), yaw = girlAt(t).pose.yaw - girlAt(s.from).pose.yaw, d = vNorm(turned(before, yaw));
      return { at: vAddScaled(wingSpot(s.side, t), d, 0.45 - tip), dir: d };
    }
    case 'hand': { const { bonePose, pose } = girlAt(t), bones = bonePose ?? {}; return { at: toScene(wandLine(bones).left, bones, pose), dir: vNorm([0.1, 0.1, 1]) }; }
    case 'fly': {
      const next = stages[i + 1], from = i > 0 ? poseOf(stages, i - 1, s.from) : undefined, start = from?.at ?? ([0, 0, 0] as V3), until = next?.from ?? s.from + 0.3, k = clamp01((t - s.from) / Math.max(1e-6, until - s.from));
      // 要插在哪、朝哪都定了：顺着弯过去，到的时候正好是插进去的那个方向；本来就对着飞的就是一条直线
      const end = s.to ? undefined : next?.how === 'stuck' ? planted(next.at, next.dir) : next?.how === 'wing' ? intoWing(next.side, start, until) : undefined;
      if (end) {
        const turn = vAddScaled(end.at, end.dir, -0.45 * vDist(start, end.at));
        return { at: lerpV(lerpV(start, turn, k), lerpV(turn, end.at, k), k), dir: vNorm(vSub(lerpV(turn, end.at, k), lerpV(start, turn, k))) };
      }
      const goal = s.to ? (typeof s.to === 'function' ? s.to(t) : s.to) : start, d = vNorm(vSub(goal, start));
      return { at: lerpV(start, vAddScaled(goal, d, sink - tip), k), dir: d };
    }
  }
};
/** 剑在 t 这一刻的位置，不管在不在场；刚扎上去的来回抖两下 */
const posed = (p: Phantom, t: number): BladePose => {
  if (p.stages[0]?.how === 'fly') throw new Error(`幻影剑「${p.id}」第一条就写了 fly，不知道从哪飞出来：前面加一条 free 说它悬在哪`);
  let i = 0;
  while (i + 1 < p.stages.length && p.stages[i + 1]!.from <= t) i++;
  const pose = poseOf(p.stages, i, t), s = p.stages[i]!, fresh = p.stages[i - 1]?.how === 'fly' && (s.how === 'stuck' || s.how === 'wing');
  return fresh ? { ...pose, at: vAddScaled(pose.at, pose.dir, swordQuiver(t - s.from)) } : pose;
};
/** 从 born 到 end 之间在哪；不在场就是 null */
export const phantomPose = (p: Phantom, t: number): BladePose | null => (t < p.born || t >= p.end ? null : posed(p, t));
/** 亮起来几成：从 glints 那一刻起，一刻钟到顶再退 */
export const glintAt = (p: Phantom, t: number) => (p.glints ?? []).reduce((v, g) => Math.max(v, t < g ? 0 : Math.min(1, (t - g) / 0.12) * Math.exp(-Math.max(0, t - g - 0.2) * 9)), 0);
/** 上一段用 handover 交过来的同一把：接着画，不再长一遍、闪一遍 */
const handedIn = (items: readonly Phantom[], p: Phantom) => items.some((q) => q !== p && q.id === p.id && q.gone === 'handover' && Math.abs(q.end - p.born) < 0.05);
const scaleOf = (p: Phantom) => size * (p.scale ?? 1);
/** 淡掉的那种，没以前这么久开始淡 */
const fadeSec = 0.25;
const visible = (p: Phantom, t: number) => (p.gone === 'fade' ? clamp01((p.end - t) / fadeSec) : 1);
/** 这一刻的一把剑，用类造的来由见 逐帧件.ts */
class Blade implements SwordState {
  readonly at: V3;
  readonly dir: V3;
  readonly roll: number;
  readonly scale: number;
  readonly alpha: number;
  readonly phase = 'hover';
  constructor({ at, dir, roll = 0 }: BladePose, scale: number, alpha: number) {
    this.at = at;
    this.dir = dir;
    this.roll = roll;
    this.scale = scale;
    this.alpha = alpha;
  }
}
export const phantomStates = (items: readonly Phantom[], t: number): SwordState[] => items.flatMap((p): SwordState[] => {
  const pose = phantomPose(p, t);
  return pose ? [new Blade(pose, scaleOf(p) * (handedIn(items, p) ? 1 : swordGrow(t - p.born)), visible(p, t) * (1 + 1.6 * glintAt(p, t)))] : [];
});
const seedOf = (id: string) => [...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7);
/** 尾巴是柄尾刚走过的这么多秒，扎上以后自己追到头收掉 */
const trailSec = 0.12;
/** 剑身以外的光。eye 是镜头在哪：人要顺着它闪过去的那把离得再远也得看见它亮 */
export const phantomLightsAt = (items: readonly Phantom[], t: number, eye: V3): Lights => {
  const out = noLights(), put = (x: Lights) => { out.glows.push(...x.glows); out.flares.push(...x.flares); out.ribbons.push(...x.ribbons); };
  for (const p of items) {
    if (t < p.born || t > p.end + 0.7) continue;
    const pose = phantomPose(p, t), scale = scaleOf(p), seed = seedOf(p.id) + Math.round(p.born * 60);
    if (pose) {
      put(swordHalo(pose.at, pose.dir, scale, visible(p, t), glintAt(p, t), vDist(pose.at, eye)));
      if (!handedIn(items, p)) put(swordBorn(pose.at, t - p.born, seed));
    }
    for (const f of flightsOf(p)) {
      const a = Math.max(f.from, t - trailSec), z = Math.min(t, f.until - 1e-4);
      if (pose && z - a > 0.01) out.ribbons.push(...swordTrail(Array.from({ length: 9 }, (_, i): V3 => { const q = posed(p, lerp(a, z, i / 8)); return vAddScaled(q.at, q.dir, -0.25 * scale); }), scale * 2, clamp01((z - a) / trailSec), seed));
      if (pose && f.onto && t >= f.until) put(swordHit(f.onto.how === 'wing' ? wingSpot(f.onto.side, t) : f.onto.at, posed(p, f.until).dir, t - f.until, seed + 5));
    }
    if (t >= p.end && (p.gone ?? 'shatter') === 'shatter') { const last = posed(p, p.end - 1e-3); put(swordBreak(last.at, last.dir, scale, t - p.end, seed)); }
  }
  return out;
};
/** 剑照出来的光：挨在一起的几把合成一盏，灯池一共就六盏。亮起来的、碎掉的单算 */
export const phantomLamps = (items: readonly Phantom[], t: number): FxLight[] => {
  const groups: { sum: V3; n: number; first: V3 }[] = [], out: FxLight[] = [];
  for (const p of items) {
    const pose = phantomPose(p, t), k = glintAt(p, t), broke = t - p.end;
    if (pose) {
      const near = groups.find((g) => vDist(g.first, pose.at) < 4);
      if (near) { near.sum = vAddScaled(near.sum, pose.at, 1); near.n++; } else groups.push({ sum: pose.at, n: 1, first: pose.at });
      if (k > 0.05) out.push(new Lamp(pose.at, lamps.fox, 18 * k, 7));
    } else if (broke >= 0 && broke < 0.25 && (p.gone ?? 'shatter') === 'shatter') out.push(new Lamp(posed(p, p.end - 1e-3).at, lamps.fox, 10 * Math.exp(-broke / 0.07), 6));
  }
  return [...out, ...groups.map((g) => new Lamp(vScale(g.sum, 1 / g.n), lamps.fox, 1.6 + 1.1 * g.n, 6))];
};

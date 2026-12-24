// 把 戏/ 里一段段的安排拼成一整场（纯数据、纯函数）：问哪一刻，就由管那一刻的那段回答。画面、声音都从这里取，不直接去引某一段。
import type { V3 } from '@engine/core/坐标.ts';
import { rad, smoothstep01 } from '@engine/core/数学.ts';
import { planHitBurst } from '@库/特效/打中计划.ts';
import { swordArtShocks } from '@库/特效/拔刀剑剑技/剑技.ts';
import { faceTrack } from '../../角色/酒狐表情.ts';
import { withInertia } from '../../角色/酒狐惯性.ts';
import { foxTrack } from '../../角色/酒狐姿势.ts';
import { groundY } from '../../地点/教堂外/战场.ts';
import { cageBeats, cageGusts, cageImpacts, cagePuffs } from '../../特效/结界轨.ts';
import { pillarMarks } from '../../特效/地痕项.ts';
import { pillarGusts, pillarImpacts, pillarLights, pillarPuffs } from '../../特效/柱群项.ts';
import { unhurtImpacts, type Unhurt } from '../../特效/没伤项.ts';
import { facing, headingOf, type PosAt } from './轨.ts';
import { opening } from './戏/开头.ts';
import { salvo } from './戏/对射.ts';
import { circle } from './戏/红圈.ts';
import { trio } from './戏/三柱.ts';
import { bait } from './戏/诱饵.ts';
import { draw } from './戏/抽刀.ts';
import { ring } from './戏/六柱.ts';
import { finale } from './戏/大招.ts';
import { reveal } from './戏/看穿.ts';
import { order } from './戏/下单.ts';
import { catchBlade } from './戏/接刀.ts';
import { brace, spellSec } from './戏/蓄势.ts';
import { slashAt, worldCut } from './戏/世界斩.ts';
import { actionClock, chest, mix, norm, wandNear as wandNearOf } from './戏/小工具.ts';
import type { Act, Blow, Shot, Span } from './戏/类型.ts';

export const acts: readonly Act[] = [opening, salvo, circle, trio, bait, draw, ring, finale, reveal, order, catchBlade, brace, worldCut];
for (let i = 1; i < acts.length; i++) if (Math.abs(acts[i]!.from - acts[i - 1]!.to) > 1e-9) throw new Error(`${acts[i - 1]!.name} 和 ${acts[i]!.name} 的时间没接上`);
const actAt = (t: number): Act => { let i = 0; while (i + 1 < acts.length && acts[i + 1]!.from <= t + 1e-9) i++; return acts[i]!; };
const all = <T,>(pick: (a: Act) => readonly T[] | undefined): readonly T[] => acts.flatMap((a) => pick(a) ?? []);
const within = (spans: readonly Span[], t: number) => spans.some(([p, q]) => t >= p && t < q);

// ── 站位 ──
export const foxAt: PosAt = (t) => actAt(t).fox.at(t);
export const apollyonAt: PosAt = (t) => actAt(t).her.at(t);
/** 瞬步：out 到 in 之间不画人；画法在 瞬步.tsx */
export const blinks = [...all((a) => a.blinks)].sort((x, y) => x.out - y.out);
export const foxGone = (t: number) => blinks.some((k) => t >= k.out && t < k.in);
export const foxCuts = [...all((a) => a.fox.cuts), ...blinks.map((k) => k.in), order.to];
export const apollyonCuts = [...all((a) => a.her.cuts), order.to];
const foxTurn = facing(foxAt, (t) => (actAt(t).fox.lookAt ?? apollyonAt)(t), foxCuts, { locked: all((a) => a.fox.eyesOn) });
export const foxYaw = (t: number) => { const own = actAt(t).fox.yaw; return own ? own(t) : foxTurn(t); };
/** 她一直朝着酒狐；挨了世界斩以后不再跟着转 */
export const apollyonYaw = (t: number) => {
  const act = actAt(t), own = act.her.yaw?.(t), lazy = act.her.lazy?.(t) ?? 0;
  if (own !== undefined) return own;
  let [x, y] = [0, 0];
  for (let i = -8; i <= 8; i++) {
    const s = Math.min(t + i * 0.045, slashAt);
    if (apollyonCuts.some((c) => (s < c) !== (t < c))) continue;
    const p = apollyonAt(s), q = (actAt(s).her.lookAt ?? foxAt)(s), d = Math.hypot(q[0] - p[0], q[1] - p[1]), idle = act.her.idle ? rad(act.her.idle(s) - 90) : 0.75 + 0.3 * Math.sin(s * 1.3);
    x += (1 - lazy) * ((q[0] - p[0]) / (d + 1.5)) - lazy * Math.cos(idle);
    y += (1 - lazy) * ((q[1] - p[1]) / (d + 1.5)) - lazy * Math.sin(idle);
  }
  return headingOf(x, y);
};
export const apollyonGone = all((a) => a.her.gone);
/** 柱子连着她的紫线亮几成；她不在场就没有 */
export const linksAt = (t: number) => (within(apollyonGone, t) ? 0 : actAt(t).links?.(t) ?? 1);

// ── 酒狐的动作 ──
/** 打击停顿：打中那几帧动作定住、随后追回来，歌的拍子不受影响 */
export const actionSec = actionClock(all((a) => a.stops));
/** 各段写的全场定住（Act.freeze）：眨眼工夫刹住，停的时候还极慢地挪一点，放开以后半秒里赶回来 */
const freezes = acts.flatMap((a) => (a.freeze ? [a.freeze] : [])), freezeBrake = 0.032, freezeCreep = 0.015, thaw = 0.5;
const frozenSec = (t: number): number => {
  for (const [from, to] of freezes) {
    if (t <= from || t >= to + thaw) continue;
    const held = (u: number) => freezeBrake * (1 - Math.exp(-u / freezeBrake)) + freezeCreep * u;
    if (t < to) return from + held(t - from);
    return t - (to - from - held(to - from)) * (1 - smoothstep01((t - to) / thaw));
  }
  return t;
};
/** 她的动作走哪只钟：打中停顿之外，全场定住的时候也停 */
export const herSec = (t: number) => actionSec(frozenSec(t));
/** 没主的东西（花瓣、烟、法术、结界、流光）走哪只钟：全场定住、第 32 小节歌抽空都停 */
export const stillSec = (t: number) => spellSec(frozenSec(t));
/** 按场里的秒排的一条，换到会停的钟上 */
export const onStill = <T extends { sec: number }>(items: readonly T[]): readonly T[] => items.map((x) => ({ ...x, sec: stillSec(x.sec) }));
const foxFeet: PosAt = (a) => { const p = foxAt(a); return [p[0], p[1], p[2] + (actAt(a).fox.lift?.(a) ?? 0)]; };
/** 打中的时刻：刀要碰在排好的地方，前后这几帧不加惯性 */
const contacts = [...all((a) => a.blows).filter((x) => x.who !== 'fox').map((x) => x.t), ...all((a) => a.fox.trails).filter((x) => x.to - x.from < 0.3).map((x) => (x.from + x.to) / 2)];
/** 这一刻的酒狐：a 是动作的钟（actionSec 换过的）。排好的走位和姿势上再补惯性、提前量（酒狐惯性.ts） */
export const foxStateAt = withInertia(foxFeet, (a) => foxYaw(a) + (actAt(a).fox.spin?.(a) ?? 0), foxTrack(all((a) => a.fox.poses)), { cuts: foxCuts, exact: contacts, amount: (a) => actAt(a).fox.inertia?.(a) ?? 1, leftArm: (a) => (actAt(a).fox.gear(a).hold === 'R' ? 1 : 0) });
export const foxFaceAt = faceTrack(all((a) => a.fox.faces));
export const foxGear = (t: number) => actAt(t).fox.gear(t);
export const earFlicks = all((a) => a.fox.earFlicks);
export const trails = all((a) => a.fox.trails);
const ghosts = all((a) => a.fox.ghosts);
export const ghostAt = (t: number) => ghosts.find((g) => within([g.span], t));

// ── 亚波伦的动作（骨骼在 她的演出.ts，那边要用角色组件，声音这边引不得） ──
export const herBars = all((a) => a.her.bars);
export const herMoves = all((a) => a.her.moves);
export const herWings = all((a) => a.her.wings);
export const herFaces = all((a) => a.her.faces);
export const casts = [...all((a) => a.casts)].sort((x, y) => x.sec - y.sec);
export const wandNear = wandNearOf(apollyonAt, foxAt);
// ── 她的结界：各段写的接成一串，震屏、灰、掀花瓣、声音都跟着来 ──
export const cageMoves = all((a) => a.cageMoves);
/** 每一步最响的那一下。这里没有骨骼，杖尖取个大概；画面上要准的在 她的结界.ts */
export const cageThuds = cageBeats(cageMoves, { her: apollyonAt, wand: wandNear });
// ── 地面上的黑曜石柱：升起、碎掉的震、灯、烟、掀花瓣都跟着来 ──
export const pillars = all((a) => a.pillars);

// ── 幻影剑：画法在 幻影剑.tsx ──
export const phantoms = all((a) => a.phantoms);

// ── 打中 ──
export const blows = all((a) => a.blows);
/** 打在哪、刀往哪边去：段里没写的，按那一刻两个人站的地方估 */
const struck = (x: Blow): { at: V3; dir: V3 } => {
  const her = apollyonAt(x.t), fox = foxAt(x.t);
  return { at: x.at ?? chest(x.who === 'fox' ? mix(fox, her, 0.2) : mix(her, fox, 0.18), 1.15), dir: x.dir ?? (x.who === 'fox' ? norm([fox[0] - her[0], fox[1] - her[1], 0.3]) : norm([her[0] - fox[0], her[1] - fox[1], 0.25])) };
};
/** 砍上去没伤着的那几下：灰白的烟顺着刀喷出去 */
export const unhurt: readonly Unhurt[] = blows.filter((x) => x.kind === 'smoke' && !x.plain).map((x) => ({ sec: x.t, ...struck(x), power: x.strength }));
/** 挨打闪红：只有真掉血的那几下闪 */
export const hurtAt = (t: number, who: 'her' | 'fox') => (blows.some((x) => x.kind === 'hurt' && x.who === who && t >= x.t && t < x.t + 0.42) ? 1 : 0);
const healthSteps = all((a) => a.health);
/** 她的血条：前面几下真掉，柱子立起来以后一动不动 */
export const healthAt = (t: number) => {
  let v = 1;
  for (const [s, to] of healthSteps) if (t >= s) v = to + (v - to) * Math.exp(-(t - s) * 14);
  return v;
};
/** 火花、震屏随机成什么样按时刻定：前面多打少打一下，后面的样子不跟着变 */
const seedAt = (t: number) => Math.round(t * 1000);
/** 血条亮几成、全场再压暗几成、刀上的电多强：各段自己说，不说就没有 */
export const healthBarAt = (t: number) => actAt(t).healthBar?.(t) ?? 0;
export const dimAt = (t: number) => actAt(t).dim?.(t) ?? 0;
export const sparkAt = (t: number) => actAt(t).spark?.(t) ?? 0;
export const bursts = [
  ...all((a) => a.bursts),
  ...blows.filter((x) => !x.plain && x.kind !== 'smoke').map((x) => planHitBurst({ kind: x.kind === 'clash' ? 'parry' : 'blade', ...struck(x), sec: x.t, strength: x.strength, ground: groundY, seed: seedAt(x.t), invert: false, cracks: false, debris: x.kind === 'hurt', flash: 0.85, sparkScale: 1 })),
];
export const impacts = [...bursts.flatMap((p) => p.impacts), ...all((a) => a.impacts), ...pillarImpacts(pillars), ...cageImpacts(cageThuds), ...unhurtImpacts(unhurt)].map((x) => ({ ...x, seed: x.seed ?? seedAt(x.sec) + Math.round(x.strength * 1e6) }));
export const arts = all((a) => a.arts);
export const shocks = [...bursts.flatMap((p) => p.shocks), ...swordArtShocks(arts), ...all((a) => a.shocks)];
export const puffs = [...all((a) => a.puffs), ...pillarPuffs(pillars), ...cagePuffs(cageThuds, groundY)];
export const gusts = [...all((a) => a.gusts), ...pillarGusts(pillars), ...cageGusts(cageThuds)];
/** 这一刻的风 */
export const windAt = (t: number): V3 => actAt(t).wind?.(t) ?? [-0.8, 0.5 + 0.3 * Math.sin(t * 0.7), 0];
/** 这一刻吹着酒狐头发、尾巴、袖子、裙子的风 */
export const hairWindAt = (t: number): V3 => actAt(t).hairWind?.(t) ?? windAt(t);
export const starbursts = all((a) => a.starbursts);
export const whirls = all((a) => a.whirls);
export const rocks = all((a) => a.rocks);
export const marks = [...all((a) => a.marks), ...pillarMarks(pillars)];
export const cageBurns = all((a) => a.burns);
/** 每一刻现算的特效：各段自己决定几时有，所以全问一遍（一段的余波可以拖进下一段） */
export const ribbonsAt = (t: number) => acts.flatMap((a) => a.ribbons?.(t) ?? []);
export const glowsAt = (t: number) => acts.flatMap((a) => a.glows?.(t) ?? []);
export const lightsAt = (t: number) => [...acts.flatMap((a) => a.lights?.(t) ?? []), ...pillarLights(pillars, t)];
export const actSounds = all((a) => a.sounds);

// ── 镜头 ──
export const shots: readonly Shot[] = all((a) => a.shots);
for (let i = 1; i < shots.length; i++) if (shots[i]!.from < shots[i - 1]!.from) throw new Error(`镜头没按时间排：${shots[i]!.name}`);
export const shotAt = (t: number): Shot => { let i = 0; while (i + 1 < shots.length && shots[i + 1]!.from <= t + 1e-6) i++; return shots[i]!; };

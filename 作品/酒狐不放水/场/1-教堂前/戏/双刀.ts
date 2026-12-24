// 2 双刀（第 8～16 小节）：亚波伦瞬移回来张开结界、六根柱子顶出来；酒狐挨烧、砍不动、被推飞，在远处拔出第二把刀；一路绞碎陨石和骷髅杀回来，一拍一根把六根柱子全打烂；凑近了往死里砍，只冒烟；最后一刀烟尘糊满，她滑出去十几格。
// 酒狐的招，按小节：8 横斩、上撩；9 双刀出鞘、展刀旋身；10 左右剪、陀螺、双刀上撩、风车、十字劈、甩刀回旋；11 单刀断柱、翻过头顶、双刀低扫、蹬柱折返绞骷髅、双刀突刺、五连横切；12 螺旋钻穿、天顶并劈、流光四穿；13 左右横拉、背后剪颈、陀螺三连、钉住连剁；14 翻头背抹、反握双刺、乱斩八下；15 交叉蓄力、X 字穿身、贴地滑停。
// 她的法术：震颤猛击、火陨石、骷髅群、震地、魔力束、凋灵头、索命、炽燃升腾、震撼。小动作：摊手、勾手指、单手架着、耸肩、掸肩、低头瞥脚下、打响指、打哈欠。
// 走位、机位、特效分在 双刀-走位.ts、双刀-镜头.ts、双刀-特效.ts，姿势在 双刀-招式.ts。纯数据。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, deg, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { planHitBurst } from '@库/特效/打中计划.ts';
import { dustJet, dustRing, Puff } from '@库/特效/烟尘计划.ts';
import { mortarBlast } from '@库/音效/打击音效.ts';
import { dualRunHands, foxPoses, mixPose, type FoxKey, type FoxPose, type FoxPoseName } from '../../../角色/酒狐姿势.ts';
import { herGesture } from '../../../角色/亚波伦小动作.ts';
import type { HerKey } from '../../../角色/亚波伦招式.ts';
import type { HerFaceKey } from '../../../角色/亚波伦表情.ts';
import { touchSec } from '../../../特效/炼狱火项.ts';
import { facing, headingOf, velocity } from '../轨.ts';
import { b, perch, starts, toReveal } from './交接.ts';
import { dualPoses, flipped, mirrored, turned } from './双刀-招式.ts';
import { shots } from './双刀-镜头.ts';
import { flurryAt, gusts, impacts, lights, marks, ribbons, rocks, shocks, skulls, starbursts, thrown, whirls } from './双刀-特效.ts';
import { finalSec, foxAt, foxCuts, foxSeen, herAt, near, passes, pillars, plantSec, returnSec, stops } from './双刀-走位.ts';
import { bladeColor, chest, cut, fast, groundY, key, landing, mix, norm, progress, row, runner } from './小工具.ts';
import type { Act, Blow, Cast, SceneSound, Trail } from './类型.ts';

type Pose = FoxPoseName | FoxPose | ((t: number) => FoxPose);
const at = (p: Pose, t: number): FoxPose => (typeof p === 'string' ? foxPoses[p] : typeof p === 'function' ? p(t) : p);

// ── 飞着的样子 ──
/** 这一刻往上爬多陡（度） */
const climb = (t: number) => { const v = velocity(foxAt, t); return clamp(deg(Math.atan2(v[2], Math.hypot(v[0], v[1]) || 1)), -60, 65); };
/** 平飞：身子顺着往上往下的路抬、压，两条腿一前一后蹬 */
const glide = (t: number): FoxPose => { const p = dualPoses.glide, k = Math.sin(t * 15); return { ...p, pitch: p.pitch + 0.7 * climb(t), legR: [p.legR[0] + 7 * k, p.legR[1], p.legR[2]], legL: [p.legL[0] - 7 * k, p.legL[1], p.legL[2]] }; };
const drillPose = (t: number): FoxPose => ({ ...dualPoses.lance, pitch: dualPoses.lance.pitch + 0.9 * climb(t) });
/** 飞着打滚、拧转、翻跟头：from 到 to 之间从 base 变成 pose 再变回去，转的整圈，头尾都正好回正 */
const whirling = (pose: Pose, from: number, to: number, turns: { roll?: number; drill?: number; flip?: number }, base: Pose = glide, edge = 0.07) => (t: number): FoxPose => {
  const k = Math.min(smoothstep01(progress(t, from, from + edge)), 1 - smoothstep01(progress(t, to - edge, to))), u = smoothstep01(progress(t, from, to)), p = mixPose(at(base, t), at(pose, t), k);
  return flipped(turned(p, (turns.roll ?? 0) * 360 * u, (turns.drill ?? 0) * 360 * u), (turns.flip ?? 0) * -360 * u);
};
const during = (from: number, to: number, pose: Pose): FoxKey[] => [key(from, pose, 'hold'), key(to, pose)];
/** 飞着的一刀：摆好预备、一插到底、定一下，再接着飞 */
const pass = (hit: number, wind: Pose, end: Pose, lead = 0.12): FoxKey[] => [key(hit - lead, wind, 'out'), key(hit - 0.055, wind), key(hit + 0.03, end, 'snap'), key(hit + 0.075, end)];
const spinAt = (t: number, lead: number, tail: number): FoxKey[] => [key(t - lead, 'spin', 'out'), key(t - lead + 0.03, dualPoses.top, 'out'), key(t + tail, dualPoses.top)];

const solo = runner(foxAt, b(8), b(8, 3));
const skidding: FoxPose = { ...foxPoses.skid, ...dualRunHands };
const P = dualPoses, chops = [b(13, 3), b(13, 3.33), b(13, 3.67)];
/** 切碎一根柱子的五刀：左右手轮着横切 */
const dicing = [2.72, 2.86, 3, 3.14, 3.28].map((x) => b(11, x));
/** 乱斩那八下，一下一个样 */
const flurry: readonly (readonly [FoxPose, FoxPose])[] = [[P.riseWind, P.riseEnd], [mirrored(P.pullWind), mirrored(P.pullEnd)], [P.crossWind, P.crossEnd], [P.lowWind, P.lowEnd], [P.scissorWind, P.scissorEnd], [mirrored(P.pinWind), mirrored(P.pinEnd)], [mirrored(P.lowWind), mirrored(P.lowEnd)], [P.axeWind, { ...P.axeEnd, ground: 0 }]];
const quick = (hit: number, wind: Pose, end: Pose, lead = 0.045): FoxKey[] => [key(hit - lead, wind, 'out'), key(hit + 0.012, end, 'snap'), key(hit + lead * 0.6, end)];
const poses: FoxKey[] = [
  key(b(8, 0.3), 'guard'), key(b(8, 0.8), solo), key(b(8, 2.05), solo), ...cut(b(8, 2.5), 'sweepWind', 'sweepEnd', 0.15), ...cut(b(8, 3), 'riseWind', { ...foxPoses.riseEnd, ground: 1 }, 0.12),
  key(b(8, 3.42), 'guard'), key(b(8, 3.52), P.blown, 'snap'), key(b(9) - 0.01, flipped(P.blown, 240)),
  // 觉醒
  key(b(9), P.grip, 'hold'), key(b(9, 0.95), { ...P.grip, pitch: P.grip.pitch - 6, bend: P.grip.bend + 4 }), key(b(9, 1.06), P.rip, 'snap'), key(b(9, 1.4), P.rip), key(b(9, 1.85), P.aloft), key(b(9, 2.6), P.aloft), key(b(9, 2.8), P.flare, 'out'), key(b(9, 3.25), P.flare), key(b(9, 3.5), P.coil, 'out'), key(b(9, 3.7), glide, 'snap'), key(b(10, 1) - 0.19, glide),
  // 追着冲：左右剪、陀螺、双刀上撩、风车、十字劈、甩刀
  ...pass(b(10, 1), P.scissorWind, P.scissorEnd), key(b(10, 1.5) - 0.09, P.top, 'out'), key(b(10, 1.5) + 0.07, P.top), ...pass(b(10, 2), P.riseWind, P.riseEnd, 0.1), key(b(10, 2.5) - 0.12, glide),
  ...during(b(10, 2.5) - 0.11, b(10, 2.5) + 0.09, whirling(P.wheel, b(10, 2.5) - 0.11, b(10, 2.5) + 0.09, { roll: 1 })), ...pass(b(10, 3), P.crossWind, P.crossEnd, 0.1),
  key(b(10, 3.24) - 0.012, P.throwWind, 'out'), key(b(10, 3.24) + 0.03, P.throwEnd, 'snap'), key(b(10, 3.6), P.throwEnd), key(b(10, 3.76), glide),
  // 大远景流光：单刀断柱、翻过头顶、双刀低扫、双刀突刺
  ...pass(b(11, 0), P.pullWind, P.pullEnd, 0.1), key(b(11, 0.35), glide), ...during(b(11, 0.36), b(11, 0.76), whirling('tuck', b(11, 0.36), b(11, 0.76), { flip: 1 })), key(b(11, 1) - 0.09, P.lowWind, 'out'), key(b(11, 1) - 0.04, P.lowWind), key(b(11, 1) + 0.03, P.lowEnd, 'snap'), key(b(11, 1.25), P.lowEnd), key(b(11, 1.45), glide),
  key(b(11, 1.72), P.thrustWind, 'out'), key(b(11, 1.86), P.thrustWind), key(b(11, 2), P.thrustEnd, 'snap'), key(b(11, 2.29), P.thrustEnd), key(b(11, 2.3), glide, 'hold'),
  // 五刀切碎、钻穿、天顶并劈
  ...dicing.flatMap((t, i) => quick(t, i % 2 ? mirrored(P.pullWind) : P.pullWind, i % 2 ? mirrored(P.pullEnd) : P.pullEnd, 0.03)), key(b(11, 3.5), glide), ...during(b(11, 3.6), b(12, 0.45), whirling(drillPose, b(11, 3.6), b(12, 0.45), { drill: 3 })), key(b(12, 0.46), glide, 'hold'),
  key(b(12, 0.7), P.axeWind, 'out'), key(b(12, 0.88), P.axeWind), key(b(12, 1.02), P.axeEnd, 'snap'), key(b(12, 1.49), P.axeEnd), key(b(12, 1.5), glide, 'hold'), key(b(12, 2) - 0.15, glide),
  // 流光四穿
  ...pass(passes[0]!.t, mirrored(P.lowWind), mirrored(P.lowEnd), 0.1), ...pass(passes[1]!.t, P.crossWind, P.crossEnd, 0.09), ...pass(passes[2]!.t, P.scissorWind, P.scissorEnd, 0.09), ...pass(passes[3]!.t, P.riseWind, P.riseEnd, 0.09), key(b(12, 3.7), 'tuck'),
  // 近身：左右横拉、从背后剪住脖子、陀螺三连、钉住连剁、翻头背抹、双刺、乱斩
  ...pass(b(13, 0), P.pullWind, P.pullEnd, 0.1), ...pass(b(13, 0.5), mirrored(P.pullWind), mirrored(P.pullEnd), 0.1), key(b(13, 1) - 0.07, P.scissorWind, 'out'), key(b(13, 1) + 0.02, P.collar, 'snap'), key(b(13, 1.5), { ...P.collar, bend: 14, head: [-4, 0, 20] }),
  key(b(13, 1.8), P.top, 'out'), key(b(13, 2.72), P.top),
  key(b(13, 2.88), P.pinWind, 'out'), ...chops.flatMap((t, i) => [key(t - 0.03, P.pinWind), key(t + 0.03, P.pinEnd, 'snap'), key(t + 0.055, P.pinEnd), key(t + (i < 2 ? 0.1 : 0.09), i < 2 ? P.pinWind : P.pinEnd, 'out')]),
  key(b(14, 0.16), P.coil, 'out'), ...during(b(14, 0.18), b(14, 0.9), whirling(P.crossWind, b(14, 0.18), b(14, 0.9), { flip: 1 }, P.coil)), key(b(14, 0.91), P.backWind, 'hold'), key(b(14, 1) + 0.02, P.backEnd, 'snap'), key(b(14, 1.2), P.backEnd),
  key(b(14, 1.38), P.stabWind, 'out'), key(b(14, 1.5) + 0.03, P.stabEnd, 'snap'), key(b(14, 1.78), P.stabEnd),
  ...flurry.flatMap(([wind, end], i) => quick(flurryAt(i), wind, end)),
  // 收尾
  key(b(15, 0.02), 'tuck'), key(b(15, 0.35), P.lastWind, 'out'), key(b(15, 0.76), { ...P.lastWind, pitch: P.lastWind.pitch - 8 }), key(b(15, 1) - 0.01, P.lastEnd, 'snap'), key(b(15, 1.5), P.lastEnd), key(b(15, 1.95), P.brake, 'out'), key(b(15, 3), P.brake), key(b(15, 3.7), skidding),
];
const auto = facing(foxAt, herAt, foxCuts, { locked: [[b(8, 1.9), b(9, 3.6)], [b(13) - 0.1, finalSec - 0.08]] });
const over = auto(b(14, 0.16)), west = headingOf(-1, -0.14);
/** 从 a 转到 z（度），总往左转，走到几成 */
const turning = (a: number, z: number, k: number) => a + ((((z - a) % 360) + 360) % 360) * smoothstep01(k);
const yaw = (t: number) => {
  if (t >= b(14, 0.16) && t < b(14, 1.14)) return over;
  if (t >= b(14, 1.14) && t < b(14, 1.42)) return turning(over, auto(t), progress(t, b(14, 1.14), b(14, 1.42)));
  if (t >= b(15, 0.98) && t < b(15, 2.5)) return turning(west, auto(b(15, 3)), progress(t, b(15, 1.5), b(15, 2.5)));
  return auto(t);
};
/** 原地转的圈：几时到几时、转几圈 */
const spins: readonly (readonly [number, number, number])[] = [[b(9, 2.65), b(9, 3.35), 1], [b(10, 1.5) - 0.1, b(10, 1.5) + 0.1, 1], [b(13, 1.72), b(13, 2.84), 3]];

// ── 亚波伦 ──
const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28, ease?: '线性'): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose, ease });
const bars: PerformanceBar[] = [bar(8, 0.02, '悬停', 0.03), bar(9, 3, '指向', 0.3), bar(11, 0.6, '连射', 0.2), bar(12, 0.6, '悬停', 0.4), bar(13, 1.6, '指向', 0.25), bar(14, 0.3, '悬停', 0.3), bar(14, 3, '指向', 0.25), bar(15, 0.2, '悬停', 0.3)];
const move = (bars_: number, beat: number, pose: HerKey['pose'], ease?: HerKey['ease']): HerKey => ({ t: b(bars_, beat), pose, ease });
/** 一套接一套地做，中间不回到施法的姿势：前一套只取收手之前的，后一套不要头一下 */
const shrugging = herGesture('shrug', b(13, 0.95)), dusting = herGesture('dust', b(13, 1.95)), yawning = herGesture('yawn', b(14, 2.7), 1.85);
const moves: HerKey[] = [
  move(8, 0, 'spread'), move(8, 0.72, 'spread'), { t: plantSec, pose: 'stomp', ease: 'snap' }, move(8, 1.95, 'stomp'), move(8, 2.35, 'free'), move(8, 3.25, 'free'), move(8, 3.48, 'push', 'snap'), move(8, 3.9, 'push'), move(9, 0.4, 'free'),
  // 流光穿来穿去，她勾勾手指
  move(12, 2.3, 'free'), move(12, 2.7, 'beckon'), move(12, 3.55, 'beckon'),
  // 先还肯抬手架一下；脖子叫刀架住了，耸耸肩；挨着绞、挨着剁，掸掸肩膀
  move(12, 3.85, 'block', 'out'), move(13, 0.6, 'block'), ...shrugging.moves.slice(1, 3), ...dusting.moves.slice(1),
  // 低头往脚底下瞥一眼（底下藏着那根柱子）；响指一打，地上那圈火窜起来；她砍得最疯的时候打哈欠，最后一刀劈过来，哈欠还没打完
  move(14, 0.95, 'free'), move(14, 1.2, 'glance', 'out'), move(14, 1.62, 'glance'), move(14, 1.92, 'snap', 'snap'), move(14, 2.6, 'snap'), ...yawning.moves.slice(1),
];
const face = (bars_: number, beat: number, look: HerFaceKey['face'], sec?: number): HerFaceKey => ({ t: b(bars_, beat), face: look, sec });
const herFaces: HerFaceKey[] = [
  face(8, 0, 'calm'), face(12, 2.05, 'sideR'), face(12, 2.7, 'smirk'), face(12, 3.9, 'bored'), ...shrugging.faces.slice(0, 2), ...dusting.faces, face(14, 1.1, 'down'), face(14, 1.75, 'closed'), face(14, 2.2, 'bored'), ...yawning.faces,
];
/** 懒得看她时脸朝镜头这边：流光那几下朝西，近身时朝西北 */
const idle = (t: number) => lerp(112, 74, smoothstep01(progress(t, b(12, 3), b(13, 0.5))));

const land = landing(herAt, foxAt, 240);
const spell = (id: string, sec: number, target: V3, end?: number, loud = true): Cast => ({ id, sec, target, seed: Math.round(sec * 40), end, loud });
const casts: Cast[] = [
  // 流光满场跑，魔力束、震地、索命红电追着她刚才在的地方打；天上砸下来的火陨石在 双刀-特效.ts
  spell('quaking', b(11, 0.3), near(7, 4, 0), b(11, 2.3)), land('magic_bolt', b(11, 0.72), { at: chest(foxAt(b(11, 0.6)), 0.6), options: fast, end: b(11, 1.4) }), land('magic_bolt', b(11, 1.86), { at: chest(foxAt(b(11, 1.7)), 0.6), options: fast, end: b(11, 2.3) }),
  land('wither_skull', b(11, 3.1), { at: near(-7.6, 3.4, 1), options: fast, end: b(12, 0.3) }), spell('killing', b(11, 3.45), chest(foxAt(b(11, 3.25)), 0.2), b(12, 0.3)), land('magic_bolt', b(12, 0.05), { at: near(1.6, -6, 1.4), options: fast, end: b(12, 0.6) }),
  // 挨着砍照样放，不看人
  spell('flame_strike', b(13, 0.1), near(-0.2, 0, 0), b(15, 1)),
  spell('shocking', b(14, 2.2), near(7, -9, 0.4), b(15)), spell('killing', b(14, 2.9), near(9, -7, 0.2), b(15)),
];
/** 砍在她身上：没有伤害。一撮软的灰烟，很快散掉；原版那种小灰点在 双刀-画面.tsx 里跟着这张表画 */
const smoke = (t: number, strength = 0.45): Blow => ({ t, who: 'her', kind: 'smoke', strength, plain: true });
export const touches = [b(8, 2.5), b(8, 3), ...passes.map((p) => p.t), b(13, 0), b(13, 0.5), b(13, 1), b(13, 2), b(13, 2.33), b(13, 2.67), ...chops, b(14, 1), b(14, 1.5), ...flurry.map((_, i) => flurryAt(i))];
const blows: Blow[] = touches.map((t) => smoke(t));
const wisps = touches.flatMap((t, i) => { const her = herAt(t), fox = foxAt(t), away = norm([her[0] - fox[0], her[1] - fox[1], 0.7]); return dustJet({ sec: t, at: chest(mix(her, fox, 0.3), 1.05), dir: away, speed: 3.4, count: 7, cone: 0.9, size: 0.27, life: 0.6, color: [0.62, 0.57, 0.6], floor: groundY, seed: 700 + i, alpha: 0.5 }); });
const bang = finalSec;
/** 最后那一下炸起来的烟尘：一大团从她脚下翻起来，把她整个糊住，一直糊到「看穿」接过去 */
const shroud = (() => {
  const rand = mulberry32(1511);
  return row(170, (i): Puff => {
    const a = rand() * 6.283, r = 3.6 * Math.sqrt(rand()), late = 0.16 * rand(), out = 4 + 9 * rand(), up = rand() ** 1.6;
    return new Puff({
      sec: bang + 0.02 + late, p: near(r * 0.6 * Math.cos(a) - 0.6, r * 0.6 * Math.sin(a), 0.2 + 2.6 * up), v: [out * Math.cos(a) - 2, out * Math.sin(a), 1 + 6 * up],
      drag: 3.2, rise: 0.4, r0: 0.7 + 0.5 * rand(), r1: 1.8 + 1.3 * rand(), grow: 0.2, life: 1.9 + 1.1 * rand(), alpha: 0.95, fadeIn: 0.03, fadeOut: 0.4,
      color: [0.9, 0.76, 0.76], colorEnd: [0.66, 0.5, 0.54], angle: rand() * 6.28, spin: (rand() - 0.5) * 0.8, tex: i % 4, floor: groundY, stretch: 0.1,
    });
  });
})();
const puffs: Puff[] = [
  ...wisps,
  ...dustRing({ sec: plantSec, at: near(0, 0), radius: 5, height: 1, count: 40, color: [0.42, 0.3, 0.34], floor: groundY, seed: 5 }),
  ...dustRing({ sec: b(9, 1), at: foxAt(b(9, 1)), radius: 5, height: 0.9, count: 40, color: [0.4, 0.42, 0.42], floor: groundY, seed: 7 }),
  ...dustRing({ sec: b(12, 1), at: pillars[5]!.at, radius: 6, height: 1.2, count: 44, color: [0.36, 0.28, 0.36], floor: groundY, seed: 8 }),
  ...shroud, ...dustRing({ sec: bang, at: near(0, 0), radius: 8.5, height: 1.9, count: 60, color: [0.66, 0.54, 0.58], floor: groundY, seed: 10 }),
];
/** 最后那一下最重：反色两帧、屏幕裂纹 */
const bursts = [planHitBurst({ kind: 'clash', at: chest(herAt(bang), 1.1), sec: bang, strength: 2.6, dir: [-1, -0.2, 0], ground: groundY, seed: 330, flash: 0.5, sparkScale: 0.7, invert: true, invertFrames: ['invert', 'invert'], cracks: true, cracksSec: 0.35 })];
/** 结界的线：张开那一下最亮，镜头凑近了就压暗，别横在两个人脸前 */
const cage = (t: number) => (t < b(8, 2.2) ? 0.8 : t < b(9) ? 0.28 : t < b(11) - 0.05 ? 0.5 : t < b(12, 1.5) ? 0.34 : t < b(13) - 0.09 ? 0.16 : t < b(15, 1) ? 0.09 : 0.3);
/** 柱子连着她的紫线：远景里亮着，凑近了压暗 */
const links = (t: number) => (t < b(9) ? lerp(1, 0.2, smoothstep01(progress(t, b(8, 2.15), b(8, 2.45)))) : t < b(11, 2.35) ? 0.85 : 0.16);
/** 每一下出刀：几时、哪只手、前后各留多长的刀迹。挥刀的破风声也跟着它自动出 */
type Swing = readonly [hit: number, hands: 'R' | 'L' | 'RL', before?: number, after?: number];
const swings: readonly Swing[] = [
  [b(8, 2.5), 'R'], [b(8, 3), 'R'], [b(9, 1), 'RL', 0.03, 0.17], [b(9, 3), 'RL', 0.17, 0.16],
  [b(10, 1), 'RL'], [b(10, 1.5), 'RL'], [b(10, 2), 'RL'], [b(10, 2.5), 'RL', 0.11], [b(10, 3), 'RL', 0.09], [b(10, 3.24), 'L', 0.08, 0],
  [b(11, 0), 'R', 0.1, 0.16], [b(11, 1), 'RL', 0.08, 0.14], [b(11, 2), 'RL', 0.1, 0.12], ...dicing.map((t, i): Swing => [t, i % 2 ? 'L' : 'R', 0.03, 0.03]), [b(12, 0), 'RL', 0.16, 0.18], [b(12, 1), 'RL', 0.1, 0.04], ...passes.map((p): Swing => [p.t, 'RL', 0.09, 0.09]),
  [b(13, 0), 'R', 0.09, 0.08], [b(13, 0.5), 'L', 0.09, 0.08], [b(13, 1), 'RL', 0.08, 0.05], [b(13, 2), 'RL', 0.1, 0.06], [b(13, 2.33), 'RL', 0.08, 0.06], [b(13, 2.67), 'RL', 0.08, 0.05], ...chops.map((t): Swing => [t, 'R', 0.05, 0.04]),
  [b(14, 1), 'RL', 0.05, 0.09], [b(14, 1.5), 'RL', 0.07, 0.06], ...flurry.map((_, i): Swing => [flurryAt(i), i === 7 ? 'RL' : i % 2 ? 'L' : 'R', 0.05, 0.045]), [finalSec, 'RL', 0.1, 0.19],
];
const trails = swings.flatMap(([hit, hands, before = 0.1, after = 0.1]) => ([...hands] as ('R' | 'L')[]).map((hand): Trail => ({ hand, from: hit - before, to: hit + after, color: bladeColor[hand] })));
/** 酒狐一头撞进结界、烧起来的那一刻 */
const burnSec = touchSec(foxSeen, herAt, b(8, 1.4), b(8, 2.5))!;
const say = (asset: string, sec: number, peakDb: number, name: string, rate?: number): SceneSound => ({ asset, 在: { sec }, peakDb, name, 速率: rate });

export const dual: Act = {
  name: '双刀', from: starts.dual, to: starts.reveal,
  fox: {
    at: foxAt, poses, yaw, cuts: foxCuts,
    // 落地滑停那个脸部特写不加惯性：急停会自动低头，一张怒脸就剩头顶了；拔刀起再放开
    inertia: (a) => (a < b(9) ? 1 : smoothstep01(progress(a, b(9, 0.95), b(9, 1.3)))),
    faces: [
      { t: b(8, 1), face: 'fierce' }, { t: b(8, 3.5), face: 'hurt', sec: 0.05 }, { t: b(9), face: 'fierce', sec: 0.01 }, { t: b(9, 1), face: 'shout', sec: 0.06 }, { t: b(9, 2), face: 'fierce' }, { t: b(12, 0.9), face: 'shout' }, { t: b(12, 1.5), face: 'fierce' },
      { t: b(13, 1), face: 'smug', sec: 0.08 }, { t: b(13, 1.6), face: 'puzzled' }, { t: b(13, 2), face: 'fierce' }, { t: b(13, 3), face: 'shout' }, { t: b(14, 1.6), face: 'puzzled' }, { t: b(14, 2), face: 'shout' }, { t: b(15, 0.2), face: 'fierce' }, { t: b(15, 1), face: 'shout', sec: 0.05 }, { t: b(15, 2), face: 'fierce' },
    ],
    // 左手那把甩出去的那一小会儿，手里只有右手刀
    gear: (t) => ({ hold: t < b(9, 0.98) || (t >= thrown.from && t < thrown.to) ? 'R' : 'both', weapon: 'dual', sheaths: true }),
    spin: (a) => spins.reduce((sum, [p, q, n]) => sum + 360 * n * smoothstep01(clamp01((a - p) / (q - p))), 0),
    trails,
    ghosts: [{ span: [b(8), b(8, 2.5)], tint: '#d9b8ff' }, { span: [b(14, 1.9), b(15, 0.1)], tint: '#9a8cff' }, { span: [b(15, 0.8), b(15, 2)], tint: '#7fe8ff' }],
  },
  her: {
    at: herAt, bars, moves, idle,
    faces: herFaces,
    gone: [[b(8), returnSec]],
    // 流光起她就懒得跟着转了，近身也一样；最后又慢慢转回来
    lazy: (t) => smoothstep01(progress(t, b(12, 1.2), b(12, 2))) * (1 - smoothstep01(progress(t, b(15, 2), b(15, 3.8)))),
  },
  // 闯进来就挨烧：从碰到结界的那一点起火，砍下去的两刀火猛地一窜，被推飞了还追着烧
  burns: [{ who: foxSeen, sec: burnSec, out: b(8, 3.5), surges: [b(8, 2.5), b(8, 3)] }],
  shots, casts, blows, stops, pillars, bursts, shocks, impacts, puffs, gusts, starbursts, whirls, rocks, marks, ribbons, lights, cage, links,
  // 觉醒那一阵风从脚底下打着旋往上顶，头发、尾巴跟着飘起来
  wind: (t) => (t > b(9, 0.9) && t < b(9, 3.7) ? [2.6 * Math.cos(t * 7), 2.6 * Math.sin(t * 7), 4.5] : [-0.8, 0.5 + 0.3 * Math.sin(t * 0.7), 0]),
  sounds: [
    say('音效/诡厄巫法/goety.apostle_teleport.2', returnSec, -12, '瞬移回'), say('音效/诡厄巫法/goety.apostle_cast_spell.1', plantSec, -10, '结界'), say('音效/诡厄巫法/goety.wall_erupt.1', plantSec, -13, '结界炸开', 0.7),
    say('音效/诡厄巫法/goety.wraith_fire', burnSec, -13, '烧起来'), say('音效/entity.player.hurt_on_fire.1', b(8, 2.5), -17, '烧着1'), say('音效/entity.player.hurt_on_fire.3', b(8, 3), -17, '烧着2'),
    // 拔刀那一下：刀出鞘的清响叠一声低吼；第二拍两把刀点着。低吼原件有五秒长，过了这一小节就收掉，不然一直垫在歌底下
    say('音效/efn.yamato_in', b(9, 1), -9, '第二把出鞘', 0.8), { ...say('音效/诡厄巫法/goety.soul_explode.1', b(9, 1), -14, '觉醒', 0.75), end: { sec: b(9, 3) }, fadeOutSec: 0.7 }, { ...say('音效/诡厄巫法/goety.soul_explode.1', b(9, 2), -15, '点着', 1.3), end: { sec: b(10) }, fadeOutSec: 0.6 },
    // 绞碎骷髅头：一群一声脆的，追着咬的那串一颗一声
    ...[b(10, 1.5), b(10, 2.5), b(10, 3.5), ...skulls.slice(0, 7).map((s) => s.to)].map((t, i) => say(`音效/block.pointed_dripstone.land.${(i % 5) + 1}`, t, i < 3 ? -11 : -15, `骷髅碎${i}`, 1.25)),
    say('音效/block.lever.click', b(14, 1.92), -13, '响指', 1.7),
    // 最后那一刀之前往里一吸，出刀前一帧掐断；炸完了才轻轻「噗」一声：还是没有伤害
    { ...say('音效/irons_spellbooks.spell.gust.charge', b(15, 0.2), -11, '收音'), end: { sec: b(15, 0.94) }, fadeOutSec: 0.04 },
    ...mortarBlast(finalSec, { strength: 1, prefix: '最后一刀-', gainDb: -3 }), say('音效/entity.player.attack.nodamage.2', b(15, 2.1), -12, '还是无伤'),
  ],
};
if (Math.hypot(foxAt(toReveal.t)[0] - toReveal.fox[0], foxAt(toReveal.t)[1] - toReveal.fox[1], herAt(toReveal.t)[0] - perch[0], herAt(toReveal.t)[1] - perch[1]) > 0.05) throw new Error('双刀的结尾没落在交接点上');

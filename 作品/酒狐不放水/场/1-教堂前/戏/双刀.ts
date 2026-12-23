// 2 双刀（第 8～16 小节）：亚波伦瞬移回来张开结界、六根柱子顶出来；酒狐挨烧、砍不动、被推飞，在远处拔出第二把刀；一路绞碎陨石和骷髅杀回来，一拍一根把六根柱子全打烂；凑近了往死里砍，只冒烟；最后一刀烟尘糊满，她滑出去十几格。
// 酒狐的招：横斩、上撩 → 左右剪、陀螺、双刀上撩、风车、十字劈、螺旋突进 → 单刀断柱、贴地陀螺、十字炸柱、竖风车切片、钻穿、天顶并劈、流光四穿 → 左右横拉、剪颈、陀螺三连、钉住连剁、翻头背抹、反握双刺、乱斩八下 → X 字穿身。
// 她的法术：风爆、火陨石、骷髅群、雷暴一击、雷电、索命红电、尖牙、霜新星、腐化光束、震击电链、炎息；小动作：摊手、单手架着、勾手指、掸肩、低头看脚下、打响指。
// 走位、机位、特效分在 双刀-走位.ts、双刀-镜头.ts、双刀-特效.ts，姿势在 双刀-招式.ts。纯数据。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, deg, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { Puff, dustColumn, dustRing, fireBurst } from '@库/特效/烟尘计划.ts';
import { dashWhoosh, jumpLanding, swingWhoosh } from '@库/音效/打击音效.ts';
import { dualRunHands, foxPoses, mixPose, type FoxKey, type FoxPose, type FoxPoseName } from '../../../角色/酒狐姿势.ts';
import type { HerKey } from '../../../角色/亚波伦招式.ts';
import { facing, headingOf, velocity } from '../轨.ts';
import { b, perch, starts, toReveal } from './交接.ts';
import { dualPoses, flipped, mirrored, turned } from './双刀-招式.ts';
import { shots } from './双刀-镜头.ts';
import { cuts as lightCuts, gusts, impacts, lights, marks, ribbons, rocks, shocks, starbursts, whirls } from './双刀-特效.ts';
import { finalSec, foxAt, foxCuts, herAt, near, passes, pillars, plantSec, returnSec, stops } from './双刀-走位.ts';
import { bladeColor, chest, cut, groundY, key, landing, mix, progress, row, runner } from './小工具.ts';
import type { Act, Blow, Cast, SceneSound } from './类型.ts';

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
const pass = (hit: number, wind: Pose, end: Pose, lead = 0.12): FoxKey[] => [key(hit - lead, wind, 'out'), key(hit - 0.055, wind), key(hit + 0.03, end, 'snap'), key(hit + 0.1, end)];
const spinAt = (t: number, lead: number, tail: number): FoxKey[] => [key(t - lead, 'spin', 'out'), key(t - lead + 0.03, dualPoses.top, 'out'), key(t + tail, dualPoses.top)];

const solo = runner(foxAt, b(8), b(8, 3));
const skidding: FoxPose = { ...foxPoses.skid, ...dualRunHands };
const P = dualPoses, chops = [b(13, 3), b(13, 3.33), b(13, 3.67)];
/** 乱斩那八下，一下一个样 */
const flurry: readonly (readonly [FoxPose, FoxPose])[] = [[P.pullWind, P.pullEnd], [mirrored(P.pullWind), mirrored(P.pullEnd)], [P.riseWind, P.riseEnd], [P.scissorWind, P.scissorEnd], [P.crossWind, P.crossEnd], [mirrored(P.pinWind), mirrored(P.pinEnd)], [P.stabWind, P.stabEnd], [P.axeWind, P.axeEnd]];
const flurryAt = (i: number) => b(14, 2 + i * 0.25);
const poses: FoxKey[] = [
  key(b(8, 0.3), 'guard'), key(b(8, 0.9), solo), key(b(8, 2.05), solo), ...cut(b(8, 2.5), 'sweepWind', 'sweepEnd', 0.15), ...cut(b(8, 3), 'riseWind', { ...foxPoses.riseEnd, ground: 1 }, 0.12),
  key(b(8, 3.42), 'guard'), key(b(8, 3.52), P.blown, 'snap'), key(b(9) - 0.01, flipped(P.blown, -240)),
  // 觉醒
  key(b(9), P.grip, 'hold'), key(b(9, 0.95), { ...P.grip, pitch: P.grip.pitch - 6, bend: P.grip.bend + 4 }), key(b(9, 1.06), P.rip, 'snap'), key(b(9, 1.4), P.rip), key(b(9, 1.85), P.aloft), key(b(9, 2.6), P.aloft), key(b(9, 2.8), P.flare, 'out'), key(b(9, 3.25), P.flare), key(b(9, 3.5), P.coil, 'out'), key(b(9, 3.7), glide, 'snap'),
  // 追着冲
  ...pass(b(10, 1), P.scissorWind, P.scissorEnd), key(b(10, 1.5) - 0.09, P.top, 'out'), key(b(10, 1.5) + 0.07, P.top), ...pass(b(10, 2), P.riseWind, P.riseEnd, 0.1), key(b(10, 2.5) - 0.12, glide),
  ...during(b(10, 2.5) - 0.11, b(10, 2.5) + 0.09, whirling(P.wheel, b(10, 2.5) - 0.11, b(10, 2.5) + 0.09, { roll: 1 })), ...pass(b(10, 3), P.crossWind, P.crossEnd, 0.1), key(b(10, 3.5) - 0.1, glide),
  ...during(b(10, 3.5) - 0.09, b(10, 3.5) + 0.1, whirling(drillPose, b(10, 3.5) - 0.09, b(10, 3.5) + 0.1, { drill: 2 })), key(b(10, 3.5) + 0.101, glide, 'hold'),
  // 大远景流光
  ...pass(b(11, 0), P.pullWind, P.pullEnd, 0.1), key(b(11, 0.35), glide), ...during(b(11, 0.36), b(11, 0.8), whirling('tuck', b(11, 0.36), b(11, 0.8), { flip: 1 })), key(b(11, 0.81), P.top, 'out'), key(b(11, 1.3), P.top), key(b(11, 1.5), glide),
  ...pass(b(11, 2), P.crossWind, P.crossEnd), key(b(11, 2.29), glide), ...during(b(11, 2.55), b(11, 3.3), whirling(P.wheel, b(11, 2.55), b(11, 3.3), { roll: 2 })), key(b(11, 3.31), glide, 'hold'),
  key(b(11, 3.55), glide), ...during(b(11, 3.6), b(12, 0.45), whirling(drillPose, b(11, 3.6), b(12, 0.45), { drill: 3 })), key(b(12, 0.46), glide, 'hold'),
  key(b(12, 0.7), P.axeWind, 'out'), key(b(12, 0.88), P.axeWind), key(b(12, 1.02), P.axeEnd, 'snap'), key(b(12, 1.49), P.axeEnd), key(b(12, 1.5), glide, 'hold'),
  ...pass(passes[0]!.t, mirrored(P.pullWind), mirrored(P.pullEnd), 0.1), ...pass(passes[1]!.t, P.crossWind, P.crossEnd, 0.09), ...pass(passes[2]!.t, P.scissorWind, P.scissorEnd, 0.09), ...pass(passes[3]!.t, P.riseWind, P.riseEnd, 0.09), key(b(12, 3.72), 'tuck'),
  // 近身
  ...pass(b(13, 0), P.pullWind, P.pullEnd, 0.1), ...pass(b(13, 0.5), mirrored(P.pullWind), mirrored(P.pullEnd), 0.1), key(b(13, 1) - 0.09, P.scissorWind, 'out'), key(b(13, 1) + 0.03, { ...P.scissorEnd, ground: 1 }, 'snap'), key(b(13, 1.55), { ...P.scissorEnd, ground: 1 }),
  key(b(13, 1.85), P.top, 'out'), key(b(13, 2.8), P.top),
  key(b(13, 2.93), P.pinWind, 'out'), ...chops.flatMap((t, i) => [key(t - 0.03, P.pinWind), key(t + 0.03, P.pinEnd, 'snap'), key(t + 0.055, P.pinEnd), key(t + (i < 2 ? 0.1 : 0.12), i < 2 ? P.pinWind : P.pinEnd, 'out')]),
  key(b(14, 0.28), P.coil, 'out'), ...during(b(14, 0.3), b(14, 0.92), whirling(P.crossWind, b(14, 0.3), b(14, 0.92), { flip: 1 }, P.coil)), key(b(14, 0.93), P.backWind, 'hold'), key(b(14, 1) + 0.03, P.backEnd, 'snap'), key(b(14, 1.2), P.backEnd),
  key(b(14, 1.38), P.stabWind, 'out'), key(b(14, 1.5) + 0.03, P.stabEnd, 'snap'), key(b(14, 1.72), P.stabEnd),
  ...flurry.flatMap(([wind, end], i) => [key(flurryAt(i) - 0.045, wind, 'out'), key(flurryAt(i) + 0.012, end, 'snap'), key(flurryAt(i) + 0.03, end)]),
  // 收尾
  key(b(15, 0.02), 'tuck'), key(b(15, 0.35), P.lastWind, 'out'), key(b(15, 0.76), { ...P.lastWind, pitch: P.lastWind.pitch - 8 }), key(b(15, 1) + 0.02, P.lastEnd, 'snap'), key(b(15, 1.5), P.lastEnd), key(b(15, 1.95), P.brake, 'out'), key(b(15, 3), P.brake), key(b(15, 3.7), skidding),
];
const auto = facing(foxAt, herAt, foxCuts, { locked: [[b(8, 1.9), b(9, 3.6)], [b(13) - 0.1, finalSec - 0.08]] });
const over = auto(b(14, 0.28)), west = headingOf(-1, -0.14);
/** 从 a 转到 z（度），总往左转，走到几成 */
const turning = (a: number, z: number, k: number) => a + ((((z - a) % 360) + 360) % 360) * smoothstep01(k);
const yaw = (t: number) => {
  if (t >= b(14, 0.28) && t < b(14, 1.14)) return over;
  if (t >= b(14, 1.14) && t < b(14, 1.42)) return turning(over, auto(t), progress(t, b(14, 1.14), b(14, 1.42)));
  if (t >= b(15, 0.98) && t < b(15, 2.5)) return turning(west, auto(b(15, 3)), progress(t, b(15, 1.5), b(15, 2.5)));
  return auto(t);
};
/** 原地转的圈：几时到几时、转几圈 */
const spins: readonly (readonly [number, number, number])[] = [[b(9, 2.65), b(9, 3.35), 1], [b(10, 1.5) - 0.1, b(10, 1.5) + 0.1, 1], [b(11, 0.8), b(11, 1.4), 2], [b(13, 1.8), b(13, 2.86), 3], [b(14, 3.2), b(14, 3.55), 1]];

// ── 亚波伦 ──
const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28, ease?: '线性'): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose, ease });
const bars: PerformanceBar[] = [bar(8, 0.02, '悬停', 0.03), bar(9, 3, '指向', 0.3), bar(11, 0.6, '连射', 0.2), bar(12, 0.6, '悬停', 0.4), bar(13, 1.6, '指向', 0.25), bar(14, 0.3, '悬停', 0.3), bar(14, 3, '指向', 0.25), bar(15, 0.2, '悬停', 0.3)];
const move = (bars_: number, beat: number, pose: HerKey['pose'], ease?: HerKey['ease']): HerKey => ({ t: b(bars_, beat), pose, ease });
const moves: HerKey[] = [
  move(8, 0, 'spread'), move(8, 0.75, 'spread'), { t: plantSec, pose: 'stomp', ease: 'snap' }, move(8, 2.2, 'stomp'), move(8, 2.9, 'free'), move(8, 3.3, 'free'), move(8, 3.5, 'push', 'snap'), move(8, 3.85, 'push'), move(9, 0.4, 'free'),
  move(12, 2.6, 'free'), move(12, 3, 'beckon'), move(12, 3.5, 'beckon'),
  move(12, 3.9, 'block', 'out'), move(13, 0.6, 'block'), move(13, 0.95, 'spread', 'out'), move(13, 1.5, 'spread'), move(13, 1.8, 'free'), move(13, 2.9, 'free'), move(13, 3.15, 'dust', 'out'), move(14, 0.1, 'dust'), move(14, 0.4, 'free'),
  move(14, 0.9, 'free'), move(14, 1.15, 'glance', 'out'), move(14, 1.85, 'glance'), move(14, 2.1, 'snap', 'out'), move(14, 2.7, 'snap'), move(14, 3, 'free'), move(15, 0.2, 'free'),
];
/** 懒得看她时脸朝镜头这边：流光那几下朝西，近身时朝西北 */
const idle = (t: number) => lerp(112, 74, smoothstep01(progress(t, b(12, 3), b(13, 0.5))));

const land = landing(herAt, foxAt, 240);
const spell = (id: string, sec: number, target: V3, end?: number, loud = true): Cast => ({ id, sec, target, seed: Math.round(sec * 40), end, loud });
const casts: Cast[] = [
  spell('wind_blast', b(8, 3.45), chest(foxAt(b(8, 3.45)), 0.6), b(9)),
  // 流光满场跑，雷追着她刚才在的地方劈
  spell('lightning', b(11, 0.72), foxAt(b(11, 0.45)), b(12)), spell('thunderbolt', b(11, 1.5), chest(foxAt(b(11, 1.36)), 0.3)), spell('killing', b(11, 3.42), foxAt(b(11, 3.3)), b(12, 1.5)),
  // 挨着砍照样放，不看人
  land('feast', b(13, 1.55), { off: [-0.4, 0.3, 0], end: b(13, 2.95) }), spell('frost_nova', b(13, 2), herAt(b(13, 2)), b(13, 2.95)), spell('corruption', b(13, 3.2), near(-20, 3, 0.4), b(14, 0.3)),
  spell('shocking', b(14, 2.05), near(-6, 7, 0.4), b(15)), spell('killing', b(14, 2.75), near(-5, -5, 0.2), b(15)), spell('fire_breath', b(14, 3.05), near(3, 9, 0.6), b(15, 0.9)),
];
const smoke = (t: number, strength: number): Blow => ({ t, who: 'her', kind: 'smoke', strength });
const blows: Blow[] = [
  smoke(b(8, 2.5), 1.1), smoke(b(8, 3), 1), ...passes.map((p) => smoke(p.t, 1.1)),
  smoke(b(13, 0), 1), smoke(b(13, 0.5), 0.9), smoke(b(13, 1), 1.5), ...[2, 2.33, 2.67].map((x) => smoke(b(13, x), 0.8)), ...chops.map((t) => smoke(t, 0.9)), smoke(b(14, 1), 1.2), smoke(b(14, 1.5), 1.3), ...flurry.map((_, i) => smoke(flurryAt(i), 0.75)),
  smoke(finalSec, 2.4),
];
const bang = finalSec;
const puffs: Puff[] = [
  ...dustRing({ sec: plantSec, at: near(0, 0), radius: 5, height: 1, count: 40, color: [0.42, 0.3, 0.34], floor: groundY, seed: 5 }),
  ...fireBurst({ sec: b(8, 3.48), at: chest(mix(herAt(b(8, 3.48)), foxAt(b(8, 3.48)), 0.6), 1), radius: 1.5, count: 26, floor: groundY, seed: 6 }),
  ...dustRing({ sec: b(9, 1), at: foxAt(b(9, 1)), radius: 5, height: 0.9, count: 40, color: [0.4, 0.42, 0.42], floor: groundY, seed: 7 }),
  ...dustRing({ sec: b(12, 1), at: pillars[5]!.at, radius: 6, height: 1.2, count: 44, color: [0.36, 0.28, 0.36], floor: groundY, seed: 8 }),
  ...dustColumn({ sec: bang, at: near(0.6, 0), height: 4.6, radius: 2, count: 46, color: [0.4, 0.33, 0.37], floor: groundY, seed: 9 }), ...dustRing({ sec: bang, at: near(0, 0), radius: 7.5, height: 1.7, count: 54, color: [0.42, 0.35, 0.39], floor: groundY, seed: 10 }),
];
const say = (asset: string, sec: number, peakDb: number, name: string, rate?: number): SceneSound => ({ asset, 在: { sec }, peakDb, name, 速率: rate });

export const dual: Act = {
  name: '双刀', from: starts.dual, to: starts.reveal,
  fox: {
    at: foxAt, poses, yaw, cuts: foxCuts,
    faces: [
      { t: b(8, 1), face: 'fierce' }, { t: b(8, 3.5), face: 'hurt', sec: 0.05 }, { t: b(9), face: 'fierce', sec: 0.01 }, { t: b(9, 1), face: 'shout', sec: 0.06 }, { t: b(9, 2), face: 'fierce' }, { t: b(12, 0.9), face: 'shout' }, { t: b(12, 1.5), face: 'fierce' },
      { t: b(13, 1), face: 'smug', sec: 0.08 }, { t: b(13, 1.6), face: 'puzzled' }, { t: b(13, 2), face: 'fierce' }, { t: b(13, 3), face: 'shout' }, { t: b(14, 1.6), face: 'puzzled' }, { t: b(14, 2), face: 'shout' }, { t: b(15, 0.2), face: 'fierce' }, { t: b(15, 1), face: 'shout', sec: 0.05 }, { t: b(15, 2), face: 'fierce' },
    ],
    gear: (t) => (t < b(9, 0.98) ? { hold: 'R', weapon: 'dual', sheaths: true } : { hold: 'both', weapon: 'dual', sheaths: true }),
    spin: (a) => spins.reduce((sum, [p, q, n]) => sum + 360 * n * smoothstep01(clamp01((a - p) / (q - p))), 0),
    trails: [
      { hand: 'R', from: b(8, 2.2), to: b(8, 3.2), color: bladeColor.R }, { hand: 'R', from: b(9, 0.95), to: b(9, 1.4), color: bladeColor.R }, { hand: 'L', from: b(9, 0.95), to: b(9, 1.4), color: bladeColor.L }, { hand: 'R', from: b(9, 2.6), to: b(11), color: bladeColor.R }, { hand: 'L', from: b(9, 2.6), to: b(11), color: bladeColor.L },
      { hand: 'R', from: b(11), to: b(13), color: bladeColor.R }, { hand: 'L', from: b(11), to: b(13), color: bladeColor.L }, { hand: 'R', from: b(13), to: b(15), color: bladeColor.R }, { hand: 'L', from: b(13), to: b(15), color: bladeColor.L },
      { hand: 'R', from: b(15, 0.7), to: b(15, 1.6), color: bladeColor.R }, { hand: 'L', from: b(15, 0.7), to: b(15, 1.6), color: bladeColor.L },
    ],
    ghosts: [{ span: [b(8), b(8, 2.5)], tint: '#d9b8ff' }, { span: [b(14, 1.9), b(15, 0.1)], tint: '#9a8cff' }, { span: [b(15, 0.8), b(15, 2)], tint: '#7fe8ff' }],
  },
  her: {
    at: herAt, bars, moves, idle,
    faces: [{ t: b(8), face: 'calm' }, { t: b(12, 2.05), face: 'side' }, { t: b(12, 3), face: 'smirk' }, { t: b(13, 0.4), face: 'calm' }, { t: b(13, 1), face: 'closed' }, { t: b(13, 1.8), face: 'calm' }, { t: b(13, 3.1), face: 'side' }, { t: b(14, 1.1), face: 'down' }, { t: b(14, 1.95), face: 'closed' }, { t: b(15, 0.3), face: 'calm' }],
    gone: [[b(8), returnSec]],
    // 流光起她就懒得跟着转了，近身也一样；最后又慢慢转回来
    lazy: (t) => smoothstep01(progress(t, b(12, 1.2), b(12, 2))) * (1 - smoothstep01(progress(t, b(15, 2), b(15, 3.8)))),
  },
  shots, casts, blows, stops, pillars, shocks, impacts, puffs, gusts, starbursts, whirls, rocks, marks, ribbons, lights,
  sounds: [
    say('音效/诡厄巫法/goety.apostle_teleport.2', returnSec, -12, '瞬移回'), say('音效/诡厄巫法/goety.apostle_cast_spell.1', plantSec, -10, '结界'), say('音效/诡厄巫法/goety.wall_erupt.1', plantSec, -13, '结界炸开', 0.7),
    ...dashWhoosh(b(8, 3.5), { gainDb: -5, prefix: '推飞' }), ...jumpLanding(b(9, 0.1), { gainDb: -8, prefix: '滑住' }),
    ...dashWhoosh(b(9, 1), { gainDb: -3, prefix: '觉醒' }), ...swingWhoosh(b(9, 1), { heavy: true, gainDb: -4, prefix: '拔刀' }), ...dashWhoosh(b(9, 3.75), { gainDb: -3, prefix: '冲出去' }),
    ...lightCuts.flatMap((c, i) => swingWhoosh(c.t, { gainDb: i < 5 ? -8 : -6, heavy: i >= 5 && i < 11, prefix: `流光${i}` })), ...row(8, (i) => swingWhoosh(flurryAt(i), { gainDb: -11, prefix: `乱斩${i}` })).flat(),
    ...jumpLanding(b(12, 1) + 0.02, { gainDb: -5, prefix: '砸地' }),
  ],
};
if (Math.hypot(foxAt(toReveal.t)[0] - toReveal.fox[0], foxAt(toReveal.t)[1] - toReveal.fox[1], herAt(toReveal.t)[0] - perch[0], herAt(toReveal.t)[1] - perch[1]) > 0.05) throw new Error('双刀的结尾没落在交接点上');

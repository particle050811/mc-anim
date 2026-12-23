// 交手这一段两个人的动作：酒狐的关键姿态轨、亚波伦的悬停施法和近身招式、两个人的表情。时刻和位置取自 交手-走位.ts，姿势取自 交手-招式.ts。纯数据。
import type { V3 } from '@engine/core/坐标.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import type { HerFaceKey } from '../../../角色/亚波伦表情.ts';
import { herPoses, stabAt, stance, type HerKey, type HerPose } from '../../../角色/亚波伦招式.ts';
import { foxFaces, type FaceKey } from '../../../角色/酒狐表情.ts';
import type { Ease, FoxKey, FoxPose } from '../../../角色/酒狐姿势.ts';
import { b, onGround } from './交接.ts';
import { moves, upperBody, whirl } from './交手-招式.ts';
import { cue, foxAt, herAt, pillarSpots, skullFrom } from './交手-走位.ts';
import { add, key, runner } from './小工具.ts';
import type { Span } from './类型.ts';

const at = (t: number, pose: FoxKey['pose'], ease?: Ease) => key(t, pose, ease);
const run = runner(foxAt, 0, b(8)), legs = (pose: FoxPose) => upperBody(run, pose);
/** 往后翻一整圈落地：转到 330 度就是前倾 30 度，换成 brake 的写法接着走 */
const overBack: FoxPose = { ...moves.brake, ground: 0, pitch: 334 };
const spinArrows = whirl(cue.pillarC + 0.24, 4.4);
/** 侧面对打的那一镜，酒狐的脸也往镜头（她的左手边）偏一点 */
const toLens = (p: FoxPose): FoxPose => ({ ...p, head: [p.head[0], p.head[1] + 26, p.head[2]] });
export const foxPoseKeys: readonly FoxKey[] = [
  at(0, run),
  // 一刀两半，从两半中间冲出来，顺手拨开两把飞剑
  at(cue.split - 0.3, run), at(cue.split - 0.17, legs(moves.splitWind), 'out'), at(cue.split - 0.07, legs(moves.splitWind)), at(cue.split, moves.splitHit, 'in'), at(cue.split + 0.09, moves.splitEnd, 'out'), at(cue.split + 0.17, moves.splitEnd), at(cue.split + 0.3, run),
  at(cue.flickA - 0.11, run), at(cue.flickA - 0.01, legs(moves.flickHigh), 'inOut'), at(cue.flickA + 0.06, legs(moves.flickHigh)), at(cue.flickB, legs(moves.flickLow), 'inOut'), at(cue.flickB + 0.06, legs(moves.flickLow)), at(cue.flickB + 0.16, run),
  // 转身一圈抽回去，接着跑
  at(cue.bat - 0.26, run), at(cue.bat - 0.13, moves.batWind, 'out'), at(cue.bat - 0.06, moves.batWind, 'linear'), at(cue.bat, moves.batHit, 'in'), at(cue.bat + 0.1, moves.batEnd, 'out'), at(cue.bat + 0.18, moves.batEnd), at(cue.bat + 0.34, run),
  // 滑铲：躺平、纳刀；弹起来居合、燕返、平突
  at(cue.slide - 0.06, run), at(cue.slide + 0.07, moves.slideIn, 'out'), at(cue.slide + 0.2, moves.slideIn), at(cue.slide + 0.3, moves.slideSheath), at(cue.iai - 0.16, moves.slideSheath), at(cue.iai - 0.07, moves.iaiCoil, 'out'), at(cue.iai, toLens(moves.iaiHit), 'in'), at(cue.iai + 0.08, toLens(moves.iaiEnd), 'out'), at(cue.swallow - 0.07, toLens(moves.iaiEnd)),
  at(cue.swallow, toLens(moves.returnHit), 'in'), at(cue.swallow + 0.07, toLens(moves.returnEnd), 'out'), at(cue.poke - 0.07, toLens(moves.pokeWind), 'inOut'), at(cue.poke, toLens(moves.pokeHit), 'in'), at(cue.poke + 0.08, toLens(moves.pokeHit)), at(cue.jab - 0.02, moves.leanBack, 'out'), at(cue.jab + 0.07, moves.leanBack),
  // 连格四下，一下一个架法
  ...([moves.guardRight, moves.guardLeft, moves.guardHigh, moves.guardLow] as const).flatMap((pose, i) => [at(cue.stabs[i]! - 0.02, pose, 'out'), at(cue.stabs[i]! + 0.045, pose)]),
  // 起跳，翻过头顶，拧半圈落在背后，回手就是一刀
  at(cue.sweep - 0.1, moves.crouch, 'out'), at(cue.sweep, moves.vault, 'out'), at(cue.over, moves.flip, 'linear'), at(b(3, 2.42), { ...moves.land, ground: 0.6 }, 'linear'), at(b(3, 2.6), moves.land, 'out'),
  at(cue.backCut - 0.07, moves.land), at(cue.backCut, moves.backHit, 'in'), at(cue.backCut + 0.1, moves.backEnd, 'out'), at(cue.backCut + 0.2, moves.backEnd),
  // 一掌打在肚子上，倒翻一圈，插刀刹停
  at(cue.blast - 0.06, moves.guardRight), at(cue.blast + 0.03, moves.gut, 'snap'), at(cue.blast + 0.16, moves.gut), at(cue.blast + 0.25, { ...moves.flung, pitch: 150 }, 'in'), at(cue.blast + 0.35, overBack, 'linear'), at(cue.blast + 0.35, { ...overBack, pitch: -26 }), at(cue.blast + 0.4, moves.brake, 'out'),
  // 脚底下顶起来，借势跳劈，「当」的一声
  at(cue.launch + 0.02, moves.brake), at(cue.launch + 0.11, moves.tossed, 'out'), at(cue.launch + 0.2, moves.tossed), at(cue.clang - 0.17, moves.chopWind), at(cue.clang - 0.07, moves.chopWind), at(cue.clang, moves.chopHit, 'in'), at(cue.clang + 0.08, moves.recoil, 'snap'), at(cue.clang + 0.15, moves.recoil),
  at(cue.realize, moves.realizeLook), at(cue.realize + 0.12, moves.realizeTurn), at(cue.pillarA - 0.22, moves.realizeTurn),
  // 一闪断第一根，蹬着往下滑的上半截折回来，一条线捅穿第二根
  at(cue.pillarA - 0.13, moves.dashWind, 'out'), at(cue.pillarA - 0.05, moves.dashWind), at(cue.pillarA, moves.hollowHit, 'in'), at(cue.pillarA + 0.07, moves.dashEnd, 'out'), at(cue.pillarA + 0.12, moves.dashEnd),
  at(cue.pillarA + 0.22, moves.kick, 'out'), at(cue.pillarA + 0.25, moves.kick), at(cue.pillarB - 0.08, moves.thrust, 'out'), at(cue.pillarB + 0.03, moves.thrust), at(cue.pillarB + 0.1, moves.waveWind, 'out'),
  // 十字刀气：一挑一劈，打的是她身后那根
  at(cue.waves[0] - 0.05, moves.waveWind), at(cue.waves[0] + 0.03, moves.waveUp, 'snap'), at(cue.waves[1] - 0.06, moves.waveUp), at(cue.waves[1] + 0.03, moves.waveDown, 'snap'), at(cue.pillarC, moves.waveDown),
  // 边跑边抡刀挡箭，蹲，起跳，踩着流星往上
  at(cue.pillarC + 0.12, run), at(cue.pillarC + 0.24, (t) => legs(spinArrows(t))(t)), at(cue.leap - 0.17, (t) => legs(spinArrows(t))(t)), at(cue.leap - 0.05, moves.crouch), at(cue.leap - 0.01, moves.crouch), at(cue.leap + 0.07, moves.spring, 'out'),
  at(cue.steps[0] - 0.07, moves.spring), at(cue.steps[0], moves.step, 'inOut'), at(cue.steps[0] + 0.03, moves.step), at(cue.steps[0] + 0.1, moves.springL, 'out'),
  at(cue.steps[1] - 0.07, moves.springL), at(cue.steps[1], moves.step, 'inOut'), at(cue.steps[1] + 0.03, moves.step), at(cue.airCut - 0.05, moves.batWind, 'out'), at(cue.airCut + 0.03, moves.airCut, 'snap'),
  at(cue.steps[2] - 0.05, moves.airCut), at(cue.steps[2], moves.step, 'inOut'), at(cue.steps[2] + 0.03, moves.step), at(cue.steps[2] + 0.1, moves.spring, 'out'),
  at(cue.steps[3] - 0.07, moves.spring), at(cue.steps[3], moves.step, 'inOut'), at(cue.steps[3] + 0.03, moves.step), at(cue.steps[3] + 0.1, moves.springL, 'out'),
  // 从她头顶拧着身子翻过去，举刀
  at(b(6, 2.3), moves.springL), at(b(6, 2.36), { ...moves.corkscrew, drill: -330 }, 'in'), at(b(6, 2.95), { ...moves.skyWind, drill: 0 }, 'out'), at(b(6, 3.65), moves.skyWind),
  // 从天上劈下来，压着她砸到地上
  at(cue.skyCut - 0.07, moves.skyDrop), at(cue.skyCut, moves.skyHit, 'in'), at(cue.skyCut + 0.1, moves.skyEnd, 'out'), at(cue.skyCut + 0.24, moves.press), at(cue.crash, moves.press), at(cue.crash + 0.06, moves.pressLand, 'snap'), at(cue.vanish, moves.pressLand),
  // 接着一刀横扫，只扫到烟
  at(cue.hollow - 0.07, moves.hollowWind, 'out'), at(cue.hollow, moves.hollowHit, 'in'), at(cue.hollow + 0.1, moves.hollowEnd, 'out'), at(cue.hollow + 0.2, moves.hollowEnd), at(b(8), moves.lost),
];

/** 抽骷髅头那一下整个人转一圈（往右转） */
export const foxSpin = (a: number) => {
  const from = cue.bat - 0.28, to = cue.bat + 0.02, x = Math.min(1, Math.max(0, (a - from) / (to - from)));
  return a < from || a >= to ? 0 : -360 * x * x * (3 - 2 * x);
};
/** 从天上往下劈起脸朝南：身后是教堂，光从西南来，正照在脸上 */
const south = b(6, 2.3);
/** 这几段脸一直冲着看的那个人，不顺着跑的方向转 */
export const foxEyes: readonly Span[] = [[cue.iai - 0.1, cue.pillarA - 0.22], [cue.pillarB + 0.06, cue.pillarC + 0.04], [south, b(8)]];
/** 看着谁：默认看她；十字刀气打的是她身后的柱子；到了她头顶正上方就朝南（脚底下那个方向没有准头） */
export const foxLook = (t: number): V3 => {
  const f = foxAt(t);
  // 绕到她南边落刀：最后这一下照落点对准她，不然转身慢半拍、刀从她耳边过去
  if (t > cue.clang - 0.11 && t < cue.clang + 0.1) { const [her, from] = [herAt(cue.clang), foxAt(cue.clang)]; return add(f, her[0] - from[0], her[1] - from[1], 0); }
  return t > south ? [f[0] + 0.6, f[1] - 8, f[2]] : t > cue.pillarB && t < cue.pillarC + 0.1 ? onGround(pillarSpots.c) : herAt(t);
};
/** 她看着谁：扫空了还冲着东边趔趄，背后挨了刀才转过来；跳劈砍到头上她懒得转身；身后的柱子碎了，回头看；从头顶来的那一刀朝北迎着 */
export const herLook = (t: number): V3 => {
  const her = herAt(t);
  return t > cue.sweep && t < cue.backCut + 0.23 ? [her[0] + 8, her[1] - 2.4, 0] : t > cue.launch && t < cue.realize + 0.24 ? onGround(pillarSpots.b) : t > cue.pillarC - 0.1 && t < cue.ascend + 0.06 ? onGround(pillarSpots.c) : t > b(6, 2.6) ? [her[0], her[1] + 8, 0] : foxAt(t);
};

const bar = (start: number, pose: PoseName, sec = 0.26, ease?: '线性'): PerformanceBar => ({ start, dest: start + sec, pose, ease });
export const herBars: readonly PerformanceBar[] = [
  { start: -1, pose: '悬停' }, bar(cue.fire - 0.55, '蓄势', 0.36), bar(cue.fire - 0.07, '开盘', 0.09, '线性'), bar(b(0, 3.3), '侧飞', 0.24), bar(cue.flickA - 0.3, '连射', 0.14), bar(cue.bolt - 0.16, '升指', 0.12), bar(cue.bolt + 0.03, '回拉', 0.1), bar(cue.bat - 0.13, '开盘', 0.09, '线性'), bar(b(1, 2.9), '指向', 0.2),
  bar(cue.skullBack, '后仰闪', 0.1, '线性'), bar(cue.beam - 0.12, '指向', 0.12), bar(cue.iai - 0.15, '侧身定杖', 0.12), bar(b(3, 1.2), '回拉', 0.2), bar(cue.backCut + 0.02, '后仰闪', 0.08, '线性'), bar(cue.blast + 0.2, '站立', 0.24),
  bar(cue.pillarA - 0.2, '连射', 0.18), bar(b(5, 0.8), '指向', 0.2), bar(cue.pillarC - 0.16, '侧飞', 0.12), bar(cue.ascend, '升空', 0.2), bar(b(5, 3.4), '蓄势', 0.24), bar(cue.leap - 0.06, '开盘', 0.1, '线性'), bar(b(6, 0.6), '升指', 0.25), bar(b(6, 1.5), '连射', 0.2), bar(b(6, 2.6), '回拉', 0.25),
  bar(cue.skyCut, '后仰闪', 0.07, '线性'), bar(cue.crash, '后仰闪', 0.1), bar(cue.vanish - 0.16, '瞬移收', 0.12),
];
/** 蛛腿四下各刺向哪：离酒狐脚底往东、往北、往上几格，正是她那一下架刀的地方 */
export const stabTargets: readonly V3[] = [[-0.88, 0.42, 1.6], [-0.6, -0.5, 0.9], [-0.62, 0.05, 1.58], [-0.86, 0.1, 0.5]];
export const stabPoint = (i: number) => (t: number): V3 => add(foxAt(t), ...stabTargets[i]!);
/** 双脚落地沉下来架刀：杖横在胸口高，杖头朝北（镜头在南边，朝南就挡住她的脸） */
const braced: HerPose = { ...stance({ torso: { bend: 4, turn: 8 }, look: [34, -2], hand: [0.34, 0.48, 1.18], axis: [-1, 0.04, 0.14], slide: 0.3, hold: 0.56, elbow: [0.7, -0.2, -1], elbowL: [-0.7, -0.2, -1], legs: [14, 30, -14, 26], tilt: [-6, 0], shift: [0, 0, -0.18] }), limbs: herPoses.block.limbs };
/** 杖竖在右前方把平突拨开：攥着杖头底下，杖头只到下巴，不挡脸 */
const parry: HerPose = stance({ torso: { bend: 4, turn: 26 }, hip: 10, look: [36, 0], hand: [0.34, 0.54, 0.92], axis: [0.12, 0.1, 1], slide: -0.36, hold: -0.4, elbow: [0.8, -0.6, -0.2], elbowL: [-0.4, 0.8, -0.6], legs: [12, 28, -12, 26] });
/** 往后让刀，脸往镜头这边偏一点：正侧面只看得见鬓发 */
const lean: HerPose = { ...herPoses.reel, Head: { rot: [herPoses.reel.Head.rot![0], herPoses.reel.Head.rot![1] + 30, herPoses.reel.Head.rot![2]] } };
/** 仰面朝天压在地上：两手把杖横着往上撑住刀，下巴收着瞪他，膝盖蜷着，蛛腿往两边撑地。杖离脸远一点，从上面看下来脸不挡 */
const pinned: HerPose = stance({
  torso: { bend: 6 }, look: [0, -44], hand: [0.36, 0.52, 1.08], axis: [1, 0.02, 0.08], slide: -0.2, hold: -0.62, elbow: [0.9, -0.2, -0.5], elbowL: [-0.9, -0.2, -0.5], legs: [62, 88, 40, 74], tilt: [-80, 0], shift: [0, 0, -0.88],
  limbs: { knee: [0.8, 0.4, 1.5], bulge: [0.3, 1, 0], outer: [1.5, 0.06, 1.8], middle: [1.4, 0.06, 1.3], inner: [1.1, 0.06, 0.9] },
});
/** 出手：先扬起来，到点往前一点，隔一会儿收 */
const fling = (t: number, hold = 0.06): HerKey[] => [{ t: t - 0.09, pose: 'castWind', ease: 'out' }, { t, pose: 'castEnd', ease: 'snap' }, { t: t + hold, pose: 'castEnd' }];
export const herMoveKeys: readonly HerKey[] = [
  // 一手叉腰，三把飞剑、一个骷髅头挨个点出去；中间举杖引一道雷
  { t: cue.flickA - 0.46, pose: 'free' }, ...fling(cue.flickA - 0.3), ...fling(cue.flickB - 0.26), { t: cue.bolt - 0.3, pose: 'callHigh', ease: 'out' }, { t: cue.bolt - 0.22, pose: 'callHigh' }, ...fling(skullFrom, 0.16),
  // 蛛腿合拢挡住抽回来的骷髅头
  { t: cue.skullBack - 0.07, pose: 'legShield', ease: 'out' }, { t: cue.skullBack + 0.1, pose: 'legShield' }, { t: cue.beam - 0.02, pose: 'free' },
  // 横杖架住居合、仰身让过燕返、竖杖把平突拨开、杖尾戳回去
  { t: cue.iai - 0.14, pose: 'free' }, { t: cue.iai - 0.03, pose: braced, ease: 'out' }, { t: cue.iai + 0.1, pose: braced }, { t: cue.swallow - 0.02, pose: lean, ease: 'out' }, { t: cue.swallow + 0.07, pose: lean }, { t: cue.poke - 0.01, pose: parry, ease: 'out' }, { t: cue.poke + 0.06, pose: parry }, { t: cue.jab - 0.07, pose: 'sweepWind', ease: 'out' }, { t: cue.jab, pose: 'butt', ease: 'snap' }, { t: cue.jab + 0.06, pose: 'butt' },
  // 蛛腿一下接一下
  ...cue.stabs.flatMap((t, i): HerKey[] => [{ t: t - 0.07, pose: 'legCoil', ease: 'out' }, { t, pose: stabAt(stabPoint(i)), ease: 'snap' }, { t: t + 0.025, pose: stabAt(stabPoint(i)) }]),
  // 抡杖扫腿，扫空了收不住，往前一个趔趄；背后挨一刀；转身一掌
  { t: cue.sweep - 0.1, pose: 'sweepWind', ease: 'out' }, { t: cue.sweep - 0.04, pose: 'sweepWind' }, { t: cue.sweep + 0.1, pose: 'sweepEnd', ease: 'snap' }, { t: cue.sweep + 0.16, pose: 'sweepEnd' }, { t: cue.over + 0.08, pose: 'stagger', ease: 'out' }, { t: cue.backCut - 0.01, pose: 'stagger' }, { t: cue.backCut + 0.07, pose: 'reel', ease: 'snap' }, { t: cue.backCut + 0.16, pose: 'reel' }, { t: cue.blast - 0.08, pose: 'legCoil' }, { t: cue.blast, pose: 'push', ease: 'snap' }, { t: cue.blast + 0.16, pose: 'push' },
  // 举杖、拄下去；刀砍在头上一动不动，顺手整了整帽檐
  { t: cue.stomp - 0.13, pose: 'slamWind', ease: 'out' }, { t: cue.stomp - 0.06, pose: 'slamWind' }, { t: cue.stomp, pose: 'stomp', ease: 'snap' }, { t: cue.clang + 0.06, pose: 'stomp' }, { t: cue.clang + 0.17, pose: 'brim', ease: 'out' }, { t: cue.realize + 0.2, pose: 'brim' }, { t: cue.pillarA - 0.05, pose: 'free' },
  // 追着射那两下；背后最后一根也碎了，惊得往后一缩；两手举杖升上去
  ...fling(cue.pillarB - 0.12), { t: cue.pillarB + 0.1, pose: 'free' }, { t: cue.pillarC - 0.12, pose: 'free' }, { t: cue.pillarC, pose: 'startle', ease: 'snap' }, { t: cue.ascend - 0.06, pose: 'startle' }, { t: cue.ascend + 0.14, pose: 'callHigh', ease: 'out' }, { t: cue.leap + 0.1, pose: 'callHigh' }, { t: cue.steps[0], pose: 'free' },
  // 从头顶来的那一刀：两手举杖去架，架不住
  { t: cue.skyCut - 0.12, pose: 'free' }, { t: cue.skyCut - 0.02, pose: 'blockHigh', ease: 'out' }, { t: cue.skyCut + 0.05, pose: 'reel', ease: 'snap' }, { t: cue.skyCut + 0.2, pose: 'reel' }, { t: cue.crash, pose: pinned }, { t: cue.vanish - 0.02, pose: pinned },
];

export const foxFaceKeys: readonly FaceKey[] = [
  { t: 0, face: 'focus' }, { t: cue.split - 0.2, face: 'fierce' }, { t: cue.bat, face: 'shout' }, { t: b(1, 3.2), face: 'fierce' }, { t: cue.slide, face: 'focus' }, { t: cue.iai - 0.03, face: 'shout' }, { t: cue.iai + 0.3, face: 'fierce' },
  { t: cue.stabs[0], face: 'strain', sec: 0.06 }, { t: cue.over, face: 'smug' }, { t: cue.backCut - 0.06, face: 'shout' }, { t: cue.blast, face: 'hurt', sec: 0.04 }, { t: cue.blast + 0.4, face: 'fierce' }, { t: cue.launch + 0.02, face: 'shock', sec: 0.05 }, { t: cue.clang - 0.16, face: 'shout' }, { t: cue.clang + 0.05, face: 'puzzled', sec: 0.06 },
  { t: cue.realize + 0.05, face: { ...foxFaces.smug, look: [0.9, 0.05] }, sec: 0.08 }, { t: cue.pillarA - 0.12, face: 'fierce' }, { t: cue.pillarB - 0.1, face: 'shout' }, { t: cue.pillarC + 0.1, face: 'focus' }, { t: cue.leap, face: 'fierce' }, { t: b(6, 2.9), face: 'cold', sec: 0.2 }, { t: b(6, 3.6), face: 'shout' }, { t: cue.crash + 0.06, face: 'strain', sec: 0.06 }, { t: cue.hollow + 0.12, face: 'puzzled' },
];
/** 她：远远地放法术时懒得正眼看；骷髅头被抽回来吓一跳；近身让人逼急了才瞪眼；砍在头上眼皮都不抬；第三根柱子碎了是真慌 */
export const herFaceKeys: readonly HerFaceKey[] = [
  { t: 0, face: 'bored' }, { t: cue.fire - 0.3, face: 'calm' }, { t: cue.bolt, face: 'bored' }, { t: cue.skullBack - 0.12, face: 'shock', sec: 0.05 }, { t: cue.beam, face: 'glare' }, { t: cue.iai - 0.02, face: 'strain', sec: 0.04 }, { t: cue.swallow + 0.05, face: 'glare' },
  { t: cue.sweep + 0.14, face: 'calm' }, { t: cue.backCut, face: 'hurt', sec: 0.04 }, { t: cue.backCut + 0.24, face: 'glare', sec: 0.08 }, { t: cue.stomp - 0.1, face: 'smirk' }, { t: cue.clang - 0.2, face: 'bored' }, { t: cue.realize + 0.1, face: 'smirk' }, { t: cue.pillarA + 0.02, face: 'glare', sec: 0.06 },
  { t: cue.pillarC - 0.02, face: 'shock', sec: 0.05 }, { t: b(5, 3.3), face: 'glare' }, { t: b(6, 1.4), face: 'calm' }, { t: cue.skyCut - 0.14, face: 'shock', sec: 0.05 }, { t: cue.skyCut, face: 'hurt', sec: 0.04 }, { t: cue.crash + 0.12, face: 'strain', sec: 0.06 }, { t: cue.vanish - 0.13, face: 'smirk', sec: 0.08 },
];

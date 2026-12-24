// 诱饵（9:0～10:1，一镜 128 帧）：她从场子中间钻出来，把酒狐的剑插在自己脚尖前当饵；酒狐顺着剑闪过来劈，结界和六根柱子一起撑开，把人钉在半空烧；她踩断那把剑、杖尖顶着他攒黑光，酒狐顺着西边那把她早忘了的剑闪走，光束打穿的是残影。
// 机位在她东边平着往西看：她在左、酒狐在右，西边地上那把剑（westBlade）正好在两个人中间的远处。她两脚从这里起一步不挪。
// 六根柱子由这里升起，几时断、怎么断由「六柱」给：ringPillars(breaks) 写进它自己的 pillars，这里不再写一遍，免得同一根画两回。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { Puff, dustJet, dustRing } from '@库/特效/烟尘计划.ts';
import { foxFaces, type FaceKey, type FoxFace } from '../../../角色/酒狐表情.ts';
import { foxPose, foxShiver, mixPose, type FoxKey, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { stance, touchAt, type HerKey, type HerPose } from '../../../角色/亚波伦招式.ts';
import type { HerFaceKey } from '../../../角色/亚波伦表情.ts';
import type { CageBurn } from '../../../特效/炼狱火项.ts';
import type { Pillar } from '../../../特效/柱群项.ts';
import { Lamp } from '../../../特效/逐帧件.ts';

import { headingOf, moveTrack, type MoveKey } from '../轨.ts';
import { b, blades, blinks, onGround, perch, ringSpots, starts, toBait } from './交接.ts';
import { scene as drawScene } from './抽刀.ts';
import { add, cam, key, lift, progress, row, spline } from './小工具.ts';
import type { Act, FoxGear, Phantom, SceneSound } from './类型.ts';

const at = (x: number, y: number, z = 0): V3 => [x, y, z], ground = onGround([0, 0, 0])[2];
/** 几个时刻：结界撑开、挣第一下、挣第二下、踩断、杖顶上去、黑光打出去（酒狐已经走了三帧，她收不住手） */
export const cue = { snap: b(9, 1), tugA: b(9, 1.85), tugB: b(9, 2.45), stomp: blades.bait.end, aim: b(9, 3.55), fire: b(10, 0.8) } as const;

// ── 走位 ──
const [goneSec, inSec] = blinks.toPerch;
export const [leaveSec] = blinks.toWest;
/** 比交接里的 toWest 早五帧到：黑光打出来那一刻，远处那把剑边上亮一下、人已经在那儿了。落点又比「抽刀」开头站的地方靠后两格——落点那盏灯在胸口上，切过去正好是他的脸，早一点、靠后一点才不把脸照成一片白；这么远看不出差两格 */
const landSec = cue.fire, landing = add(drawScene.act.fox.at(starts.draw), ...drawScene.way([0, -2, 0]));
/** 酒狐钉在她北边 2.4 格、离地半格多：刀差半格够不着她，她的杖一伸就到 */
const pinned = at(perch[0] - 0.12, perch[1] + 2.4, 0.62);
/** 两个人都往镜头这边（东）让开这么多度：正对着站，两张脸就都只剩一条侧边了 */
const cheat = { fox: 24, her: 24 } as const;
const facing = (north: 1 | -1, deg: number): V3 => [Math.sin((deg * Math.PI) / 180), north * Math.cos((deg * Math.PI) / 180), 0];
const foxFacing = facing(-1, cheat.fox), herFacing = facing(1, cheat.her);
/** 从 t 起往她那边挣 far 格，又被猛地拽回来 */
const tug = (t: number, far: number): MoveKey[] => [{ t, p: pinned }, { t: t + 0.1, p: at(pinned[0] + far * 0.27, pinned[1] - far, pinned[2] - 0.03), ease: 'fling' }, { t: t + 0.18, p: at(pinned[0] - 0.02, pinned[1] + 0.08, pinned[2] + 0.05), ease: 'smooth' }, { t: t + 0.25, p: pinned, ease: 'smooth' }];
/** 刀差半格停住：结界在他刀劈到一半时撑开（9:1），多走两帧才定死 */
const held = cue.snap + 2 / 60;
export const foxAt = moveTrack(lift([
  // 还在北边刹着，镜头里看不见
  { t: starts.dual, p: toBait.fox }, { t: goneSec, p: at(57.45, -110.55), ease: 'fling' },
  { t: inSec, p: at(pinned[0] - 0.16, pinned[1] + 0.62, 1), cut: true }, { t: held, p: pinned, ease: 'linear' },
  // 往前挣两下，回回被拽回原处
  ...tug(cue.tugA, 0.26), ...tug(cue.tugB, 0.36),
  { t: starts.draw, p: pinned },
]));
const herAt = moveTrack(lift([{ t: starts.dual, p: at(perch[0], perch[1], -1.7) }, { t: starts.dual + 0.09, p: perch, ease: 'fling' }, { t: starts.draw, p: perch }]));

// ── 酒狐的姿势 ──
const poses = {
  /** 闪到跟前：刀已经举过头顶 */
  over: foxPose({ ground: 0, pitch: 4, bend: -14, twist: -14, head: [2, 12, 0], armR: [-168, 0, 6, 52], armL: [-60, 0, -52, 30], legR: [46, 78, 8], legL: [-14, 52, 8], aimR: [0.08, -0.8, 0.45, 0, 0.45, 0.8], ears: 0.4 }),
  /** 劈到底差半格：人往前扑着，刀直指着她 */
  held: foxPose({ ground: 0, pitch: -20, bend: 18, twist: 14, head: [24, -10, 0], armR: [-70, 0, -4, 6], armL: [22, 0, -58, 22], legR: [24, 44, 9], legL: [-20, 40, 9], aimR: [0.02, 0.97, -0.02, 0, -0.02, -0.97], ears: 0.6 }),
  /** 往前挣 */
  strain: foxPose({ ground: 0, pitch: -32, bend: 24, twist: 22, head: [36, -14, 0], armR: [-82, 0, -6, 2], armL: [40, 0, -48, 30], legR: [40, 60, 9], legL: [-34, 30, 9], aimR: [0.02, 0.97, 0.12, 0, 0.12, -0.97], ears: 0.8 }),
  /** 被拽回来：胸口往后一弹，手脚落在前头 */
  yanked: foxPose({ ground: 0, pitch: 6, bend: -8, twist: 4, head: [-6, -4, 6], armR: [-60, 0, 16, 26], armL: [-30, 0, -56, 34], legR: [46, 36, 10], legL: [22, 48, 10], aimR: [0.1, 0.9, 0.2, 0, 0.2, -0.95], ears: 0.7 }),
  /** 吊着：刀垂下去一点，喘 */
  hung: foxPose({ ground: 0, pitch: -10, bend: 20, twist: 8, head: [8, -8, 0], armR: [-52, 0, 8, 20], armL: [-8, 0, -40, 30], legR: [20, 40, 9], legL: [-6, 44, 9], aimR: [0.06, 0.88, -0.4, 0, -0.4, -0.88], ears: 0.8 }),
} as const satisfies Record<string, FoxPose>;
/** 转眼往西找：眼珠先过去，头只跟着偏一点，脸还留在镜头这边 */
const westward: FoxPose = { ...poses.hung, twist: 4, head: [6, 2, -4], bend: 14 };
/** 低头看一眼脚边断了的剑 */
const downward: FoxPose = { ...poses.hung, bend: 12, head: [2, 8, 3] };
const shiver = (p: FoxPose, size: number) => foxShiver(p, size);
const foxKeys: FoxKey[] = [
  key(starts.dual + 0.1, 'brake'), key(goneSec - 0.02, 'guard'),
  key(inSec, poses.over, 'hold'), key(cue.snap - 1.6 / 60, poses.over), key(held, poses.held, 'linear'),
  key(cue.tugA - 0.04, shiver(poses.held, 0.7)), key(cue.tugA + 0.09, poses.strain, 'out'), key(cue.tugA + 0.18, poses.yanked, 'out'),
  key(cue.tugB - 0.01, poses.hung), key(cue.tugB + 0.1, poses.strain, 'out'), key(cue.tugB + 0.19, poses.yanked, 'out'),
  key(cue.stomp + 0.1, shiver(downward, 0.6)), key(blades.west.glints[1] + 0.12, shiver(westward, 0.5)), key(b(10, 0.35), shiver(westward, 0.5)), key(leaveSec - 0.02, mixPose(westward, poses.held, 0.4)),
];
const westLook: FoxFace = { ...foxFaces.focus, look: [-1, 0.1], lidR: 0.02, lidL: 0.02, pupil: 0.8 };
const faces: FaceKey[] = [
  { t: starts.dual, face: 'focus', sec: 0.01 }, { t: inSec, face: 'shout', sec: 0.02 }, { t: cue.snap + 0.03, face: 'shock', sec: 0.05 }, { t: cue.tugA - 0.06, face: 'strain', sec: 0.1 },
  { t: cue.stomp + 0.05, face: 'shock', sec: 0.06 }, { t: blades.west.glints[1] + 0.05, face: westLook, sec: 0.08 }, { t: b(10, 0.45), face: 'smug', sec: 0.1 },
];

// ── 亚波伦 ──
/** 等着：杖藏在背后，左手松着 */
const waiting = stance({ torso: { bend: -3, turn: 14 }, hip: 4, look: [0, -4, 3], hand: [0.4, -0.24, 1.2], axis: [-0.5, -0.4, -0.75], elbow: [1, 0.3, 0.1], left: [-0.36, 0.08, 1.0], elbowL: [-0.7, -0.4, -0.6], wings: 'folded' });
/** 左手把剑往脚尖前一插：弯着腰 */
const planting = stance({ torso: { bend: 22, turn: 16 }, hip: 6, look: [0, -20], hand: [0.4, -0.2, 1.16], axis: [-0.5, -0.4, -0.75], elbow: [1, 0.2, 0.1], left: [0.02, 0.62, 1.26], elbowL: [-0.8, 0.2, -0.4], legs: [10, 24, -10, 24], shift: [0, 0, -0.04], wings: 'half' });
/** 抬脚、踩断：右脚提到胯那么高，再一脚跺到底 */
const footUp = stance({ torso: { bend: -8, turn: -4 }, look: [-8, -14], hand: [0.5, 0.12, 1.16], axis: [0.24, 0.1, 0.97], left: [-0.46, 0.12, 1.2], elbowL: [-0.8, -0.4, -0.6], legs: [86, 84, -4, 12], wings: 'raised' });
const footDown = stance({ torso: { bend: 6, turn: -8 }, look: [-8, -18], hand: [0.5, 0.06, 1.08], axis: [0.3, 0, 0.95], left: [-0.5, 0.06, 1.24], elbowL: [-0.8, -0.5, -0.6], legs: [36, 14, -12, 18], shift: [0, 0.02, -0.05], wings: 'downed' });
/** 杖平端着顶到他胸前 */
const aiming = stance({ torso: { bend: 14, turn: -40 }, hip: -14, look: [2, 2], hand: [0.16, 0.66, 1.28], axis: [-0.04, 0.99, 0.12], slide: 0.62, elbow: [1, 0, -0.3], left: [-0.42, -0.12, 1.06], elbowL: [-0.9, -0.5, -0.4], legs: [26, 26, -24, 14], shift: [0, 0.16, -0.02], wings: 'half' });
const recoil: HerPose = stance({ torso: { bend: -4, turn: -28 }, hip: -10, look: [2, 2], hand: [0.22, 0.44, 1.34], axis: [-0.02, 0.97, 0.22], slide: 0.4, elbow: [1, 0, -0.3], left: [-0.46, -0.1, 1.1], elbowL: [-0.9, -0.5, -0.4], legs: [16, 26, -18, 20], wings: 'full' });
const chestOf = (t: number): V3 => { const p = foxAt(Math.min(t, leaveSec)); return [p[0], p[1], p[2] + 0.92]; };
const herKeys: HerKey[] = [
  { t: starts.dual, pose: planting }, { t: blades.bait.planted, pose: planting }, { t: blades.bait.planted + 0.18, pose: waiting }, { t: cue.snap - 0.1, pose: waiting },
  { t: cue.snap, pose: 'stomp', ease: 'snap' }, { t: b(9, 2.15), pose: 'stomp' }, { t: b(9, 2.62), pose: footUp }, { t: cue.stomp - 0.06, pose: footUp }, { t: cue.stomp, pose: footDown, ease: 'snap' }, { t: b(9, 3.28), pose: footDown },
  { t: cue.aim, pose: touchAt(chestOf, aiming) }, { t: cue.fire - 0.01, pose: touchAt(chestOf, aiming) }, { t: cue.fire + 0.03, pose: recoil, ease: 'snap' }, { t: starts.draw - 0.01, pose: recoil },
];
const herFaceKeys: HerFaceKey[] = [
  { t: starts.dual, face: 'down', sec: 0.01 }, { t: blades.bait.planted + 0.1, face: 'smirk', sec: 0.1 }, { t: cue.snap, face: 'glare', sec: 0.05 }, { t: b(9, 2.4), face: 'bored', sec: 0.14 }, { t: cue.stomp - 0.1, face: 'down', sec: 0.08 }, { t: b(9, 3.3), face: 'smirk', sec: 0.12 },
];
const bars: PerformanceBar[] = [{ start: starts.dual, dest: starts.dual + 0.02, pose: '站立' }];

// ── 六根柱子 ──
type RingBreak = Partial<Pick<Pillar, 'chips' | 'breakAt' | 'breakDir' | 'style' | 'stump'>>;
/** 围着她的六根，顺序照 ringSpots（西、南、东南、东偏南、东北、东）；第 i 个 breaks 说第 i 根几时断、怎么断，不给就一直立着 */
export const ringPillars = (breaks: readonly (RingBreak | undefined)[] = []): Pillar[] => ringSpots.map((spot, i) => ({ at: onGround(spot), riseAt: cue.snap + 0.022 * i, riseSec: 0.3, seed: 90 + 7 * i, ...breaks[i] }));

// ── 机位 ──
/** 站在她东边，隔着两个人正好望见西边那把剑 */
const eye = at(60.6, -128.95, 2.12), goal = at(52, -127.72, 1.16);
const rail = spline([
  [starts.dual, cam(onGround(eye), onGround(goal), 25)],
  [starts.draw, cam(onGround(at(60, -128.88, 2.06)), onGround(goal), 24)],
]);

const gear: FoxGear = { hold: 'R', weapon: 'dual', sheaths: true, loneSheath: true, mask: true };
/** 插在她脚尖前头，几乎是竖着的，她一抬脚正好踩在剑身上 */
const baitSpot = at(perch[0] + 0.3, perch[1] + 0.62), baitDir: V3 = [-0.05, -0.12, -0.99];
/** 头五帧：反握着、剑尖朝下，跟着她从地里出来，举到胸口高再插下去（剑尖离护手 1.13 格） */
const stabbing = (t: number) => { const u = progress(t, starts.dual, blades.bait.planted), up = lerp(-1.4, 0.55, Math.sin(Math.min(1, u * 1.5) * Math.PI * 0.5)) - 0.9 * smoothstep01(progress(u, 0.66, 1)); return { at: onGround(at(baitSpot[0] + 0.06, baitSpot[1] + 0.13, up + 1.12)), dir: baitDir }; };
/** 「三柱」用 handover 交过来的那一把：id 要和那边一样，不然当成新的又亮一次 */
const baitBlade: Phantom = {
  id: '诱饵', born: starts.dual, glints: [blades.bait.glints[1]], end: blades.bait.end, gone: 'shatter',
  stages: [{ from: starts.dual, how: 'free', pose: stabbing }, { from: blades.bait.planted, how: 'stuck', at: onGround(baitSpot), dir: baitDir }],
};

// ── 特效 ──
const grit = [0.34, 0.27, 0.27] as const, soot = [0.12, 0.07, 0.1] as const;
/** 她从地里钻出来：一团黑烟顺着身子往上翻，脚边一圈灰；踩断剑那一脚再一圈 */
const puffs: readonly Puff[] = [
  ...row(26, (i) => { const rand = mulberry32(4100 + i * 7), a = rand() * 6.3, up = rand(); return new Puff({ sec: starts.dual + 0.05 * rand(), p: onGround(at(perch[0] + 0.3 * Math.cos(a), perch[1] + 0.3 * Math.sin(a), 0.1 + 1.3 * up)), v: [1.5 * Math.cos(a), 1.5 * Math.sin(a), 1.4 + 1.6 * rand()], drag: 3.4, rise: 0.8, r0: 0.16 + 0.1 * rand(), r1: 0.36 + 0.24 * rand(), grow: 0.14, life: 0.3 + 0.3 * rand(), alpha: 0.7, fadeIn: 0.01, fadeOut: 0.7, color: soot, colorEnd: [0.22, 0.1, 0.16], angle: rand() * 6, spin: (rand() - 0.5) * 2, tex: i % 4, floor: ground }); }),
  ...dustJet({ sec: starts.dual, at: onGround(at(perch[0], perch[1], 0.1)), dir: [0, 0, 1], speed: 4.2, count: 10, cone: 0.7, size: 0.24, life: 0.6, color: grit, floor: ground, seed: 411 }),
  ...dustRing({ sec: cue.stomp, at: onGround(at(baitSpot[0], baitSpot[1], 0.05)), radius: 1.5, height: 0.35, count: 14, color: grit, floor: ground, seed: 412 }),
];
/** 火从脚底下那一圈线上起，顺着脚往上卷；挣的那两下蹿高，人一走就塌下去，光束看得清。起火的那点放在西北边、齐胸高：火舌只从离那点不太远的线上甩出来，镜头贴着的东面就少。seed 是算过投影挑的：扑到镜头跟前、盖住两个人的最少。火心往他身前挪一点：他往前扑着，脸不在脚的正上方，照脚底算会把脸烧没 */
const burn: CageBurn = { who: (t) => add(foxAt(t), 0.05, -0.34, -0.12), sec: cue.snap, from: onGround(at(pinned[0] - 4.1, pinned[1] + 0.1, 1.1)), out: leaveSec, chase: 0.1, power: 0.34, surges: [cue.tugA + 0.1, cue.tugB + 0.1], seed: 154 };
const say = (asset: string, sec: number, peakDb: number, name: string, rate = 1): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name: `诱饵-${name}`, ...(rate === 1 ? {} : { 速率: rate }) });
const sounds: readonly SceneSound[] = [
  say('诡厄巫法/goety.apostle_teleport.1', starts.dual, -16, '钻出来'),
  say('诡厄巫法/goety.void_prepare_spell.1', cue.aim, -17, '攒黑光', 1.7),
  say('诡厄巫法/goety.corrupt_beam_start.1', cue.fire - 0.02, -12, '黑光束'),
];

export const bait: Act = {
  name: '诱饵', from: starts.dual, to: starts.draw,
  fox: { at: (t) => (t < landSec ? foxAt(t) : landing), cuts: [starts.draw], poses: foxKeys, faces, gear: () => gear, yaw: () => headingOf(foxFacing[0], foxFacing[1]) },
  // 下一段酒狐已经在西边四十多格外：不跨过去看，不然她提前半秒就转身
  her: { at: herAt, bars, moves: herKeys, faces: herFaceKeys, lookAt: () => add(perch, herFacing[0] * 3, herFacing[1] * 3, 0), cuts: [starts.draw] },
  shots: [{ name: '诱饵', from: starts.dual, cam: rail }],
  phantoms: [
    baitBlade,
  ],
  blinks: [{ out: blinks.toPerch[0], in: blinks.toPerch[1] }, { out: leaveSec, in: landSec }],
  // 撑开以后线压暗：镜头离结界只有两格多，近的那几道横在酒狐身前
  cageMoves: [{ t: cue.snap, act: 'wear', sec: 0.4, bright: 0.7 }, { t: b(9, 1.5), act: 'dim', bright: 0.34, sec: 0.35 }],
  burns: [burn], puffs, sounds,
  impacts: [{ sec: cue.stomp, strength: 0.01, durationSec: 0.25 }, { sec: cue.fire, strength: 0.014, durationSec: 0.3 }],
  gusts: [{ sec: starts.dual, at: onGround(perch), radius: 2.6, power: 0.6, kind: 'ring' }, { sec: cue.stomp, at: onGround(perch), radius: 2.2, power: 0.4, kind: 'ring' }],
  lights: (t) => {
    if (t < starts.dual || t >= starts.draw) return [];
    // 她一直背着火光，帽檐底下是黑的：镜头这边给她脸上补一点。杖尖那团黑光把两个人的身前照红，越攒越亮。distance 写大只为排得进灯池
    const p = foxAt(cue.aim), u = progress(t, cue.aim, cue.fire), tip = t < cue.aim ? 0 : t < cue.fire ? 0.4 + 2.2 * u * u : 7;
    return [new Lamp(onGround(at(perch[0] + 1.25, perch[1] + 0.95, 1.72)), '#ffb494', 1.5, 70), ...(tip > 0 ? [new Lamp([p[0] + 0.75, p[1] - 0.75, p[2] + 1.05], '#ff5230', tip * (1 + 0.08 * Math.sin(t * 70)), 40)] : [])];
  },
  // 刚扣上最亮，往后压到三成：六条都从她腰上出去，有两条横在两个人身前
  links: (t) => lerp(0, 0.75, smoothstep01(progress(t, cue.snap + 0.1, cue.snap + 0.35))) * lerp(1, 0.4, clamp01(progress(t, b(9, 1.8), b(9, 2.6)))),
};

// 殿内·拖人：她攥着史蒂夫一只脚脖子往教堂深处拖，拖到一半门外亮起两点眼光。她瞪大眼僵住，手里还攥着，扭头往门外一看——被逮个正着；一松手，脚咚地掉下来，转过身化烟。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, rad } from '@engine/core/数学.ts';
import { grabAt, type Stance } from '../../../角色/亚波伦招式.ts';
import { mixWing } from '../../../角色/亚波伦翅膀.ts';
import { Lamp } from '../../../特效/逐帧件.ts';
import { moveTrack } from '../轨.ts';
import { b } from './交接.ts';
import { cue } from './开头-走位.ts';
import { behindBack, crownBlink, face, floorZ, hackles, scuff, sfx, sprawl, toFox, turned, turning, vanishSounds, veilAt, type HallCut, type SteveLying } from './殿内-共用.ts';
import { add, cam, progress, spline } from './小工具.ts';

/** 两下拖拽各在哪一刻使上劲；僵住；扭头；和门外对上；松手；脚落地；杖顿地；人没了 */
const when = { tugs: [b(0, 3) - 0.1, b(0, 3.7)], freeze: cue.lit + 0.05, crown: cue.lit + 0.09, turn: 2.86, met: b(1, 1), drop: 3.2, thud: 3.31, round: 3.2, tap: b(1, 2.5), gone: 3.8 } as const;
/** 往东北边上拖：侧着大半个身子对着镜头，后头拖着的人横在画面里 */
const way = -48, [east, north] = [-Math.sin(rad(way)), Math.cos(rad(way))], spot = (far: number): V3 => [43.35 + east * far, -32.3 + north * far, floorZ];
const at = moveTrack([{ t: 1.7, p: spot(-1.45) }, { t: when.tugs[0], p: spot(-0.95), ease: 'smooth' }, { t: when.tugs[1], p: spot(-0.35), ease: 'smooth' }, { t: when.freeze, p: spot(0), ease: 'fling' }]);
const stand = at(9), home = toFox(stand) - 360;

// ── 史蒂夫 ──
/** 攥着的那只脚脖子：在她左后方（靠镜头那只手），离地大半格 */
const [back, side] = [0.3, 0.3], ankle = (t: number): V3 => add(at(t), -east * back - north * side, -north * back + east * side, 0.68);
/** 腿抬起几度，脚脖子正好在她手里；胯到脚底、到脚脖子多长 */
const lifted = 62, sole = 0.7, shank = 0.6, slack = sole - shank * Math.cos(rad(lifted));
const steve = (t: number): SteveLying => {
  const p = ankle(Math.min(t, when.drop)), fall = progress(t, when.drop, when.thud), s = t - when.thud, bounce = s > 0 && s < 0.16 ? 9 * Math.sin((Math.PI * s) / 0.16) : 0, tug = 5 * Math.sin((t - 1.7) * 14) * (1 - progress(t, when.freeze - 0.1, when.freeze + 0.1));
  return {
    at: [p[0] + east * slack + 0.11 * north, p[1] + north * slack - 0.11 * east, floorZ + 0.13], head: way + 180 + 0.4 * tug,
    pose: { ...sprawl, armR: 0, armRRoll: -148 + tug, armL: 0, armLRoll: -140 + tug, legL: lerp(lifted, 0, fall ** 2) + bounce, legLRoll: lerp(0, -28, fall), headYaw: 14 + 1.6 * tug },
  };
};

// ── 她 ──
const turn = {
  crown: turning([when.crown, way], [when.crown + 0.18, home]), head: turning([when.freeze - 0.02, way + 34], [when.freeze + 0.07, way + 50], [when.turn, way + 50], [when.turn + 0.22, home + 26], [when.round, home + 26], [when.round + 0.2, home]),
  chest: turning([when.turn + 0.03, way], [when.turn + 0.24, way - 38], [when.round + 0.02, way - 38], [when.round + 0.24, home]), feet: turning([when.round + 0.04, way], [when.round + 0.3, home]),
};
const facing = turned(turn, crownBlink(when.crown, when.met)), holdOn = (s: Stance) => (t: number) => grabAt(ankle, facing(s)(t))(t);
/** 翅膀收着往上翘，不搭在拽人的那条胳膊上 */
const tucked = mixWing('folded', 'raised', 0.4);
/** 弓着身子往前拽，拐杖撑地；两条腿轮着迈 */
const haul = (right: boolean, k: number): Stance => ({ torso: { bend: 34 + 9 * k, turn: 4, side: 10 }, look: [0, -2, -6], hand: [0.4, 0.46, 1.0], axis: [0.04, -0.2, 0.98], slide: -0.45, left: [-0.4, -0.4, 0.72], elbowL: [-1, 0, 0.2], legs: right ? [44, 46, -24, 26] : [-24, 26, 44, 46], shift: [0, 0, -0.1], tilt: [6, 0], wings: tucked });
const frozen: Stance = { torso: { bend: 30, turn: 0, side: 14 }, look: [0, 3], hand: [0.4, 0.44, 1.04], axis: [0.04, -0.12, 0.99], slide: -0.45, left: [-0.4, -0.4, 0.72], elbowL: [-1, 0, 0.2], legs: [18, 24, -16, 14], tuck: 0.02, shift: [0, 0, -0.1], wings: mixWing('raised', hackles, 0.6) };
const guilty: Stance = { ...frozen, torso: { bend: 26, side: 12 }, look: [0, -3], wings: hackles };
const squared: Stance = { ...behindBack, torso: { bend: -2 }, look: [0, -2], hand: [0.5, 0.2, 1.12], axis: [0.08, 0.05, 1], slide: -0.2, wings: hackles };
const tapped: Stance = { ...squared, torso: { bend: 6 }, look: [0, -4], hand: [0.5, 0.24, 0.8], axis: [0.05, 0.02, 1], wings: mixWing('folded', hackles, 0.3) };
const [first, second] = when.tugs;

export const dragging: HallCut = {
  her: {
    at, yaw: turn.feet,
    moves: [
      { t: 0, pose: holdOn(haul(false, 0)) }, { t: first - 0.12, pose: holdOn(haul(false, 0)) }, { t: first + 0.06, pose: holdOn(haul(true, 1)) }, { t: second - 0.12, pose: holdOn(haul(true, 0)) }, { t: second + 0.06, pose: holdOn(haul(false, 1)) },
      { t: when.freeze - 0.02, pose: holdOn(haul(false, 0.4)) }, { t: when.freeze + 0.07, pose: holdOn(frozen), ease: 'out' }, { t: when.turn, pose: holdOn(frozen) }, { t: when.turn + 0.22, pose: holdOn(guilty) }, { t: when.drop, pose: holdOn(guilty) },
      { t: when.round + 0.28, pose: facing(squared) }, { t: when.tap - 0.05, pose: facing({ ...squared, hand: [0.5, 0.22, 1.2] }) }, { t: when.tap, pose: facing(tapped), ease: 'out' }, { t: cue.yard, pose: facing(tapped) },
    ],
    faces: [
      { t: 0, face: face({ lid: 0.16, look: [0, -0.2], slant: 9, mouth: 'frown' }) }, { t: when.freeze, face: 'shock', sec: 0.05 }, { t: when.turn - 0.04, face: face({ lid: -0.22, look: [1, 0], iris: 0.6, mouth: 'gasp' }), sec: 0.05 },
      { t: when.met, face: face({ lid: -0.1, look: [0.6, 0], iris: 0.75, mouth: 'line' }), sec: 0.1 }, { t: when.round + 0.1, face: 'glare' },
    ],
  },
  steve,
  shots: [{ name: '0-02 教堂里', from: cue.hall, cam: spline([[cue.hall, cam([38, -4, 12.9], [41.75, -33, 10.33], 6.5)], [cue.yard, cam([38.2, -4.4, 12.9], [41.9, -33, 10.36], 6)]]) }],
  // 切到台阶以外：台阶、栏杆在镜头和人中间
  near: () => 22.8, met: when.met, gone: when.gone, dim: 0.55, indoor: 0.22,
  lights: (t) => [new Lamp([42.6, -28.6, 13], '#ffc4a4', 60, 12), new Lamp(add(at(t), 0, 0, 2.3), '#ff7a3a', 0.2 + 2.6 * progress(t, when.turn, when.met), 5)],
  puffs: [...veilAt(stand, when.tap), ...scuff(add(ankle(first), -0.7, -0.6, -0.72), first, 9101), ...scuff(add(ankle(second), -0.7, -0.6, -0.72), second, 9151), ...scuff(add(ankle(when.drop), 0.1, 0.1, -0.72), when.thud, 9201, 9)],
  sounds: [
    sfx('block.wool.step.2', first, -18, '拖一', 0.8), sfx('block.wool.step.3', second, -18, '拖二', 0.76), sfx('block.amethyst_block.hit.3', cue.lit, -18, '眼睛亮', 0.7), sfx('create.funnel_flap.2', when.freeze + 0.02, -21, '翅尖', 1.2),
    sfx('item.armor.equip_generic.5', when.turn + 0.05, -20, '扭头', 0.9), sfx('entity.player.small_fall', when.thud, -13, '脚掉地上', 0.9), sfx('item.armor.equip_generic.5', when.round + 0.08, -20, '转身', 0.8), ...vanishSounds(when.tap),
  ],
};

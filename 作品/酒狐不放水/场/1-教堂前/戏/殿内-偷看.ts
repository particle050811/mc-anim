// 殿内·偷看：她扒着门框探出半个脑袋往外瞧，门外那两点眼光一亮，吓得缩回来，后背贴着墙、抱着杖、瞪大眼冲着我们直哆嗦；躲不过去了，一咬牙迈到门洞正当中，炸起翅膀跟外面对上，化烟。
import type { V3 } from '@engine/core/坐标.ts';
import type { Stance } from '../../../角色/亚波伦招式.ts';
import { mixWing } from '../../../角色/亚波伦翅膀.ts';
import { Lamp } from '../../../特效/逐帧件.ts';
import { moveTrack } from '../轨.ts';
import { b } from './交接.ts';
import { cue } from './开头-走位.ts';
import { behindBack, crownBlink, face, hackles, sfx, sprawl, toFox, turned, turning, vanishSounds, veilAt, type HallCut } from './殿内-共用.ts';
import { add, cam, progress, spline } from './小工具.ts';

/** 再往外探一点；缩回来；背贴上墙；眼珠往门那边斜；迈出去；对上；杖顿地；人没了 */
const when = { lean: 2.2, crown: cue.lit + 0.02, flinch: cue.lit + 0.07, wall: 2.87, peer: b(1, 1) + 0.04, step: 3.22, met: b(1, 2) + 0.04, tap: b(1, 2.5) + 0.02, gone: 3.81 } as const;
/** 正门里头靠西那根门柱跟前（门柱朝里的面在 y −74，门洞从 x 42 起）；门洞当中 */
const spot: V3 = [41.4, -73.5, 9], open: V3 = [42.75, -73.3, 9], at = moveTrack([{ t: 0, p: spot }, { t: when.step, p: spot }, { t: when.met, p: open, ease: 'smooth' }]);
// 转身都从门洞那边过：缩回来时脸扫过镜头，再出去还从那边转回去
const out = toFox(spot), home = toFox(open);
const turn = {
  crown: turning([when.crown, 180], [when.crown + 0.1, out], [when.flinch + 0.1, out], [when.wall, 360], [when.peer, 360], [when.peer + 0.16, home]),
  head: turning([when.flinch, out], [when.flinch + 0.18, 354], [when.step - 0.02, 354], [when.step + 0.17, home]),
  chest: turning([when.flinch + 0.02, 180], [when.flinch + 0.21, 360], [when.step, 360], [when.step + 0.22, home]), feet: turning([when.flinch + 0.03, 180], [when.flinch + 0.23, 360], [when.step + 0.02, 360], [when.met, home]),
};
const facing = turned(turn, crownBlink(when.crown, when.met));
/** 扒着门框：左手按在门柱边上，身子往门洞那边歪出去几成 */
const peek = (k: number): Stance => ({ torso: { bend: 12 + 8 * k, side: 14 + 20 * k, turn: 6 }, look: [0, 4, 12 + 12 * k], hand: [0.4, -0.1, 0.92], axis: [0.34, -0.5, 0.8], slide: -0.1, left: [-0.5, 0.46, 1.36], elbowL: [-0.8, -0.3, -0.6], legs: [12, 34, 26, 40], tilt: [2, 5 * k], shift: [-0.06 - 0.1 * k, 0, -0.09], wings: mixWing('folded', hackles, 0.12 + 0.1 * k) });
/** 后背贴墙：两手攥着杖竖在胸前，肩膀缩着，直哆嗦 */
const flat = (t: number): Stance => { const shake = 0.007 * Math.sin(t * 88); return { torso: { bend: -4 }, look: [120 * shake, 3], tuck: 0.03, hand: [0.14 + shake, 0.28, 1.06], axis: [0.03 + 2 * shake, 0.03, 1], slide: -0.55, hold: -0.26, elbow: [1, -0.1, -0.6], elbowL: [-1, -0.1, -0.6], legs: [-2, 4, 2, 4], shift: [shake, -0.1, 0], wings: { ...mixWing('folded', hackles, 0.12), shiver: 3 } }; };
/** 迈出去站到门洞当中 */
const stride: Stance = { ...behindBack, torso: { bend: 4 }, look: [0, -2], hand: [0.48, 0.24, 1.12], axis: [0.08, 0.05, 1], slide: -0.2, legs: [24, 26, -20, 22], wings: mixWing('folded', hackles, 0.6) };
const squared: Stance = { ...stride, torso: { bend: -3 }, legs: [6, 6, -6, 4], wings: hackles };
const tapped: Stance = { ...squared, torso: { bend: 6 }, look: [0, -4], hand: [0.5, 0.24, 0.8], wings: mixWing('folded', hackles, 0.3) };

export const peeking: HallCut = {
  her: {
    at, yaw: turn.feet,
    moves: [
      { t: 0, pose: facing(peek(0.2)) }, { t: 1.96, pose: facing(peek(0.2)) }, { t: when.lean, pose: facing(peek(1)) }, { t: when.flinch - 0.02, pose: facing(peek(1.06)) }, { t: when.flinch + 0.2, pose: facing(flat), ease: 'out' }, { t: when.step, pose: facing(flat) },
      { t: when.step + 0.13, pose: facing(stride) }, { t: when.met, pose: facing(squared) }, { t: when.tap - 0.05, pose: facing({ ...squared, hand: [0.5, 0.22, 1.2] }) }, { t: when.tap, pose: facing(tapped), ease: 'out' }, { t: cue.yard, pose: facing(tapped) },
    ],
    faces: [{ t: 0, face: face({ lid: 0.05 }) }, { t: when.flinch, face: 'shock', sec: 0.04 }, { t: when.peer, face: face({ lid: -0.22, look: [1, 0], iris: 0.56, mouth: 'gasp' }), sec: 0.05 }, { t: when.step + 0.02, face: 'glare', sec: 0.08 }],
  },
  // 抢来的人就扔在门厅地上，谁往里看都看得见
  steve: () => ({ at: [44.9, -70.6, 9.19], head: 118, pose: sprawl }),
  shots: [{ name: '0-02 教堂里', from: cue.hall, cam: spline([[cue.hall, cam([42.3, -50, 11.2], [42.75, -74, 10.05], 8.6)], [cue.yard, cam([42.3, -50.8, 11.15], [42.6, -74, 10.1], 8)]]) }],
  near: () => 1, met: when.met, gone: when.gone, dim: 0.5, indoor: 0.24,
  lights: (t) => [new Lamp([42.4, -70.4, 12.6], '#ffc4a4', 34, 9), new Lamp(add(at(t), 0, 0.4, 2.3), '#ff7a3a', 0.2 + 2 * progress(t, when.step, when.met), 4)],
  puffs: veilAt(open, when.tap),
  sounds: [
    sfx('block.wool.step.2', when.lean - 0.1, -24, '探头', 1.2), sfx('block.amethyst_block.hit.3', cue.lit, -18, '眼睛亮', 0.7), sfx('item.armor.equip_generic.5', when.flinch + 0.04, -18, '缩回来', 1.05), sfx('block.wool.place.2', when.wall - 0.02, -15, '贴墙', 0.8),
    sfx('block.wood.step.3', when.step + 0.15, -20, '迈出去', 0.95), sfx('create.funnel_flap.2', when.met - 0.08, -20, '翅尖', 1.1), ...vanishSounds(when.tap),
  ],
};

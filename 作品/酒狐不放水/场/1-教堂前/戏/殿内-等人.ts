// 殿内·等人：她拿祭坛的台阶当王座坐着，托着腮等得发困，史蒂夫四仰八叉躺在脚边；门外两点眼光一亮，她抬起眼、嘴角一挑：总算来了。反打到她身后，长长的过道尽头是门洞里的酒狐，她站起来，杖一顿，化烟。
import type { V3 } from '@engine/core/坐标.ts';
import type { Stance } from '../../../角色/亚波伦招式.ts';
import { mixWing } from '../../../角色/亚波伦翅膀.ts';
import { Lamp } from '../../../特效/逐帧件.ts';
import { moveTrack } from '../轨.ts';
import { b } from './交接.ts';
import { cue } from './开头-走位.ts';
import { crownBlink, face, sfx, sprawl, toFox, turned, turning, vanishSounds, veilAt, type HallCut } from './殿内-共用.ts';
import { add, cam, spline } from './小工具.ts';

/** 眼睛一亮她抬眼；头离开拳头、嘴角一挑；切到身后；站起来；杖顿地；人没了 */
const when = { notice: cue.lit + 0.06, smirk: 2.74, flip: 3.042, rise: 2.97, tap: b(1, 2.5), gone: 3.8 } as const;
/** 坐在祭坛最上一级台阶的前沿，背后的讲台像椅背：坐面高 11.5，脚踩着高 11 的那一级。
 * 反打里往下迈一级、往西挪一格多：镜头要从门洞里看见酒狐只能架在西边，她不挪就和门洞离得太远；这一挪藏在切镜里 */
const seat: V3 = [43.5, -23.66, 11.5], hip = 0.62, sat = add(seat, 0, 0, 0.13 - hip), stood: V3 = [42.1, -24.8, 10.5];
const at = moveTrack([{ t: 0, p: sat }, { t: when.rise, p: sat }, { t: when.flip - 0.001, p: add(sat, 0, -0.06, 0.05), ease: 'smooth' }, { t: when.flip, p: stood, cut: true }]);
const south = toFox(seat), still = turning([0, south], [1, south]);
const facing = turned({ crown: still, head: still, chest: still, feet: still }, crownBlink(when.notice - 0.03, 2.9));
/** 坐着：右手拄杖，左肘支在膝盖上托着腮，头歪在拳头上 */
const waiting: Stance = { torso: { bend: 20, side: 9 }, look: [0, -3, 13], hand: [0.5, 0.34, 0.98], axis: [0.1, -0.06, 1], slide: 0, left: [-0.24, 0.36, 1.36], elbowL: [-0.5, 0.3, -1], legs: [82, 82, 86, 84], wings: 'folded' };
const amused: Stance = { ...waiting, torso: { bend: 13, side: 2 }, look: [0, 1, 5], left: [-0.26, 0.5, 1.04], wings: mixWing('folded', 'half', 0.45) };
/** 正站起来，还弓着身子、腿没伸直 */
const rising: Stance = { torso: { bend: 22 }, look: [0, -2], hand: [0.5, 0.28, 1.06], axis: [0.08, -0.06, 1], slide: -0.2, left: [-0.36, 0.2, 0.96], legs: [44, 64, 38, 66], shift: [0, -0.06, -0.17], wings: mixWing('folded', 'half', 0.6) };
const standing: Stance = { torso: { bend: -3 }, look: [0, -4], hand: [0.52, 0.22, 1.2], axis: [0.08, 0.04, 1], slide: -0.2, left: [-0.4, 0.02, 0.96], legs: [4, 6, -4, 6], wings: 'full' };
const tapped: Stance = { ...standing, torso: { bend: 4 }, hand: [0.52, 0.24, 0.84], wings: mixWing('folded', 'full', 0.6) };

export const enthroned: HallCut = {
  her: {
    at, cuts: [when.flip], yaw: still,
    moves: [
      { t: 0, pose: facing(waiting) }, { t: when.notice + 0.06, pose: facing(waiting) }, { t: when.smirk + 0.16, pose: facing(amused) }, { t: when.rise, pose: facing(amused) }, { t: when.flip - 0.001, pose: facing({ ...amused, torso: { bend: 20 }, wings: mixWing('folded', 'half', 0.6) }) }, { t: when.flip, pose: facing(rising) }, { t: when.flip + 0.28, pose: facing(standing) },
      { t: when.tap - 0.05, pose: facing({ ...standing, hand: [0.52, 0.22, 1.26] }) }, { t: when.tap, pose: facing(tapped), ease: 'out' }, { t: cue.yard, pose: facing(tapped) },
    ],
    faces: [{ t: 0, face: face({ lid: 0.62, look: [0, -0.4] }) }, { t: when.notice, face: face({ lid: 0.05 }), sec: 0.08 }, { t: when.smirk, face: face({ lid: 0.24, slant: 6, mouth: 'smirk' }), sec: 0.1 }],
  },
  // 就撂在她手边那一级台面上
  steve: () => ({ at: [44.75, -22.75, 12.13], head: -84, pose: sprawl }),
  shots: [
    { name: '0-02 等人', from: cue.hall, cam: spline([[cue.hall, cam([42.6, -34, 12.7], [44.35, -23.8, 12.36], 15)], [when.flip, cam([42.7, -33.4, 12.7], [44.25, -23.8, 12.42], 14.2)]]) },
    { name: '0-02 望过去', from: when.flip, cam: spline([[when.flip, cam([38.9, -4, 14.3], [41.6, -26, 12.13], 6.8)], [cue.yard, cam([38.9, -4, 14.3], [41.6, -26, 12.13], 6.4)]]) },
  ],
  // 反打的镜头退在后墙外头，讲台、箱子、墙都切掉
  near: (t) => (t < when.flip ? 1 : 20.65), met: when.flip + 0.1, gone: when.gone, dim: 0.62, indoor: 0.15,
  lights: (t) => [new Lamp([42.2, -27.2, 14.4], '#ffc4a4', 54, 10), new Lamp(add(at(t), 0, 0, 2.3), '#ff7a3a', t < when.flip ? 0.4 : 3.2, 5)],
  puffs: veilAt(stood, when.tap),
  sounds: [sfx('block.amethyst_block.hit.3', cue.lit, -18, '眼睛亮', 0.7), sfx('item.armor.equip_generic.2', when.smirk, -21, '抬头', 0.95), sfx('item.armor.equip_generic.5', when.rise + 0.06, -19, '起身', 0.85), ...vanishSounds(when.tap)],
};

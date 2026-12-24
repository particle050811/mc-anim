// 1 交手（第 0～8 小节）：从教堂里冲出来，酒狐顶着法术一路追着她打，看懂柱子、全打烂，踩着流星上天把她劈下来，再一刀只砍到烟。这里只总装，纯数据。
// 节拍和走位在 交手-走位，姿势在 交手-招式、交手-动作，镜头在 交手-机位，打中、法术、特效在 交手-特效、交手-画面，自己的声音在 交手-声音。
// 招式单，按小节（狐 = 酒狐，她 = 亚波伦近身，法 = 亚波伦的法术）：
// 0  法：大火陨石带两颗小的
// 1  狐：撩斩劈开陨石、上拨剑、下拨剑、闪雷、转身刀背抽回骷髅头。法：三把飞剑、尖牙、雷霆、凋灵之首
// 2  狐：滑铲纳刀、居合、燕返、平突、仰身让杖尾。她：蛛腿合盾、横杖架刀、仰身让刀、竖杖拨刀、杖尾戳。法：腐化光束
// 3  狐：右架、垂刀左架、横刀上架、低架，翻越头顶、回手横斩。她：蛛腿四连刺、抡杖扫腿。法：剃刀风
// 4  狐：插刀刹停、借柱跳劈。她：转身推掌、拄杖。法：震地、三根黑曜石柱
// 5  狐：一闪断柱、蹬柱突刺、十字刀气、抡刀挡箭。法：幽灵火、索命、箭雨、流星雨
// 6  狐：踩四颗流星、半空横切、拧身越顶、单手举刀。法：雷霆、震撼
// 7  狐：天降劈落、骑压摁刀、横扫（砍空）。她：举杖架头顶、躺着横杖顶刀。法：瞬移
// 用户在上一部定过、这里照守：打斗每秒 20～30 格起，不回合制，不站着绕镜头；法术从杖尖出手、连着放。
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { b, onGround, starts, toDual } from './交接.ts';
import { foxEyes, foxFaceKeys, foxLook, foxPoseKeys, foxSpin, herBars, herFaceKeys, herLook, herMoveKeys } from './交手-动作.ts';
import { shots } from './交手-机位.ts';
import { arts, blows, bursts, casts, glowsAt, gusts, impacts, lightsAt, marks, puffs, ribbonsOf, rocks, shocks, starbursts, trails } from './交手-特效.ts';
import { sounds } from './交手-声音.ts';
import { cue, foxAt, herAt, pillarSpots, stops } from './交手-走位.ts';
import { progress } from './小工具.ts';
import type { Pillar } from '../../../特效/柱群项.ts';
import type { Act } from './类型.ts';

const pillars: readonly Pillar[] = [
  { at: onGround(pillarSpots.a), riseAt: cue.launch + 0.05, breakAt: cue.pillarA, breakDir: [-0.9, -0.44, 0], style: 'slice', seed: 1 },
  { at: onGround(pillarSpots.b), riseAt: cue.launch, breakAt: cue.pillarB, breakDir: [-0.9, 0.42, 0], style: 'pierce', seed: 2 },
  { at: onGround(pillarSpots.c), riseAt: cue.launch + 0.115, breakAt: cue.pillarC, breakDir: [1, -0.1, 0], style: 'dice', seed: 3 },
];
export const clash: Act = {
  name: '交手', from: starts.clash, to: starts.dual,
  fox: {
    at: foxAt, poses: foxPoseKeys, faces: foxFaceKeys, eyesOn: foxEyes, lookAt: foxLook, spin: foxSpin, trails,
    // 两处惯性收小：一掌打飞那 0.4 秒折起来、翻过去都摆好了，再叠上后仰和甩手，脸就埋进袖子里；砸到地上以后刀架在她的杖上，再往下一墩，刀会从杖底下穿过去
    inertia: (a) => (a < cue.crash ? 1 - 0.68 * progress(a, cue.blast - 0.08, cue.blast) * (1 - progress(a, cue.blast + 0.3, cue.blast + 0.42)) : lerp(0.2, 1, smoothstep01(progress(a, cue.vanish - 0.06, cue.vanish + 0.06)))),
    gear: (t) => ({ hold: t >= cue.slide + 0.26 && t < cue.iai - 0.045 ? 'none' : 'R', weapon: 'dual', sheaths: true }),
  },
  her: { at: herAt, bars: herBars, moves: herMoveKeys, faces: herFaceKeys, lookAt: herLook, cuts: [cue.vanish + 0.02], gone: [[cue.vanish, b(8) + 0.01]] },
  // 最后一根碎了线就断干净：这时镜头正顺着线看她，缩回去的那截会糊在她胸口
  links: (t) => 1 - progress(t, cue.pillarC, cue.pillarC + 0.05),
  shots, blows, stops, pillars, casts, arts, bursts, shocks, impacts, rocks, starbursts, puffs, gusts, marks,
  ribbons: ribbonsOf(pillars), glows: glowsAt, lights: lightsAt,
  health: [[cue.backCut, 0.93], [cue.skyCut, toDual.health]],
  sounds,
};

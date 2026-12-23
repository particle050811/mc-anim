// 1 交手（第 0～8 小节）：从教堂里冲出来，酒狐冲阵、照面拼刀、踩着流星跳上去劈下来，亚波伦瞬移走。纯数据。
// 用户在上一部定过、这里照守：打斗每秒 20～30 格起，不回合制，不站着绕镜头；法术从杖尖出手、连着放。
import { b, onGround, starts, toDual } from './交接.ts';
import { foxEyes, foxFaceKeys, foxLook, foxPoseKeys, foxSpin, herBars, herFaceKeys, herLook, herMoveKeys } from './交手-动作.ts';
import { shots } from './交手-机位.ts';
import { arts, blows, bursts, casts, glowsAt, gusts, lightsAt, marks, puffs, ribbonsOf, rocks, shocks, starbursts, trails } from './交手-特效.ts';
import { cue, foxAt, herAt, pillarSpots, stops } from './交手-走位.ts';
import type { Pillar } from '../../../特效/柱群项.ts';
import type { Act } from './类型.ts';

const pillars: readonly Pillar[] = [
  { at: onGround(pillarSpots.a), riseAt: cue.stomp + 0.05, breakAt: cue.pillarA, breakDir: [-0.9, -0.44, 0], style: 'slice', seed: 1 },
  { at: onGround(pillarSpots.b), riseAt: cue.launch, breakAt: cue.pillarB, breakDir: [-0.55, 0.83, 0], style: 'pierce', seed: 2 },
  { at: onGround(pillarSpots.c), riseAt: cue.stomp, breakAt: cue.pillarC, breakDir: [1, -0.1, 0], style: 'dice', seed: 3 },
];
export const clash: Act = {
  name: '交手', from: starts.clash, to: starts.dual,
  fox: {
    at: foxAt, poses: foxPoseKeys, faces: foxFaceKeys, eyesOn: foxEyes, lookAt: foxLook, spin: foxSpin, trails,
    gear: (t) => ({ hold: t >= cue.slide + 0.26 && t < cue.iai - 0.045 ? 'none' : 'R', weapon: 'dual', sheaths: true }),
    // 自己冲的时候才拖残影：被打飞、突刺出来贴着镜头的不拖，一大片会糊住画面
    ghosts: ([[cue.split, cue.blast], [cue.pillarA - 0.2, cue.pillarB - 0.02], [cue.leap, cue.skyCut]] as const).map((span) => ({ span, tint: '#d9b8ff' })),
  },
  her: { at: herAt, bars: herBars, moves: herMoveKeys, faces: herFaceKeys, lookAt: herLook, cuts: [cue.vanish + 0.02], gone: [[cue.vanish, b(8) + 0.01]] },
  shots, blows, stops, pillars, casts, arts, bursts, shocks, rocks, starbursts, puffs, gusts, marks,
  ribbons: ribbonsOf(pillars), glows: glowsAt, lights: lightsAt,
  health: [[cue.backCut, 0.93], [cue.skyCut, toDual.health]],
};

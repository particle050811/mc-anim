// 1 交手（第 0～8 小节）：从教堂里冲出来，酒狐冲阵、照面拼刀、踩着流星跳上去劈下来，亚波伦瞬移走。纯数据。
// 用户在上一部定过、这里照守：打斗每秒 20～30 格起，不回合制，不站着绕镜头；法术从杖尖出手、连着放。
import type { V3 } from '@engine/core/坐标.ts';
import { b, onGround, starts, toDual } from './交接.ts';
import { foxEyes, foxFaceKeys, foxLook, foxPoseKeys, foxSpin, herBars, herFaceKeys, herLook, herMoveKeys } from './交手-动作.ts';
import { shots } from './交手-机位.ts';
import { cue, foxAt, herAt, pillarSpots } from './交手-走位.ts';
import type { Act, Blow } from './类型.ts';

const blows: Blow[] = [
  { t: cue.iai, who: 'both', kind: 'clash', strength: 1.9 },
  { t: cue.poke, who: 'both', kind: 'clash', strength: 1.1 },
  ...cue.stabs.map((t): Blow => ({ t, who: 'fox', kind: 'clash', strength: 0.9 })),
  { t: cue.backCut, who: 'her', kind: 'hurt', strength: 1.6 },
  { t: cue.blast, who: 'fox', kind: 'hurt', strength: 1.7 },
  { t: cue.clang, who: 'her', kind: 'smoke', strength: 1.8 },
  { t: cue.skyCut, who: 'her', kind: 'hurt', strength: 2.6 },
];
const spot = (p: V3) => onGround(p);

export const clash: Act = {
  name: '交手', from: starts.clash, to: starts.dual,
  fox: {
    at: foxAt, poses: foxPoseKeys, faces: foxFaceKeys, eyesOn: foxEyes, lookAt: foxLook, spin: foxSpin,
    gear: (t) => ({ hold: t >= cue.slide + 0.26 && t < cue.iai - 0.045 ? 'none' : 'R', weapon: 'dual', sheaths: true }),
    ghosts: [{ span: [0, b(8)], tint: '#d9b8ff' }],
  },
  her: { at: herAt, bars: herBars, moves: herMoveKeys, faces: herFaceKeys, lookAt: herLook, cuts: [cue.vanish + 0.02], gone: [[cue.vanish, b(8) + 0.01]] },
  shots, blows,
  stops: [[cue.iai, 0.08], [cue.backCut, 0.07], [cue.blast, 0.06], [cue.clang, 0.09], [cue.skyCut, 0.12]],
  pillars: [
    { at: spot(pillarSpots.a), riseAt: cue.stomp + 0.05, breakAt: cue.pillarA, breakDir: [-0.4, -0.92, 0], style: 'slice', seed: 1 },
    { at: spot(pillarSpots.b), riseAt: cue.launch, breakAt: cue.pillarB, breakDir: [-0.55, 0.83, 0], style: 'pierce', seed: 2 },
    { at: spot(pillarSpots.c), riseAt: cue.stomp, breakAt: cue.pillarC, breakDir: [1, -0.1, 0], style: 'dice', seed: 3 },
  ],
  health: [[cue.backCut, 0.93], [cue.skyCut, toDual.health]],
};

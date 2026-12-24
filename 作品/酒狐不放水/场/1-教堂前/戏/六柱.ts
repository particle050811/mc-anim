// 六柱（11:2.8～14:0）：酒狐双刀绕着她拆柱子，她在正中间不挪步，拿法术一根根护；最后一根是她自己把悬着的陨石拽下来砸的，被剑骗了；六根全断，护甲只暗到脚边一点，没灭。
// 谁在哪、几时断在 六柱-走位.ts，动作在 六柱-动作.ts，机位在 六柱-镜头.ts，光和烟在 六柱-特效.ts、六柱-画面.tsx，声音在 六柱-声音.ts。
import { progress } from './小工具.ts';
import { smoothstep01 } from '@engine/core/数学.ts';
import { starts } from './交接.ts';
import type { Act, FoxGear } from './类型.ts';
import { foxFaces, foxPoses, foxYaw, herFaces, herLooks, herMoves, herWings } from './六柱-动作.ts';
import { shots } from './六柱-镜头.ts';
import { casts, sounds } from './六柱-声音.ts';
import { arts, glows, gusts, impacts, lights, marks, phantoms, puffs, ribbons, rocks, shocks, starbursts, trails } from './六柱-特效.ts';
import { at, cue, foxAt, her, pillars } from './六柱-走位.ts';

const gear: FoxGear = { hold: 'both', weapon: 'dual', sheaths: true };
export const ring: Act = {
  name: '六柱', from: starts.ring, to: starts.finale,
  fox: { at: foxAt, poses: foxPoses, faces: foxFaces, yaw: foxYaw, gear: () => gear, trails },
  her: { at: () => her, bars: [{ start: starts.ring, dest: starts.ring + 0.1, pose: '站立' }], moves: herMoves, wings: herWings, faces: herFaces, lookAt: herLooks },
  shots, pillars, phantoms, arts, rocks, ribbons, glows, lights, starbursts, shocks, impacts, puffs, gusts, marks, casts, sounds,
  stops: [[cue.third, 0.05]],
  // 慢下来的那半秒背景沉一沉，只剩两根柱子和两个人
  dim: (t) => 0.24 * smoothstep01(progress(t, at(158), at(172))) * (1 - smoothstep01(progress(t, cue.last, at(196)))),
};

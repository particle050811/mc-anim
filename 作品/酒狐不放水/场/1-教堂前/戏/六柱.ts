// 六柱（11:2.8～14:0）：酒狐双刀绕着她拆柱子，她在正中间不挪步，拿法术一根根护；最后一根是她自己把悬着的陨石拽下来砸的，被剑骗了；六根全断，护甲只暗到脚边一点，没灭。
import { starts } from './交接.ts';
import type { Act, FoxGear } from './类型.ts';
import { foxFaces, foxPoses, foxYaw, herFaces, herLooks, herMoves, herWings } from './六柱-动作.ts';
import { shots } from './六柱-镜头.ts';
import { foxAt, her, pillars } from './六柱-走位.ts';

const gear: FoxGear = { hold: 'both', weapon: 'dual', sheaths: true };
export const ring: Act = {
  name: '六柱', from: starts.ring, to: starts.finale,
  fox: { at: foxAt, poses: foxPoses, faces: foxFaces, yaw: foxYaw, gear: () => gear },
  her: { at: () => her, bars: [{ start: starts.ring, dest: starts.ring + 0.1, pose: '站立' }], moves: herMoves, wings: herWings, faces: herFaces, lookAt: herLooks },
  shots, pillars,
};

// 5 锻刀的结尾（第 30 小节前后～31）：2D、三维的合成演完，刀落进酒狐手里，画面回到教堂前。前面那几小节在 锻刀/ 画，这里不出画，只管人站在哪。纯数据。
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { foxPoses } from '../../../角色/酒狐姿势.ts';
import { moveTrack } from '../轨.ts';
import { b, perch, slashSpot, starts, toBrace } from './交接.ts';
import { cam, groundY, key, lift } from './小工具.ts';
import type { Act } from './类型.ts';

const [px, py] = perch;
const herAt = moveTrack(lift([{ t: b(26), p: [px + 2, py + 2, 2.2] }, { t: b(30, 2), p: [px, py, 2], ease: 'smooth' }, { t: toBrace.t, p: toBrace.her, ease: 'fling' }]));
const foxAt = moveTrack(lift([{ t: b(26), p: slashSpot }]));
const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose });

export const catchBlade: Act = {
  name: '接刀', from: starts.catchBlade, to: starts.brace,
  fox: {
    at: foxAt,
    poses: [key(b(26, 0), 'reach'), key(b(30, 0), 'reach'), key(b(30, 0.3), { ...foxPoses.riseEnd, ground: 1 }, 'snap'), key(b(30, 3), { ...foxPoses.riseEnd, ground: 1 })],
    faces: [{ t: b(26), face: 'fierce' }],
    gear: (t) => (t < b(30, 0) ? { hold: 'none', weapon: 'dual', sheaths: true } : { hold: 'R', weapon: 'infinity', sheaths: true }),
    eyesOn: [[b(26), b(31)]],
    lookAt: () => [200, py, groundY],
  },
  her: { at: herAt, bars: [bar(29, 0, '指向', 0.3), bar(30, 0.4, '后仰闪', 0.16)] },
  shots: [{ name: '5-04', from: b(26), cam: () => cam([slashSpot[0] + 3.8, py - 3.2, groundY + 0.8], [slashSpot[0] + 0.3, py, groundY + 1.7], 58, -3) }],
};

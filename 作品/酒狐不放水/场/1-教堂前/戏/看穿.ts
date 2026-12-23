// 3 看穿（第 16～20 小节）：烟散开，亚波伦原样站着；酒狐停下来喘；镜头从亚波伦脸前往下扎进基岩，顺着紫线找到黑曜石柱。纯数据。
import type { V3 } from '@engine/core/坐标.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { dualRunHands, foxPoses } from '../../../角色/酒狐姿势.ts';
import { moveTrack } from '../轨.ts';
import { b, perch, starts, toOrder, toReveal } from './交接.ts';
import { add, axes, breathe, cam, groundY, key, lift, progress, spline } from './小工具.ts';
import type { Act } from './类型.ts';

const [px, py] = perch;
const herAt = moveTrack(lift([{ t: toReveal.t, p: toReveal.her }, { t: toOrder.t, p: toOrder.her }]));
const foxAt = moveTrack(lift([{ t: toReveal.t, p: toReveal.fox }, { t: b(16, 1), p: toOrder.fox, ease: 'fling' }, { t: toOrder.t, p: toOrder.fox }]));
const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose });

/** 3-02 观察者视角：从她脸前下到脚边，扎进基岩，顺着紫线落进空腔，绕到柱子低处往上看 */
const shaft: V3 = [px - 1.15, py - 1.5, 0];
const dive = spline([
  [b(17), cam([px - 2.6, py - 1.7, groundY + 2.75], [px, py, groundY + 2.65], 46)],
  [b(17, 1.4), cam([px - 2.3, py - 1.9, groundY + 1.75], [px, py, groundY + 1.3], 52)],
  [b(17, 2.8), cam([shaft[0] - 0.3, shaft[1] - 0.2, groundY + 0.45], [px, py, groundY - 0.6], 60)],
  [b(18, 0.4), cam([shaft[0], shaft[1], 3.6], [px, py, 1.6], 66)],
  [b(18, 1.8), cam([shaft[0] - 0.4, shaft[1] - 0.3, 0.6], [px, py, -2.8], 68)],
  [b(18, 3), cam([px - 3.4, py - 2.7, -2.4], [px, py, pillar.y + 2], 64)],
  [b(19, 0.4), cam([px - 3.1, py - 4.1, pillar.y + 1.9], [px, py, pillar.y + 2.1], 56)],
  [b(20) + 0.05, cam([px - 1.1, py - 4.7, pillar.y + 1.25], [px, py, pillar.y + 2.7], 54)],
]);

export const reveal: Act = {
  name: '看穿', from: starts.reveal, to: starts.order,
  fox: {
    at: foxAt,
    poses: [key(b(16, 0.6), { ...foxPoses.skid, ...dualRunHands }), key(b(16, 2.2), breathe('pant', 5)), key(b(19, 2), breathe('pant', 3)), key(b(19, 3.4), 'stare')],
    faces: [{ t: b(16), face: 'fierce' }, { t: b(16, 2.6), face: 'tired' }],
    gear: () => ({ hold: 'both', weapon: 'dual', sheaths: true }),
    eyesOn: [[b(16), b(20)]],
  },
  her: { at: herAt, bars: [bar(16, 0.8, '回腕', 0.35), bar(16, 2.6, '悬停', 0.4), bar(19, 3.6, '指向', 0.3)] },
  shots: [
    { name: '3-01甲', from: b(16), cam: (t) => { const her = herAt(t), f = foxAt(b(17)), [d, r] = axes(her, f), k = progress(t, b(16), b(16, 2.3)); return cam([her[0] + d[0] * (3.4 - 0.4 * k) + r[0] * 0.9, her[1] + d[1] * (3.4 - 0.4 * k) + r[1] * 0.9, her[2] + 1.15], add(her, 0, 0, 1.45), 46); } },
    { name: '3-01乙', from: b(16, 2.3), cam: (t) => { const f = foxAt(b(17)), [d, r] = axes(f, perch), k = progress(t, b(16, 2.3), b(17)); return cam([f[0] + d[0] * (2.9 - 0.35 * k) - r[0] * 1, f[1] + d[1] * (2.9 - 0.35 * k) - r[1] * 1, f[2] + 0.62], add(f, 0, 0, 1.12), 48); } },
    { name: '3-02', from: b(17), cam: dive },
  ],
};

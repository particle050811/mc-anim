// 4 合成的开头（第 20 小节～按下「开始」）：酒狐一边往后跳着躲法术，一边单手掏出无线终端下单。按下「开始」以后画面整个变成 2D（合成/），这里不再出画。纯数据。
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { moveTrack } from '../轨.ts';
import { b, perch, starts, toOrder } from './交接.ts';
import { add, axes, cam, fast, followed, key, landing, lift, mix, progress, row } from './小工具.ts';
import type { Act } from './类型.ts';

const [px, py] = perch;
const herAt = moveTrack(lift([{ t: toOrder.t, p: toOrder.her }, { t: b(21, 0), p: [px - 2, py + 5, 2.6], ease: 'smooth' }, { t: b(24, 0), p: [px - 6, py + 3, 3], ease: 'smooth' }]));
const foxAt = moveTrack(lift([
  { t: toOrder.t, p: toOrder.fox },
  { t: b(20, 2), p: [30.5, -137, 0], ease: 'smooth', hop: 2.6 },
  { t: b(21, 0), p: [24.5, -133.5, 0], ease: 'smooth', hop: 1.8 },
  { t: b(21, 2), p: [21, -127, 0], ease: 'smooth', hop: 2.2 },
]));
const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose });
const land = landing(herAt, foxAt, 340);

export const order: Act = {
  name: '下单', from: starts.order, to: starts.catchBlade,
  fox: {
    at: foxAt,
    poses: [key(b(20, 0), 'stare'), ...[0, 2, 4].flatMap((n) => [key(b(20, n + 0.35), 'hopBack', 'out'), key(b(20, n + 1.4), 'hopBack'), key(b(20, n + 1.9), 'tablet', 'out')]), key(b(21, 2), 'tablet')],
    faces: [{ t: b(20), face: 'focus' }],
    gear: (t) => (t < b(20, 0.2) ? { hold: 'both', weapon: 'dual', sheaths: true } : { hold: 'none', weapon: 'dual', sheaths: true }),
    eyesOn: [[b(20), b(26)]],
  },
  her: { at: herAt, bars: [bar(20, 2, '连射', 0.2), bar(21, 0, '开盘', 0.15), bar(21, 1, '指向', 0.3)] },
  shots: [
    { name: '4-01', from: b(20), cam: (t) => { const f = followed(foxAt, t, 0.4), her = herAt(t), [d, r] = axes(f, her), k = progress(t, b(20), b(21, 2)); return cam([f[0] - d[0] * 1.9 + r[0] * (1.7 - 0.3 * k), f[1] - d[1] * 1.9 + r[1] * (1.7 - 0.3 * k), f[2] + 1.35], add(mix(f, her, 0.3), r[0] * 1.8, r[1] * 1.8, 0.9), 68); } },
  ],
  casts: row(6, (i) => land(['lavaball', 'fireball', 'ice_spike', 'fireball', 'lavaball', 'sword'][i]!, b(20, 0.3 + i), { off: [i % 2 ? 1.6 : -1.4, 1.9], options: fast })),
};

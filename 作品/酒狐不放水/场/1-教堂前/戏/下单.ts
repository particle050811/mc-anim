// 4 合成的开头（第 20 小节头两拍）：酒狐那一刀刚被基岩弹回来，人还往后让着，左手已经把终端举到镜头跟前，屏幕亮着。点完「无尽拔刀剑」身后的世界慢下来，虚掉，第 2 拍以后全是 2D（合成/），这里不再出画。
// 终端屏幕落在页面哪里由 合成/面板.ts 照左手的骨骼算，2D 的界面从那块屏幕上放大出来：改左手的姿势、机位，界面自己跟着走。纯数据。
import { smoothstep01 } from '@engine/core/数学.ts';
import { foxPose, foxStand, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { moveTrack } from '../轨.ts';
import { b, starts, toOrder } from './交接.ts';
import { cam, key, lift, progress } from './小工具.ts';
import type { Act } from './类型.ts';

/** 从第 20 小节起第几拍 */
const q = (beat: number) => b(20, beat);
const [fx, fy] = toOrder.fox;
const herAt = moveTrack(lift([{ t: toOrder.t, p: toOrder.her }]));
/** 被弹得往后滑：她在东边，往西退 */
const foxAt = moveTrack(lift([{ t: toOrder.t, p: toOrder.fox }, { t: q(1.1), p: [fx - 0.95, fy + 0.1, 0], ease: 'fling' }]));

// ── 姿势：左胳膊往前一递，终端立在手上正对镜头；右手的刀还甩在身后 ──
const show: Partial<FoxPose> = { armL: [-88, 4, 0, 12] };
const recoil = foxStand(15.2, [-7.6, 2.2], [6.2, 2], { pitch: 16, bend: -4, twist: 10, head: [-8, -10, 6], armR: [-128, 0, 52, 30], aimR: [0.62, -0.62, 0.48, 0.3, 0.6, 0.7], ears: 0.7, armL: [-66, -4, 6, 52] });
const settled = foxStand(16.8, [-5.4, 1.8], [4.8, 1.6], { pitch: 4, bend: 6, twist: 14, head: [-6, -12, 7], armR: [18, 0, 40, 18], aimR: [0.62, -0.42, -0.62, 0, -0.62, -0.5], ears: 0.3, ...show });
const tap = foxPose({ ...settled, armL: [-86, 4, 0, 17], head: [-9, -12, 7] });

export const order: Act = {
  name: '下单', from: starts.order, to: starts.catchBlade,
  fox: {
    at: foxAt,
    poses: [key(q(0), recoil), key(q(0.24), settled, 'out'), key(q(0.52), tap, 'snap'), key(q(0.8), settled), key(b(26), settled)],
    faces: [{ t: q(0), face: { lidR: 0.1, lidL: 0.1, brow: -0.15, frown: 0.2, mouth: 'smirk', look: [0.5, 0.05], squint: 0.15 } }, { t: q(0.6), face: 'smug' }],
    // 左手举终端，左手那把刀在鞘里
    gear: () => ({ hold: 'R', weapon: 'dual', sheaths: true }),
    eyesOn: [[b(20), b(26)]],
    // 往后滑那一下的惯性已经摆进 recoil 里了，再自动加一份脸会埋下去
    inertia: () => 0,
  },
  her: { at: herAt, bars: [] },
  shots: [{ name: '4-01', from: b(20), cam: (t) => {
    // 站在她和酒狐中间往回看：脸在左，终端顶在右边镜头跟前。跟着往后退的人，自己再慢慢凑近
    const f = foxAt(t), k = smoothstep01(progress(t, q(0), q(2))), near = 1.24 - 0.1 * k;
    return cam([f[0] + near, f[1] - 0.08, f[2] + 1.4], [f[0], f[1] + 0.17, f[2] + 1.34], 58, 4 - 3 * k);
  } }],
  // 屏幕的光照在脸上
  lights: (t) => { if (t < starts.order || t >= q(2.2)) return []; const f = foxAt(t); return [{ at: [f[0] + 0.62, f[1] + 0.22, f[2] + 1.42], color: '#c3c8ff', intensity: 5, distance: 2.6 }]; },
};

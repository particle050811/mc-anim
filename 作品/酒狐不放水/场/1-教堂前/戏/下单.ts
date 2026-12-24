// 4 合成的开头（第 20 小节～按下「开始」）：酒狐一边往后退着躲法术，一边单手掏出无线终端下单。左手端着终端点，右手的刀挡法术：点都在拍子上，躲和挡都在两拍中间。
// 按下「开始」以后画面整个变成 2D（合成/），这里不再出画。纯数据。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { planHitBurst } from '@库/特效/打中计划.ts';
import { foxPose, type FoxPose } from '../../../角色/酒狐姿势.ts';
import type { FaceKey } from '../../../角色/酒狐表情.ts';
import { slowed, terminal } from '../合成/时刻.ts';
import { moveTrack } from '../轨.ts';
import { b, perch, starts, toOrder } from './交接.ts';
import { axes, cam, chest, fast, followed, groundY, key, landing, lift, progress, swing, wandNear } from './小工具.ts';
import type { Act, Cast } from './类型.ts';

const [px, py] = perch;
/** 从第 20 小节起第几拍 */
const q = (beat: number) => b(20, beat);
const herAt = moveTrack(lift([{ t: toOrder.t, p: toOrder.her }, { t: q(3), p: [px - 3, py + 2, 2.6], ease: 'smooth' }, { t: q(4.5), p: [px - 8, py + 1, 5.6], ease: 'smooth' }, { t: b(24, 0), p: [px - 6, py + 3, 3], ease: 'smooth' }]));
const foxAt = moveTrack(lift([
  { t: toOrder.t, p: toOrder.fox },
  { t: q(0.78), p: [33.9, -134.2, 0], ease: 'smooth', hop: 0.62 },
  { t: q(1.2), p: [33.6, -134.2, 0], ease: 'linear' },
  { t: q(1.85), p: [31.6, -132.9, 0], ease: 'fling' },
  { t: q(2.2), p: [31.4, -132.9, 0], ease: 'linear' },
  { t: q(2.95), p: [29.2, -133.4, 0], ease: 'fling' },
  { t: q(3.25), p: [29, -133.4, 0], ease: 'linear' },
  { t: q(3.88), p: [27, -132.3, 0], ease: 'smooth', hop: 0.72 },
  { t: q(4.3), p: [26.8, -132.3, 0], ease: 'linear' },
  { t: q(4.85), p: [25.4, -132.9, 0], ease: 'fling' },
]));
const bar = (beat: number, pose: PoseName, sec = 0.28): PerformanceBar => ({ start: q(beat), dest: q(beat) + sec, pose });

// ── 姿势：左手一直把终端端在脸前面，动的是身子和右手 ──
const held = { armL: [-78, 12, -4, 58] } as const;
const pose = (p: Partial<FoxPose>) => foxPose({ ...held, ...p });
const aim = { low: [0.62, 0.42, -0.62, 0, -0.62, -0.5], out: [0.86, 0.1, 0.42, 0.3, 0.6, -0.7], guard: [-0.42, 0.42, 0.8, 0.3, 0.86, -0.3], back: [0.5, -0.8, 0.2, 0, 0.2, -0.95] } as const;
const read = pose({ bend: 7, twist: 6, head: [-10, -8, 5], armR: [-14, 0, 34, 26], legR: [-14, 26, 10], legL: [26, 34, 10], aimR: aim.low });
/** 点一下：小臂往下一顿 */
const tap = pose({ ...read, armL: [-70, 12, -4, 70], head: [-13, -8, 5], bend: 9 });
const hop = pose({ ground: 0, pitch: 12, bend: 6, twist: 18, head: [-14, -4, 6], armR: [-34, 0, 64, 18], legR: [54, 74, 10], legL: [26, 82, 10], aimR: aim.out, ears: 0.4 });
const reaching = pose({ ...hop, armL: [34, 0, -12, 48], head: [-8, -10, 0] });
const parry = pose({ bend: 6, twist: -30, head: [-2, 30, 0], armR: [-104, 30, 8, 42], legR: [-20, 30, 12], legL: [34, 40, 12], aimR: aim.guard, ears: 0.3 });
const parried = pose({ ...parry, twist: 12, armR: [-70, -10, 58, 14], aimR: aim.out, head: [-6, 4, 0] });
const leanBack = pose({ pitch: 34, bend: -8, twist: 6, head: [-26, 0, 10], armR: [26, 0, 66, 12], armL: [-104, 12, -4, 34], legR: [58, 70, 14], legL: [24, 88, 14], aimR: aim.back, ears: 0.8 });
const set = pose({ bend: 10, twist: 20, head: [-2, -34, 4], armR: [24, 0, 48, 20], armL: [-84, 14, -4, 30], legR: [-26, 26, 14], legL: [44, 48, 14], aimR: aim.back, ears: 0.2 });
const press = pose({ ...set, armL: [-88, 14, -4, 12], bend: 14, head: [0, -36, 6] });
const tapAt = (beat: number) => [key(q(beat) - 0.05, read), key(q(beat) + 0.02, tap, 'snap'), key(q(beat + 0.28), read)];

const parryBeats = [1.5, 4.45] as const;
/** 弹道类法术瞄准目标脚底往上多高（库/法术/演出/零件/甲/共用.ts 的 aimPoint） */
const aimHeight = 0.9;
const foxChest = (t: number) => chest(foxAt(t), 1.25);
/** 刀挡在哪：身前右手边 */
const parrySpot = (t: number): V3 => { const p = foxChest(t), [d, r] = axes(p, herAt(t)); return [p[0] + d[0] * 0.75 + r[0] * 0.25, p[1] + d[1] * 0.75 + r[1] * 0.25, p[2] + 0.25]; };

// ── 法术：都冲着她来，擦着身子过去，在身后炸开 ──
const land = landing(herAt, foxAt, 340), wand = wandNear(herAt, foxAt);
/** 飞过头再落地：第 beat 拍从她右手边 side 格、离地 up 格的地方擦过去，再飞 beyond 格。瞄准点在目标脚底往上约 1 格，这里先扣掉 */
const past = (id: string, beat: number, side: number, up: number, loud = true, beyond = 7): Cast => {
  const t = q(beat), f = foxAt(t), [, r] = axes(f, herAt(t)), w = wand(t - 0.5), by: V3 = [f[0] + r[0] * side, f[1] + r[1] * side, f[2] + up], k = 1 + beyond / Math.hypot(by[0] - w[0], by[1] - w[1]);
  return land(id, t + beyond / 42, { at: [w[0] + (by[0] - w[0]) * k, w[1] + (by[1] - w[1]) * k, w[2] + (by[2] - w[2]) * k - aimHeight], options: fast, loud });
};
const atBlade = (id: string, beat: number): Cast => { const p = parrySpot(q(beat)); return land(id, q(beat), { at: [p[0], p[1], p[2] - aimHeight], options: fast }); };
/** 按下「开始」时迎面压过来的那颗大火球：世界慢下来以后正好还差一点打到她。单独画在 下单-画面.tsx */
export const looming: Cast = (() => { const f = foxAt(q(5)), [d, r] = axes(f, herAt(q(5))); return land('lavaball', slowed(q(6)) + 0.05, { at: [f[0] + d[0] * 0.2 - r[0] * 0.25, f[1] + d[1] * 0.2 - r[1] * 0.25, f[2] + 0.95], loud: false }); })();

/** 终端的光照在脸上：点一下亮一下 */
const taps = [q(1), terminal.picked, terminal.amount[1], terminal.next, terminal.start];
export const tapGlow = (t: number) => taps.reduce((s, x) => s + (t < x ? 0 : Math.exp(-(t - x) * 9)), 0);

export const order: Act = {
  name: '下单', from: starts.order, to: starts.catchBlade,
  fox: {
    at: foxAt,
    poses: [
      key(q(0), hop), key(q(0.16), reaching, 'out'), key(q(0.4), hop, 'snap'), key(q(0.62), hop), key(q(0.86), read, 'out'),
      ...tapAt(1), key(q(1.36), parry, 'out'), key(q(1.5), parry), key(q(1.62), parried, 'snap'), key(q(1.8), read, 'inOut'),
      ...tapAt(2), key(q(2.42), leanBack, 'out'), key(q(2.72), leanBack), key(q(2.86), read, 'inOut'),
      ...tapAt(3), key(q(3.44), hop, 'out'), key(q(3.68), hop), key(q(3.87), read, 'out'),
      ...tapAt(4), key(q(4.32), parry, 'out'), key(q(4.45), parry), key(q(4.56), parried, 'snap'), key(q(4.86), set, 'out'), key(q(5) - 0.03, set), key(q(5) + 0.03, press, 'snap'), key(q(6), press),
    ],
    faces: [
      { t: q(0), face: 'focus' }, { t: q(0.7), face: { ...screenFace(), brow: 0.05 } }, { t: q(1.3), face: 'strain' }, { t: q(1.75), face: screenFace() }, { t: q(2.3), face: 'shock' }, { t: q(2.85), face: screenFace() },
      { t: q(3.35), face: 'focus' }, { t: q(3.8), face: screenFace() }, { t: q(4.25), face: 'strain' }, { t: q(4.75), face: 'smug' },
    ],
    // 左手要掏终端，左手刀在切到这一镜以前就收回鞘里了
    gear: () => ({ hold: 'R', weapon: 'dual', sheaths: true }),
    eyesOn: [[b(20), b(26)]],
    // 掏出终端以后不加惯性：急停、落地会自动低头前倾，脸就埋进头发里了，这几拍要看得清脸和界面。头发、尾巴、衣摆自己跟着走位甩，不归这个管
    inertia: (a) => 1 - smoothstep01(progress(a, q(0), terminal.opened)),
    trails: parryBeats.map((n) => swing(q(n) + 0.04)),
  },
  her: { at: herAt, bars: [bar(0.1, '连射', 0.16), bar(1.1, '指向', 0.2), bar(2, '开盘', 0.15), bar(3, '连射', 0.16), bar(4, '蓄势', 0.3), bar(4.8, '开盘', 0.15)] },
  shots: [
    { name: '4-01', from: b(20), cam: (t) => {
      const f = followed(foxAt, t, 0.16), her = followed(herAt, t, 0.4), [d, r] = axes(f, her), k = progress(t, q(0), q(5)) ** 1.5, a = lerp(0.36, 1.2, k), far = lerp(1.95, 2.5, k), aside = lerp(0.95, 0.7, k);
      const [ox, oy] = [d[0] * Math.cos(a) + r[0] * Math.sin(a), d[1] * Math.cos(a) + r[1] * Math.sin(a)], z = groundY + 0.85 * (f[2] - groundY);
      return cam([f[0] + ox * far, f[1] + oy * far, z + lerp(1.5, 1.12, k)], [f[0] - oy * aside, f[1] + ox * aside, z + 1.24], 48, lerp(-2, 3, k));
    } },
  ],
  casts: [
    past('fireball', 0.5, 0.95, 1.3), past('ice_spike', 0.78, -0.9, 1.5, false), atBlade('ice_spike', 1.5), past('ice_spike', 1.6, 0.8, 1.7, false), past('fireball', 1.8, -1.3, 1.3),
    past('lavaball', 2.52, 0.1, 2.05), past('sword', 2.8, 0.9, 0.9, false), past('sword', 3.48, 0.25, 0.3), past('sword', 3.56, -0.4, 0.5, false), past('fireball', 3.66, -1.2, 1.4, false),
    atBlade('ice_spike', 4.45), past('ice_spike', 4.28, -0.9, 1.2, false), past('fireball', 4.72, 1.15, 1.5),
  ],
  bursts: parryBeats.map((n, i) => planHitBurst({ kind: 'clash', at: parrySpot(q(n)), sec: q(n) + 0.02, strength: 1.1, dir: [0, 0, 1], ground: groundY, seed: 360 + i, flash: 0.6 })),
  lights: (t) => {
    if (t < terminal.opened || t >= b(21, 2)) return [];
    const f = foxAt(t), [d, r] = axes(f, herAt(t)), on = smoothstep01(progress(t, terminal.opened, terminal.opened + 0.12));
    // 最后那颗大火球一路压过来，橙光从她正面越照越亮
    const near = progress(t, terminal.start - 0.12, slowed(b(21, 2)) + 0.035), blaze = lerp(3, 0.9, near);
    return [{ at: [f[0] + d[0] * blaze, f[1] + d[1] * blaze, f[2] + 1.3 + 0.36 * blaze], color: '#ff8a3c', intensity: near > 0 ? 10 + 34 * near : 0, distance: 9 }, { at: [f[0] + d[0] * 0.62 - r[0] * 0.12, f[1] + d[1] * 0.62 - r[1] * 0.12, f[2] + 1.22], color: '#c3c8ff', intensity: on * (4.4 + 5 * tapGlow(t)), distance: 2.6 }];
  },
};
/** 看着屏幕的脸：眼睛往左手那边、往下看 */
function screenFace(): Exclude<FaceKey['face'], string> {
  return { lidR: 0.12, lidL: 0.12, brow: -0.1, frown: 0.25, mouth: 'cat', look: [0.55, -0.55], squint: 0.1 };
}

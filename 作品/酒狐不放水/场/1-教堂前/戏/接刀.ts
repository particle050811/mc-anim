// 5 锻刀的结尾（第 30 小节第三拍～31）：星空退掉，带鞘的刀还悬在原处，横过来往下落；酒狐左手接住鞘口后面一截，顺势拧身别进左腰，手就扶在鞘上。不拔、不挥，第一次出鞘留给世界斩。纯数据。
// 前面那几小节在 锻刀/ 画，这里只管人站在哪。刀怎么落进她手里、怎么跟着手走，在 接刀-画面.tsx。
import type { V3 } from '@engine/core/坐标.ts';
import { hermite, lerpV, smoothstep } from '@engine/core/数学.ts';
import type { PerformanceBar } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { dustRing } from '@库/特效/烟尘计划.ts';
import { foxFaces } from '../../../角色/酒狐表情.ts';
import { foxStand, type Arm, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { backAt, beltAt, catchAt } from '../锻刀/时刻.ts';
import { moveTrack } from '../轨.ts';
import { b, onGround, slashSpot, starts, toBrace } from './交接.ts';
import { add, around, cam, groundY, key, lift, spline } from './小工具.ts';
import type { Act } from './类型.ts';

const foot = onGround(slashSpot);
/** 她整段都在镜头背后，一步不挪，站在交给下一段的那个位置 */
const herAt = moveTrack(lift([{ t: b(26), p: toBrace.her }]));
const foxAt = moveTrack(lift([{ t: b(26), p: slashSpot }]));

// ── 酒狐：两只脚一直踩在原地 ──
/** 左手攥着鞘送到腰边：先停在左胯外侧偏前，一路往后往里顺，最后一格是别好的位置。左臂的四个角照骨骼正解解的（手心离刀轴不到 2 毫米）；从外侧进来，绑在鞘上的那把短刀才不会从胸口穿出来 */
const toBelt: readonly Arm[] = [[51.3, -6.1, -16.5, 73], [47.2, -3.3, -11.8, 47.2], [46.2, -1.3, -9.1, 39.4], [54, 5.3, 1, 44.5]];
const standing = (hip: number, p: Partial<FoxPose>): FoxPose => foxStand(hip, [4.2, 1.6], [-3.6, 2], p);
/** 仰着脸看刀，左手在身前摊开等着；踮一点去迎，在胸口的高度接住；手和膝跟着刀的劲往下让；拧身把刀带到左胯外侧，顺进腰带，磕一下停住 */
const moves: readonly (readonly [t: number, pose: FoxPose])[] = [
  [backAt, standing(17.7, { bend: -3, twist: 8, head: [12, -8, 0], armR: [-8, 0, 20, 20], armL: [-42.2, -11.2, 1.2, 35.6] })],
  [catchAt - 0.11, standing(17.8, { bend: -5, twist: 5, head: [10, -5, 0], armR: [-4, 0, 26, 18], armL: [-57.4, -6.2, -1.9, 31.1] })],
  [catchAt, standing(17.4, { bend: 1, twist: 5, head: [2, -5, 0], armR: [2, 0, 30, 18], armL: [-42.7, -6.5, -2.2, 50.1] })],
  [catchAt + 0.1, standing(16.4, { bend: 8, twist: 12, head: [-4, -12, 0], armR: [8, 0, 30, 22], armL: [-22.3, -4.4, -1.6, 64.9] })],
  [catchAt + 0.17, standing(16.4, { bend: 7, twist: 24, head: [-4, -23, 0], armR: [4, 0, 28, 24], armL: [-5.7, 8.3, -1.9, 74.5] })],
  [beltAt - 0.1, standing(16.6, { bend: 6, twist: 30, head: [-3, -28, 0], armR: [0, 0, 26, 24], armL: toBelt[0]! })],
  [beltAt - 0.055, standing(16.8, { bend: 5, twist: 31, head: [-3, -29, 0], armR: [-2, 0, 24, 22], armL: toBelt[1]! })],
  [beltAt - 0.025, standing(16.9, { bend: 5, twist: 30, head: [-3, -28, 0], armR: [-3, 0, 23, 20], armL: toBelt[2]! })],
  [beltAt, standing(17, { bend: 5, twist: 28, head: [-3, -26, 0], armR: [-4, 0, 22, 18], armL: toBelt[3]! })],
  [beltAt + 0.05, standing(16.9, { bend: 6, twist: 24, head: [-4, -22, 0], armR: [-4, 0, 21, 17], armL: toBelt[3]! })],
  [toBrace.t, standing(17.5, { bend: 2, twist: 17, head: [-2, -15, 0], armR: [-4, 0, 18, 14], armL: toBelt[3]! })],
];
/** 一串关键姿态连成一个不停顿的动作：每个数各自走样条，过关键点不减速，两头收住 */
const flowing = (keys: typeof moves) => {
  const last = keys.length - 1, time = (k: number) => keys[Math.min(last, Math.max(0, k))]![0], pose = (k: number) => keys[Math.min(last, Math.max(0, k))]![1];
  return (t: number): FoxPose => {
    let i = 0;
    while (i + 2 <= last && time(i + 1) <= t) i++;
    const h = time(i + 1) - time(i), u = Math.min(1, Math.max(0, (t - time(i)) / h));
    /** 关键点上的速度：前后两段的平均速度，离得近的那段说了算 */
    const speed = (p: number, q: number, r: number, k: number) => { if (k <= 0 || k >= last) return 0; const before = time(k) - time(k - 1), after = time(k + 1) - time(k); return (((q - p) / before) * after + ((r - q) / after) * before) / (before + after); };
    const run = (p: unknown, q: unknown, r: unknown, s: unknown): unknown => {
      if (typeof q === 'number') return hermite(q, speed(p as number, q, r as number, i) * h, r as number, speed(q, r as number, s as number, i + 1) * h, u);
      const at = (v: unknown, name: string) => (v as Record<string, unknown>)[name];
      if (Array.isArray(q)) return q.map((v, j) => run((p as unknown[])[j], v, (r as unknown[])[j], (s as unknown[])[j]));
      return Object.fromEntries(Object.keys(q as object).map((name) => [name, run(at(p, name), at(q, name), at(r, name), at(s, name))]));
    };
    return run(pose(i - 1), pose(i), pose(i + 1), pose(i + 2)) as FoxPose;
  };
};
const move = flowing(moves);

// ── 镜头：一镜到底，在她左前方，她面朝画面左边 ──
const toward = around(35, 1), right = around(125, 1);
/** 离她多远、往镜头的右手边挪多少、多高；look 是看的那一点，同样三个数（远近可以不给） */
const seat = (out: number, side: number, up: number, look: readonly [side: number, up: number, out?: number], fov: number) => {
  const put = (o: number, s: number, h: number): V3 => [foot[0] + toward[0] * o + right[0] * s, foot[1] + toward[1] * o + right[1] * s, foot[2] + h];
  return cam(put(out, side, up), put(look[2] ?? 0, look[0], look[1]), fov);
};
const catching = spline([
  // 头一刻的视角和成刀那台相机一样，刀才接得上
  [backAt, seat(3.2, -0.29, 1.36, [-0.29, 1.55, 1.02], 36)],
  [catchAt, seat(3.05, -0.16, 1.3, [-0.14, 1.3, 0.6], 36.8)],
  [beltAt, seat(2.84, 0.02, 1.2, [-0.03, 1.13, 0.2], 37.8)],
  [toBrace.t, seat(2.72, 0.05, 1.18, [-0.02, 1.14, 0.15], 38)],
]);
/** 接住那一刻左手在哪（照骨骼正解算的，身子朝正东） */
export const palm: V3 = add(foot, 0.47, 0.2, 1.03);

/** 刀自己映出来的一点冷光；接住、别好各亮一下。刀悬着的时候压得很低，颜色才和成刀那一帧接得上 */
const lights = (t: number): FxLight[] => {
  if (t < backAt || t >= b(31)) return [];
  const held = smoothstep(catchAt - 0.15, beltAt, t), at = lerpV(add(foot, 1.35, 0.75, 1.6), add(foot, 0.55, 0.95, 1.1), held), since = t - catchAt, click = t - beltAt;
  return [{ at, color: '#a9dcff', intensity: 1.6 + 2.4 * held + 7 * (since >= 0 ? Math.exp(-since * 14) : 0) + 6 * (click >= 0 ? Math.exp(-click * 16) : 0), distance: 8 }];
};

export const catchBlade: Act = {
  name: '接刀', from: starts.catchBlade, to: starts.brace,
  fox: {
    at: foxAt,
    // 末尾再钉一个，免得混进下一段的头一个姿势
    poses: [key(b(26), move), key(toBrace.t, move)],
    faces: [{ t: b(26), face: { ...foxFaces.smug, look: [0.1, 0.6] } }, { t: catchAt - 0.03, face: 'focus', sec: 0.06 }, { t: beltAt - 0.02, face: 'smug', sec: 0.1 }],
    gear: (t) => (t < catchAt ? { hold: 'none', weapon: 'dual', sheaths: false } : { hold: 'none', weapon: 'infinity', sheaths: t >= beltAt }),
    yaw: () => -90,
    // 手要一直攥在鞘上，惯性自己加的那点甩会让手滑开；接住以前、别好以后照常
    inertia: (t) => 1 - smoothstep(catchAt - 0.06, catchAt, t),
  },
  her: { at: herAt, bars: [{ start: b(29), dest: b(29) + 0.3, pose: '站立' } satisfies PerformanceBar], faces: [{ t: b(26), face: 'calm' }] },
  shots: [{ name: '5-04', from: b(26), cam: catching }],
  impacts: [{ sec: catchAt, strength: 0.012, dir: [-0.4, 0, -1] }, { sec: beltAt, strength: 0.006, dir: [-1, 0, 0] }],
  puffs: dustRing({ sec: catchAt + 0.03, at: foot, radius: 1.7, height: 0.35, count: 20, floor: groundY, seed: 3061 }),
  gusts: [{ sec: catchAt, at: foot, radius: 5, power: 0.8, kind: 'ring' }],
  // 刀悬着的时候往上托的一股风，接住那一下往后一扑
  wind: (t) => { const since = t - catchAt, gust = since < 0 ? 0 : Math.exp(-since * 6); return [-0.8 - 9 * gust, 0.5, 4 * smoothstep(backAt - 0.1, backAt + 0.05, t) * (since < 0 ? 1 : Math.exp(-since * 4))]; },
  lights,
};

// 酒狐的两条腿：尺寸、正解反解、脚踝。姿势里只写髋、膝、外张；脚掌放平还是绷着、悬着的那只踩不踩得到地、髋离地多高都在这里定，画模型、算站位、跑步用同一份。
// 纯计算（声音那边也会引到，不能引 three、九胡.tsx）。尺寸量自九胡模型的关节和脚底方块，单位像素；角度都是往前为正，0 = 竖直朝下。
import { clamp, deg, lerp, lerpV, rad, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { FoxPose, Leg } from './酒狐关节.ts';

/** 一像素多少格，同 九胡.tsx 的 JIUHU.scale */
export const pixel = 0.7 / 16;
/** 髋关节离地多高、离正中多远；整个身子侧翻、自转绕的那一点（AllBody）比髋高多少 */
export const hipJoint = { height: 18.95, side: 2.4, underTurn: 6.05 } as const;
/** 腿自己那个平面里的一点：往前、往上 */
type P = readonly [forward: number, up: number];
type Side = 1 | -1;
const thigh: P = [-0.2, -7.7], shin: P = [1.06, -8.7], toe: P = [3.34, -2.45], heel: P = [-3.61, -2.45];
/** 站直时髋离脚底多远 */
const standing = 18.85;
/** 踝往上勾、往下绷最多多少度就放不平了；悬空时脚尖自然垂多少 */
const ankleUp = -35, ankleDown = 45, hanging: V3 = [28, 0, 0];
/** 踩着地的姿势，另一只脚离地不到这么多也踩下去，再高渐渐随它（像素） */
const plantBelow = 14.5, plantFree = 19;

const swing = ([f, u]: P, angle: number): P => { const c = Math.cos(rad(angle)), s = Math.sin(rad(angle)); return [f * c - u * s, f * s + u * c]; };
const plus = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
const upper = Math.hypot(...thigh), lower = Math.hypot(...shin), longest = (upper + lower) * 0.998;
const upperRest = Math.atan2(thigh[0], -thigh[1]), lowerRest = Math.atan2(shin[0], -shin[1]);

/** 反解：要脚踝到髋前 f、髋上 u 的地方，大腿往前抬几度、膝弯几度。够不着就伸直了指过去 */
const reachAnkle = ([f, u]: P): { thigh: number; knee: number } => {
  const d = clamp(Math.hypot(f, u), 2.5, longest), bend = Math.acos(clamp((d * d - upper * upper - lower * lower) / (2 * upper * lower), -1, 1));
  const first = Math.atan2(f, -u) + Math.atan2(lower * Math.sin(bend), upper + lower * Math.cos(bend)), raised = first - upperRest;
  return { thigh: deg(raised), knee: deg(raised - (first - bend - lowerRest)) };
};
/** 脚掌朝下绷 tilt 度时，脚尖、脚跟里低的那头比踝低多少 */
const soleDrop = (tilt: number) => Math.max(-swing(toe, -tilt)[1], -swing(heel, -tilt)[1]);
/** 脚尖踩在髋前 f、髋下 down 的地方，脚掌绷着 tilt 度：反解腿，foot 是踝要转的度数 */
export const standOnToe = (f: number, down: number, tilt: number) => {
  const tip = swing(toe, -tilt), leg = reachAnkle([f - tip[0], -down - tip[1]]);
  return { ...leg, foot: leg.thigh - leg.knee + tilt };
};

/** 身子怎么斜着：前后倾、侧翻、自转 */
type Tilt = Pick<FoxPose, 'pitch' | 'roll' | 'drill'>;
/** 身子坐标（往右、往上、往前，髋的正中为原点）→ 站直了看的坐标：先自转、侧翻，再前后倾 */
const tilted = (t: Tilt, [x0, y0, z0]: V3): V3 => {
  let [x, y, z] = [x0, y0, z0];
  if (t.roll || t.drill) {
    const [cd, sd, cr, sr] = [Math.cos(rad(t.drill)), Math.sin(rad(t.drill)), Math.cos(rad(t.roll)), Math.sin(rad(t.roll))], side = x * cd + z * sd, up = y - hipJoint.underTurn;
    [x, y, z] = [side * cr - up * sr, side * sr + up * cr + hipJoint.underTurn, z * cd - x * sd];
  }
  const [z1, y1] = swing([z, y], t.pitch);
  return [x, y1, z1];
};
const untilted = (t: Tilt, [x, y1, z1]: V3): V3 => {
  const [z, y] = swing([z1, y1], -t.pitch);
  if (!t.roll && !t.drill) return [x, y, z];
  const [cd, sd, cr, sr] = [Math.cos(rad(t.drill)), Math.sin(rad(t.drill)), Math.cos(rad(t.roll)), Math.sin(rad(t.roll))], up = y - hipJoint.underTurn, side = x * cr + up * sr;
  return [side * cd - z * sd, up * cr - x * sr + hipJoint.underTurn, z * cd + side * sd];
};

/** 一条腿最后的样子：髋、膝、外张，和脚掌那根骨骼的三个转角 */
export type FoxLeg = { thigh: number; knee: number; out: number; foot: V3 };
type Bent = Omit<FoxLeg, 'foot'>;
const ankleOf = (l: Pick<FoxLeg, 'thigh' | 'knee'>) => plus(swing(thigh, l.thigh), swing(shin, l.thigh - l.knee));
/** 腿那个平面里的一点 → 站直了看的坐标 */
const placed = (t: Tilt, side: Side, out: number, [f, u]: P) => tilted(t, [side * (hipJoint.side - u * Math.sin(rad(out))), u * Math.cos(rad(out)), f]);
/** 踝到了站直了看的 target：髋、膝、外张各多少 */
const reachPoint = (t: Tilt, side: Side, target: V3): Bent => {
  const [x, y, z] = untilted(t, target), dx = side * x - hipJoint.side;
  return { ...reachAnkle([z, -Math.hypot(dx, y)]), out: deg(Math.atan2(dx, -y)) };
};
/** 踩着地的脚掌往下绷几度：放平是 0；小腿往前压得太狠脚跟就离地，往后仰得太狠脚尖就翘起来 */
const soleTilt = (t: Tilt, l: Bent) => { const lean = l.thigh - l.knee + t.pitch; return clamp(lean, ankleUp, ankleDown) - lean; };

// ── 脚掌那根骨骼怎么转才放平 ──
type M3 = readonly [V3, V3, V3];
const turnX = (a: number): M3 => { const c = Math.cos(rad(a)), s = Math.sin(rad(a)); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
const turnY = (a: number): M3 => { const c = Math.cos(rad(a)), s = Math.sin(rad(a)); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
const turnZ = (a: number): M3 => { const c = Math.cos(rad(a)), s = Math.sin(rad(a)); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
const chained = (...ms: readonly M3[]): M3 => ms.reduce((a, b) => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j]! + r[1] * b[1][j]! + r[2] * b[2][j]!) as unknown as V3) as unknown as M3);
/** 髋、膝、外张和身子的倾斜全抵掉，只剩往下绷 tilt 度（基岩的转角约定，同 基岩骨骼.ts 的 boneEuler） */
const flatFoot = (t: Tilt, side: Side, l: Bent, tilt: number): V3 => {
  const m = chained(turnX(l.knee - l.thigh), turnZ(-side * l.out), turnY(t.drill), turnZ(-t.roll), turnX(-t.pitch - tilt));
  return [-deg(Math.atan2(m[2][1], m[2][2])), deg(Math.asin(clamp(m[2][0], -1, 1))), deg(Math.atan2(m[1][0], m[0][0]))];
};

/** 脚踩在髋下面 depth 深的地面上，踝在 x、f 那里（往右、往前）：反解腿；够不着沿着腿长往回收 */
const stepOn = (t: Tilt, side: Side, x: number, f: number, depth: number, start: Bent): Bent => {
  let leg = start;
  for (let i = 0; i < 6; i++) {
    const u = -(depth - soleDrop(soleTilt(t, leg))), far = Math.sqrt(Math.max(0, longest * longest - u * u));
    const next = reachPoint(t, side, [x, u, clamp(f, -far, far)]), k = i ? 0.6 : 1;
    leg = { thigh: lerp(leg.thigh, next.thigh, k), knee: lerp(leg.knee, next.knee, k), out: next.out };
  }
  return leg;
};
/** 摆踩在地上的姿势用：髋离地 hip，两只脚的踝各在髋前多远、比髋关节往外多远（像素）→ 两条腿 */
export const standingLegs = (t: Tilt, hip: number, R: P, L: P): Pick<FoxPose, 'legR' | 'legL'> => {
  const leg = (side: Side, [f, out]: P): Leg => { const l = stepOn(t, side, side * (hipJoint.side + out), f, hip, { thigh: 0, knee: 20, out: 0 }); return [l.thigh, l.knee, l.out]; };
  return { legR: leg(1, R), legL: leg(-1, L) };
};

/** 腿的第五个数：脚踝由姿势自己定的程度（跑步）；第四个数是踝的度数，已经乘过它 */
const read = (leg: Leg) => ({ l: { thigh: leg[0], knee: leg[1], out: leg[2] }, set: leg[3] ?? 0, own: leg[4] ?? 0 });
type Read = ReturnType<typeof read>;
/** 自己定的脚踝，脚掌对着地面往下绷几度 */
const ownTilt = (t: Tilt, { l, set, own }: Read) => set / own - (l.thigh - l.knee + t.pitch);
/** 这条腿最低的一点（脚尖或脚跟）在髋下面多深 */
const depthOf = (t: Tilt, side: Side, r: Read) => {
  const up = placed(t, side, r.l.out, ankleOf(r.l))[1];
  return -up + (r.own < 1 ? (1 - r.own) * soleDrop(soleTilt(t, r.l)) : 0) + (r.own > 0 ? r.own * soleDrop(ownTilt(t, r)) : 0);
};

/** 姿势 → 两条腿最后各转多少，和髋离 loc 那个平面多高（格） */
export const foxLegs = (p: FoxPose): { R: FoxLeg; L: FoxLeg; hip: number } => {
  const [r, l] = [read(p.legR), read(p.legL)], [dr, dl] = [depthOf(p, 1, r), depthOf(p, -1, l)], deepest = Math.max(dr, dl);
  const hip = p.lift / pixel + lerp(standing, deepest, p.ground), level = 1 - smoothstep(20, 45, Math.max(Math.abs(p.roll), Math.abs(p.drill)));
  const finish = (side: Side, leg: Read, depth: number): FoxLeg => {
    const near = p.ground * (1 - leg.own) * level * (1 - smoothstep(plantBelow, plantFree, deepest - depth));
    let bent: Bent = leg.l, reached = depth;
    if (near > 0 && deepest - depth > 0.05) {
      // 悬着的脚往正下方踩
      const [x, , f] = placed(p, side, bent.out, ankleOf(bent));
      bent = stepOn(p, side, x, f, lerp(depth, deepest, near), bent);
      reached = depthOf(p, side, { ...leg, l: bent });
    }
    const hang = 1 - p.ground * (1 - smoothstep(1, 5, hip - reached)), foot = leg.own < 1 ? lerpV(flatFoot(p, side, bent, soleTilt(p, bent)), hanging, hang) : hanging;
    return { ...bent, foot: [leg.set + (1 - leg.own) * foot[0], (1 - leg.own) * foot[1], (1 - leg.own) * foot[2]] };
  };
  return { R: finish(1, r, dr), L: finish(-1, l, dl), hip: hip * pixel };
};
/** 照姿势摆着，两只脚里低的那只在髋下面多深（格） */
export const soleDepth = (p: FoxPose) => pixel * Math.max(depthOf(p, 1, read(p.legR)), depthOf(p, -1, read(p.legL)));

/** 身子从 from 换成 to 那样斜，髋再挪开 moved（往右、往上、往前，格），两只脚尖留在原地：腿重新反解。返回换好腿、髋高也对上的姿势 */
export const keepFeet = (from: FoxPose, to: FoxPose, moved: V3): FoxPose => {
  const legs = foxLegs(from);
  const solve = (side: Side, l: FoxLeg, leg: Leg): Leg => {
    const { set, own } = read(leg), [x, y, z] = placed(from, side, l.out, ankleOf(l)), before = own > 0 ? ownTilt(from, { l, set, own }) : soleTilt(from, l), tip0 = swing(toe, -before);
    let next: Bent = l, tilt = before;
    for (let i = 0; i < 5; i++) {
      const tip = swing(toe, -tilt), solved = reachPoint(to, side, [x - moved[0] / pixel, y + tip0[1] - tip[1] - moved[1] / pixel, z + tip0[0] - tip[0] - moved[2] / pixel]), k = i ? 0.6 : 1;
      next = { thigh: lerp(next.thigh, solved.thigh, k), knee: lerp(next.knee, solved.knee, k), out: solved.out };
      // 踩着的照新的小腿重新放平或踮起；跑步的脚掌斜度不变
      tilt = lerp(soleTilt(to, next), before, own);
    }
    return [next.thigh, next.knee, next.out, own * (next.thigh - next.knee + to.pitch + before), own];
  };
  const next: FoxPose = { ...to, legR: solve(1, legs.R, from.legR), legL: solve(-1, legs.L, from.legL) };
  return { ...next, lift: next.lift + legs.hip + moved[1] - foxLegs(next).hip };
};

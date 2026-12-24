// 亚波伦背后的翅膀（纯数据、纯函数）。那几根是翅膀的骨架，不是腿：背上伸出一根大臂到腕子，腕子上散开三根翅骨（outer 最长、middle、inner，各两节）。
// 模型（骨骼 lingjian 下的 c1、c2）原样是往两边弯下去的；包里的动作只有 fly 动它，两边整扇前后扇 0～30 度、3 秒一遍，潜行时收没，其余都不动。
// 一副样子用七个数说（WingShape），按关键帧混（WingKey，t 是到位的时刻，同招式表）。招式自己带翅膀（stance 的 wings），要另外安排就再给一串 WingKey 盖上去。
// 大臂直接跟着，翅骨越靠梢跟得越慢、到位了再甩过去一点（links 那几根弹簧），三根前后错开；另外叠上喘气时慢慢地扇、迎面的风、身子拧动时梢落在后面。
import { mulMat3Vec, mulMat3, type Mat3 } from '@engine/anim/BVH.ts';
import { clamp01, deg, easeOutQuad, lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { vAddScaled, vDot, vLen, vNorm, vScale, vSub } from '@库/特效/拔刀剑剑技/共用.ts';
import { boneMatrix, limbParents, limbRest, transpose, type Side } from './亚波伦骨架.ts';

/** 一边翅膀张成什么样，角度都是度。两边一样写一份，左边自动镜像 */
export type WingShape = {
  /** 大臂抬多高：0 水平、90 竖直 */
  lift: number;
  /** 整扇往身后转：0 正往两边、90 正往后，负的往身前 */
  sweep: number;
  /** 腕子折多少：0 和大臂一条线，160 折回来贴着大臂 */
  wrist: number;
  /** 三根翅骨散开几成：0 并成一束、1 模型原样 */
  fan: number;
  /** 翅骨中节勾几成：0 笔直、1 模型原样 */
  curl: number;
  /** 翅骨往身前裹，越靠梢越多；负的往后翻 */
  wrap: number;
  /** 发抖的幅度 */
  shiver: number;
};
export type WingPose = WingShape | Record<Side, WingShape>;
const names = ['lift', 'sweep', 'wrist', 'fan', 'curl', 'wrap', 'shiver'] as const satisfies readonly (keyof WingShape)[];

// ── 模型原样是哪几个数 ──
/** 往外、往上、往后为正，量一节的高低角和朝后转的角（度） */
const anglesOf = ([x, y, z]: V3): [number, number] => [deg(Math.asin(y / vLen([x, y, z]))), deg(Math.atan2(z, x))];
const bones = limbRest('R'), lines = bones.joints.map((p, i) => vSub(p, limbParents[i]! < 0 ? bones.root : bones.joints[limbParents[i]!]!)), restAngles = lines.map(anglesOf);
/** 七节：大臂，再是 outer、middle、inner 各自的里外两节 */
const reach = { R: lines.map(vLen), L: limbRest('L').joints.map((p, i, all) => vLen(vSub(p, limbParents[i]! < 0 ? limbRest('L').root : all[limbParents[i]!]!))) };
const [arm, outer, , middle, , inner] = restAngles.map(([up]) => up) as [number, number, number, number, number, number];
/** 每一节比腕子往外那条线低多少：散开的那部分、中节勾的那部分 */
const spread = [0, 0, 0, outer - middle, outer - middle, outer - inner, outer - inner], hook = restAngles.map(([up], i) => (i > 0 && i % 2 === 0 ? restAngles[i - 1]![0] - up : 0));
const yawOff = restAngles.map(([, back]) => back - restAngles[0]![1]);
const rest: WingShape = { lift: arm, sweep: restAngles[0]![1], wrist: arm - outer, fan: 1, curl: 1, wrap: 0, shiver: 0 };
const like = (s: Partial<WingShape>): WingShape => ({ ...rest, ...s });

export const wingShapes = {
  /** 模型原样，平时就这样：大臂平着，翅骨往外弯下去。正面近看几根都往下垂，有点像腿，那种镜头用 half */
  rest,
  /** 半张：大臂扬起来，翅骨往两边撑开 */
  half: like({ lift: 60, sweep: 22, wrist: 56, fan: 1.3, curl: 0.9 }),
  /** 收拢贴在背后 */
  folded: like({ lift: 66, sweep: 58, wrist: 146, fan: 0.34, curl: 0.35 }),
  /** 全张：撑满 */
  full: like({ lift: 58, sweep: 8, wrist: 14, fan: 1.9, curl: 1.3 }),
  /** 往前合拢，把自己裹住 */
  wrap: like({ lift: 56, sweep: -30, wrist: 78, fan: 1, curl: 0.5, wrap: 130 }),
  /** 往后上方扬起来：要扇了 */
  raised: like({ lift: 74, sweep: 50, wrist: 26, fan: 1.3, curl: 0.5, wrap: -14 }),
  /** 往前扇到头 */
  pushed: like({ lift: 24, sweep: -36, wrist: 22, fan: 1.2, curl: 0.7, wrap: 30 }),
  /** 往下扇到头 */
  downed: like({ lift: -24, sweep: 14, wrist: 14, fan: 1.15, curl: 0.8, wrap: 8 }),
  /** 往后掠：往前冲、往下扎 */
  swept: like({ lift: 28, sweep: 60, wrist: 30, fan: 0.5, curl: 0.4, wrap: -8 }),
  /** 吓得炸开，直发抖 */
  flare: like({ lift: 74, sweep: 12, wrist: 14, fan: 1.7, curl: 0.1, shiver: 5 }),
  /** 耷拉下来 */
  droop: like({ lift: 8, sweep: 58, wrist: 84, fan: 0.3, curl: 0.5, wrap: 0 }),
} as const satisfies Record<string, WingShape>;
export type WingName = keyof typeof wingShapes;
/** 两副样子之间取一个 */
export const mixWing = (a: WingName | WingShape, b: WingName | WingShape, k: number): WingShape => {
  const [p, q] = [a, b].map((x) => (typeof x === 'string' ? wingShapes[x] : x)) as [WingShape, WingShape];
  return Object.fromEntries(names.map((n) => [n, lerp(p[n], q[n], k)])) as WingShape;
};

/** 骨骼表里借位置记的一串数：左边七个、右边七个 */
export type WingNumbers = readonly number[];
export const wingNumbers = (pose: WingName | WingPose): WingNumbers => { const p = typeof pose === 'string' ? wingShapes[pose] : pose, of = (side: Side) => { const s = 'L' in p ? p[side] : p; return names.map((n) => s[n]); }; return [...of('L'), ...of('R')]; };
export const restWing = wingNumbers('rest');

// ── 按时间排 ──
const eases = { inOut: smoothstep01, linear: (x: number) => x, snap: (x: number) => 1 - (1 - x) ** 4, out: easeOutQuad } as const;
/** 到 t 这一刻张成 pose；body 是交还给招式自己带的翅膀 */
export type WingKey = { t: number; pose: WingName | WingPose | 'body' | ((t: number) => WingName | WingPose); ease?: keyof typeof eases };
/** 猛扇一下，hit 是扇到头的那一刻：push 往前扇、把人推开，lift 往下扇、起飞，brake 迎着去势猛地撑开、急停。power 是扇得多狠（1 平常） */
export const wingBeat = (kind: 'push' | 'lift' | 'brake', hit: number, power = 1): WingKey[] => {
  const strong = (name: WingName) => mixWing('rest', name, power);
  if (kind === 'brake') return [{ t: hit - 0.2, pose: 'body' }, { t: hit - 0.09, pose: strong('swept'), ease: 'out' }, { t: hit, pose: strong('full'), ease: 'snap' }, { t: hit + 0.24, pose: strong('full') }, { t: hit + 0.75, pose: 'body' }];
  const [from, to] = kind === 'push' ? (['raised', 'pushed'] as const) : ([like({ ...wingShapes.raised, sweep: 26 }), 'downed'] as const);
  const wound = mixWing('rest', from, power), swung = strong(to);
  return [{ t: hit - 0.38, pose: 'body' }, { t: hit - 0.13, pose: wound, ease: 'inOut' }, { t: hit, pose: swung, ease: 'inOut' }, { t: hit + 0.1, pose: swung }, { t: hit + 0.62, pose: 'body' }];
};
/** 连着扇：从 from 到 to，每 beat 秒扇一下，飞着、使劲往上挣的时候用 */
export const wingFlaps = (from: number, to: number, beat = 0.42, power = 1): WingKey[] => {
  const count = Math.max(1, Math.round((to - from) / beat)), sec = (to - from) / count, up = mixWing('rest', like({ ...wingShapes.raised, sweep: 26 }), power), down = mixWing('rest', 'downed', power);
  return [{ t: from, pose: 'body' }, ...Array.from({ length: count }, (_, i): WingKey[] => [{ t: from + (i + 0.42) * sec, pose: up }, { t: from + (i + 0.78) * sec, pose: down }]).flat(), { t: to + 0.3, pose: 'body' }];
};
/** 一串关键帧 → 这一刻的十四个数；own 是招式自己带的那副翅膀 */
export const wingKeysAt = (keys: readonly WingKey[]) => {
  for (let i = 1; i < keys.length; i++) if (keys[i]!.t < keys[i - 1]!.t) throw new Error(`亚波伦的翅膀没按时间排：第 ${i} 个（${keys[i]!.t} 秒）`);
  const numbers = (key: WingKey | undefined, t: number, own: WingNumbers): WingNumbers => { const pose = typeof key?.pose === 'function' ? key.pose(t) : key?.pose; return pose === undefined || pose === 'body' ? own : wingNumbers(pose); };
  return (t: number, own: WingNumbers): WingNumbers => {
    let i = -1;
    while (i + 1 < keys.length && keys[i + 1]!.t <= t) i++;
    const now = keys[i], next = keys[i + 1], a = numbers(now, t, own);
    if (!now || !next) return a;
    const b = numbers(next, t, own), k = eases[next.ease ?? 'inOut'](clamp01((t - now.t) / Math.max(1e-6, next.t - now.t)));
    return a.map((v, j) => lerp(v, b[j]!, k));
  };
};

// ── 动起来 ──
/** 大臂、翅骨里节、外节：跟得多快（弧度/秒）、多快停下来。外节最软，慢半拍，到位了甩过去一成多 */
const links = [{ rate: 58, damp: 0.95 }, { rate: 25, damp: 0.62 }, { rate: 16, damp: 0.5 }] as const;
const linkOf = [0, 1, 2, 1, 2, 1, 2] as const, late = [0, 0, 0, 0.022, 0.022, 0.044, 0.044] as const;
const tick = 0.018, ticks = 34;
/** 每一节从过去这 0.6 秒里各取几成（弹簧的脉冲响应），加起来是 1 */
const recall = linkOf.map((link, i) => {
  const { rate, damp } = links[link], ring = rate * Math.sqrt(1 - damp * damp), raw = Array.from({ length: ticks }, (_, j) => { const u = (j + 0.5) * tick - late[i]!; return u <= 0 ? 0 : Math.exp(-damp * rate * u) * Math.sin(ring * u); }), sum = raw.reduce((x, y) => x + y, 0);
  return raw.map((v) => v / sum);
});
/** 这一刻的样子、上身转角：问过去的哪一刻都答得上来 */
export type WingPast = (t: number) => { wing: WingNumbers; torso: readonly number[] };
/** 迎面的风每秒一格吹弯几度、最多几度 */
const windGive = [0.5, 1.5, 2.6] as const, windMost = [6, 20, 34] as const;
const bent = (d: V3, wind: V3, link: 0 | 1 | 2): V3 => {
  const side = vAddScaled(wind, d, -vDot(wind, d)), speed = vLen(side);
  if (speed < 1e-6) return d;
  const a = rad(windMost[link] * Math.tanh((speed * windGive[link]) / windMost[link]));
  return vAddScaled(vScale(d, Math.cos(a)), side, Math.sin(a) / speed);
};
/** 平时慢慢地扇（照 fly 那一段：3 秒一遍，整扇往后 0～30 度再回来，这里收着点），梢晚半拍；两边不完全同步。收着、裹着的时候小 */
const idle = (t: number, side: Side, fan: number) => {
  const size = 0.35 + 0.65 * clamp01(fan), beat = 2.3 * t + (side === 'L' ? 0.35 : 0);
  return (link: number) => ({ up: size * (3.2 - 0.4 * link) * Math.sin(beat - 0.55 * link), back: size * ((5 + 1.5 * link) * Math.sin(beat - 0.9 - 0.6 * link) + 1.6 * Math.sin(0.83 * t + (side === 'L' ? 2 : 0))) });
};
const shake = (t: number, i: number, side: Side) => { const p = i * 1.9 + (side === 'L' ? 0.8 : 0); return [Math.sin(82 * t + p), Math.sin(97 * t + 2.3 * p + 1)] as const; };
/** 过去怎么张、迎面的风（格/秒，上身坐标的方向；她往前冲风就往后吹）→ 十四个关节的位置，交给 亚波伦骨架.ts 的 limbBones */
export const wingJoints = (past: WingPast, t: number, wind: V3 = [0, 0, 0]): number[] => {
  const seen = Array.from({ length: ticks }, (_, j) => past(t - (j + 0.5) * tick)), now = past(t), frame = transpose(boneMatrix(now.torso));
  // 身子拧动时，软的那几节还朝着刚才的方向
  const trailing = links.map((_, link): Mat3 => { const w = recall[link]!; return mulMat3(frame, boneMatrix([0, 1, 2].map((c) => seen.reduce((sum, s, j) => sum + w[j]! * (s.torso[c] ?? 0), 0)))); });
  return (['L', 'R'] as const).flatMap((side) => {
    const from = side === 'L' ? 0 : names.length, { root } = limbRest(side), out: V3[] = [], sway = idle(t, side, now.wing[from + 3]!);
    for (let i = 0; i < 7; i++) {
      const link = linkOf[i]!, [lift, sweep, wrist, fan, curl, wrap, shiver] = names.map((_, n) => seen.reduce((sum, s, j) => sum + recall[i]![j]! * s.wing[from + n]!, 0)) as [number, number, number, number, number, number, number];
      const { up, back } = sway(link), [sx, sy] = shake(t, i, side), most = (0.4 + 0.5 * link) * shiver;
      const high = rad(lift - (i ? wrist + spread[i]! * fan + hook[i]! * curl : 0) + up + most * sx), round = rad(sweep + yawOff[i]! - 0.5 * link * wrap + back + most * sy);
      const own: V3 = [Math.cos(high) * Math.cos(round) * (side === 'R' ? 1 : -1), Math.sin(high), Math.cos(high) * Math.sin(round)];
      const d = bent(vNorm(mulMat3Vec(trailing[link]!, own)), wind, link), parent = limbParents[i]!;
      out.push(vAddScaled(parent < 0 ? root : out[parent]!, d, reach[side][i]!));
    }
    return out.flat();
  });
};

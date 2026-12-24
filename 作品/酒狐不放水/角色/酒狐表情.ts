// 酒狐的表情（纯数据、纯函数）：眼皮、眉毛、嘴、看哪边。画在 酒狐脸.tsx：模型自带的嘴只有四种、换的时候一下跳过去，所以藏起来在原处另画一张。
// 画法照 YSM 酒狐自己的（原模型和同一个包里另外二十来款）：全是直边平涂的小方块，没有描边、没有弧线、没有渐变。上睫毛是一整块粗黑的方块，正脸刘海盖着额头，看得见的「眉毛」就是它，怒、愁都靠它的高低和斜度；闭眼就是它整块落下来。嘴是一小块鲑鱼粉；只有咬牙时底色换成酒红，牙是一块块平涂的方块。
import { clamp01, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';

type V2 = readonly [number, number];
/** 一张嘴：上沿、下沿各九个点，从画面左边排到右边，相邻两点之间是直的，中间平涂一种颜色。单位是模型像素（脸宽 7），横着从正中量，竖着从下巴往上量。换嘴时点对点挪过去。
 * fang 上沿两颗小虎牙几成；teeth 里面露出上下两排咬紧的牙几成，怎么排见 gritTeeth */
export type MouthShape = { top: readonly V2[]; low: readonly V2[]; fang: number; teeth: number };
const at9 = <T,>(f: (i: number) => T): T[] => Array.from({ length: 9 }, (_, i) => f(i));
/** 一道线：给出折点，按粗细往上下各让一半；折点不到九个就在两个折点之间补齐，折角还在原处 */
const stroke = (points: readonly V2[], thick = 0.14): MouthShape => {
  const knot = (j: number) => Math.round((j * 8) / (points.length - 1));
  const line = at9((i): V2 => { let j = 0; while (j < points.length - 2 && knot(j + 1) < i) j++; const [p, q] = [points[j]!, points[j + 1]!], u = (i - knot(j)) / (knot(j + 1) - knot(j)); return [lerp(p[0], q[0], u), lerp(p[1], q[1], u)]; });
  return { top: line.map(([x, y]) => [x, y + thick / 2]), low: line.map(([x, y]) => [x, y - thick / 2]), fang: 0, teeth: 0 };
};
/** 左右一样的嘴：只写右半边（正中起往右五个点），左半边镜像 */
const even = (top: readonly V2[], low: readonly V2[], more: Partial<MouthShape> = {}): MouthShape => { const whole = (half: readonly V2[]) => at9((i): V2 => { const [x, y] = half[Math.abs(i - 4)]!; return [i < 4 ? -x : x, y]; }); return { top: whole(top), low: whole(low), fang: 0, teeth: 0, ...more }; };
// 形状照酒狐原模型量：cat 是她平时那道小 v（Mouth_smile2），smile 是跑、跳时的梯形（Mouth_smile），shout 是挨打时上沿带锯齿的（Mouth_surprise），chill 是饿了、输了那道锯齿线（Mouth_chill）
export const mouthShapes = {
  cat: stroke([[-0.36, 0.64], [-0.12, 0.49], [0.12, 0.49], [0.36, 0.64]]),
  flat: stroke([[-0.34, 0.52], [0.34, 0.52]]),
  frown: stroke([[-0.38, 0.42], [-0.12, 0.58], [0.12, 0.58], [0.38, 0.42]]),
  smirk: stroke([[-0.72, 0.6], [-0.42, 0.46], [0, 0.42], [0.42, 0.52], [0.82, 0.9]], 0.16),
  wavy: stroke([[-0.62, 0.46], [-0.31, 0.64], [0, 0.46], [0.31, 0.64], [0.62, 0.46]]),
  chill: stroke([[-0.9, 0.48], [-0.62, 0.76], [-0.42, 0.46], [-0.2, 0.74], [0, 0.44], [0.2, 0.74], [0.42, 0.46], [0.62, 0.76], [0.9, 0.48]], 0.18),
  smile: even([[0, 1.06], [0.24, 1.03], [0.47, 1], [0.7, 0.96], [0.92, 0.93]], [[0, 0.18], [0.2, 0.18], [0.4, 0.18], [0.6, 0.18], [0.9, 0.82]]),
  open: even([[0, 0.86], [0.15, 0.84], [0.3, 0.82], [0.42, 0.8], [0.54, 0.78]], [[0, 0.24], [0.12, 0.24], [0.24, 0.24], [0.36, 0.24], [0.52, 0.66]]),
  oh: even([[0, 0.92], [0.1, 0.92], [0.2, 0.92], [0.3, 0.92], [0.37, 0.76]], [[0, 0.14], [0.11, 0.14], [0.22, 0.14], [0.34, 0.14], [0.4, 0.32]]),
  shout: even([[0, 1.02], [0.2, 1.28], [0.4, 1.02], [0.64, 1.28], [0.98, 0.94]], [[0, 0.06], [0.28, 0.06], [0.56, 0.06], [0.84, 0.06], [1.12, 0.06]], { fang: 1 }),
  // 咬牙使劲（用户 12-24 嫌原来那张小圆角的丑）：左右不一样，画面右边的嘴角扯开、上排尖出一颗虎牙，另一边往下压。右边正好是 strain 里眯得更紧、hurt 里挤上的那只眼
  grit: {
    top: [[-1.16, 0.58], [-0.92, 0.88], [-0.58, 1.0], [-0.24, 1.07], [0.1, 1.13], [0.44, 1.19], [0.78, 1.25], [1.12, 1.31], [1.3, 1.2]],
    low: [[-1.3, 0.2], [-0.96, 0.26], [-0.6, 0.31], [-0.24, 0.33], [0.1, 0.32], [0.45, 0.29], [0.8, 0.24], [1.16, 0.19], [1.42, 0.3]], fang: 0, teeth: 1,
  },
} as const satisfies Record<string, MouthShape>;
export type FoxMouth = keyof typeof mouthShapes;

/** 牙的一片：四个角依次是左上、右上、右下、左下，坐标同 MouthShape。gap 是牙和牙之间，edge 是虎牙背后那圈边 */
export type ToothPiece = { part: 'upper' | 'lower' | 'gap' | 'edge' | 'fang'; corners: readonly [V2, V2, V2, V2] };
/** 几颗牙从哪分开：按沿上第几个点（0～8）算。上排中间空一颗的地方给虎牙，深到嘴高的七成 */
const toothCuts = { upper: [[0.55, 2.2, 3.8, 5.1], [6.5, 7.55]], lower: [0.55, 2.2, 3.8, 5.3, 7.55], fang: { from: 5.24, to: 6.36, tip: 5.86, deep: 0.74 } } as const;
/** 咬紧的两排牙：四周留一圈嘴的底色，中间一道横缝，一颗虎牙从上排尖出来、压过横缝。teeth 从 0 到 1 时上排从上沿往下长、下排从下沿往上长，不会一下蹦出来。
 * 全按「沿上第几个点、上沿到下沿几成」摆，嘴挪到一半、薄成一条线时跟着变窄，不翻面 */
export const gritTeeth = ({ top, low, teeth }: MouthShape): ToothPiece[] => {
  if (teeth <= 0.02) return [];
  const on = (line: readonly V2[], u: number): V2 => { const i = Math.min(7, Math.floor(u)), [p, q] = [line[i]!, line[i + 1]!]; return [lerp(p[0], q[0], u - i), lerp(p[1], q[1], u - i)]; };
  const spot = (u: number, v: number): V2 => { const [p, q] = [on(top, u), on(low, u)]; return [lerp(p[0], q[0], v), lerp(p[1], q[1], v)]; };
  /** 这一处嘴有多高；边和横缝有多宽（占几成），嘴薄了跟着薄 */
  const tall = (u: number) => Math.max(1e-6, on(top, u)[1] - on(low, u)[1]), rim = (u: number) => Math.min(0.16, 0.115 / tall(u)), seam = (u: number) => Math.min(0.1, 0.075 / tall(u));
  const upTo = (u: number) => lerp(rim(u), 0.5 - seam(u), teeth), downTo = (u: number) => lerp(1 - rim(u), 0.5 + seam(u), teeth);
  const gap = 0.09, pieces: ToothPiece[] = [];
  const row = (cuts: readonly number[], part: 'upper' | 'lower') => {
    const strip = (from: number, to: number, kind: ToothPiece['part']) => {
      const knots = [from, ...Array.from({ length: 7 }, (_, j) => j + 1).filter((j) => j > from && j < to), to];
      for (let j = 1; j < knots.length; j++) { const [a, b] = [knots[j - 1]!, knots[j]!]; pieces.push({ part: kind, corners: part === 'upper' ? [spot(a, rim(a)), spot(b, rim(b)), spot(b, upTo(b)), spot(a, upTo(a))] : [spot(a, downTo(a)), spot(b, downTo(b)), spot(b, 1 - rim(b)), spot(a, 1 - rim(a))] }); }
    };
    for (let i = 1; i < cuts.length; i++) { strip(cuts[i - 1]! + gap, cuts[i]! - gap, part); if (i < cuts.length - 1) strip(cuts[i]! - gap, cuts[i]! + gap, 'gap'); }
  };
  for (const cuts of toothCuts.upper) row(cuts, 'upper');
  row(toothCuts.lower, 'lower');
  // 虎牙的尖从牙根连线上往下伸，两条横边平行：嘴薄、带折的时候也不打结
  const { from, to, tip, deep } = toothCuts.fang, [a, b] = [spot(from, rim(from)), spot(to, rim(to))], root = (k: number): V2 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
  const under = (tip - from) / (to - from), end = spot(tip, deep), lean = teeth * (end[0] - root(under)[0]), drop = teeth * Math.max(0.01, root(under)[1] - end[1]);
  const wedge = (part: 'edge' | 'fang', more: number, deeper: number): ToothPiece => { const point = (k: number): V2 => [root(k)[0] + lean, root(k)[1] - drop - deeper]; return { part, corners: [root(-more), root(1 + more), point(under + 0.1 + more), point(under - 0.1 - more)] }; };
  pieces.push(wedge('edge', 0.16 * teeth, 0.07 * teeth), wedge('fang', 0, 0));
  return pieces;
};

export type FoxFace = {
  /** 眼皮合上几成（0 睁着、1 闭上），左右可以不一样 */
  lidR: number;
  lidL: number;
  /** 眉毛：抬（正）压（负）、往中间拧（正 = 怒，负 = 八字眉） */
  brow: number;
  frown: number;
  mouth: FoxMouth | MouthShape;
  /** 瞳孔往左右、上下看（−1～1，正 = 她的左边、上边） */
  look: readonly [number, number];
  // 下面几样可以不给
  /** 下眼皮往上顶几成：瞪人、使劲、眯着笑 */
  squint?: number;
  /** 两边眉眼一高一低：正 = 她的右边挑起来、左边压下去 */
  tilt?: number;
  /** 眼睛闭上以后睫毛折成哪样：1 = 笑眯眯的 ∩，−1 = 合着的 ∪，0 平 */
  arc?: number;
  /** 瞳孔大小，1 平常；吓着、发狠缩小 */
  pupil?: number;
  /** 嘴张到平常的几倍 */
  gape?: number;
  /** 脸红、汗珠、眉眼间压一层阴影、虹膜自己发亮，都是 0～1 */
  blush?: number;
  sweat?: number;
  shade?: number;
  glow?: number;
  /** 黑脸 0～1：上半张脸整块沉在影子里，额头垂下几道竖线，眼睛没有高光（包里 08 那款的 hei_lian、hei_xian） */
  gloom?: number;
  /** 眼神绷着、自己不眨眼 */
  steady?: boolean;
  /** 一口一口喘：嘴跟着 小工具.ts 的 breathe 一张一合 */
  panting?: boolean;
};
const base: FoxFace = { lidR: 0, lidL: 0, brow: 0, frown: 0, mouth: 'flat', look: [0, 0] };
const face = (f: Partial<FoxFace>): FoxFace => ({ ...base, ...f });
export const foxFaces = {
  /** 平时、收刀以后 */
  calm: face({ lidR: 0.08, lidL: 0.08, mouth: 'cat' }),
  /** 盯住对手 */
  focus: face({ lidR: 0.14, lidL: 0.14, brow: -0.25, frown: 0.45, squint: 0.2 }),
  /** 怒视、出狠招 */
  fierce: face({ lidR: 0.2, lidL: 0.2, brow: -0.5, frown: 1, mouth: 'frown', squint: 0.45, pupil: 0.85, shade: 0.55, steady: true }),
  /** 喊出来 */
  shout: face({ brow: 0.1, frown: 0.95, mouth: 'shout', squint: 0.25, pupil: 0.8, steady: true }),
  /** 挨打那一下：一只眼挤上、一只眼眯着 */
  hurt: face({ lidR: 0.45, lidL: 1, brow: -0.1, frown: -0.75, mouth: 'grit', squint: 0.6, arc: 0.7, blush: 0.5, steady: true }),
  /** 喘 */
  tired: face({ lidR: 0.42, lidL: 0.42, brow: 0.05, frown: -0.55, mouth: 'open', blush: 0.8, sweat: 1, look: [0, -0.35], panting: true }),
  /** 砍空了、想不通 */
  puzzled: face({ brow: 0.35, frown: -0.15, tilt: 0.75, mouth: 'wavy', look: [0.55, 0.25], pupil: 0.9, sweat: 0.7 }),
  /** 想到办法了 */
  smug: face({ lidR: 0.34, lidL: 0.24, brow: 0.1, frown: 0.35, tilt: 0.35, mouth: 'smirk', squint: 0.35, look: [0.3, 0] }),
  /** 开心：睁着眼大笑（原模型跑、跳那张脸），跳舞时和 happy、wink 轮着来 */
  laugh: face({ mouth: 'smile', blush: 0.8 }),
  /** 笑得眯起眼 */
  happy: face({ lidR: 1, lidL: 1, mouth: 'smile', arc: 1, blush: 0.9 }),
  /** 挤一只眼（她的左眼） */
  wink: face({ lidL: 1, mouth: 'smile', arc: 1, blush: 0.8 }),
  closed: face({ lidR: 1, lidL: 1, arc: -0.6 }),
  /** 咬牙使劲：架刀、被压住 */
  strain: face({ lidR: 0.12, lidL: 0.3, brow: -0.45, frown: 0.9, mouth: 'grit', squint: 0.6, pupil: 0.85, sweat: 0.8, steady: true }),
  /** 吃一惊 */
  shock: face({ brow: 0.75, frown: -0.35, mouth: 'oh', pupil: 0.6, steady: true }),
  /** 出刀前：眼睛半垂、没有表情，只剩眼里那点亮 */
  cold: face({ lidR: 0.4, lidL: 0.4, brow: -0.2, frown: 0.3, squint: 0.2, shade: 0.9, glow: 0.85, steady: true }),
  /** 阴沉：黑着脸，一言不发地盯着 */
  gloomy: face({ lidR: 0.36, lidL: 0.36, brow: -0.1, frown: 0.12, mouth: 'frown', pupil: 0.8, gloom: 1, steady: true }),
} as const satisfies Record<string, FoxFace>;
export type FoxFaceName = keyof typeof foxFaces;
/** 到 t 这一刻开始换成这个表情，用 sec 秒换过去（默认 0.12） */
export type FaceKey = { t: number; face: FoxFaceName | FoxFace; sec?: number };

export const mouthOf = (m: FoxFace['mouth']): MouthShape => (typeof m === 'string' ? mouthShapes[m] : m);
const at = (f: FaceKey['face']): FoxFace => (typeof f === 'string' ? foxFaces[f] : f);
const mixFace = (a: FoxFace, b: FoxFace, k: number): FoxFace => {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const num = (x: number | undefined, y: number | undefined, rest = 0) => lerp(x ?? rest, y ?? rest, k);
  const [p, q] = [mouthOf(a.mouth), mouthOf(b.mouth)], slide = (from: readonly V2[], to: readonly V2[]) => from.map(([x, y], i): V2 => [lerp(x, to[i]![0], k), lerp(y, to[i]![1], k)]);
  const mouth: MouthShape = { top: slide(p.top, q.top), low: slide(p.low, q.low), fang: lerp(p.fang, q.fang, k), teeth: lerp(p.teeth, q.teeth, k) };
  return {
    lidR: num(a.lidR, b.lidR), lidL: num(a.lidL, b.lidL), brow: num(a.brow, b.brow), frown: num(a.frown, b.frown), mouth, look: [num(a.look[0], b.look[0]), num(a.look[1], b.look[1])],
    squint: num(a.squint, b.squint), tilt: num(a.tilt, b.tilt), arc: num(a.arc, b.arc), pupil: num(a.pupil, b.pupil, 1), gape: num(a.gape, b.gape, 1),
    blush: num(a.blush, b.blush), sweat: num(a.sweat, b.sweat), shade: num(a.shade, b.shade), glow: num(a.glow, b.glow), gloom: num(a.gloom, b.gloom), steady: b.steady ?? a.steady, panting: b.panting,
  };
};

/** 自己眨的眼：每两三秒一下、间隔不齐，偶尔连眨两下。返回合上几成 */
const blinkEvery = 2.7;
const blinkShape = (u: number) => (u < 0 || u > 0.2 ? 0 : u < 0.06 ? smoothstep01(u / 0.06) : u < 0.09 ? 1 : 1 - smoothstep01((u - 0.09) / 0.11));
const blinkAt = (t: number) => {
  const slot = Math.floor(t / blinkEvery), rand = mulberry32(slot * 97 + 13), start = (slot + 0.1 + 0.65 * rand()) * blinkEvery, twice = rand() < 0.25;
  return Math.max(blinkShape(t - start), twice ? blinkShape(t - start - 0.26) : 0);
};
/** 换表情前后这么久不眨，不和指定的表情抢 */
const blinkGuard = 0.3;
/** 喘气的快慢同 小工具.ts 的 breathe */
const pantRate = 7.2;

export const faceTrack = (keys: readonly FaceKey[]) => (t: number): FoxFace => {
  let i = -1;
  while (i + 1 < keys.length && keys[i + 1]!.t <= t) i++;
  const now = keys[Math.max(0, i)], before = keys[i - 1], next = keys[i + 1];
  const f = !now ? foxFaces.calm : before ? mixFace(at(before.face), at(now.face), smoothstep01(clamp01((t - now.t) / (now.sec ?? 0.12)))) : at(now.face);
  const breath = f.panting ? 0.5 - 0.5 * Math.sin(t * pantRate) : undefined;
  const live = breath === undefined ? f : { ...f, gape: (f.gape ?? 1) * (0.45 + 0.85 * breath) };
  if (live.steady || (now && i >= 0 && t - now.t < blinkGuard) || (next && next.t - t < blinkGuard)) return live;
  const blink = blinkAt(t);
  return blink > 0 ? { ...live, lidR: Math.max(live.lidR, blink), lidL: Math.max(live.lidL, blink), arc: lerp(live.arc ?? 0, 0, blink) } : live;
};

/** 模型自带的眼睛、嘴藏起来（酒狐脸.tsx 在原处另画） */
export const faceBones = (_f: FoxFace): Record<string, BonePose> => ({ Eyes: { scale: 0 }, Mouth: { scale: 0 } });

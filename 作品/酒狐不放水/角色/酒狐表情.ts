// 酒狐的表情（纯数据、纯函数）：眼皮、眉毛、嘴、看哪边。画在 酒狐脸.tsx：模型自带的眼睛没有眼皮、闭眼靠压扁，嘴只有四种固定形状，凑不出这些表情，所以藏起来在原处另画一张同样配色的。
// 模型里那条粗黑的「眉」其实是上睫毛，正脸刘海盖着额头，看得见的「眉毛」就是它，所以怒、愁都靠它的高低和斜度。
import { clamp01, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';

export type FoxMouth = 'smile' | 'cat' | 'flat' | 'open' | 'shout' | 'grit' | 'smirk' | 'frown' | 'wavy' | 'oh';
/** 一张嘴的形状，单位是模型像素（脸宽 7）。中线 = 高低 + 笑 + 歪 + 波浪 + ω；up、down 是从中线往上、往下张多少 */
export type MouthShape = { w: number; y: number; up: number; down: number; smile: number; skew: number; wave: number; cat: number; teeth: number; fang: number; tongue: number; grit: number };
const lineMouth: MouthShape = { w: 0.42, y: 0.5, up: 0, down: 0, smile: 0, skew: 0, wave: 0, cat: 0, teeth: 0, fang: 0, tongue: 0, grit: 0 };
export const mouthShapes: Record<FoxMouth, MouthShape> = {
  flat: { ...lineMouth, w: 0.4, smile: -0.03 },
  frown: { ...lineMouth, w: 0.44, smile: -0.13 },
  cat: { ...lineMouth, w: 0.42, cat: 0.12, y: 0.55 },
  smirk: { ...lineMouth, w: 0.56, smile: 0.07, skew: 0.13, fang: 0.7 },
  wavy: { ...lineMouth, w: 0.58, wave: 0.075 },
  smile: { ...lineMouth, w: 0.72, y: 0.62, up: 0.02, down: 0.44, smile: 0.12, tongue: 0.8, fang: 0.8 },
  open: { ...lineMouth, w: 0.42, y: 0.52, up: 0.2, down: 0.28, tongue: 0.9 },
  oh: { ...lineMouth, w: 0.24, y: 0.5, up: 0.17, down: 0.2 },
  shout: { ...lineMouth, w: 0.92, y: 0.66, up: 0.42, down: 0.54, smile: -0.05, teeth: 0.2, fang: 1, tongue: 0.9 },
  grit: { ...lineMouth, w: 0.8, y: 0.5, up: 0.2, down: 0.2, smile: -0.08, grit: 1 },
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
  /** 眼睛闭上以后睫毛弯哪边：1 = 笑眯眯的 ∩，−1 = 合着的 ∪，0 平 */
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
  happy: face({ lidR: 1, lidL: 1, brow: 0.4, mouth: 'smile', arc: 1, blush: 0.9 }),
  closed: face({ lidR: 1, lidL: 1, arc: -0.6 }),
  /** 咬牙使劲：架刀、被压住 */
  strain: face({ lidR: 0.12, lidL: 0.3, brow: -0.45, frown: 0.9, mouth: 'grit', squint: 0.6, pupil: 0.85, sweat: 0.8, steady: true }),
  /** 吃一惊 */
  shock: face({ brow: 0.75, frown: -0.35, mouth: 'oh', pupil: 0.6, steady: true }),
  /** 出刀前：眼睛半垂、没有表情，只剩眼里那点亮 */
  cold: face({ lidR: 0.4, lidL: 0.4, brow: -0.2, frown: 0.3, squint: 0.2, shade: 0.9, glow: 0.85, steady: true }),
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
  const [p, q] = [mouthOf(a.mouth), mouthOf(b.mouth)];
  const mouth = Object.fromEntries((Object.keys(p) as (keyof MouthShape)[]).map((n) => [n, lerp(p[n], q[n], k)])) as MouthShape;
  return {
    lidR: num(a.lidR, b.lidR), lidL: num(a.lidL, b.lidL), brow: num(a.brow, b.brow), frown: num(a.frown, b.frown), mouth, look: [num(a.look[0], b.look[0]), num(a.look[1], b.look[1])],
    squint: num(a.squint, b.squint), tilt: num(a.tilt, b.tilt), arc: num(a.arc, b.arc), pupil: num(a.pupil, b.pupil, 1), gape: num(a.gape, b.gape, 1),
    blush: num(a.blush, b.blush), sweat: num(a.sweat, b.sweat), shade: num(a.shade, b.shade), glow: num(a.glow, b.glow), steady: b.steady ?? a.steady, panting: b.panting,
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
  return blink > 0 ? { ...live, lidR: Math.max(live.lidR, blink), lidL: Math.max(live.lidL, blink), arc: lerp(live.arc ?? 0, -0.3, blink) } : live;
};

/** 模型自带的眼睛、嘴藏起来（酒狐脸.tsx 在原处另画） */
export const faceBones = (_f: FoxFace): Record<string, BonePose> => ({ Eyes: { scale: 0 }, Mouth: { scale: 0 } });

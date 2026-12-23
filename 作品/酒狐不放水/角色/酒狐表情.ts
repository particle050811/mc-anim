// 酒狐的表情（纯数据、纯函数）：眼皮、眉毛、嘴、看哪边，换成九胡模型的骨骼。脸上能动的骨骼：左右眉、左右眼皮（各带高光点）、四种嘴、八套整脸表情（Expression_1～8，模组做表情动作用的）。
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';

export type FoxMouth = 'smile' | 'cat' | 'flat' | 'open';
export type FoxFace = {
  /** 眼皮合上几成（0 睁着、1 闭上），左右可以不一样 */
  lidR: number;
  lidL: number;
  /** 眉毛：抬（正）压（负）、往中间拧（正 = 怒，负 = 八字眉） */
  brow: number;
  frown: number;
  mouth: FoxMouth;
  /** 瞳孔往左右、上下看（−1～1，正 = 她的左边、上边） */
  look: readonly [number, number];
};
const base: FoxFace = { lidR: 0, lidL: 0, brow: 0, frown: 0, mouth: 'flat', look: [0, 0] };
const face = (f: Partial<FoxFace>): FoxFace => ({ ...base, ...f });
export const foxFaces = {
  /** 平时、收刀以后 */
  calm: face({ mouth: 'cat' }),
  /** 盯住对手 */
  focus: face({ lidR: 0.15, lidL: 0.15, brow: -0.4, frown: 0.5 }),
  /** 出狠招 */
  fierce: face({ lidR: 0.1, lidL: 0.1, brow: -0.8, frown: 1 }),
  /** 喊出来 */
  shout: face({ brow: -0.6, frown: 1, mouth: 'open' }),
  /** 挨打那一下 */
  hurt: face({ lidR: 0.9, lidL: 0.7, brow: 0.3, frown: -0.6, mouth: 'open' }),
  /** 喘 */
  tired: face({ lidR: 0.45, lidL: 0.45, brow: 0.2, frown: -0.7, mouth: 'open' }),
  /** 砍空了、想不通 */
  puzzled: face({ brow: 0.7, frown: -0.3 }),
  /** 想到办法了 */
  smug: face({ lidR: 0.3, lidL: 0.3, brow: 0.2, frown: 0.2, mouth: 'smile' }),
  happy: face({ lidR: 1, lidL: 1, brow: 0.4, mouth: 'cat' }),
  closed: face({ lidR: 1, lidL: 1, mouth: 'flat' }),
} as const satisfies Record<string, FoxFace>;
export type FoxFaceName = keyof typeof foxFaces;
/** 到 t 这一刻开始换成这个表情，用 sec 秒换过去（默认 0.12） */
export type FaceKey = { t: number; face: FoxFaceName | FoxFace; sec?: number };

const at = (f: FaceKey['face']): FoxFace => (typeof f === 'string' ? foxFaces[f] : f);
const mixFace = (a: FoxFace, b: FoxFace, k: number): FoxFace => ({
  lidR: lerp(a.lidR, b.lidR, k), lidL: lerp(a.lidL, b.lidL, k), brow: lerp(a.brow, b.brow, k), frown: lerp(a.frown, b.frown, k),
  mouth: k < 0.5 ? a.mouth : b.mouth, look: [lerp(a.look[0], b.look[0], k), lerp(a.look[1], b.look[1], k)],
});
export const faceTrack = (keys: readonly FaceKey[]) => (t: number): FoxFace => {
  let i = -1;
  while (i + 1 < keys.length && keys[i + 1]!.t <= t) i++;
  if (i < 0) return at(keys[0]?.face ?? 'calm');
  const now = keys[i]!, before = keys[i - 1];
  return before ? mixFace(at(before.face), at(now.face), smoothstep01(clamp01((t - now.t) / (now.sec ?? 0.12)))) : at(now.face);
};

const mouthBone: Record<FoxMouth, string> = { cat: 'Mouth_smile2', smile: 'Mouth_smile', flat: 'Mouth_chill', open: 'Mouth_surprise' };
/** 表情 → 骨骼。嘴是把要用的那一种往前推 1 像素（九胡.tsx 文件头） */
export const faceBones = (f: FoxFace): Record<string, BonePose> => ({ ...Object.fromEntries(Object.values(mouthBone).map((n) => [n, {}])), [mouthBone[f.mouth]]: { pos: [0, 0, -1] } });

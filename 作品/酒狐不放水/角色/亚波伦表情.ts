// 亚波伦的表情（纯数据、纯函数）：平时面无表情，瞥一眼、斜眼看、笑一下，最后那两段才变脸。换成娘化亚波伦模型的骨骼，盖在演出系统给的姿势上面。
// 这张脸能动的：上睫毛（Eyebrow 那两根）、整只眼（Eyelid，压扁就是闭眼）、眼珠和瞳孔。嘴是脸上一条 0.6 像素宽的细线，没有骨骼：要换嘴型时把脸往里收 0.5 像素藏起来，由 亚波伦贴脸.tsx 另画一张；瞪大的眼也在那儿画。
// 眼睛闭上时眼、睫毛各挪多少，照 库/角色/亚波伦/YSM原生/亚波伦眨眼.animation.json 闭到底的那一帧。
import { clamp01, lerp, lerpV, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';

/** line 平时那条线、smirk 一边嘴角往上、frown 往下撇、gasp 小圆口、yawn 打哈欠、grit 咬着牙、grin 呲着一口白牙 */
export type HerMouth = 'line' | 'smirk' | 'frown' | 'gasp' | 'yawn' | 'grit' | 'grin';
export type HerFacePose = {
  /** 眼睛合上几成：0 平时、1 闭上、负数是瞪大。左右可以不一样，不写 lidL 就跟右眼一样 */
  lid: number;
  lidL?: number;
  /** 眼珠往她右边、往上看（−1～1） */
  look: readonly [number, number];
  /** 眼珠多大（1 = 平时，吓到时缩小） */
  iris: number;
  /** 上睫毛斜几度：正的内侧压低（凶、使劲），负的内侧挑起来（慌） */
  slant: number;
  mouth: HerMouth;
  /** 眼睛换成 Q 版那一双（亚波伦脸型.ts 的 toonEye），lid、look、iris、slant 都不管用了。只给呲牙用，平时的眼睛不动（用户 12-23） */
  toon?: boolean;
  /** 这个表情眨不眨眼 */
  blink: boolean;
};
/** 瞪到最大时的 lid */
const widest = -0.22;
/** 眼睛瞪大几成（0～1）；才开始瞪的时候还用原来的眼，到三成换成另画的那双 */
export const wideOf = ({ lid }: Pick<HerFacePose, 'lid'>) => { const k = clamp01(lid / widest); return k < 0.3 ? 0 : k; };
const face = (f: Partial<HerFacePose>): HerFacePose => ({ lid: 0, look: [0, 0], iris: 1, slant: 0, mouth: 'line', blink: true, ...f });
export const herFaces = {
  /** 平时 */
  calm: face({}),
  closed: face({ lid: 1, blink: false }),
  /** 往下瞥 */
  down: face({ lid: 0.36, look: [0, -1] }),
  /** 斜眼看：side 往她左边，sideR 往她右边 */
  side: face({ lid: 0.3, look: [-1, 0] }),
  sideR: face({ lid: 0.3, look: [1, 0] }),
  /** 半睁着眼，懒得理 */
  bored: face({ lid: 0.46, look: [0, -0.3] }),
  /** 笑一下 */
  smirk: face({ lid: 0.24, slant: 4, mouth: 'smirk' }),
  /** 眯起眼盯着 */
  glare: face({ lid: 0.3, iris: 0.9, slant: 11, mouth: 'frown' }),
  /** 打哈欠：眼睛挤上 */
  yawn: face({ lid: 0.88, slant: -5, mouth: 'yawn', blink: false }),
  /** 挨了一下 */
  hurt: face({ lid: 0.7, lidL: 0.9, slant: 9, mouth: 'grit', blink: false }),
  /** 咬着牙硬顶 */
  strain: face({ lid: 0.14, iris: 0.84, slant: 11, mouth: 'grit', blink: false }),
  /** 呲牙：照用户指的那张表情包，Q 版的半睁眼、一排大牙，定住不动 */
  grin: face({ lid: 0.4, mouth: 'grin', toon: true, blink: false }),
  /** 瞪大：第一次变脸 */
  shock: face({ lid: widest, iris: 0.56, mouth: 'gasp', blink: false }),
} as const satisfies Record<string, HerFacePose>;
export type HerFace = keyof typeof herFaces;
/** 到 t 这一刻开始换成这个表情，用 sec 秒换过去（默认 0.12） */
export type HerFaceKey = { t: number; face: HerFace | HerFacePose; sec?: number };

// ── 自动眨眼 ──
/** 一次眨眼：合上、闭着、睁开各几秒 */
const blinkSec = { shut: 0.06, hold: 0.05, open: 0.11 } as const, blinkSpan = blinkSec.shut + blinkSec.hold + blinkSec.open;
/** 隔 1.6～5 秒眨一次，五次里有一次连眨两下；全片一张表，哪一帧单独算都一样 */
const blinks: readonly number[] = (() => { const rand = mulberry32(4911), out: number[] = []; for (let t = 0.6; t < 180; t += 1.6 + 3.4 * rand()) { out.push(t); if (rand() < 0.2) out.push(t + blinkSpan + 0.05); } return out; })();
const blinkAt = (t: number): number => {
  let i = 0;
  while (i + 1 < blinks.length && blinks[i + 1]! <= t) i++;
  const u = t - blinks[i]!;
  return u < 0 || u > blinkSpan ? 0 : u < blinkSec.shut ? smoothstep01(u / blinkSec.shut) : u < blinkSec.shut + blinkSec.hold ? 1 : 1 - smoothstep01((u - blinkSec.shut - blinkSec.hold) / blinkSec.open);
};

const poseOf = (f: HerFaceKey['face']): HerFacePose => (typeof f === 'string' ? herFaces[f] : f);
const mixFace = (a: HerFacePose, b: HerFacePose, k: number): HerFacePose => ({
  lid: lerp(a.lid, b.lid, k), lidL: lerp(a.lidL ?? a.lid, b.lidL ?? b.lid, k), look: lerpV(a.look, b.look, k), iris: lerp(a.iris, b.iris, k), slant: lerp(a.slant, b.slant, k), mouth: k < 0.5 ? a.mouth : b.mouth, toon: k < 0.5 ? a.toon : b.toon, blink: a.blink && b.blink,
});
/** 这一刻的脸，眨眼已经算进去 */
export const herFaceAt = (keys: readonly HerFaceKey[]) => (t: number): HerFacePose => {
  let i = -1;
  while (i + 1 < keys.length && keys[i + 1]!.t <= t) i++;
  const now = keys[i], own = i < 0 ? herFaces.calm : mixFace(poseOf(keys[i - 1]?.face ?? 'calm'), poseOf(now!.face), smoothstep01(clamp01((t - now!.t) / (now!.sec ?? 0.12))));
  if (!own.blink) return own;
  // 刚换表情的那半秒不眨，免得把要看的那一下盖掉
  const shut = now && t - now.t < 0.5 ? 0 : blinkAt(t);
  return { ...own, lid: lerp(own.lid, 1, shut), lidL: lerp(own.lidL ?? own.lid, 1, shut) };
};

/** 一只眼：lid 合上几成。out 是往外看的方向（右眼 = 往她右边 1，左眼 −1） */
const eye = (name: 'Right' | 'Left', lid: number, { look, iris, slant }: HerFacePose, out: 1 | -1, center: readonly [number, number]): Record<string, BonePose> => {
  // 眼白都在外侧，眼珠往外能挪半个像素，往里只有一点点
  const across = look[0] * (look[0] * out > 0 ? 0.52 : 0.2), up = look[1] * 0.2, wide = wideOf({ lid }), shut = Math.max(0, lid);
  return {
    [`${name}Eyelid`]: { pos: [0, 0.34 * shut, 0], scale: [1, 1 - shut, 1] },
    [`${name}Eyebrow`]: wide > 0 ? { scale: 0 } : { rot: [0, 0, out * slant], pos: [out * 0.38 * lid, -1.01 * lid, 0], scale: [1 - 0.2 * shut, 1 - 0.52 * shut, 1] },
    // 缩小要绕眼珠自己的中心，骨骼的轴心不在那儿，差的这一点用位移补上；瞪大时往眼眶正中收，不然成了对眼
    [`ysmGlow${name}EyesBase`]: { pos: [-across + (1 - iris) * center[0] - out * 0.42 * wide, up + (1 - iris) * center[1] - 0.14 * wide, 0], scale: [iris, iris, 1] },
  };
};
/** 脸 → 骨骼 */
export const faceBones = (f: HerFacePose): Record<string, BonePose> => ({
  ...(f.toon ? { RightEyelid: { scale: 0 }, RightEyebrow: { scale: 0 }, LeftEyelid: { scale: 0 }, LeftEyebrow: { scale: 0 } } : { ...eye('Right', f.lid, f, 1, [0.73, 0.355]), ...eye('Left', f.lidL ?? f.lid, f, -1, [-0.63, 0.355]) }),
  ...(f.mouth === 'line' ? { Face: {}, Eyes: {} } : { Face: { pos: [0, 0, 0.5] }, Eyes: { pos: [0, 0, -0.5] } }),
});
export const herFaceTrack = (keys: readonly HerFaceKey[]) => { const at = herFaceAt(keys); return (t: number): Record<string, BonePose> => faceBones(at(t)); };

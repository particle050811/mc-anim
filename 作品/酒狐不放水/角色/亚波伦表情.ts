// 亚波伦的表情（纯数据、纯函数）：平时面无表情，瞥一眼、闭眼、最后那一下的惊讶。换成娘化亚波伦模型的骨骼，盖在演出系统给的姿势上面。
import type { BonePose } from '@engine/model/基岩模型.tsx';

/** calm 平时、closed 闭着眼、down 往下瞥、side 斜眼看、smirk 笑一下、shock 瞪大 */
export type HerFace = 'calm' | 'closed' | 'down' | 'side' | 'smirk' | 'shock';
/** 到 t 这一刻开始换成这个表情，用 sec 秒换过去 */
export type HerFaceKey = { t: number; face: HerFace; sec?: number };
export const herFaceTrack = (_keys: readonly HerFaceKey[]) => (_t: number): Record<string, BonePose> => ({});

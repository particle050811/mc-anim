// 酒狐跳上一部结算那支舞（忘情牛肉面，九胡短版）：两个模型都是 YSM 的骨架，骨骼名、静止角度、缩放都一样，转角直接换过来。
// 她的腿比亚波伦短一成（胯高 18.95 比 21.15 像素），胯往下沉的量按这个比例缩，脚才落在地上。裙片跟着腿抬、尾巴照九胡自己的摆法。
import type { BonePose } from '@engine/model/基岩模型.tsx';
import { noodleDancePose } from '@库/角色/亚波伦/动作/忘情牛肉面.ts';
import { danceEndSec } from '@库/角色/亚波伦/动作/忘情牛肉面时长.ts';
import { jiuhuStandBones } from '@库/角色/九胡.tsx';
import { standPose } from '@库/角色/骨架姿势.ts';

const legRatio = 18.95 / 21.15;
const lowered = (p: BonePose | undefined): BonePose => ({ ...p, ...(p?.pos ? { pos: [p.pos[0], p.pos[1] * legRatio, p.pos[2]] } : {}) });
/** 舞的第几秒 → 骨骼。跳完停在最后那个姿势 */
export const foxDance = (sec: number): Record<string, BonePose> => {
  const { Skirt: _robe, DownBody, UpBody, ...dance } = noodleDancePose(Math.min(Math.max(0, sec), danceEndSec - 1 / 60)) as Record<string, BonePose>;
  const legs = { ...standPose([0, 0, 0]), legR: -(dance.RightLeg?.rot?.[0] ?? 0), legL: -(dance.LeftLeg?.rot?.[0] ?? 0) };
  return { ...jiuhuStandBones(legs, sec * 3.2, Math.max(0, UpBody?.rot?.[0] ?? 0), 0, 0), ...dance, DownBody: lowered(DownBody), UpBody: lowered(UpBody) };
};

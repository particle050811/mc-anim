// 酒狐跳上一部结算那支舞（忘情牛肉面，九胡短版）：两个模型都是 YSM 的骨架，骨骼名、静止角度、缩放都一样，转角直接换过来。
// 她的腿比亚波伦短一成（胯高 18.95 比 21.15 像素），胯往下沉的量按这个比例缩，脚才落在地上。
// 舞谱只管身子和手脚。头发、尾巴、耳朵、飘带、袖子、裙子由 foxDanceFlow 照物理往后拖，盖在上面；画的时候用 酒狐.tsx 的 DancingFox。
import * as THREE from 'three';
import { clamp, rad } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { boneEuler } from '@engine/model/基岩骨骼.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';
import { noodleDancePose } from '@库/角色/亚波伦/动作/忘情牛肉面.ts';
import { danceEndSec } from '@库/角色/亚波伦/动作/忘情牛肉面时长.ts';
import { jiuhuStandBones } from '@库/角色/九胡.tsx';
import { standPose } from '@库/角色/骨架姿势.ts';
import { foxFlowOfBones } from './酒狐飘动.ts';

const legRatio = 18.95 / 21.15;
const lowered = (p: BonePose | undefined): BonePose => ({ ...p, ...(p?.pos ? { pos: [p.pos[0], p.pos[1] * legRatio, p.pos[2]] } : {}) });
/** 舞的第几秒 → 骨骼。跳完停在最后那个姿势 */
export const foxDance = (sec: number): Record<string, BonePose> => {
  const { Skirt: _robe, DownBody, UpBody, ...dance } = noodleDancePose(Math.min(Math.max(0, sec), danceEndSec - 1 / 60)) as Record<string, BonePose>;
  const legs = { ...standPose([0, 0, 0]), legR: -(dance.RightLeg?.rot?.[0] ?? 0), legL: -(dance.LeftLeg?.rot?.[0] ?? 0) };
  return { ...jiuhuStandBones(legs, sec * 3.2, Math.max(0, UpBody?.rot?.[0] ?? 0), 0, 0), ...dance, DownBody: lowered(DownBody), UpBody: lowered(UpBody) };
};
/** 院子里的风：和红叶（场/2-基地/红叶.tsx）一个方向，从她右手边轻轻吹过来，一阵一阵的。她自己的坐标：朝 +Y、右手边 +X */
const breeze = (t: number): V3 => { const gust = 0.45 + 0.25 * Math.sin(t * 0.9 + 0.6) + 0.15 * Math.sin(t * 2.3); return [-gust, -0.2 * gust, 0]; };
/** 上身倒多少度，尾巴就往另一边甩足 */
const fullLean = 14;
/** 尾巴往哪边甩：上身往一边倒，尾巴往另一边撑着，一左一右正好在拍子上 */
const swish = (sec: number) => {
  const turn = boneEuler(foxDance(sec).UpBody!.rot! as number[]), up = new THREE.Vector3(0, 1, 0).applyEuler(turn), right = new THREE.Vector3(1, 0, 0).applyEuler(turn).setY(0).normalize();
  return clamp(-up.dot(right) / Math.sin(rad(fullLean)), -1, 1);
};
/** 舞的第几秒 → 头发、尾巴、耳朵、飘带、袖子的转角和裙子的布点，盖在 foxDance 上面 */
export const foxDanceFlow = (sec: number): Record<string, BonePose> => foxFlowOfBones(foxDance, sec, breeze, swish);

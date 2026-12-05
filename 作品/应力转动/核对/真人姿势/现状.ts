// 核对-真人姿势 的「现状」：全片现在的姿势，直接调古城那一路的戏和共用姿势库算出来（只读，那边改了这里跟着变），给 视图.ts 按名字引。
// 6-拆恼鬼 的几帧按成片帧号取（60 帧，经停顿换成动作秒，同 段/6-拆恼鬼）；招式按招式里的时刻取（moveJoints），站直的补齐。
import { sprintState } from '@库/角色/疾跑.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { poseTrack, restJoints, type Joints } from '../../篇/古城寻卷/借刀/动作/关键帧.ts';
import { poses, slashHorizontal, type MoveKeys } from '../../篇/古城寻卷/借刀/动作/姿势库.ts';
import { airPoses, jumpTakeoff, landAbsorb, landHero, sprintStart } from '../../篇/古城寻卷/借刀/动作/跑跳.ts';
import { iaiSlash, spinSlash, tripleSlash } from '../../篇/古城寻卷/借刀/动作/招式-李樱.ts';
import { bowShot } from '../../篇/古城寻卷/借刀/动作/招式-黄叛.ts';
import { flinch, heavyStagger, launched } from '../../篇/古城寻卷/借刀/动作/受击.ts';
import { f, moveJoints, type Move } from '../../篇/古城寻卷/借刀/动作/招式.ts';
import { hpPoses } from '../../篇/古城寻卷/借刀/戏/承-姿势.ts';
import { beat as beat05 } from '../../篇/古城寻卷/借刀/戏/05-拆恼鬼.ts';
import { actionTime } from '../../篇/古城寻卷/借刀/戏/类型.ts';
import type { Posed } from './类型.ts';

const at0 = (j: Partial<Joints>): FigurePose => ({ ...restJoints, ...j, loc: [0, 0, 0] });
/** 一招在 t 秒：关节、刀（招式给的话） */
const ofMove = (m: Move, t: number): Posed => {
  const b = m.blade?.(t);
  const bow = m.bow?.(t);
  return { pose: at0(moveJoints(m, t)), ...(b?.drawn ? { blade: { angle: b.angle, side: b.side } } : {}), ...(bow ? { bow } : {}) };
};
/** 姿势库里旧写法的招式（MoveKeys：只有关键帧串和刀）在 t 秒 */
const ofKeys = (m: MoveKeys, t: number): Posed => {
  const b = m.blade?.(t);
  return { pose: at0(poseTrack(m.keys, restJoints)(t)), ...(b?.drawn ? { blade: { angle: b.angle, side: b.side } } : {}) };
};
/** 6-拆恼鬼 成片第 frame 帧的李樱（位置挪到原点，高度留着离地多少） */
const chainaoguiFrame = (frame: number): Posed => {
  const st = beat05.liYing(actionTime(frame / 60, beat05.stops));
  const b = st.blade;
  return { pose: { ...st.pose, loc: [0, 0, st.pose.loc[2]!] }, ...(b.drawn ? { blade: { angle: b.angle, side: b.side } } : {}) };
};

const takeoff = jumpTakeoff(0);
const absorb = landAbsorb(0);
const hero = landHero(0);
const start = sprintStart(0);
const iai = iaiSlash(0);
const slash = slashHorizontal(0);
const triple = tripleSlash(0);
const spin = spinSlash(0);
const shot = bowShot(0);
const stagger = heavyStagger(0);
const hit = flinch(0);
const knocked = launched(0, 0.8);
// 李樱拿刀疾跑那套步态的几个相位（20 米/秒、burst 1，同 6-拆恼鬼 往西疾跑一段的量级）：0 = 右脚落地
const sprintAt = (cycles: number): Posed => ({ pose: { ...sprintState([0, 0, 0], 0, cycles, 20, { burst: 1 }).pose, loc: [0, 0, 0] } });

export const filmPoses: Record<string, { note: string; get: () => Posed }> = {
  // ---- 空中旋斩、团身 ----
  '封面278': { note: '6-拆恼鬼 第 278 帧（封面）：反手斩完收腿，两腿团在身前', get: () => chainaoguiFrame(278) },
  '旋斩蓄215': { note: '6-拆恼鬼 第 215 帧：旋斩起手 SPIN0（拧回去扣刀柄、两腿收）', get: () => chainaoguiFrame(215) },
  '旋斩出手220': { note: '6-拆恼鬼 第 220 帧：拔刀出手、右臂甩平', get: () => chainaoguiFrame(220) },
  '旋斩中226': { note: '6-拆恼鬼 第 226 帧：转到一半', get: () => chainaoguiFrame(226) },
  '空中旋身斩': { note: '招式-李樱 spinSlash 起手后 3 帧（刀臂伸直、两腿劈开）', get: () => ofMove(spin, f(3)) },
  '团身': { note: '姿势库 poses.tuck（空中团身，承-姿势 liPoses.tuck 同）', get: () => ({ pose: at0({ ...poses.tuck }) }) },
  // ---- 居合、横斩 ----
  '居合预备': { note: '招式-李樱 iaiSlash 起手（姿势库 iaiReady：压低、右手扣左腰刀柄）', get: () => ofMove(iai, 0) },
  '居合蓄': { note: 'iaiSlash 再压 8 帧（拔刀前一刻）', get: () => ofMove(iai, f(8)) },
  '居合出手': { note: 'iaiSlash 拔出横扫到底（出手 4 帧末）', get: () => ofMove(iai, f(12)) },
  '横斩预备': { note: '姿势库 slashHorizontal 预备末（扭到右后）', get: () => ofKeys(slash, f(8)) },
  '横斩出手': { note: 'slashHorizontal 扫完那一刻', get: () => ofKeys(slash, f(13)) },
  '三连斩横': { note: 'tripleSlash 第一下横斩扫完', get: () => ofMove(triple, f(10)) },
  // ---- 起跳、腾空、落地 ----
  '起跳蹲': { note: '跑跳 jumpTakeoff 一压（plant 末）', get: () => ofMove(takeoff, f(4)) },
  '起跳蹬': { note: 'jumpTakeoff 蹬离地那一刻（两臂甩过头）', get: () => ofMove(takeoff, f(8)) },
  '腾空跨步': { note: '跑跳 airPoses.stride', get: () => ({ pose: at0({ ...airPoses.stride }) }) },
  '腾空舒展': { note: '跑跳 airPoses.spread', get: () => ({ pose: at0({ ...airPoses.spread }) }) },
  '下落': { note: '跑跳 airPoses.fall（落地前两腿往下探）', get: () => ({ pose: at0({ ...airPoses.fall }) }) },
  '落地触地': { note: '跑跳 landAbsorb 触地那一刻', get: () => ofMove(absorb, 0) },
  '落地最深': { note: 'landAbsorb 触地后 5 帧蹲到最深', get: () => ofMove(absorb, f(5)) },
  '超级英雄落地': { note: '跑跳 landHero 砸地（三点着地）', get: () => ofMove(hero, f(3)) },
  // ---- 冲刺 ----
  '起跑压': { note: '跑跳 sprintStart 压低蓄力', get: () => ofMove(start, f(9)) },
  '起跑蹬': { note: 'sprintStart 一蹬', get: () => ofMove(start, f(13)) },
  '疾跑落地': { note: '库/角色/疾跑 20 米/秒 burst 1，右脚落地（周期 0）', get: () => sprintAt(0) },
  '疾跑撑地中': { note: '疾跑 周期 0.1（右脚撑地正中）', get: () => sprintAt(0.1) },
  '疾跑腾空': { note: '疾跑 周期 0.3（腾空、两腿劈开）', get: () => sprintAt(0.3) },
  '冲刺前倾': { note: '姿势库 poses.dash', get: () => ({ pose: at0({ ...poses.dash }) }) },
  // ---- 拉弓（黄叛左手弓） ----
  '搭箭': { note: '招式-黄叛 bowShot 抬弓搭箭（5 帧）', get: () => ofMove(shot, f(5)) },
  '拉满': { note: 'bowShot 拉满（13 帧，drawPose(1)）', get: () => ofMove(shot, f(13)) },
  '放箭': { note: 'bowShot 放箭后 3 帧', get: () => ofMove(shot, f(17)) },
  // ---- 挨打、被击飞 ----
  '轻击': { note: '受击 flinch 缩到最狠（2 帧）', get: () => ofMove(hit, f(2)) },
  '重击后仰': { note: '受击 heavyStagger 仰到最狠（3 帧）', get: () => ofMove(stagger, f(3)) },
  '后仰': { note: '姿势库 poses.recoil', get: () => ({ pose: at0({ ...poses.recoil }) }) },
  '打飞出手': { note: '受击 launched 挨打后 3 帧（四肢甩到前面）', get: () => ofMove(knocked, f(3)) },
  '打飞翻滚': { note: 'launched 半空翻到一半', get: () => ofMove(knocked, 0.3) },
  '背后挨抽': { note: '承-姿势 hpPoses.hitBack', get: () => ({ pose: at0({ ...hpPoses.hitBack }) }) },
  '仰面铲地': { note: 'hpPoses.slideBack', get: () => ({ pose: at0({ ...hpPoses.slideBack }) }) },
};


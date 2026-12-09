// 6-第四声（转 1，4 秒）：故意的一刀。黄叛在垛柱顶拉满风矢、鼓风机越转越响，弓跟着他转；冷却一过（故事秒 49.59）他纵到北墙门洞前那块羊毛上站定，刘心忠杖往前一递；
//   放——风矢 150 米/秒直取他胸口，他居合出刀接住，停 6 帧（全场最亮的一下），
//   顺势把箭压着往前下方磕出去，钉进刘心忠脚边那只感测体；振动跳到旁边的尖啸体：第四声（故事秒 = 交接 handoffB2.fourthShriekStory），黑暗压下来，地面一震。
//   一片死静里他甩刀、收刀入鞘「咔」，站在原地那块羊毛上；死静一完两个追兵中间的地面猛地裂开、幽匿碎屑往上跳，两人一晃退半步——
//   不到半秒监守者就从这里炸出来（7-监守者钻出）。用户 12-05 第 3 条：钻出来的前摇要快，原来叫完到破土 5 秒多（三震、张望），现在 2 秒。
// 第四声的时刻倒推：感测体收到箭扎进来的振动（离 0 格，当刻亮）→ 触须咔嗒 floor(1 格) = 1 刻传到尖啸体 → 叫。黄叛放箭的地方离连着尖啸体的感测体都超过 8 格，刘心忠从 6-迫击炮 落地起没挪过脚。
// 原剧本 0.0–0.8 放、0.8–1.3 磕：放箭挪到 1.56（第四声得在 2.0），磕出去到钉进去 0.2 秒、镜头跟着箭飞过去。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { smoothRigSpline, softMax } from '@engine/core/机位.ts';
import { clamp01, lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { add3, arcMoveTimed, dist3, lerpV, lineMove, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { blade, parryDown, placePose, poses, sheathed, type BladeAim } from '../动作/姿势库.ts';
import { buildKatanaSheathePlan } from '../动作/收刀.ts';
import { dollyShot, smoothShot } from '../动作/镜头.ts';
import { storyAt } from '../时钟.ts';
import * as b6 from './06-迫击炮.ts';
import { handoffB2 } from './交接.ts';
import { SENSOR4, SHRIEKERS, bowAimAt, groundBlend, onWool, segmentVibrations, smoothYaw, timedSpline, trackPoint, woolAtOf, woolSpans } from './承-走位.ts';
import { hopJoints, liftFeet, liPoses, liuPoses, strikeArc, strikeWindow } from './承-姿势.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import type { SpeedDashSpec } from '@库/特效/高速观感计划.ts';
import { actionTime, type ArrowState, type Beat, type BlockPos, type BoostRingDef, type BowFanSpec, type BreakDef, type EnvDef, type HitEvent, type HitStop, type HuangPanState, type LiuState, type LiYingState, type PressedBlockDef, type ScreenFx, type ShieldState, type ShotDef } from './类型.ts';

const key = '6-第四声';
const SEC = 4;
const fr = (n: number) => n / 60;
const g = (x: number, y: number, z: number) => G4(x, y, z);
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];
const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);
const s0 = storyAt(key, 0);

// ---------- 站位（接 6-迫击炮 段尾） ----------
const LI_START = onWool(b6.LI_END_CELL); // [-876, -51, 219]：6-迫击炮 最后落的那块
const LI0 = onWool(b6.LI_PARRY_CELL); // [-874, -51, 214]：冷却一过纵上去站定，在这里接风矢
const HP_POST = b6.HP_POST_FEET;
const HP_DOWN = g(-863.0, -51.0, 217.2); // 跳下垛柱落的地方（再退半步到交接站位）
const LIU0 = b6.LIU_PLANT;

// ---------- 风矢、磕、钉 ----------
const RELEASE = b6.RELEASE_A7;
const WIND_V = 150;
const PARRY_HOLD = fr(6);
// 钉进去停 2 帧：第四声在钉进去 1 刻（3 帧）以后叫，停得再长尖啸就落进停顿里了（动作秒表示不出来）
const PIN_HOLD = fr(2);
const END_A = SEC - PARRY_HOLD - fr(2);
const aim = add3(LI0, [0, 0, 1.2]); // 他胸口（6-迫击炮 瞄的同一点）
const inDir = norm3(sub3(aim, b6.windTip));
/** 刀接箭的那一点：胸口前 0.9 格 */
const P = add3(aim, scale3(inDir, -0.9));
const PARRY = RELEASE + dist3(b6.windTip, P) / WIND_V;
// 钉进感测体顶上（感测体半格高）
const SENSOR_TOP = G4(SENSOR4[0] + 0.5, SENSOR4[1] + 0.5, SENSOR4[2] + 0.5);
const NAIL = add3(SENSOR_TOP, [0, 0, -0.05]);
// 第四声倒推：叫 = 箭扎进来那一刻 + floor(感测体到尖啸体的距离) 刻
const sensorToShrieker = Math.floor(dist3(G4(SENSOR4[0] + 0.5, SENSOR4[1] + 0.5, SENSOR4[2] + 0.5), G4(SHRIEKERS.north[0] + 0.5, SHRIEKERS.north[1] + 0.5, SHRIEKERS.north[2] + 0.5)));
const IMPACT_STORY = handoffB2.fourthShriekStory - sensorToShrieker / 20;
const IMPACT = IMPACT_STORY - s0 - PARRY_HOLD; // 停顿在 PARRY，钉在它之后：动作秒 = 画面秒 − 停顿
if (IMPACT <= PARRY + 0.05) throw new Error(`6-第四声：磕到钉只有 ${(IMPACT - PARRY).toFixed(3)} 秒，放箭得再早`);
const outDir = norm3(sub3(NAIL, P));
const outSpeed = dist3(P, NAIL) / (IMPACT - PARRY);
if (outSpeed < 30 || outSpeed > 120) throw new Error(`6-第四声：磕出去的箭速 ${outSpeed.toFixed(0)} 米/秒不像样`);
/** 钉在第四声感测体上的风矢（往下几段一直画） */
export const stuckArrow: ArrowState = { p: NAIL, dir: outDir };
export const shriek4Story = handoffB2.fourthShriekStory;
if (sensorToShrieker / 20 <= PIN_HOLD) throw new Error('6-第四声：钉进去的停顿盖住了尖啸那一刻');
const SHRIEK = IMPACT + sensorToShrieker / 20 - PIN_HOLD; // 动作秒
const SHRIEKER_TOP = up(G4(SHRIEKERS.north[0] + 0.5, SHRIEKERS.north[1] + 0.5, SHRIEKERS.north[2] + 0.5), 0.3);

// ---------- 钉：镜头追着箭飞（磕那一镜停完再走 KNOCK_TAIL 秒切过来） ----------
const KNOCK_TAIL = 0.07; // 箭离刀两三格再切：贴着刀口切过来满屏是刀光；0.03 时「钉」头 4 帧画左还留着磕的那道蓝刀弧（复看乙 L3）
const arrowFlight = (a: number): V3 => lerpV(P, NAIL, clamp01((a - PARRY) / (IMPACT - PARRY))) as V3;
// 箭的右手边（场景 y 朝北：往东飞时右手是南）
const pinRight: V3 = norm3([outDir[1], -outDir[0], 0]);
const PIN_START = add3(add3(arrowFlight(PARRY + KNOCK_TAIL), scale3(pinRight, 1.8)), [0, 0, 0.35]);
const PIN_MID = add3(add3(arrowFlight((PARRY + IMPACT) / 2), scale3(pinRight, 1.6)), [0, 0, 0.4]);
// 停住的那一框：感测体南边，尖啸体在画左、刘心忠的脚在画右，箭从画左上扎进来
// （再往西 [-869, -51, 221] 那块羊毛进画左，挡住尖啸体）
const PIN_STOP = g(-866.6, -49.3, 223.2);
const PIN_FRAME = g(-867.6, -49.7, 218.5);
const HOLD_END = SHRIEK + 0.25; // 贴着尖啸体看 0.25 秒再往后拉（看片丙表 A：原来半秒）
const PIN_PUSH = add3(PIN_STOP, scale3(norm3(sub3(PIN_FRAME, PIN_STOP)), 0.35));
const PIN_HOLD_CAM = { pos: PIN_PUSH, tgt: PIN_FRAME, lens: 22 };
// 钉：单调保形样条把追箭到钉入感测体、顺势前滑收势串成一条无折角光滑轨，收平焦距波动并拉宽低通，末尾无缝落回 PIN_HOLD_CAM
const pinSplineKeys = [
  [PARRY + KNOCK_TAIL, { pos: PIN_START, tgt: add3(arrowFlight(PARRY + KNOCK_TAIL), scale3(outDir, 0.4)), lens: 23 }],
  [lerp(PARRY + KNOCK_TAIL, IMPACT, 0.58), { pos: PIN_MID, tgt: add3(arrowFlight((PARRY + KNOCK_TAIL + IMPACT) / 2), scale3(outDir, 0.4)), lens: 22.6 }],
  [lerp(IMPACT, HOLD_END, 0.45), { pos: lerpV(PIN_MID, PIN_PUSH, 0.85) as V3, tgt: PIN_FRAME, lens: 22.15 }],
  [HOLD_END, PIN_HOLD_CAM],
] as const;
const pinCam = smoothShot(
  PARRY + KNOCK_TAIL,
  HOLD_END,
  (a) => smoothRigSpline(pinSplineKeys, a, { startMode: 'moving', endMode: 'stop', tangentMode: 'monotone' }),
  { posSigmaSec: 0.26, posZSigmaSec: 0.26, dirSigmaSec: 0.26, lensSigmaSec: 0.26 },
);

// ---------- 时刻（动作秒；钉进去以后画面秒 = 动作秒 + 8 帧） ----------
const THUMP = SHRIEK + 0.35; // 地面一震、地底一声心跳
// 「第四声」镜压到半秒（看片丙表 A：三人站着看声波圈 0.93 秒），收刀跟着提前；四段收刀本身不动（用户 12-04 第 8 条）
const CHIBURI = 2.8 - 8 / 60; // 甩刀（血振）起手 = 画面 2.800 秒（第 168 帧），紧接切进「收刀」镜
const CLICK = CHIBURI + 0.55; // 「咔」= 画面 3.350 秒（第 201 帧）；前 0.6 秒、后 0.45 秒死静（声音.ts）
const SHEATHE_CUT = CLICK + 0.1; // 咔后 6 帧就切地裂（看片丙表 A：原来咔后收着刀站 0.48 秒）
// 死静一完地就裂：「咔」那声按刻抽样落在画面 3.40 秒，死静到它后 0.45 秒，裂的那声得在这以后才不被掐掉（声音.ts）；
//   落在场尾半秒里，声音挪到下一场开头接着放；再过 0.21 秒破土（7-监守者钻出 段首后 0.08 秒）
const CRACK = CLICK + 0.52;
const HP_JUMP = SHRIEK + 0.3;
const HP_LAND = HP_JUMP + 0.4;
// 冷却到故事秒 49.59（= 这段 0.59）：他 0.6 落到门洞前那块上站定。落在羊毛上、垫羊毛都不出振动
const HOP_IN = arcMoveTimed(LI_START, LI0, 0.36, 0.6, 0.55);

// ---------- 李樱 ----------
const parryMove = parryDown(PARRY - 0.0917, -30, { holdFrames: 18 });
// 收刀合锷松手后的自然垂落收势：右手离柄右收、左手左外展避让鞘口与紫色刀柄，杜绝松手双腕互穿及刀柄穿掌
const SHEATHE_RELEASE_POSE = {
  ...liPoses.iaiLoose,
  pitch: -9,
  headPitch: -4,
  twist: 8,
  armR: 16,
  armRRoll: 6,
  elbowR: 26,
  armL: -16,
  armLRoll: -24,
  elbowL: 10,
};
// 完整四阶段拔刀剑收刀：甩刀（血振）→ 举弧找鞘口 → 沿鞘弧两段推刀入鞘 → 合锷「咔」+ 微回弹 → 松手鞘回腰（用户 12-04 第 8 条）
const sheathePlan = buildKatanaSheathePlan({
  chiburiStart: CHIBURI,
  click: CLICK,
  headYaw: -16,
  headPitch: 4,
  holdSec: 0.14,
  releaseSec: 0.28,
  endPose: SHEATHE_RELEASE_POSE,
});
// 收完刀不再往后纵进门洞：就站在接风矢那块羊毛上（交接 handoffB2.liYing），省下纵的那 0.6 秒（用户 12-05 第 3 条：前摇要快）
const liMove = moveTrack([HOP_IN]);
const liPos = (a: number): V3 => (a < HOP_IN.t0 ? LI_START : liMove.at(a));
const liAir = (t: number) => t > HOP_IN.t0 && t < HOP_IN.t1;
const breathe = (a: number) => Math.sin(a * 5.2) * 2.2;
// 段尾接 7-监守者钻出 头一帧：手虚搭刀柄，重心落在一条腿上（他知道不出声它就找不到人）
const liEndPose = { ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40, legR: 5, kneeR: 9, legL: -3, headYaw: 0, headPitch: 0, pitch: -2 };
// 落地：脚着地那一刻两腿还伸着去接地（前腿往前探、膝只弯 30 多度），着地以后 0.1 秒屈膝往下坐、上身往前压（缓冲），再 0.2 秒起成居合架势。
//   原来腾空里就蹲到底、着地那一帧已是最深的蹲（膝 125°），之后不动：看着一帧蹲下去（看片 12-05）。蹲到底膝封在 108°（方块腿过 110° 小腿埋进大腿，.agents/memory/画面/方块人姿势.md）
//   右手一直虚扣刀柄：同 poses.iaiReady 只往里收 18°（原来收 48°，右上臂插进身子 2.6 像素，姿势体检）；左手往外张着找平衡
const LAND_HAND = { armR: 22, armRRoll: 18, elbowR: 72, armL: 44, armLRoll: -48, elbowL: 20 };
const LAND_TOUCH = { pitch: -18, headPitch: 22, legR: 40, kneeR: 34, legL: 4, kneeL: 30, legRRoll: -4, legLRoll: -14, twist: 0, ...LAND_HAND };
const LAND_ABSORB = { pitch: -34, headPitch: 36, legR: 84, kneeR: 108, legL: 34, kneeL: 104, legRRoll: -4, legLRoll: -18, twist: -6, ...LAND_HAND };
const ABSORB = HOP_IN.t1 + 0.1;
const liTrack = poseTrack([
  { t: 0, pose: b6.liEndJoints },
  { t: 0.28, pose: { ...poses.iaiReady, headPitch: 14 }, ease: 'inOut' },
  { t: HOP_IN.t1, pose: LAND_TOUCH, ease: 'in' },
  { t: ABSORB, pose: LAND_ABSORB, ease: 'out' },
  { t: 0.9, pose: { ...poses.iaiReady, headPitch: 10 }, ease: 'inOut' },
  // 站定，压低重心等那一箭
  { t: 1.3, pose: { ...poses.iaiReady, headPitch: 12, pitch: -26, kneeR: 80 }, ease: 'inOut' },
  ...parryMove.keys,
  { t: SHRIEK + 0.2, pose: { ...poses.guard, armR: 44, armRRoll: 24, elbowR: 10, pitch: -18, headPitch: -6, headYaw: -30 }, ease: 'inOut' },
  ...sheathePlan.keys,
  // 松手垂落收势保持到切出「收刀」镜以后，再放成段尾手虚搭刀柄的站姿（地裂镜里他在画左远处），避免提前回拉双臂叠撞
  { t: CLICK + 0.5, pose: SHEATHE_RELEASE_POSE, ease: 'inOut' },
  { t: END_A, pose: liEndPose, ease: 'inOut' },
]);
const bladeAt = (a: number): BladeAim => {
  if (a < parryMove.keys[0].t) return sheathed;
  if (a < parryMove.end) return parryMove.blade!(a);
  if (a < CHIBURI - 0.09) return blade.low;
  if (a < CHIBURI) {
    const k = smoothstep01(win(a, CHIBURI - 0.09, CHIBURI));
    return { drawn: true, angle: lerp(blade.low.angle, 162, k), side: lerp(blade.low.side, 12, k) };
  }
  return sheathePlan.bladeAt(a);
};
// 一直对着垛柱顶的黄叛；切出「收刀」镜以后转向两个追兵中间裂开的地方（7-监守者钻出 头一帧的朝向）
const liYawRaw = (a: number) => (a < SHEATHE_CUT ? yawFromTo(liPos(a), HP_POST) : yawFromTo(LI0, handoffB2.wardenEmerge));
const liYaw = (a: number) => smoothYaw(liYawRaw, a);
// 纵那一下腿换成跳的（同 6-迫击炮 的 hopJoints：起跳、落地在腾空里缓过去），手上照关键帧（手按刀柄）
const liJoints = (a: number) => {
  const j = liTrack(a);
  const legs = hopJoints([{ t0: HOP_IN.t0, t1: HOP_IN.t1, side: 1 }], liTrack, a, { lean: -28 });
  if (!legs) return j;
  return { ...legs, armR: j.armR, armRRoll: j.armRRoll, armRYaw: j.armRYaw, elbowR: j.elbowR, armL: j.armL, armLRoll: j.armLRoll, elbowL: j.elbowL, twist: j.twist };
};
export const liYingAt = (a: number): LiYingState => {
  const j = liJoints(a);
  const still = a < HOP_IN.t0 - 0.1 || (a > HOP_IN.t1 + 0.3 && a < PARRY - 0.12) || a > CLICK + 0.5;
  // 喘气在段尾收掉：7-监守者钻出 头一帧他只有很慢的起伏
  const br = breathe(a) * (1 - smoothstep01(win(a, END_A - 0.3, END_A)));
  const pose = liftFeet({ ...placePose(still ? { ...j, pitch: (j.pitch ?? 0) + br } : j, liPos(a), liYaw(a)), ground: groundBlend(a, liAir) });
  return {
    pose,
    blade: bladeAt(a),
    sheathing: sheathePlan.timing,
    handL: a > HOP_IN.t1 - 0.14 && a < HOP_IN.t1 - 0.04 ? 'wool' : undefined,
    trail: [{ start: PARRY - 0.08, end: parryMove.end }, sheathePlan.trail],
  };
};
// 拔刀剑剑技：居合磕箭那一刀的斩击弧（刀尖三点用 刀位.ts 的 bladePoints，承-姿势.ts 的 strikeArc）。
//   切去「钉」那一刻正好淡完（三看乙 Y4：照默认 0.32 秒，「钉」头 3 帧画左还留一窄条蓝刀弧）：起扫在停顿前，停 6 帧、再走 KNOCK_TAIL 切镜
const parryArcWin = strikeWindow(parryMove);
const swordArts: SwordArt[] = [{ kind: 'arc', arc: strikeArc(liYingAt, ...parryArcWin, { intensity: 1, seed: 71, lifeSec: PARRY + PARRY_HOLD + KNOCK_TAIL - parryArcWin[0] }) }];

// ---------- 黄叛 ----------
const aimYaw = b6.windAim.yaw;
// 拉满瞄他：瞄点跟着他胸口（同 6-迫击炮，段缝接得上）；他在门洞前站定 0.3 秒以后瞄点正落在他胸口上，弓、风扇就是 6-迫击炮 的 windAim、windTip
const liChest = (a: number) => up(liPos(a), 1.2);
const hpAimAt = (a: number) => bowAimAt(HP_POST, trackPoint(liChest, a));
if (Math.abs(hpAimAt(RELEASE).yaw - aimYaw) > 1e-6 || dist3(hpAimAt(RELEASE).tip, b6.windTip) > 1e-6) throw new Error('6-第四声：放箭那一刻没瞄在 6-迫击炮 算的箭尖上');
// 先往外蹦出顶板沿（z 215 以南）再落，不擦着走道顶板
const hpJump = timedSpline([
  { t: HP_JUMP, p: HP_POST },
  { t: HP_JUMP + 0.12, p: g(-861.3, -43.4, 214.7) },
  { t: HP_JUMP + 0.22, p: g(-862.2, -44.4, 216.0) },
  { t: HP_LAND, p: HP_DOWN },
]);
// 地一裂被晃得往后退半步（到交接站位）
const HP_STEP = lineMove(HP_DOWN, handoffB2.huangPan, CRACK + 0.02, CRACK + 0.12, 'inOut');
const hpMove = moveTrack([{ t0: HP_JUMP, t1: HP_LAND, at: hpJump.at }, HP_STEP]);
if (HP_STEP.t1 > END_A) throw new Error('6-第四声：地裂退那半步在段尾还没退完，7-监守者钻出 头一帧要站在交接站位上');
const hpPos = (a: number): V3 => (a < HP_JUMP ? HP_POST : hpMove.at(a));
const crackAt = handoffB2.wardenEmerge;
// 放完箭：弓垂下、第四声一叫浑身一激灵、跳下垛柱；死静里低头盯着脚下，地一裂一晃、退半步；段尾接 7-监守者钻出 头一帧（绷着、头往下 24°）
const hpTrack = poseTrack([
  { t: RELEASE + 0.15, pose: { ...poses.tense, armL: 70, armLRoll: -6, elbowL: 10, armR: 40, armRRoll: 10, elbowR: 40 } },
  { t: SHRIEK, pose: { ...poses.tense, armL: 40, armLRoll: -10, elbowL: 20 }, ease: 'inOut' },
  { t: SHRIEK + 0.12, pose: { ...poses.recoil, ground: 1, legR: 20, kneeR: 30, legL: -10, kneeL: 24, headPitch: 20 }, ease: 'snap' },
  { t: HP_JUMP - 0.05, pose: { ...poses.tense, headPitch: -20, headYaw: 30 }, ease: 'inOut' },
  { t: HP_JUMP + 0.08, pose: { ...liPoses.spread, armL: 40 }, ease: 'out' },
  { t: HP_LAND, pose: { ...poses.tense, pitch: -22, headPitch: 16, legR: 48, kneeR: 70, legL: -12, kneeL: 46, armL: 30 }, ease: 'in' },
  { t: HP_LAND + 0.35, pose: { ...poses.tense, headPitch: -10, headYaw: 20 }, ease: 'out' },
  // 死静里低头盯着脚下（地底在动）
  { t: SHEATHE_CUT + 0.1, pose: { ...poses.tense, headPitch: -32, headYaw: 6 }, ease: 'inOut' },
  // 地一裂脚下一晃：膝一软、两臂往外张开找平衡（三看乙 Z2：让地裂带着两人站不稳）
  { t: CRACK + 0.05, pose: { ...poses.recoil, ground: 1, pitch: 16, headPitch: 8, armR: 46, armRRoll: -64, elbowR: 24, armL: 50, armLRoll: -66, elbowL: 26, legR: 28, kneeR: 48, legL: -14, kneeL: 40 }, ease: 'snap' },
  // 段尾 = 7-监守者钻出 头一帧的姿势（那边 placePose(poses.tense) + 这几项）
  { t: END_A, pose: { ...poses.tense, pitch: -8, headPitch: -24, headYaw: 0, armL: 34, armR: 28 }, ease: 'out' },
]);
export const huangPanAt = (a: number): HuangPanState => {
  const p = hpPos(a);
  if (a < RELEASE + 0.15) {
    // 拉满：弓前风扇越转越快，弓跟着他转，他站定以后不动；放的那一下两臂往后一弹
    const recoil = smoothstep01(win(a, RELEASE, RELEASE + 0.05)) * (1 - smoothstep01(win(a, RELEASE + 0.07, RELEASE + 0.15)));
    const aim = hpAimAt(Math.min(a, RELEASE));
    const pose = drawBowPose(p, aim.yaw, 0, aim.pitch, a < RELEASE ? 1 : 0.6);
    return { pose: { ...pose, armR: (pose.armR ?? 0) + 24 * recoil, pitch: 6 * recoil }, bowPull: a < RELEASE ? 1 : 0 };
  }
  return { pose: liftFeet({ ...placePose(hpTrack(a), p, hpYaw(a)), ground: groundBlend(a, (t) => t > HP_JUMP && t < HP_LAND) }), bowPull: 0 };
};
// 放完箭看他磕的那一点，第四声一叫扭头看两人中间那块地（转身慢半拍：smoothYaw）
const hpYawRaw = (a: number) => {
  if (a < RELEASE + 0.15) return hpAimAt(Math.min(a, RELEASE)).yaw;
  const p = hpPos(a);
  const look = a < SHRIEK ? P : crackAt;
  return a < HP_JUMP ? nearAngle(aimYaw, yawFromTo(p, look)) : a < HP_LAND ? nearAngle(aimYaw, yawFromTo(HP_DOWN, crackAt)) : yawFromTo(p, look);
};
const hpYaw = (a: number) => smoothYaw(hpYawRaw, a, 0.3);

// ---------- 刘心忠（第四声以前一步不挪；地一裂一晃、往后撤小半步到交接站位） ----------
// 退是迈步不是跳：离地会被声音那一路认成起跳，多出一声起跳声，后面各段起跳声的种子跟着错位
const LIU_STEP = lineMove(LIU0, handoffB2.liuXinzhong, CRACK + 0.02, CRACK + 0.12, 'inOut');
const liuMove = moveTrack([LIU_STEP]);
const liuPos = (a: number): V3 => (a < LIU_STEP.t0 ? LIU0 : liuMove.at(a));
// 接 6-迫击炮 拿杖指着他、跟着他转；他站定，杖往前一递（等着黄叛那一箭）
const liuTrack = poseTrack([
  // 6-迫击炮 的关节表里 ground 还是炸自己崩上天那会儿的 0（那边由 groundBlend 盖成 1），这里站着：写死 1
  { t: 0, pose: { ...b6.liuEndJoints, ground: 1 } },
  { t: 0.5, pose: { ...liuPoses.summonThrust, pitch: -10, armR: 102, headPitch: 6 }, ease: 'inOut' },
  { t: 0.95, pose: { ...liuPoses.summonThrust, pitch: -10, armR: 102, headPitch: 6 } },
  { t: 1.08, pose: { ...liuPoses.summonThrust, pitch: -18, armR: 112, headPitch: 2 }, ease: 'snap' },
  { t: RELEASE, pose: { ...liuPoses.summonThrust, pitch: -16, armR: 110, headPitch: 4 }, ease: 'inOut' },
  { t: PARRY + 0.08, pose: { ...liuPoses.flinch, ground: 1 }, ease: 'snap' },
  { t: SHRIEK - 0.02, pose: { ...liuPoses.tense, headPitch: -30 }, ease: 'inOut' },
  { t: SHRIEK + 0.1, pose: { ...liuPoses.flinch, ground: 1, headPitch: 10 }, ease: 'snap' },
  { t: 3.0, pose: { ...liuPoses.tense, headYaw: -30 }, ease: 'inOut' },
  // 死静里低头看脚下
  { t: SHEATHE_CUT + 0.1, pose: { ...liuPoses.tense, headPitch: -34 }, ease: 'inOut' },
  // 地一裂一晃，左手往外一张找平衡、杖往地上一拄
  { t: CRACK + 0.05, pose: { ...liuPoses.flinch, ground: 1, pitch: 14, headPitch: -2, armL: 48, armLRoll: -62, elbowL: 24 }, ease: 'snap' },
  // 段尾 = 7-监守者钻出 头一帧的姿势（那边 placePose(poses.tense) + 这几项）
  { t: END_A, pose: { ...poses.tense, pitch: -6, headPitch: -22, headYaw: 0, armR: 48, elbowR: 52 }, ease: 'out' },
]);
// 磕之前盯着他，磕的那一下看箭钉的地方，叫完看垛柱上的黄叛，死静里看脚下裂开的地方（转身慢半拍）
const liuYawRaw = (a: number) => yawFromTo(liuPos(a), a < PARRY ? liPos(a) : a < SHRIEK + 0.2 ? NAIL : a < SHEATHE_CUT ? HP_POST : crackAt);
export const liuAt = (a: number): LiuState => ({ pose: liftFeet(placePose(liuTrack(a), liuPos(a), smoothYaw(liuYawRaw, a, 0.2)), 1.95) });

/** 护盾在 6-迫击炮 碎了：往下几段（旧 7-监守者钻出、7-借刀 引的）一直不画 */
export const shieldAt = (a: number): ShieldState => ({ at: LIU0, dir: [1, 0, 0], sec: a, fade: 0 });

// ---------- 箭（放到刀碰上那一刻风扇画；磕出去到钉进去这里画） ----------
const arrowsAt = (a: number): ArrowState[] => {
  const out: ArrowState[] = [...b6.stuckArrows06];
  if (a >= PARRY && a < IMPACT) out.push({ p: lerpV(P, NAIL, (a - PARRY) / (IMPACT - PARRY)) as V3, dir: outDir, spin: (a - PARRY) * 40 });
  else if (a >= IMPACT) {
    // 钉进去箭杆抖几下
    const wob = Math.exp(-(a - IMPACT) / 0.18) * Math.sin((a - IMPACT) * 70) * 0.12;
    out.push({ p: NAIL, dir: norm3(add3(outDir, [wob, -wob * 0.5, 0])) });
  }
  return out;
};
const bowFans = (a: number): readonly BowFanSpec[] => {
  const vis = 1 - smoothstep01(win(a, RELEASE + 0.05, RELEASE + 0.35));
  if (vis <= 0) return [];
  // 放箭前风扇跟着弓转（放的那一刻正好在 windTip、对着他胸口）
  const f = a < RELEASE ? hpAimAt(a) : { tip: b6.windTip, dir: inDir };
  return [{ tip: f.tip, dir: f.dir, spinStart: b6.windArrow.spinStart, windStop: b6.windArrow.windStop, seed: b6.windArrow.seed, visibility: vis, hitAt: P, arrowSpeed: WIND_V }];
};

// ---------- 停顿、打中 ----------
const stops: HitStop[] = [{ t: PARRY, hold: PARRY_HOLD }, { t: IMPACT, hold: PIN_HOLD }];
export const endA = END_A;
// 刀根、刀尖（近似：画面里按骨架求，这里取右手前伸、往右下斜的刀身，火星沿刀刃一溜够用）
const liRight: V3 = (() => {
  const y = (yawFromTo(LI0, HP_POST) * Math.PI) / 180;
  return [Math.cos(y), Math.sin(y), 0];
})();
const bladeRoot = add3(add3(aim, scale3(flat(inDir), -0.45)), scale3(liRight, 0.25));
const bladeTip = add3(bladeRoot, scale3(norm3(add3(scale3(liRight, -0.7), [0, 0, 0.6])), 1.0));
const QUAKE_LOOK = { flash: 0, sparkScale: 0, light: { scale: 0 } };
const SHRIEKER_FOOT: V3 = [SHRIEKER_TOP[0], SHRIEKER_TOP[1], b6.standoff.liu[2]];
// 叫的冲击环从尖啸体脚下起、晚 2 帧（三看乙 Z2：从顶上起读成一个透明玻璃泡，又和钉进去的青闪叠在一起），亮边加亮
const SHRIEK_RING = SHRIEK + fr(2);
const hits: HitEvent[] = [
  { t: RELEASE, at: b6.windTip, kind: 'boom', strength: 1.0, dir: inDir }, // 风矢出弦：气流锥、冲击环
  // 全场最重的一下（终结档：反色帧、屏幕裂纹）；不给 arrowVel：箭不让画面打着转弹飞，这里画它直直钉进感测体。
  //   不出反色帧：全片只留 7-碎盾 一拳碎盾那一处整屏反色（闪烁检测把两处都报成整帧闪，协调人 12-05 定只留最重的一处）；
  //   裂纹到切去「钉」那一刻收掉，不跨过切镜留在感测体上
  { t: PARRY, at: P, kind: 'parry', strength: 2.6, dir: inDir, blade: { root: bladeRoot, tip: bladeTip }, look: { invertFrames: [], cracksSec: PARRY_HOLD + KNOCK_TAIL } },
  { t: IMPACT, at: NAIL, kind: 'impale', strength: 2.2, dir: outDir }, // 钉进感测体：幽匿青的闪光、火星、碎渣
  // 第四声：尖啸体脚下一圈扭曲、震屏，亮边看得见的冲击环（复看乙 S2：原来只有扭曲，看不出冲击）；跑到 5 格：
  //   「钉」停住那一框离尖啸体四五格，跑 8 格的球一出来就罩满画面、环转眼出画，5 格的环在画里扫一圈（三看乙 Z2）；
  //   不停折射球、从脚下一小圈起（承组四轮：默认先停 2 帧、半径 1.75 格的球，头两帧读成一个透明泡）
  { t: SHRIEK_RING, at: SHRIEKER_FOOT, kind: 'boom', strength: 2.0, look: { ring: { radius: 5, rim: 0.8, sphereSec: 0, sphereFrac: 0.12 } } },
  // 地底下的两震（叫完一震、死静一完地裂）：不是砸出来的，不出白闪、火星、灯，分量靠震屏、碎屑、地上的裂纹和尘浪（复看乙 M4：原来地上冒白火星）。
  //   原来还有第二震、张望，看片丙表 A 砍掉（重复第一震）：地裂这一下直接接破土；扭曲泡交给下面 env 的落地那份，这里不再叠一个
  //   声音走地底震（sound: 'quake'）：落地那套有人摔下来的重摔声，这里底下没人落地
  { t: THUMP, at: crackAt, kind: 'land', strength: 1.4, dir: [0, 0, -1], look: { ...QUAKE_LOOK, shock: 0 }, sound: 'quake' }, // 地面一震
  { t: CRACK, at: crackAt, kind: 'land', strength: 1.7, dir: [0, 0, -1], look: { ...QUAKE_LOOK, shock: 0 }, sound: 'quake' },
];

// 环境交互：第四声一叫尖啸体脚下一圈尘浪贴地推出去（不碎方块、不配声），箭钉进感测体崩起冲击尘浪与碎渣（绝不伤感测体/尖啸体）；
//   地裂三震关掉 2D 黑色贴纸裂纹线（cracks: false），改由下方 pressedBlocks + breaks 真实压斜方块与边缘震塌表现大地撕裂
const env: EnvDef[] = [
  // 箭钉进感测体：冲击碎渣与尘浪飞溅（gust 不碎方块、不叠额外声，零损伤第四声感测体/尖啸体）
  { kind: 'gust', t: IMPACT, at: NAIL, dir: outDir, strength: 1.6, seed: 741 },
  // 尘浪加大（三看乙 Z2：地上看不出一圈冲击）
  { kind: 'gust', t: SHRIEK, at: SHRIEKER_FOOT, dir: flat(sub3(PIN_STOP, SHRIEKER_FOOT)), strength: 2.6, seed: 736 },
  // 两震各在两人中间扬尘、崩起扩大版碎渣与震屏，地裂那下更凶；cracks: false 淘汰 2D 黑线贴纸，地裂视觉由 pressedBlocks + breaks 承接
  //   和上面同一刻同一处的打中算同一下，声音只跟打中那份（声音.ts 的 echoesHit）
  { kind: 'landing', t: THUMP, at: crackAt, strength: 1.2, crater: false, cracks: false, seed: 737 },
  { kind: 'landing', t: CRACK, at: crackAt, strength: 2.6, crater: false, cracks: false, seed: 738 },
  { kind: 'gust', t: CRACK, at: crackAt, dir: flat(sub3(HP_DOWN, crackAt)), strength: 2.2, seed: 742 },
  { kind: 'gust', t: CRACK, at: crackAt, dir: flat(sub3(LIU0, crackAt)), strength: 2.2, seed: 743 },
  { kind: 'landing', t: HP_LAND, at: HP_DOWN, strength: 1.3, seed: 731 },
  { kind: 'steps', t: HP_STEP.t1 - 0.04, steps: [{ t: HP_STEP.t1 - 0.04, at: handoffB2.huangPan, dir: flat(sub3(handoffB2.huangPan, HP_DOWN)) }], by: '人', seed: 732 },
  { kind: 'steps', t: LIU_STEP.t1 - 0.03, steps: [{ t: LIU_STEP.t1 - 0.03, at: handoffB2.liuXinzhong, dir: flat(sub3(handoffB2.liuXinzhong, LIU0)) }], by: '人', seed: 733 },
];
// 第四声地裂两震（THUMP → CRACK）：收敛裂口压斜高度与楔块数，避让刘心忠/黄叛站位及探退路径、
// 第四声尖啸体/感测体承托与南侧/西南机位视廊（防止压斜块高耸成墙活埋刘心忠并跨四段挡死 7-监守者钻出、7-借刀 的监守者），
// 外圈震感由 surfaceOnly 原版 destroy_stage 表面裂纹 + 裂口北侧塌坑碎岩 + 幽匿碎屑与尘浪完整承接
const QUAKE_EXCLUDE: readonly V3[] = [
  // 第四声尖啸体/感测体承托与前景羊毛下方
  [-869, -52, 218],
  [-868, -52, 218],
  [-863, -52, 218],
  // 刘心忠站位与探退路径（-865.6..-864.8, 218.8..219.35）及西侧视廊
  [-868, -52, 219],
  [-868, -52, 220],
  [-867, -52, 218],
  [-867, -52, 219],
  [-867, -52, 220],
  [-867, -52, 221],
  [-866, -52, 218],
  [-865, -52, 218],
  [-864, -52, 218],
  // 黄叛站位与两段退步路径（-863.0..-862.6, 216.4..217.2）及监守者钻出脚心旁易被 SAT 挤高的夹缝格
  [-865, -52, 216],
  [-864, -52, 216],
  [-864, -52, 217],
  [-863, -52, 216],
  [-863, -52, 217],
  [-862, -52, 216],
  [-862, -52, 217],
  [-862, -52, 218],
  [-861, -52, 216],
  [-861, -52, 217],
  [-861, -52, 218],
  // 南侧机位视廊（x=-866..-862, z=219..223），确保 6-第四声 / 7-监守者钻出 / 7-借刀 四段全程视廊净空
  ...[219, 220, 221, 222, 223].flatMap((gz): V3[] => [-866, -865, -864, -863, -862].map((gx): V3 => [gx, -52, gz])),
];
const pressedBlocks: PressedBlockDef[] = [
  {
    t: THUMP,
    at: crackAt,
    radius: 1.5,
    crackRadius: 3.1,
    strength: 1.1,
    keepCenterStandable: true,
    popSec: 0.14,
    tiltRangeDeg: [8, 18],
    reliefScale: 0.36,
    crackStageRange: [3, 6],
    wedgeCount: 0,
    excludeCells: QUAKE_EXCLUDE,
    seed: 751,
  },
  // 地裂这一下合了原来的第二震（看片丙表 A）：裂口一下子拱到原来第三震的大小
  {
    t: CRACK,
    at: crackAt,
    radius: 2.8,
    crackRadius: 6.2,
    strength: 1.5,
    keepCenterStandable: true,
    popSec: 0.12,
    tiltRangeDeg: [10, 22],
    reliefScale: 0.4,
    crackStageRange: [6, 9],
    wedgeCount: 0,
    excludeCells: QUAKE_EXCLUDE,
    seed: 752,
  },
  // 北墙根西北侧背景空地低压斜地砖（位于人物与监守者身后最远端，零遮挡却补齐地裂立体质感）
  {
    t: CRACK,
    at: g(-866.8, -51.0, 215.5),
    radius: 1.9,
    crackRadius: 3.0,
    strength: 1.2,
    keepCenterStandable: true,
    popSec: 0.15,
    tiltRangeDeg: [8, 16],
    reliefScale: 0.32,
    crackStageRange: [5, 8],
    wedgeCount: 0,
    excludeCells: QUAKE_EXCLUDE,
    seed: 756,
  },
  // 广域表面裂纹补层：让平地避让区同样布满随三震扩散的原版 destroy_stage 龟裂，震感十足却零砖墙抬升
  {
    t: CRACK,
    at: crackAt,
    radius: 2.6,
    crackRadius: 6.4,
    surfaceOnly: true,
    crackStageRange: [5, 9],
    seed: 754,
  },
];
// 地裂背景边缘震塌 + rimTilt 压斜翘块 + 扩大版真实深板岩飞石（精准放在裂口正北偏东非站立空地，绝不挖空两人脚底与 7-碎盾 监守者站位 (-867,-52,216)）
const breaks: BreakDef[] = [
  {
    t: CRACK,
    kind: 'sphere',
    center: g(-863.4, -51.6, 213.8),
    radius: 1.5,
    verticalScale: 0.48,
    scaleMode: 'mountain',
    jitter: 0.3,
    ragged: 0.42,
    maxDebris: 80,
    chips: 360,
    particles: 900,
    rimTilt: { width: 1.8, maxDeg: 30, maxLift: 0.45, density: 0.7, maxCount: 38 },
    seed: 745,
  },
];
// 追箭钉进感测体（PARRY → IMPACT）：为高速箭矢挂冰青马赫破风锥、3D 流线与动能缎带（小尺寸适配近距 pinCam，不穿镜头不挡感测体）
const speedDashes: SpeedDashSpec[] = [
  {
    t0: PARRY,
    t1: IMPACT,
    posAt: arrowFlight,
    style: 'wind',
    minSpeed: 15,
    fullSpeed: 40,
    cone: { radius: 0.52, length: 2.1, lead: 0.35, rings: 2, opacity: 0.9 },
    streaks: { count: 24, radiusRange: [0.35, 1.3], length: 0.85, width: 0.015, alpha: 0.9 },
    ribbon: { lengthSec: 0.08, width: 0.16, opacity: 0.95 },
    seed: 761,
  },
];
// 满风矢出弦 + 居合磕箭（全场最亮）定向推冲气环
const boostRings: BoostRingDef[] = [
  { t: RELEASE, at: b6.windTip, dir: inDir, radius: 2.6, rings: 2, style: 'wind', intensity: 0.6, seed: 762 },
  { t: PARRY, at: P, dir: outDir, radius: 3.6, rings: 2, style: 'wind', intensity: 0.82, seed: 763 },
];

// ---------- 振动：放箭（离连着尖啸体的感测体都超过 8 格）、箭钉进感测体（第四声）；叫完的动静都在新冷却里 ----------
const vibSources = [
  { t: RELEASE, at: b6.windTip, byPlayer: true, what: '黄叛放风矢' },
  { t: IMPACT, at: NAIL, byPlayer: true, what: '风矢钉进感测体' },
  { t: HP_LAND, at: HP_DOWN, byPlayer: true, what: '黄叛跳下垛柱', onBlock: true },
  ...env.flatMap((e) => (e.kind === 'steps' ? e.steps.map((st) => ({ t: st.t, at: st.at, byPlayer: true, what: '退半步', onBlock: true })) : [])),
];
/** 这一段的动静（动作秒），核对脚本拿去照原版另推 */
export const vibrationSources = vibSources;
/** 到本段为止放着的羊毛（故事秒） */
// 门洞前那块（冷却一过他纵上去前一刻垫的）；原来收刀后往后纵进门洞口再垫一块，12-05 砍掉了
const woolPlaced = [{ t: HOP_IN.t1 - 0.07, cell: b6.LI_PARRY_CELL }];
export const woolSpans07 = woolSpans(key, stops, woolPlaced, [], b6.woolSpans06);
const vib = segmentVibrations(key, stops, vibSources, b6.vibState, woolAtOf(woolSpans07));
export const vibState = vib.state;
{
  const s = vib.shriekStories;
  if (s.length !== 1 || s[0].warning !== 4 || s[0].shrieker.join() !== SHRIEKERS.north.join()) throw new Error(`6-第四声：应只有北边尖啸体叫第四声，算出来 ${JSON.stringify(s)}`);
  if (Math.abs(s[0].story - handoffB2.fourthShriekStory) > 1 / 120) throw new Error(`6-第四声：第四声在故事秒 ${s[0].story.toFixed(3)}，交接是 ${handoffB2.fourthShriekStory}`);
}

// ---------- 镜头 ----------
// 他看见：接 6-迫击炮 段尾他往右下那一瞟，看的是刘心忠脚边那只感测体（复看乙 S1：原来这 0.36 秒是他站在旧羊毛上干等）。
//   西南边抬高往下看五十几度、退远拿 60mm 收紧：感测体占画宽三成多在正中，尖啸体在左下角、刘心忠的脚在右上角
//   （三看乙 Z1：原来顺着他视线平着看，感测体后头两格那块白羊毛 [-866, -51, 217] 正压在画中间、感测体缩在左下角；
//   那块羊毛从西、西南平着看怎么都叠在感测体后头，西北看又近又大，只有抬高收紧把它推出画顶，只剩上沿一条）
const POV_AT = g(-867.6, -50.7, 218.55);
const POV_FROM0 = g(-870.6, -45.15, 220.73);
const POV_FROM1 = g(-870.4, -45.4, 220.58);
const shots: ShotDef[] = [
  { name: '他看见', t0: -1, t1: HOP_IN.t0, cam: dollyShot(0, HOP_IN.t0, { pos: POV_FROM0, tgt: POV_AT, lens: 60 }, { pos: POV_FROM1, tgt: POV_AT, lens: 60 }) },
  // 定：门洞前东南边，冷却一过他从画左纵进来落在门洞前那块上，手按刀柄站定、压低，眼睛盯着垛柱顶（推近；光滑平滑看点消除 12,351°/s² 尖峰）
  { name: '定', t0: HOP_IN.t0, t1: 1.12, cam: smoothShot(HOP_IN.t0, 1.12, (a) => {
    const k = smootherstep01(win(a, HOP_IN.t1, 1.12));
    return { pos: lerpV(g(-870.9, -48.75, 216.2), g(-871.5, -48.7, 215.75), k) as V3, tgt: lerpV(up(liPos(softMax(a, HOP_IN.t0 + 0.12, 0.08)), 1.3), up(LI0, 1.5), smootherstep01(win(a, HOP_IN.t0, HOP_IN.t1 + 0.12))) as V3, lens: lerp(22, 26, k) };
  }, { posSigmaSec: 0.09, dirSigmaSec: 0.16, lensSigmaSec: 0.09 }) },
  // 放：黄叛南边侧面，拉满、鼓风机呼呼转，放——气流锥、冲击环
  { name: '放', t0: 1.12, t1: PARRY - 0.03, cam: dollyShot(1.12, PARRY, { pos: g(-860.2, -42.4, 216.6), tgt: g(-861.2, -42.6, 213.6), lens: 22 }, { pos: g(-860.4, -42.5, 216.4), tgt: g(-862.4, -42.8, 213.8), lens: 22 }) },
  // 磕：他西南边近景，居合出刀接住，停 6 帧（反色两帧），箭被压着往前下方磕出去
  { name: '磕', t0: PARRY - 0.03, t1: PARRY + KNOCK_TAIL, cam: dollyShot(PARRY - 0.03, PARRY + KNOCK_TAIL, { pos: g(-875.6, -48.6, 217.2), tgt: lerpV(P, up(LI0, 1.3), 0.4) as V3, lens: 22 }, { pos: g(-875.6, -48.6, 217.2), tgt: lerpV(P, up(LI0, 1.3), 0.4) as V3, lens: 22 }) },
  // 钉：镜头贴在箭的右边跟着飞过去（箭一直在画面左中），到感测体跟前一刹停住、钉进去停 2 帧；停在感测体、尖啸体、刘心忠的脚同框的地方，
  //   贴着尖啸体再看半秒：第四声的环从画面里冒出来
  { name: '钉', t0: PARRY + KNOCK_TAIL, t1: HOLD_END, cam: pinCam },
  // 第四声：从贴地那一框往后往上退两格，最大的声波环（最上面那圈占画宽三成多）、尖啸体脚下一圈尘浪，黑下来，地面一震；
  //   尖啸体在画左、刘心忠在中间偏右，黄叛从画右跳下垛柱（复看乙 S2：原来拉成全场，环只剩画宽一成）
  { name: '第四声', t0: HOLD_END, t1: CHIBURI - 0.01, cam: dollyShot(HOLD_END, CHIBURI - 0.01, PIN_HOLD_CAM, { pos: g(-866.5, -48.2, 224.8), tgt: g(-867.2, -48.6, 218.2), lens: 18 }) },
  // 收刀：正前微偏右近中景（22° 偏角 + 23→25mm 丝滑慢推，头顶护目镜留足空间、无遮挡看清甩刀→找鞘口→沿弧推入→合锷「咔」→鞘回腰全套动作）
  { name: '收刀', t0: CHIBURI - 0.01, t1: SHEATHE_CUT, cam: dollyShot(CHIBURI - 0.01, SHEATHE_CUT, { pos: g(-870.95, -48.92, 215.5), tgt: up(LI0, 1.07), lens: 23 }, { pos: g(-871.1, -48.95, 215.4), tgt: up(LI0, 1.03), lens: 25 }) },
  // 地裂：裂口东南偏南、离地两格半，看点在两人腰高（和 7-监守者钻出 头一镜同在两人连线的东南侧，不越轴：刘心忠在画左、黄叛在画右），
  //   两个追兵一左一右，死静里低头看脚下，死静一完中间裂开、碎屑尘浪往外扑，两人一晃、往后退半步，接破土。
  //   三看乙 Z2：原来东南边四格多高往下看，碎屑衬在同色的地上看不出在跳，要压到离地 1.5 格；可黄叛正南一格多就是 [-863, -51, 218] 那块羊毛，
  //   离地两格以下他整个人躲在羊毛后头，离地两格半露到膝盖（裂口在羊毛左边，不挡）
  // debrisCap：扩大版地裂震塌碎块贴近镜头时上限 0.13 防止糊屏，同时保留中景大块落石压迫感
  { name: '地裂', t0: SHEATHE_CUT, t1: 99, debrisCap: 0.13, cam: dollyShot(SHEATHE_CUT, endA, { pos: g(-862.2, -48.3, 222.9), tgt: g(-863.9, -50.0, 217.3), lens: 18 }, { pos: g(-862.35, -48.35, 222.65), tgt: g(-863.9, -49.95, 217.3), lens: 18 }) },
];

// 地裂那一镜黄叛背着光（三看乙 Z2：黄叛小且暗，张望读不出）：他身前（朝裂口、朝镜头那边）胸口高挂一盏弱冷光，跟着他退
const FILL_FROM = SHEATHE_CUT;
const fx = (t: number): ScreenFx => {
  const a = actionTime(t - s0, stops);
  if (a < FILL_FROM - 0.05) return {};
  const p = hpPos(a);
  const k = smoothstep01(win(a, FILL_FROM - 0.05, FILL_FROM + 0.1));
  return { lights: [{ at: add3(up(p, 1.5), add3(scale3(flat(sub3(crackAt, p)), 0.7), [0, -0.6, 0])), color: '#cfe8ff', intensity: 2.6 * k, distance: 3.2, decay: 1.6 }] };
};

export const times = { RELEASE, PARRY, IMPACT, SHRIEK, CHIBURI, CLICK, CRACK, endA };

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  arrows: arrowsAt,
  bowFans,
  swordArts,
  env,
  breaks,
  pressedBlocks,
  speedDashes,
  boostRings,
  shots,
  stops,
  hits,
  pulses: vib.pulses,
  // 第四声：全场最大的一声（看片乙：原版环最大 0.85 格，拉成全场只剩几十像素；复看乙 S2：放大了还是半透明不发光，暗场里看不出），环发光
  shrieks: vib.shrieks.map((x) => ({ ...x, ringScale: 4, ringRise: 1.6, ringGlow: 1.8 })),
  wool: woolPlaced,
  // 幽匿碎屑不受光，原版 0.6 的颜色在暗场里近乎纯黑方片（看片乙），这里提亮
  // 加量（复看乙 M4：原来暗场里几乎看不见），地又一震再跳一阵；再提亮、加量（三看乙 Z2：和地面同色，原尺寸看不出在跳）
  crumbs: [{ t: CRACK, at: crackAt, durationSec: endA - CRACK + 0.2, shade: 4, perTick: 90 }],
  fx,
};

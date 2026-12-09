// 6-追兵落城（起 2，4.55 秒，第三版）：闹。黄叛、刘心忠从 185 米的竖井砸进城心东院（6-追进竖井 末帧两人刚跳进井），第一声；黄叛一跃砸上门框底梁、望见 370 米外的李樱、搭箭拉满。
// 不说话。分镜见 剧本.md「6-追兵落城」；下面是实际落的坐标、秒和改动的原因。纯函数。
// 用户 12-05（看发布版 769 附近）：没特效的跃上门框、望、拉弓占的时间比有特效的长很多；不许快进慢放，靠分镜分：上梁一镜只拍他冲上来砸上梁（跳本身改快），
//   望改主观镜头 0.2 秒推到 600 mm，搭箭一镜 0.3 秒一口气拉满（鼓风机挪到 6-风矢借道 头上化出来）
// - 东院是 x −711～−706 一条 6 格宽的南北走廊（两边墙芯是羊毛），竖井底那一列 (−710, 240) 四周是 6-举锤砸穿 砸出来的坑（边城砸地/震地.tsx）。
// - 第一声照原版的刻：黄叛落地（hit_ground）在 (−709.5, −50, 239.5)，6.7 格外的感测体 (−707, −50, 233) 6 刻后亮（剧本的「六七米外」），
//   它的触须咔嗒 5.1 格到尖啸体 (−708, −50, 228)，5 刻后尖啸——落地后 0.55 秒就叫，所以「砸地」一镜只到落地后半秒（剧本 1.0～2.0 压成 1.0～1.5），
//   刘心忠「从火光里飘落」挪到尖啸之后单给一镜。他的炮炸在 (−707.8, −50, 243)，离感测体 9.4 格，原版听不见，不另亮。
// - 黄叛起跳上门框底梁 [−720, −34, 235]：竖直 16 米、水平 10.8 米。要越过走廊西墙（x −712 墙顶 y −44，落点西边 1.5 米）再越过梁底下那堵 5 格宽的墙
//   （x −716 顶 −42、x −718 顶 −35），抛物线最平也要 g·T² ≈ 74（g 32 时 1.52 秒，最高点比梁高 2.7 米）。现在用 g·T² = 77.4 那条（最高点比梁高 3.3 米，略冲过头再砸下来），
//   12-05 由 1.1 秒（起爆样条）压到 0.55 秒：同一条抛物线，离地 101 米/秒、到顶 20、砸上梁 41 米/秒。
//   起跳那一脚感测体又亮一下（冷却过了），尖啸体还在叫的 90 刻里、10 秒的警告冷却里，不叫。
// - 李樱这时站在兵营东墙沿上（6-古城无声 末尾跨上去的），从梁上看过去 370 米没有挡（起-核对 量过视线）。
import type { V3 } from '@engine/core/坐标.ts';
import { liuStaffMuzzle } from './杖头.ts';
import { lerp, rad, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { drawBowPose, liuHeight } from '../../../../角色/追兵姿势.ts';
import { onGround } from '@库/角色/着地.ts';
import { jumpTakeoff, landAbsorb, landHero, legsTo } from '../动作/跑跳.ts';
import { applyMove, f, settles } from '../动作/招式.ts';
import { add3, bump, dist3, lerpV, mixJoints, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { dollyShot, glideShot, smoothShot } from '../动作/镜头.ts';
import { full, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { cellMid, spots } from '../地点.ts';
import { segmentSpans, storyAt } from '../时钟.ts';
import { flyHoming } from '@库/特效/追踪弹道.ts';
import { DUST_LIT, fallingPuffs, motesAt, PEBBLE_LIT, planMotes } from './落灰.ts';
import type { Beat, BlockPos, HuangPanState, LiuState, ScreenFx } from './类型.ts';
import { wallFeet } from './01-古城无声.ts';
import { bowTip } from './风矢.ts';
import { footfalls, hold, leap, sprint, styled, track } from './起-走位.ts';
import { moverPose } from './起-姿势.ts';
import { sensorPulses } from './起-振动.ts';

const key = '6-追兵落城';
const hpLand = G4(-709.5, -50, 239.5);
/** 落地后站的地方：脚底那格不碎（崩碎计划的球按格心带抖动挑格，一个球放在脚下会连下面一层带走），碎的是四周一圈 */
const hpPit = hpLand;
/** 刘心忠落点：竖井底四周是 6-举锤砸穿 砸出来的坑（脚底 −51 的格东一块西一块），落在坑外那一格 */
const liuLand = G4(-707.5, -50, 244.5);
/** 他那一炮炸在落点南边 5.1 米（爆墙级：半径 4.5 格的坑轰开走廊南半边地板与东西两墙脚，同时精确避开刘心忠落点 [-708,-51,244] 与黄叛落点/pressedBlocks，不悬空、不扰动第一声尖啸链） */
const blastAt = G4(-707.5, -50, 249.6);
const beamFeet = G4(-719.5, -34, 235.5);
/** 李樱这时站的地方（兵营东墙沿） */
export const liYingFar = wallFeet;
/** 黄叛竖井坠落爆发速度 96 m/s（80–105 m/s 级）；刘心忠保持 60 m/s 沿原迫击炮刹落时序不扰动第一声尖啸链 */
const HP_FALL_V = 96;
const FALL_V = 60;
const ceilingZ = G4(-710, -6, 240)[2];

// ---------- 时刻（段内动作秒） ----------
const HP_LAND = 1.0;
const LAND_HOLD = 0.1; // 6 帧
const sensorCell: BlockPos = [-707, -50, 233];
const shrieker = spots.shaft.shrieker;
const sensorOn = HP_LAND + Math.floor(dist3(hpLand, cellMid(sensorCell))) / 20;
const shriekT = sensorOn + Math.floor(dist3(cellMid(sensorCell), cellMid(shrieker))) / 20;
// 刘心忠晚 0.25 秒（离地 15 米时黄叛落地）；离地 20 米时往脚下甩一炮（炮 50 米/秒 + 他自己 60），炸在他落点，借爆炸刹住、再慢慢飘下来
const LIU_LAG = 0.25;
const mortarT = HP_LAND + LIU_LAG - 20 / FALL_V;
const blastT = mortarT + 20 / (FALL_V + 50);
const brakeEnd = blastT + 0.12;
const liuZ = (t: number) => liuLand[2] + FALL_V * (HP_LAND + LIU_LAG - t);
const brakeTop = liuZ(blastT) - (FALL_V / 2) * (brakeEnd - blastT); // 匀减速到 0
// 飘落：爆炸的热气托着，比自由落体慢。6（12-03 由 9 改 4 给第一声那一镜留叫后 1 秒，看片甲 12-03 #5）：12-05 压站桩，第一声那一镜留到叫后 0.85 秒，
//   他还得在那之后飘 0.17 秒（「飘落」那一镜拍得到落地），4 落得太慢、拖节奏（看片甲 12-05 S3）
const FLOAT_G = 6;
const liuDown = brakeEnd + Math.sqrt((2 * (brakeTop - liuLand[2])) / FLOAT_G);
// 12-05 压站桩、前摇（看片甲 12-05 S2、S3，用户「画面节奏慢会导致观众乏味」）：落地到起跳 3.0 → 2.2 秒，不屑和抬头并成一个 0.4 秒的动作
const HP_JUMP = 3.2;
/** 起跳到砸上梁：同一条抛物线（g·T² 同原来的 g 64、1.1 秒，越墙越塔的余量不变），0.55 秒 */
const LEAP_T = 0.55;
const LEAP_G = (64 * 1.1 ** 2) / LEAP_T ** 2;
const BEAM_LAND = HP_JUMP + LEAP_T;
/** 段尾（动作秒）：段长减落地那一停 */
const END = segmentSpans[key].end - segmentSpans[key].start - LAND_HOLD;
// 上梁以后三镜（用户 12-05：时间靠分镜分，不靠快进慢放）：上梁拍到砸上梁后 0.1 秒（蹲住卸力、头一抬往西盯）→ 望（主观 0.3 秒：0.2 秒从 35 推到 600 mm、稳 0.1 秒）
//   → 搭箭（0.3 秒：抽箭、搭箭、一口气拉满，段尾）。段长（时钟.ts）照这三镜定
const POV_SEC = 0.3;
const DRAW_SEC = 0.3;
if (Math.abs(BEAM_LAND + 0.1 + POV_SEC + DRAW_SEC - END) > 1e-6) throw new Error(`6-追兵落城：段长和上梁、望、搭箭三镜对不上（段尾动作秒 ${END}）`);
export const times = {
  hpLand: HP_LAND,
  mortar: mortarT,
  blast: blastT,
  sensorOn,
  shriek: shriekT,
  liuDown,
  hpRise: 2.28,
  hpScoff: 2.67,
  hpLookUp: 2.87,
  hpCrouch: 3.0,
  hpJump: HP_JUMP,
  beamLand: BEAM_LAND,
  povIn: BEAM_LAND + 0.1,
  povOut: END - DRAW_SEC,
  /** 右手往肩后一探抽出箭（6 帧）、拿回弓前搭上弦（5 帧）、拉满 */
  quiver: END - DRAW_SEC + 0.1,
  nock: END - DRAW_SEC + 0.18,
  fullDraw: END - 0.05,
  // 刘心忠跟黄叛同时起：「愣」末 5 帧压腿，黄叛起跳 0.15 秒后他一跃过坑（「愣」切走以后），42 米/秒冲到走廊北头，段尾前仰头看梁
  liuRun: HP_JUMP + 0.15,
};
// 跃上门框：离地 101 米/秒、到顶（比梁高 3.3 米）20、砸上梁 41 米/秒
const hpJump = leap(hpPit, beamFeet, times.hpJump, { T: LEAP_T, g: LEAP_G });
export const hpOnBeam = { feet: beamFeet, landT: hpJump.land };
const aimYaw = yawFromTo(beamFeet, liYingFar);
// 往 370 米外瞄（度，正 = 抬）：眼睛 1.6 米高，目标胸口
const aimPitch = (Math.atan2(liYingFar[2] + 1.1 - (beamFeet[2] + 1.6), Math.hypot(liYingFar[0] - beamFeet[0], liYingFar[1] - beamFeet[1])) * 180) / Math.PI;
/** 拉满时搭在弦上那支箭的箭尖，下一段放箭从这里出 */
export const nockedTip = bowTip(beamFeet, aimYaw, aimPitch);
export const aim = { yaw: aimYaw, pitch: aimPitch };

// ---------- 黄叛 ----------
const hpYawLand = 25;
const heroMove = landHero(HP_LAND);
const shriekerYaw = nearAngle(hpYawLand, yawFromTo(hpLand, cellMid(shrieker)));
const beamYaw = nearAngle(hpYawLand, yawFromTo(hpLand, beamFeet));
/** 愣：扫一眼尖啸体（不屑）、抬头看门框，不屑和抬头连成一下（0.4 秒，12-05 压站桩）：头相对身子的转角、俯仰，不屑那一下肩一扭 */
const stareLook = (t: number) => {
  const scoff = bump(t, times.hpScoff, times.hpScoff + 0.35);
  const up = smoothstep01(win(t, times.hpLookUp, times.hpLookUp + 0.2));
  return { yaw: Math.max(-70, Math.min(70, lerp((shriekerYaw - hpYawLand) * scoff, beamYaw - hpYawLand, up))), pitch: lerp(6 + 6 * scoff, 42, up), twist: 10 * scoff };
};
/** 往左看梁时肩跟着转过去一点（头转的 45%、至多 12°）：头相对肩转 25° 再仰 35°，后脑勺那一角压进右肩（姿势体检「右上臂插进头」） */
const shoulderFollow = (headYaw: number) => Math.min(12, Math.max(0, 0.45 * headYaw));
const lookWithShoulders = (headYaw: number, twist: number) => ({ headYaw: headYaw - shoulderFollow(headYaw), twist: twist + shoulderFollow(headYaw) });
/** 两条腿按世界里的大腿角（往前为正）、膝弯给，换成相对躯干的 */
const legsW = (pitch: number, [thighR, kneeR]: readonly [number, number], [thighL, kneeL]: readonly [number, number]) => ({ pitch, legR: thighR - pitch, kneeR, legL: thighL - pitch, kneeL });
const leapAt = (u: number) => HP_JUMP + u * LEAP_T;
// 起跳、腾空、砸上梁、蹲住连成一条关键帧（用户 12-05：方块人肢体要像真人）。原来起跳是 跑跳.ts 的 jumpTakeoff，蹬那一下 snap 一帧把两臂从身后甩到身前 160°
//   （弓一帧从身左跳到身右）；空中 spread、tuck、fall 三个形混着过去，到顶那 4 帧两腿一齐往前抬、上身直着，像坐在空中；直着腿碰梁、下一帧 snap 蹲到底。
// - 起跳：两脚起跳先往下一压（上身前倾 30°、两膝弯到 90° 上下，两臂往后摆到 −45°，真人肩后伸 60° 以内），两臂一路往前上甩到头顶（12 帧甩 195°），
//   腿越蹬越快、离地那一刻两腿都直，离地后膝 4 帧才弯回 30°（蹬直马上弯回去像抽一下）。不提膝：提膝是跑着单脚起跳，
//   原来提起来的右膝还得在蹬地后压下去，躲院墙上那根灰羊毛 (−712, −45～−46, 238)
// - 腾空两腿分工（.agents/memory/画面/方块人姿势.md）：右腿先收（大腿 62～70、膝 82～92），左腿往下伸、往外张（大腿 14～34、膝 20～28），到顶身子前倾 16～18° 低头看梁；落下来两腿往下探。
//   两臂也分开：拿弓的左手低一点、弯一点，往前找梁；右手甩得高，落下来往外找平衡（两臂一样高地举着像假人）
// - 砸上梁：碰梁那一刻两膝已弯 30°，5 帧蹲到最深（膝 102～106：方块腿过 110 小腿就埋进大腿），先快后慢，一帧不过 26°；再 5 帧起到半蹲、头一抬往西盯
//   （上梁一镜只拍到砸上梁后 6 帧，下一镜是他的主观，再下一镜从半蹲直起来拉弓）
const stare0 = stareLook(times.hpCrouch);
const hpJumpTrack = poseTrack([
  { t: times.hpCrouch, pose: { ...poses.tense, headPitch: stare0.pitch } },
  { t: HP_JUMP - 0.13, pose: { armR: -45, armRRoll: -8, elbowR: 24, armL: -38, armLRoll: -10, elbowL: 32, headPitch: 44 } },
  { t: HP_JUMP - 0.09, pose: { ...legsTo(-30, [2.6, 8.2], [1.0, 8.4]), headPitch: 50 } },
  { t: HP_JUMP, pose: { ...legsTo(-10, [1.5, 11.85], [-0.5, 11.95]), headPitch: 38 }, ease: 'in' },
  { t: leapAt(0.12), pose: { ...legsW(-10, [30, 28], [4, 14]), armR: 150, armRRoll: 12, elbowR: 28, armL: 130, armLRoll: 18, elbowL: 38 } },
  { t: leapAt(0.32), pose: { ...legsW(-14, [62, 82], [14, 28]), legLRoll: -15, armR: 126, armRRoll: 22, elbowR: 24, armL: 100, armLRoll: 30, elbowL: 36, headPitch: 22 } },
  { t: leapAt(0.55), pose: { ...legsW(-18, [70, 92], [30, 28]), legLRoll: -25, headPitch: 6 } },
  { t: leapAt(0.72), pose: { ...legsW(-16, [52, 72], [34, 22]), legLRoll: -22, headPitch: -6 } },
  { t: leapAt(0.88), pose: { ...legsW(-11, [30, 32], [20, 26]), legLRoll: -8, armR: 100, armRRoll: 28, elbowR: 20, armL: 84, armLRoll: 32, elbowL: 30, headPitch: -12 } },
  { t: BEAM_LAND, pose: { ...legsW(-12, [22, 30], [12, 27]), legLRoll: -6, armR: 94, armRRoll: 16, elbowR: 22, armL: 82, armLRoll: 20, elbowL: 30, headPitch: -8 } },
  { t: BEAM_LAND + f(5), pose: { ...legsTo(-30, [3.0, 6.9], [-1.2, 7.1]), armR: 58, armRRoll: -20, elbowR: 30, armL: 72, armLRoll: -26, elbowL: 26, headPitch: 6 }, ease: 'out' },
  { t: BEAM_LAND + f(10), pose: { ...legsTo(-24, [2.6, 8.0], [-1.4, 8.2]), armR: 34, armRRoll: -12, elbowR: 42, armL: 42, armLRoll: -16, elbowL: 38, headPitch: 22 } },
]);
export const huangPanAt = (t: number): HuangPanState => {
  if (t < HP_LAND) {
    const p: V3 = [hpLand[0], hpLand[1], hpLand[2] + HP_FALL_V * (HP_LAND - t)];
    // 双脚朝下 96 m/s 爆发砸落：两腿并拢伸直、两臂往上甩（迎着风），头低着看落点；出洞顶后开启高速残影强化下坠速度感
    // 接：人物动作：衣摆往上飞（没有衣摆零件）
    const hidden = p[2] > ceilingZ;
    return { pose: { ...placePose({ ...poses.airSpread, legR: 6, kneeR: 8, legL: -4, kneeL: 10, armR: 150, armL: 155, armRRoll: -30, armLRoll: -30 }, p, hpYawLand), headPitch: -45, ground: 0 }, hidden, afterimage: hidden ? false : 'highSpeed' };
  }
  if (t < times.hpCrouch) {
    // 超级英雄落地（跑跳.ts 的 landHero：三点着地、头猛地抬起），蹲着不动到 hpRise（镜头不在他身上），再按招式的后半段站起来；扫一眼尖啸体（不屑）、抬头看门框
    const s = t < times.hpRise ? Math.min(t, HP_LAND + f(40)) : HP_LAND + f(40) + (t - times.hpRise);
    const hero = onGround(applyMove(placePose(poses.tense, hpPit, hpYawLand), heroMove, s), hpPit[2], 1.875, settles(heroMove, s));
    const look = smoothstep01(win(t, times.hpRise + 0.2, times.hpRise + 0.5));
    const head = stareLook(t);
    // 接：人物动作：嗤笑（肩一耸、头一偏；脸上没有表情零件）
    return { pose: { ...hero, ...lookWithShoulders(lerp(hero.headYaw ?? 0, head.yaw, look), (hero.twist ?? 0) + head.twist), headPitch: lerp(hero.headPitch ?? 0, head.pitch, look) } };
  }
  const j = hpJumpTrack(t);
  if (t < hpJump.t0) {
    // 起跳：一边压一边转过去对着门框，头接着看门框（身子转过去多少、头就转回来多少）
    const k = smoothstep01(win(t, times.hpCrouch, times.hpCrouch + 0.15));
    const yaw = lerp(hpYawLand, beamYaw, k);
    return { pose: onGround({ ...placePose(j, hpPit, yaw), ...lookWithShoulders(lerp(stare0.yaw, 0, k), stareLook(t).twist), ground: 1 }, hpPit[2]) };
  }
  if (t < hpJump.land) {
    // 腾空：离地 101 m/s，开 5 槽高速残影
    const u = win(t, hpJump.t0, hpJump.t1);
    const yaw = lerp(beamYaw, nearAngle(beamYaw, aimYaw), smoothstep01(u));
    return { pose: { ...placePose(j, hpJump.at(t), yaw), ground: 0 }, afterimage: 'highSpeed' };
  }
  const yaw = nearAngle(beamYaw, aimYaw);
  const crouch = onGround({ ...placePose(j, beamFeet, yaw), ground: 1 }, beamFeet[2]);
  // 砸上梁蹲住、抬头盯（主观那一镜里不画他：机位在他眼前）
  if (t < times.povOut) return { pose: crouch, hidden: t >= times.povIn };
  // 搭箭（0.3 秒）：从半蹲直起来；右手往肩后一探抽箭（箭筒在背上；抽出来那支没另画）、往前拿到弓前搭上弦，左手同时举弓瞄过去，一口气拉满
  //   （drawBowPose：原版 BOW_AND_ARROW 两臂平举往中间收，弓的贴图跟着拉到几成换）；头一直盯着西边（身子直起来多少、头就低回多少）。
  //   右手抬到肩后 6 帧、拿回弓前 5 帧：原来各 3.6 帧，3 帧里甩到脑后又落回来，像胳膊抽了一下；抬到 168° 还往里收，前臂插进头（往外张 12°、举到 150° 就够到肩后）。
  //   咧嘴做不了：追兵模型没有嘴
  const aimed = drawBowPose(beamFeet, yaw, 0, aimPitch, 1);
  const up = smoothstep01(win(t, times.povOut, times.nock - 0.02));
  const toQuiver = smoothstep01(win(t, times.povOut, times.quiver));
  const toString = smoothstep01(win(t, times.quiver, times.nock));
  const bowArm = smoothstep01(win(t, times.povOut + 0.02, times.nock - 0.04));
  const quiver = { armR: 150, armRRoll: 12, armRYaw: -10, elbowR: 108 };
  const armR = (k: 'armR' | 'armRRoll' | 'armRYaw' | 'elbowR') => lerp(lerp(crouch[k] ?? 0, quiver[k], toQuiver), aimed[k] ?? 0, toString);
  const pose = {
    ...aimed,
    pitch: lerp(crouch.pitch, 0, up),
    legR: lerp(crouch.legR, 18, up),
    kneeR: lerp(crouch.kneeR ?? 0, 16, up),
    legL: lerp(crouch.legL, -14, up),
    kneeL: lerp(crouch.kneeL ?? 0, 10, up),
    headPitch: lerp(crouch.headPitch, aimPitch, up),
    armR: armR('armR'),
    armRRoll: armR('armRRoll'),
    armRYaw: armR('armRYaw'),
    elbowR: armR('elbowR'),
    armL: lerp(crouch.armL, aimed.armL, bowArm),
    armLRoll: lerp(crouch.armLRoll, aimed.armLRoll, bowArm),
    armLYaw: lerp(crouch.armLYaw ?? 0, aimed.armLYaw ?? 0, bowArm),
    elbowL: lerp(crouch.elbowL ?? 0, 0, bowArm),
  };
  return { pose: onGround(pose, beamFeet[2]), bowPull: smoothstep01(win(t, times.nock, times.fullDraw)) };
};

// ---------- 刘心忠 ----------
const liuYaw = -30;
// 跑到走廊北头（往广场那头），停下仰头看梁上的黄叛：下一段他从这里火箭跳追出去。
//   站的地方贴着走廊西墙（x −712 墙面，身子离它 0.4 米）：下一段头一跳的炮炸在他脚边，炸坑碎的格离感测体 (−709, −50, 228)、(−707, −50, 230)、
//   (−702, −51, 219)、(−701, −51, 224) 都在 8 格外（按格算，最近的 65）。那时第一声的 10 秒冷却刚过，炸在原来的 (−708.6, 225.2)
//   会让走廊里的尖啸体 (−708, −50, 228) 抢在撞墙以前叫第二声；后两只连着城心东边的尖啸体 (−699, −50, 223)
export const liuEnd = G4(-710.3, -50, 217.0);
// 往北出走廊北口：落点往北 z 235～243 的走廊地面是 6-举锤砸穿 砸出来的坑（东一格西一格塌下去），先一跃 11 米过坑，落在感测体 (−707, −50, 233) 西边那格，
//   再跑出去，绕开感测体 (−709, −50, 228) 和尖啸体 (−708, −50, 228)（都是半格高，踩上去腿插进去）；跃过 (−708, −50, 237) 那只时脚离它顶 0.2 米。
//   一路踩响好几只感测体（下面 pulses），都在第一声的警告冷却里，尖啸体不叫
const liuHopTo = G4(-707.6, -50, 233.6);
const liuHop = leap(liuLand, liuHopTo, times.liuRun, { T: 0.45 });
// 12-05 段尾提前到砸上梁后 0.7 秒：落地一点就冲（20 → 42 米/秒），段尾前站定仰头
//   绕尖啸体那两个点放在尖啸体 (−708, −50, 228) 和东边台阶 (−706, −50, 227) 中间那条一米宽的缝正中（x −706.5）：42 米/秒跑过去拐角切得狠，
//   偏西一点身子就擦上尖啸体（碰撞体检「撞了没碎」）
const liuRun = sprint([liuHopTo, G4(-707.6, -50, 230.5), G4(-706.5, -50, 229.3), G4(-706.5, -50, 227.3), liuEnd], liuHop.t1 + 0.03, { v: 42, v0: 10, v1: 0, ramp: 0.06, brake: 0.1 });
if (liuRun.t1 > END - 0.1) throw new Error(`6-追兵落城：刘心忠 ${liuRun.t1.toFixed(3)} 秒才到走廊北头，段尾前来不及仰头看梁`);
export const liuRunTrack = track([hold(liuLand, 0, liuHop.t0, 'stand', liuYaw), liuHop, styled(hold(liuHopTo, liuHop.t1, liuRun.t0, 'land'), 'soft'), liuRun, hold(liuEnd, liuRun.t1, 99, 'stand', nearAngle(0, yawFromTo(liuEnd, beamFeet)))]);
// 平着跃过坑，两臂只甩到身前斜下（armSwing 0.5），不举过头顶（用户 12-05 第 8 条同类）
const liuTakeoff = jumpTakeoff(liuHop.t0 - f(8), { armSwing: 0.5 });
const liuLandMove = landAbsorb(liuDown, { depth: 0.6 });
export const liuAt = (t: number): LiuState => {
  if (t < blastT) {
    const p: V3 = [liuLand[0], liuLand[1], liuZ(t)];
    // 炮出手：杖往脚下一指
    const point = smoothstep01(win(t, mortarT - 0.08, mortarT));
    return { pose: { ...placePose(mixJoints(full({ ...poses.airSpread, armR: 150, armL: 150 }), full(poses.castDown), point), p, liuYaw), ground: 0, headPitch: -50 }, hidden: p[2] > ceilingZ };
  }
  if (t < liuDown) {
    // 借爆炸刹住、从火光里飘下来：两臂张开、袍子兜着热风
    // 接：人物动作：被自己的炮托住（身子往上一挺、四肢张开）、飘落
    const z = t < brakeEnd ? liuZ(blastT) - FALL_V * (t - blastT) + (FALL_V / 2) * ((t - blastT) ** 2) / (brakeEnd - blastT) : brakeTop - 0.5 * FLOAT_G * (t - brakeEnd) ** 2;
    const k = smoothstep01(win(t, blastT, blastT + 0.25));
    return { pose: { ...placePose(mixJoints(full(poses.castDown), full({ ...poses.airSpread, headPitch: -20 }), k), [liuLand[0], liuLand[1], z], liuYaw), ground: 0 } };
  }
  if (t < times.liuRun) {
    // 飘下来轻落（屈膝卸力浅一点），站起来，皱眉看着变暗的空气（头左右扫、抬头）
    const since = t - liuDown;
    const p = onGround(applyMove(applyMove(placePose(poses.tense, liuLand, liuYaw), liuLandMove, t), liuTakeoff, t), liuLand[2], liuHeight);
    const scan = Math.sin((t - liuDown) * 3.2) * smoothstep01(win(since, 0.5, 0.8));
    const up = smoothstep01(win(t, times.hpJump - 0.05, times.hpJump + 0.25));
    return { pose: { ...p, headYaw: 40 * scan * (1 - up) + 30 * up, headPitch: lerp((p.headPitch ?? 0) + 12 * smoothstep01(win(since, 0.4, 0.7)), 55, up) } };
  }
  if (t < liuRun.t1) {
    // 起跳招式按自己的 8 帧混出去（原来起跳后 6 帧硬切，两臂一帧从举过头顶跳到跨步）
    const p = moverPose(liuRunTrack, t, { armRScale: 0.5, phase0: 0.4, height: liuHeight });
    return { pose: applyMove(p, liuTakeoff, t) };
  }
  const look = smoothstep01(win(t, liuRun.t1, liuRun.t1 + 0.1));
  const j = full(poses.tense);
  const upPitch = (Math.atan2(beamFeet[2] + 1.5 - (liuEnd[2] + 1.6), Math.hypot(beamFeet[0] - liuEnd[0], beamFeet[1] - liuEnd[1])) * 180) / Math.PI;
  return { pose: { ...placePose(j, liuEnd, liuRunTrack.yaw(t)), headPitch: lerp(j.headPitch, Math.min(60, upPitch * 0.8), look) } };
};

// ---------- 炮：杖尖往脚下直打（库/特效/追踪弹道.ts 的 flyHoming，按到新 blastAt 的斜距反推初速确保正好在 blastT 撞地起爆） ----------
// 从杖头出（戏/杖头.ts；用户 12-05：法术该从杖头发，原来按落点往上 0.6 估）
const brakeFrom: V3 = liuStaffMuzzle(liuAt(mortarT));
const brakeAim = add3(blastAt, [0, 0, 0.05]);
const brakeShell = flyHoming({ from: brakeFrom, dir: norm3(sub3(brakeAim, brakeFrom)), launchSec: mortarT, target: () => brakeAim, speed: dist3(brakeFrom, brakeAim) / Math.max(0.05, blastT - mortarT), armSec: 0, proximity: 0.1, groundZ: blastAt[2], maxSec: 1, seed: 25 });

// ---------- 振动（起-振动.ts 按原版算每只感测体几时亮） ----------
// 竖井底、走廊里 8 格内够得着的感测体（起-核对 拿方块数据推过）：黄叛砸地先亮井底两只（2～3 刻，8 格内没有尖啸体），再亮 (−707, −50, 233) 叫第一声；
//   他蹬地上梁、刘心忠跃过坑落地、跑出走廊又一路踩亮几只，都在第一声的 10 秒警告冷却里，尖啸体不叫
const sensors: BlockPos[] = [[-708, -50, 237], [-707, -50, 239], sensorCell, [-707, -50, 230], [-709, -50, 228], [-702, -51, 219], [-701, -51, 224]];
const liuSteps = footfalls(liuRunTrack, 0.4, liuRun.t0, liuRun.t1, { height: liuHeight });
const pulses = sensorPulses(sensors, [
  { t: HP_LAND, at: hpLand },
  { t: blastT, at: blastAt },
  { t: liuDown, at: liuLand },
  { t: hpJump.t0, at: hpPit },
  { t: liuHop.t1, at: liuHopTo },
  ...liuSteps,
]);

// ---------- 镜头 ----------
const chestOf = (p: V3, h = 1.15): V3 => [p[0], p[1], p[2] + h];
/** 他半蹲在梁上盯着西边时的眼睛（身子前折 26°：眼高 1.35 米、比脚往前 0.35 米） */
const aimF: V3 = [-Math.sin(rad(aimYaw)), Math.cos(rad(aimYaw)), 0];
const aimL: V3 = [-Math.cos(rad(aimYaw)), -Math.sin(rad(aimYaw)), 0];
const crouchEye = add3(add3(beamFeet, scale3(aimF, 0.35)), [0, 0, 1.35]);
const lookDir = norm3(sub3(chestOf(liYingFar, 1.1), crouchEye));
/** 他到顶那一刻（抛物线竖直速度到 0） */
const leapApexT = HP_JUMP + ((beamFeet[2] - hpPit[2]) / LEAP_T + (LEAP_G * LEAP_T) / 2) / LEAP_G;
// 上梁：机位贴着底梁梁面（离梁面 0.25 米，落点北边 2.9 米）、跟他之前看着的那一点（落点东南上方，他冲上来那条弧的中段）
const RISE_POS = G4(-719.4, -33.75, 232.6);
const RISE_FRAME = G4(-716.2, -33.0, 236.5);
// 望：主观机位、看点从左上 2°、1° 收进来
const povPos = add3(crouchEye, scale3(lookDir, 0.4));
const povTgt = chestOf(liYingFar, 1.0);
const povFar = dist3(povPos, povTgt);
const povFrom = add3(add3(povTgt, scale3(norm3([-lookDir[1], lookDir[0], 0]), povFar * Math.tan(rad(2)))), [0, 0, povFar * Math.tan(rad(1))]);
// 搭箭：他左前方（持弓那边）2.8 米、离梁面 0.6 米（再低他身后翘起来那两格梁就挡到画面下半），看他胸口、弓
const drawTgt = add3(add3(add3(beamFeet, scale3(aimF, 0.3)), scale3(aimL, 0.1)), [0, 0, 1.25]);
const DRAW_CAM_FROM = { pos: add3(add3(add3(beamFeet, scale3(aimF, 2.3)), scale3(aimL, 1.6)), [0, 0, 0.62]), tgt: drawTgt, lens: 22 };
const DRAW_CAM_TO = { pos: add3(add3(add3(beamFeet, scale3(aimF, 2.15)), scale3(aimL, 1.5)), [0, 0, 0.64]), tgt: drawTgt, lens: 25 };
const hpAt = (t: number) => huangPanAt(t).pose.loc as V3;
const liuAtP = (t: number) => liuAt(t).pose.loc as V3;
// 「愣」定机位拍到起跳后 0.1 秒：地一炸、他两帧就冲出画面上沿，空着的那几帧只剩尘和碎块，再切「上梁」他从下沿冲进来（cut on action）。
//   原来起跳那两帧镜头一帧上仰 17° 追他、切过去跟拍又从地面一帧蹿 1.4 米，看着像跳帧（看片甲 12-05 M2）
const STARE_TAIL = 0.1;
const shot = {
  shaft: [0, HP_LAND],
  slam: [HP_LAND, sensorOn + 0.15],
  // 第一声那一镜留到叫后 0.85 秒（声波环 0.5 秒才长到原版的一半大，看片甲 12-03 #5；12-05 压节奏由 1 秒收到 0.85）
  shriek: [sensorOn + 0.15, shriekT + 0.85],
  float: [shriekT + 0.85, times.hpScoff + 0.05],
  stare: [times.hpScoff + 0.05, times.hpJump + STARE_TAIL],
  rise: [times.hpJump + STARE_TAIL, times.povIn],
  pov: [times.povIn, times.povOut],
  draw: [times.povOut, 99],
} as const;

// 井口：两人砸下来以前，一路蹭下来的碎石、灰先从洞顶那个洞里落下来（剧本「前面先落下碎石灰尘」，复看甲 #14）：
//   碎石 45 米/秒、拖成一道亮线（同 落灰.ts 的灰粒，受光的小团在井里看不见），在他落地前 0～1 秒里陆续砸到井底；灰慢一些，这一镜里还悬在井里往下落
//   碎石砸到井底的时刻 声音.ts 也照这一份配碎石声（shaftPebbles）
const SHAFT_HOLE = G4(-709.6, -14, 240.2);
const SHAFT_FLOOR = G4(0, -50, 0)[2];
export const shaftPebbles = { motes: planMotes({ sec: storyAt(key, 0) - 0.7, at: SHAFT_HOLE, spread: 1.6, spreadSec: 0.8, count: 34, speed: 45, life: 1.3, floor: SHAFT_FLOOR, seed: 221 }), floor: SHAFT_FLOOR };
const shaftFallAt = (() => {
  const s0 = storyAt(key, 0);
  const puffs = fallingPuffs({ sec: s0 - 0.6, at: SHAFT_HOLE, spread: 2.0, spreadSec: 1.0, count: 24, speed: 14, size: 0.6, grow: 2.5, alpha: 0.35, life: 2.8, color: DUST_LIT, floor: SHAFT_FLOOR, seed: 222 });
  return (t: number): ScreenFx => ({ puffs, glows: motesAt(shaftPebbles.motes, t, { color: PEBBLE_LIT, alpha: 0.5, width: 0.07 }) });
})();

/** 这段几处崩碎的碎块初速（见 breaks） */
const DEBRIS_FLING = { push: 18, spread: 10, lift: 8 };
const DEBRIS_MAX_SPEED = 24;

export const beat: Beat = {
  key,
  // 李樱站在兵营东墙沿上往东望，头慢慢从左往右扫着找动静（主观 600 mm 那 0.1 秒里看得出在动），段尾回正：6-风矢借道 接着看见梁上那一点冷光
  liYing: (t) => ({ pose: { ...placePose(poses.tense, liYingFar, nearAngle(0, yawFromTo(liYingFar, beamFeet))), headPitch: 4, headYaw: lerp(24, 0, smoothstep01(win(t, times.povIn, END))) }, blade: sheathed }),
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  homingMortars: [{ paths: [brakeShell] }],
  shots: [
    // 井口：井底贴地仰拍（14 mm），洞顶那个洞里两个黑点砸下来、越来越大，前面先落碎石；落地前 0.28 秒沿球面顺滑往下甩（旧版 0.14s 线性插看点在末两帧产生 28° 奇异硬跳）
    // 碎石、灰从井里先落下来见 shaftFallAt；起落前 0.52s 柔和带势球面下压，进一步压低角加速度并彻底根除末帧硬跳
    {
      name: '井口',
      t0: shot.shaft[0],
      t1: shot.shaft[1],
      cam: smoothShot(
        shot.shaft[0],
        shot.shaft[1],
        glideShot(
          HP_LAND - 0.52,
          HP_LAND,
          { pos: G4(-709.0, -49.4, 235.4), tgt: G4(-709.6, -12, 240.2), lens: 14 },
          { pos: G4(-709.0, -49.4, 235.4), tgt: G4(-709.5, -48.8, 239.6), lens: 14 },
          0.35,
        ),
        { posSigmaSec: 0, dirSigmaSec: 0.1 },
      ),
    },
    // 砸地：落点北偏东 3.3 米、离西墙 2.4 米且抬高至 2.1 米，俯角越过前景压斜块并彻底避开西墙贴镜，清晰展现黄叛 96 m/s 超级英雄落地全身、两侧高墙爆碎飞石与后方半空刘心忠甩炮。
    //   看点抬到和机位平、13.5 mm：刘心忠借炮刹住（离地 9 → 5.5 米）那几帧在画上沿进得来，看得出这一炸是他打的（发布版里追兵头一回露面，看片甲 12-05 S6；原来 16 mm 往下看，他在画外）
    // debrisCap 0.22（同 MOUNTAIN_DEBRIS_SCREEN_CAP）防近景连体巨石贴镜头爆闪
    { name: '砸地', t0: shot.slam[0], t1: shot.slam[1], debrisCap: 0.22, cam: () => ({ pos: G4(-708.6, -47.9, 236.2), tgt: G4(-709.4, -47.95, 239.9), lens: 13.5 }) },
    // 第一声：走廊西边贴地，前景感测体 (−707, −50, 233) 已亮，振动粒子飞向 5 格外的尖啸体，尖啸、声波环（放大 3 倍）往上冒；镜头跟着粒子摇过去，
    //   再跟着环往上抬一点（背后是暗的砖墙）
    // 黑暗、地底那一声回应从尖啸推出来，不另记
    { name: '第一声', t0: shot.shriek[0], t1: shot.shriek[1], cam: smoothShot(shot.shriek[0], shot.shriek[1], (t) => {
      const k = smootherstep01(win(t, sensorOn + 0.12, shriekT + 0.22));
      const up = smootherstep01(win(t, shriekT + 0.18, shot.shriek[1]));
      return { pos: G4(-710.3, -49.45, 232.6), tgt: lerpV(lerpV(G4(-706.6, -49.6, 233.4), G4(-707.5, -48.2, 228.6), k), G4(-707.5, -47.2, 228.6), up) as V3, lens: 18 };
    }, { posSigmaSec: 0, dirSigmaSec: 0.22 }) },
    // 飘落：走廊东侧离地 2.8 米往南看（越过坑边压斜块与 6-举锤砸穿 落块），刘心忠从炮火的烟里慢慢飘下来清晰落地；黄叛在画右从坑里撑起来
    { name: '飘落', t0: shot.float[0], t1: shot.float[1], debrisCap: 0.22, cam: smoothShot(shot.float[0], shot.float[1], (t) => {
      const liu = chestOf(liuAtP(t), 0.8);
      return { pos: G4(-706.8, -47.2, 235.8), tgt: lerpV(liu, chestOf(hpLand, 0.8), 0.16) as V3, lens: 22 };
    }, { posSigmaSec: 0, dirSigmaSec: 0.10 }) },
    // 愣：北边两人中景，黄叛扭头瞥一眼尖啸体（朝镜头这边）、嗤笑，抬头看门框；刘心忠皱眉扫着变暗的空气。机位离地 2.1 米避开低机位前景贴边。
    //   他抬头、下蹲那 0.33 秒看点跟着往上带 0.5 米（一帧最多 0.5°），起跳以后不追他：100.4 m/s 两帧就冲出画面上沿，留地上那一炸（见 STARE_TAIL）
    { name: '愣', t0: shot.stare[0], t1: shot.stare[1], cam: (t) => {
      const push = smootherstep01(win(t, shot.stare[0], shot.stare[1]));
      const lift = smootherstep01(win(t, times.hpLookUp, times.hpJump));
      const baseTgt = G4(-708.8, -48.65, 241.0);
      return {
        pos: lerpV(G4(-708.0, -47.9, 235.2), G4(-708.2, -47.9, 235.5), push) as V3,
        tgt: [baseTgt[0], baseTgt[1], baseTgt[2] + 0.5 * lift] as V3,
        lens: 20,
      };
    } },
    // 上梁：机位贴在底梁梁面上（离梁面 0.25 米、落点北边 2.9 米）往南偏东看，16 mm。他从画面左下梁沿后面冲上来（「愣」末他冲出画面上沿，这一镜接着从下沿进来）、
    //   越过梁沿略冲过头、砸在画心的梁上蹲住：梁面压斜开裂、一圈尘浪顺着梁面推过来、碎渣从梁沿掉下去；蹲住一停头一抬往西（画右）盯，切他的主观。
    //   看点六成跟他（跟太紧他钉在画心看不出冲上来，不跟他到顶出画），砸上去以后落到落点；和「愣」同在他北边往南看，他一路往画右走，不跳轴
    { name: '上梁', t0: shot.rise[0], t1: shot.rise[1], debrisCap: 0.22, cam: smoothShot(shot.rise[0], shot.rise[1], (t) => {
      const settle = smootherstep01(win(t, leapApexT, hpJump.land + 0.04));
      const follow = lerpV(RISE_FRAME, chestOf(hpAt(t), 1.0), 0.6) as V3;
      return { pos: RISE_POS, tgt: lerpV(follow, chestOf(beamFeet, 0.85), settle) as V3, lens: 16 };
    }, { posSigmaSec: 0, dirSigmaSec: 0.05 }) },
    // 望：他的主观（眼前 0.4 米），往西 370 米。先 35 mm 看见整座城，0.2 秒推到 600 mm（对数焦距、五次缓动），看点从左上 2° 收进来，
    //   落在兵营东墙沿上的李樱胸口（600 mm 时人占画高一成五），稳 0.1 秒
    { name: '望', t0: shot.pov[0], t1: shot.pov[1], cam: dollyShot(shot.pov[0], shot.pov[0] + 0.2, { pos: povPos, tgt: povFrom, lens: 35 }, { pos: povPos, tgt: povTgt, lens: 600 }) },
    // 搭箭：梁上他左前方（持弓那边）偏低近景，离梁面 0.6 米往上看：从半蹲直起来，抽箭、搭箭、一口气拉满；22 → 25 mm 慢推。砸梁扬起的灰、碎渣还在落，
    //   鼓风机在 6-风矢借道 段头化出来
    { name: '搭箭', t0: shot.draw[0], t1: shot.draw[1], debrisCap: 0.22, cam: dollyShot(shot.draw[0], END, DRAW_CAM_FROM, DRAW_CAM_TO) },
  ],
  stops: [{ t: HP_LAND, hold: LAND_HOLD }],
  hits: [
    { t: HP_LAND, at: hpLand, kind: 'land', strength: 2.3, dir: [0, 0, -1] }, // 重档顶（终结档全片只给第四声磕箭、监守者跳砸、音爆）
    // 刘心忠脚后迫击炮刹落（爆墙级：R=4.5 的坑 + 飞石 + 坑沿压斜 + 3 层定向气爆推冲环；近景压光 0.32、size 3.0 与推冲环 0.55，杜绝首帧白芯洗白）。
    //   tier 'mountain' 照留：档位参数「爆墙级」那一路统一收（用户 12-05 定目标是爆墙级、不做爆山级）
    {
      t: blastT,
      at: add3(blastAt, [0, 0, 0.3]),
      kind: 'explosion',
      strength: 2.1,
      dir: [0, 0, 1],
      look: {
        tier: 'mountain',
        size: 3.0,
        crater: 4.5,
        verticalScale: 0.62,
        light: { scale: 0.32 },
        embers: 0.55,
        rimTilt: true,
        rocketBoost: { dir: [0, 0, 1], radius: 4.6, rings: 3, style: 'rocket', intensity: 0.55 },
      },
    },
    // 起跳在「愣」低机位末两帧触发：保持 strength 1.5 不动音效，视觉压低闪光/动态光/冲击叠加避免整帧惨白亮闪
    { t: hpJump.t0, at: hpPit, kind: 'land', strength: 1.5, dir: [0, 0, -1], look: { flash: 0.12, light: { scale: 0.18 }, shock: 0.32 } },
    // 41 米/秒砸上梁（12-05 上梁一镜就拍这一下：0.85 → 1.6，中档）
    { t: hpJump.land, at: beamFeet, kind: 'land', strength: 1.6, dir: [0, 0, -1] },
    { t: liuDown, at: liuLand, kind: 'land', strength: 0.4, dir: [0, 0, -1] },
  ],
  breaks: [
    // 黄叛 96 m/s 砸地爆墙级震裂：脚下核心区域保留给 pressedBlocks（与 7-撤 落点），外圈沿东西两面深板岩走廊高墙底脚轰出锯齿缺口与成片飞石；
    // 关闭墙面 rimTilt（地面压斜由 pressedBlocks 承担）并抬高西墙爆心避开地底深幽匿层与 SlamGround 承托，杜绝墙洞边悬空孤块与飞石停在空隙上；dust 0 避免盖住人物。
    // 金色拖尾只跟火星、0.2 秒：跟着翻滚的大碎块走，头几帧成了锯齿乱线（看片甲 12-05 S5）。
    // 碎块初速压低（预设 push 34、lift 18、封顶 54 格/秒，往上崩的能飞二十来米、2 秒多才落，「愣」那一镜背景里一片挂在半空，看片甲 12-05 S4）：
    //   封顶 24，最高 9 米、1.5 秒内落地，多数 1.1 秒上下
    {
      t: HP_LAND,
      kind: 'sphere',
      center: G4(-713.2, -49.0, 241.0),
      radius: 2.8,
      preset: 'mortarBig',
      verticalScale: 0.65,
      maxDebris: 150,
      chips: 460,
      particles: 1300,
      fling: DEBRIS_FLING,
      maxSpeed: DEBRIS_MAX_SPEED,
      dust: 0,
      rimTilt: false,
      trails: { count: 38, dur: 0.2, color: [1, 0.82, 0.38], width: 0.025, fall: 1.0, includeDebris: false },
      seed: 21,
    },
    {
      t: HP_LAND,
      kind: 'sphere',
      center: G4(-704.8, -48.6, 241.6),
      radius: 2.85,
      preset: 'mortarBig',
      verticalScale: 0.74,
      maxDebris: 150,
      chips: 460,
      particles: 1300,
      fling: DEBRIS_FLING,
      maxSpeed: DEBRIS_MAX_SPEED,
      dust: 0,
      rimTilt: false,
      trails: { count: 38, dur: 0.2, color: [1, 0.82, 0.38], width: 0.025, fall: 1.0, includeDebris: false },
      seed: 22,
    },
    // 起跳一蹬震崩西墙中段一角外沿（避开落点地面与 pressedBlocks），放大 100.4 m/s 蹬地起爆张力
    {
      t: hpJump.t0,
      kind: 'sphere',
      center: G4(-712.8, -48.5, 238.5),
      radius: 2.2,
      preset: 'mortarBig',
      verticalScale: 0.8,
      maxDebris: 75,
      chips: 220,
      particles: 650,
      fling: DEBRIS_FLING,
      maxSpeed: DEBRIS_MAX_SPEED,
      dust: 0,
      rimTilt: false,
      trails: { count: 24, dur: 0.2, color: [1, 0.84, 0.42], width: 0.022, fall: 1.0, includeDebris: false },
      seed: 23,
    },
    // 炮炸那一下的坑是爆炸自带的（打击.ts），不另记
  ],
  // 环境交互：黄叛砸进东院（碎渣一圈、尘浪；用户 12-04 要求去掉 915 帧脚底 2D 黑条纹裂纹，改用下方 pressedBlocks 做 MC 风格压斜方块 + destroy_stage 挖掘裂纹）、
  // 蹬地起跳上梁（同一落点不再叠 2D 黑条纹）；刘心忠跑出走廊的脚步
  env: [
    { kind: 'landing', t: HP_LAND, at: hpLand, strength: 2.4, cracks: false, seed: 121 },
    { kind: 'landing', t: hpJump.t0, at: hpPit, strength: 1.8, cracks: false, seed: 122 },
    // 砸上梁：一圈尘浪顺着梁面推开、碎渣从梁沿崩出去掉下 7 米（梁面压斜、开裂见 pressedBlocks）
    { kind: 'landing', t: hpJump.land, at: beamFeet, strength: 1.3, cracks: false, seed: 124 },
    { kind: 'steps', t: liuRun.t0, steps: liuSteps, by: '人', seed: 123 },
  ],
  // 黄叛 100.4 m/s 跃上传送门框的破风锥、3D 速度流线、动能缎带与起跳脚下定向气爆推冲环
  speedDashes: [
    {
      t0: hpJump.t0,
      t1: hpJump.land,
      posAt: (t) => chestOf(hpJump.at(t), 1.0),
      style: 'wind',
      minSpeed: 18,
      fullSpeed: 88,
      cone: { radius: 1.38, length: 4.5, lead: 0.85, rings: 3, opacity: 0.86 },
      streaks: { count: 34, radiusRange: [1.0, 3.4], length: 1.1, width: 0.02, alpha: 0.88 },
      ribbon: { lengthSec: 0.14, width: 0.38, opacity: 0.85 },
      intensity: 0.95,
      seed: 241,
    },
  ],
  boostRings: [
    {
      t: hpJump.t0,
      // 略抬至膝腰并收敛半径与亮度，防止低机位下环盘斜切前景压斜方块出白面并杜绝整帧过曝亮闪
      at: add3(hpPit, [0, 0, 0.55]),
      dir: norm3(sub3(hpJump.at(hpJump.t0 + 0.04), hpPit)),
      radius: 2.0,
      durationSec: 0.28,
      rings: 2,
      style: 'wind',
      intensity: 0.22,
      seed: 242,
    },
  ],
  // 落地砸地受压倾斜方块（对照用户 12-04 提供的《设身处地10》第 11364 帧升级为连块刚体地壳模式 slab）：
  // 核心脚底格微倾布满原版挖掘裂纹，四周相邻 2～4 格地砖组成连体刚体板块整片翘起；wedgeCount 归零杜绝斜插碎块刚体互穿；
  // 避让：紧邻 SlamGround 落块（[-711,-50,238]/[-708,-50,237]/[-707,-50,239]/[-712,-50,242]）、西墙洞壁与砸地/飘落低机位前景排的格留原位并补 destroy_stage 表面裂纹
  pressedBlocks: [
    // 砸上梁：脚下那格压沉压斜（门框的强化深板岩，原版砸不动；强者落地照用户 12-01「方块只不过是减速带」），前后各三格只出原版挖掘裂纹，
    //   梁两边低一格的台面也只出裂纹（受压方块只翻脚下那一层，台面那层走「坑底补裂纹」）。
    //   前后那几格不翻：北边三格翘起来会挡在上梁的机位（贴在那上头 0.25 米）和他之间、近的那格把镜头整个罩进方块里；南边的梁只有一格宽，
    //   底下又有台面，翻起来的格被防穿模顶高 0.9 米（连成三格一整块翘时远端抬起一米），在「搭箭」和下一段「迎面气浪」的左前方机位里
    //   都像一块方块立在他身边
    {
      t: hpJump.land,
      at: beamFeet,
      radius: 2.4,
      crackRadius: 3.6,
      strength: 1.8,
      clusterMode: 'single',
      keepCenterStandable: true,
      popSec: 0.12,
      tiltRangeDeg: [6, 12],
      reliefScale: 0.5,
      crackStageRange: [4, 8],
      excludeCells: [
        [-720, -35, 234],
        [-720, -35, 233],
        [-720, -35, 232],
        [-720, -35, 236],
        [-720, -35, 237],
        [-720, -35, 238],
      ],
      extraSurfaceCracks: [
        { game: [-720, -35, 234], stage: 8 },
        { game: [-720, -35, 233], stage: 6 },
        { game: [-720, -35, 232], stage: 4 },
        { game: [-720, -35, 236], stage: 8 },
        { game: [-720, -35, 237], stage: 6 },
        { game: [-720, -35, 238], stage: 4 },
      ],
      seed: 23511,
    },
    {
      t: HP_LAND,
      at: hpLand,
      radius: 3.6,
      crackRadius: 5.8,
      strength: 2.2,
      clusterMode: 'slab',
      clusterSizeRange: [2, 4],
      keepCenterStandable: true,
      popSec: 0.13,
      tiltRangeDeg: [18, 34],
      reliefScale: 0.88,
      crackStageRange: [3, 7],
      wedgeCount: 0,
      excludeCells: [
        [-711, -51, 238],
        [-709, -51, 240],
        [-711, -51, 237],
        [-710, -51, 237],
        [-709, -51, 237],
        [-711, -51, 236],
        [-709, -51, 236],
        [-708, -51, 236],
        [-707, -51, 236],
        [-707, -51, 237],
        [-708, -51, 238],
        [-707, -51, 238],
        [-708, -51, 239],
        [-711, -51, 240],
        [-711, -51, 241],
      ],
      extraSurfaceCracks: [
        { game: [-710, -51, 238], stage: 6 },
        { game: [-709, -51, 240], stage: 7 },
        { game: [-711, -51, 237], stage: 5 },
        { game: [-710, -51, 237], stage: 6 },
        { game: [-709, -51, 237], stage: 5 },
        { game: [-709, -51, 236], stage: 4 },
        { game: [-708, -51, 236], stage: 4 },
        { game: [-707, -51, 237], stage: 5 },
        { game: [-708, -51, 238], stage: 6 },
        { game: [-707, -51, 238], stage: 5 },
        { game: [-708, -51, 239], stage: 6 },
        { game: [-711, -51, 240], stage: 6 },
        { game: [-711, -51, 241], stage: 5 },
      ],
      seed: 11364,
    },
  ],
  pulses,
  // 声波环放大 3 倍（原版 0.5 秒才 0.42 米宽，镜头里只有几十像素；第二声放大 3.6 倍，见 03）
  shrieks: [{ t: shriekT, shrieker, warning: 1, ringScale: 3 }],
  fx: shaftFallAt,
};

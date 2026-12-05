// 6-风矢借道（起 3，8 秒）：弓前的鼓风机化出来、起转，370 米外的李樱看见那一点冷光、压腰按刀，风扇蓄满、放箭，风矢 300 米/秒横穿全城，
//   李樱站在兵营东墙沿的羊毛上居合一刀上撩，把箭挑上洞顶；甩刀、收刀、往东迎上去。黄叛从门框底梁跳进广场往西冲、一肩撞穿广场西墙（第二声），刘心忠一路火箭跳跟上。不说话。纯函数。
// 分镜见 剧本.md「6-风矢借道」；下面是实际落的秒和改动的原因：
// - 全段原速，不快进慢放（用户 12-05：蓄力射箭不能「通过简单粗暴时间缩放，而不是编排分镜」）。放箭前 1.4 秒切成化扇、李樱察觉（远光、按刀）、蓄满、放，
//   放完接迎面气浪的反打；看清蓄力、放箭靠换机位和交叉剪辑，特效按原速设计长度。放箭在 1.4 秒（第一声、第二声的间隔照旧）
// - 箭路（起-核对 逐米量过）大部分离城里的房顶十几米高，只有放箭后 0.27 秒掠过第五根石柱顶（0.8 米），所以「掠过屋顶」挪到「城的大远景」前面。
// - 兵营上头没有屋顶（屋子没顶），往上 12～15 米是一大块从洞顶垂下来的岩体：箭挑上去扎进它的底面（离屋里感测体 17 格，原版听不见）。
//   「连穿两层屋顶」这里做不出来；40 米处的真洞顶在方块格外，碎不了。
// - 磕箭停 6 帧、撞墙停 3 帧（剧本）。第二声照原版的刻（起-振动.ts）：撞上以前 0.21 秒那一脚离墙脚感测体 (−746, −51, 219) 6.7 格，6 刻后它亮，
//   再 3 刻 3 格外的尖啸体 (−747, −51, 222) 叫，撞上以后 0.24 秒；离第一声约 12.4 秒（12-05 六轮 6-古城无声、6-追兵落城 压短以后）、离第三声 15 秒，都过了 10 秒冷却。
//   第一声的冷却 19.65 就过了：刘心忠头一跳那一炮（21.3）炸在走廊北头贴西墙的地方，炸坑离走廊里、城心东边的感测体都在 8 格外，不抢第二声。
// - 两个追兵从起跳往后的路线在 追逐.ts（6-破墙追击 接着用），这里的动作秒就是追逐的钟。李樱、黄叛的动作是 动作/ 的招式和跑跳，见各处注释。
import type { V3 } from '@engine/core/坐标.ts';
import { smoothPoint, softMax, softMin } from '@engine/core/机位.ts';
import { lerp, rad, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { drawBowPose, liuHeight } from '../../../../角色/追兵姿势.ts';
import { add3, bump, dist3, lerpV, mixJoints, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, yawToward } from '../动作/关键帧.ts';
import { dollyShot, glideShot, smoothShot } from '../动作/镜头.ts';
import { full, placePose, poses, sheathed, type BladeAim } from '../动作/姿势库.ts';
import { aimTrack, applyMove, f, move, type Move } from '../动作/招式.ts';
import { buildKatanaSheathePlan } from '../动作/收刀.ts';
import { jumpTakeoff } from '../动作/跑跳.ts';
import { onGround } from '@库/角色/着地.ts';
import type { SheathTiming } from '@库/物品/拔刀剑收刀时刻.ts';
import { arcFromPoints } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { cellMid } from '../地点.ts';
import { storyAt } from '../时钟.ts';
import { wallFeet } from './01-古城无声.ts';
import { hpOnBeam, liuEnd, nockedTip } from './02-追兵落城.ts';
import { A3END, chaseBreaks, chaseEnv, chaseHits, chasePulses, hpSteps, hpTimes, HP_BURST, HP_PHASE, hpTrack, liuMortarPaths, liuRocketHits, liuTimes, liuTrack, PARRY_HOLD, WALL_HOLD } from './追逐.ts';
import { firstShot } from './风矢.ts';
import { DUST_LIT, fallingPuffs, PEBBLE } from './落灰.ts';
import type { ArrowState, Beat, BlockPos, BowFanSpec, EnvDef, HuangPanState, LiuState, LiYingState } from './类型.ts';
import { hold, leap, sprint, styled, track } from './起-走位.ts';
import { moverPose } from './起-姿势.ts';
import { shriekAfter } from './起-振动.ts';

const key = '6-风矢借道';
const liFeet = wallFeet;
const beamFeet = hpOnBeam.feet;
const toShooter = yawFromTo(liFeet, beamFeet);
const dH = norm3([beamFeet[0] - liFeet[0], beamFeet[1] - liFeet[1], 0]);
const liLeft: V3 = [-dH[1], dH[0], 0];
const liRight: V3 = [dH[1], -dH[0], 0];
/** 他身上的一点（前、右、上，米）→ 场景坐标 */
const onBody = ([f, r, u]: readonly [number, number, number]): V3 => add3(add3(liFeet, [0, 0, u]), add3(scale3(dH, f), scale3(liRight, r)));
// 磕箭那一帧（上撩碰上那一刻）刀根、刀尖在他身上的位置：照 库/特效/拔刀剑剑技/刀位.ts 的 bladePoints（handMatrix × bladeInHand，刀光拖尾的根、尖两点）
//   离线算的（刀位.ts 引 three，戏里不能引），招式关键帧都挂在 hitT 上，这几点相对他不变；换了上撩的姿势要重算。碰点取刀身离刀根 45% 那一点
//   （剧本：刀刃在身前一米接住箭尖）。斩击弧用同一把刀的刀尖：hitT 前 2 帧（左下）、hitT、后 1 帧（右上）三点
const bladeRoot = onBody([0.802, 0.425, 1.46]);
const bladeTip = onBody([1.725, 0.589, 1.575]);
const arcTips = [onBody([0.799, -0.885, 0.456]), bladeTip, onBody([0.689, 1.042, 2.484])] as const;
const contact = lerpV(bladeRoot, bladeTip, 0.45) as V3;
const arrowDir = norm3(sub3(contact, nockedTip));
const release = firstShot.release - storyAt(key, 0);
/** 鼓风机在段头化出来开始转（6-追兵落城 末只拉满弓）：头 3 帧是空弓，再一闪化出来 */
const FAN_IN = 0.05;
const fanSpinStart = storyAt(key, FAN_IN);
const hitT = release + dist3(nockedTip, contact) / firstShot.speed;
// 挑飞：箭由画面按 交锋.ts 画（弹飞速度 = 来箭速度 × 0.35、重力 20、按故事秒飞，打击停顿里照飞）。要它 52 米/秒挑上去，
//   arrowVel 只好给 52 / 0.35 的大小（方向照真的来箭；HitEvent 没有弹飞速度的字段）。瞄 (−1095.5, −29.9, 195.6)，
//   起-核对 按这条弹道逐 1/600 秒找头一块实心：0.340 秒扎进屋子西头上方那块垂岩（格 (−1096, −31, 195)，离东沿一格），离屋里感测体 17 格，原版听不见
const DEFLECT_V = 52;
const deflectAim = norm3(sub3(G4(-1095.5, -29.9, 195.6), contact));
const ceilingHit = G4(-1095.56, -30.99, 195.6);
const ceilingT = hitT + 0.34 - PARRY_HOLD;
const deflectDir = norm3(sub3(ceilingHit, contact));

// ---------- 李樱 ----------
// 居合上撩（拔刀即撩，逆袈裟）：iaiReady 压腰按刀，箭到前 12 帧再压（同 招式-李樱.ts 的 iaiSlash 那一压），前 4 帧刀从左腰出鞘、刀尖从左下往右上撩
//   （刀身方向 120° → 345°，5 帧，线性；低的那一截刀尖往左偏 40～60°，不扫到脚下的地），箭到那一帧刀尖朝前上 20°；身子照 deflectUp 撩到顶的样子，残心 14 帧。
//   招式库的 iaiSlash 是横扫、deflectUp 是刀已出鞘的上挑，这里是两样拼的
const DRAW = f(4);
const STRIKE = f(5);
const liCut = (hit: number): Move => {
  const [t0, draw, done] = [hit - f(12), hit - DRAW, hit - DRAW + STRIKE];
  const aim = aimTrack([[draw, 120, -40], [hit - f(2), 215, -62, 0], [hit, 290, 10, 0], [done, 345, 35, 0], [done + f(14), 348, 36]]);
  return move({
    name: '居合上撩', t0,
    keys: [
      { t: t0, pose: { ...poses.iaiReady }, ease: 'out' },
      { t: draw, pose: { ...poses.iaiReady, pitch: -28, twist: 36, armR: 18, armRRoll: 18, elbowR: 78, headYaw: -30, legR: 54, kneeR: 82 }, ease: 'inOut' },
      { t: done, pose: { pitch: -2, twist: -12, armR: 132, armRRoll: -12, armRYaw: 0, elbowR: 16, armL: -30, armLRoll: -30, elbowL: 30, headYaw: 6, headPitch: 18, legR: 66, kneeR: 70, legL: -36, kneeL: 22 }, ease: 'linear' },
      { t: done + f(14), pose: { armR: 138, twist: -16, headPitch: 24 }, ease: 'out' },
    ],
    hits: [hit], cancel: done + f(10), end: done + f(14),
    blade: (t) => (t < draw ? sheathed : { drawn: true, ...aim(t) }),
  });
};
// 看见那一点冷光（「远光」一镜开头）身子一绷、上身拧过来，切到「按刀」近景时扣鞘、推锷、压腰，0.2 秒压到底，一直绷到箭到前 12 帧再压
const noticeT = 0.4;
const iaiT = 0.64;
const cutMove = liCut(hitT);
const cutDraw = hitT - DRAW;
const cutDone = cutDraw + STRIKE;
// 按刀（用户 12-05：方块人肢体要像真人。看片：这一镜两拳悬在胸腹前，响着扣鞘、推锷两声却读不出按刀）：左手扣住鞘口、把鞘连刀提到身前，
//   右手握上刀柄，绷到拔刀。方块人胳膊 9 像素，鞘挂在腰上时刀柄离右肩 12 像素以上（姿势库 iaiReady），要左手把鞘提过来。
//   鞘、刀、两手照收刀那套约束摆（库/物品/拔刀剑收刀.ts 的 sheathConstraint：start = tipIn = sheathed，没有对口、入鞘两段）：
//   - 扣鞘（声音.ts：按刀一镜起 + 0.04）：左手正好扣上鞘口，鞘跟着左手往身前提（约束的 prepare 段）
//   - 推锷（+ 0.13）：鞘提到位、右手同时握上刀柄，整把刀往刀柄那头一磕（clickRecoil 取负）
//   - 提到哪：方块人的胳膊没有往外甩肘那一下（约束的 IK 只有前摆、roll、肘），手放在身前正中，胳膊就斜着插进肚子；扶鞘的左手要在左胯外侧、
//     握柄的右手要在柄头（离开两手 9.8 像素），鞘口提到左胯前、鞘朝左后横过去、柄朝右前上翘。用两手 IK 以后整身姿势体检搜出来的：
//     左手不穿身，右上臂贴着肚子插进 1.4 像素（改前垂着的两拳 1.3）。拇指抵锷：左拳前沿离鞘口 1.4 像素（扶点往里 3.4）、拳在刀背那一侧
//   - 拔刀那一下鞘弹回腰上（鞘引き），刀从右手里出来接着撩：比起鞘里的刀，拔刀那一帧的刀握点差 1.4 像素、刀向差 17°，一帧里看不出来
const CLASP = 0.66;
const PUSH = 0.75;
/** 鞘口提到哪、往刀柄那头朝哪（髋坐标系、像素）：水平朝右前 30°、往上 15° */
const HOLD_MOUTH = [-5, 5.5, 16] as const;
const HOLD_DIR = [Math.cos(rad(15)) * Math.cos(rad(30)), Math.cos(rad(15)) * Math.sin(rad(30)), Math.sin(rad(15))] as const;
export const holdSheath: SheathTiming = {
  sheathStart: CLASP,
  start: PUSH,
  tipIn: PUSH,
  sheathed: PUSH,
  // 拔刀前一刻松开（这两刻之间没有帧）：鞘弹回腰上，刀改由右手拿着（居合上撩的刀位）
  release: [cutDraw - 0.002, cutDraw - 0.001],
  clickRecoil: { px: -0.8, dur: 0.12 },
  // tipInGrip 在这里只定鞘的朝向（没有对口、入鞘）；握点滑到 3.8 = 合锷以后右手顺柄滑到柄头（约束里滑多少按刀进鞘多深算，全进是 3.8）
  geometry: { receiveMouth: HOLD_MOUTH, tipInGrip: [0, 1, 2].map((i) => HOLD_MOUTH[i]! + 5 * HOLD_DIR[i]!) as [number, number, number], pullBack: 0, holdLocal: [0, 2.6, 3.4], maxGripSlide: 3.8 },
};
/** sheathConstraint 推锷以后给胸多拧 25°、头少转 25°（收刀入鞘时右手够刀柄用的）。按刀两手的解按不多拧算，这里先扣掉，画出来的胸、头照关键帧 */
const holdExtraTwist = (t: number) => (t < PUSH || t >= holdSheath.release[1] ? 0 : 25 * (1 - smoothstep01((t - holdSheath.release[0]) / (holdSheath.release[1] - holdSheath.release[0]))));
/** 手臂照约束的解（[臂, roll, 肘]，按刀.test.ts 核）：左手扶鞘，鞘提起来 k = 0、¼、½、¾、1；右手推锷那一刻握柄；都按胸拧 28° 算。左手拔刀前一刻另算（胸拧到 36°） */
const CLASP_ARM_L = [
  [-10.73, 0.51, 21.08],
  [-19.45, -0.64, 53.28],
  [-15.69, -1.05, 68.07],
  [-3.85, 0, 72.75],
  [14.79, 3.91, 66.59],
] as const;
const PUSH_ARM_R = [42.92, 20.85, 26.97] as const;
const RELEASE_ARM_L = [27.48, 14.6, 48.5] as const;
/** 鞘提起来的进度：同 sheathConstraint（扣鞘到推锷 smoothstep） */
const liftK = (t: number) => smoothstep01(win(t, CLASP, PUSH));
const armAlong = (table: readonly (readonly [number, number, number])[], k: number) => {
  const x = k * (table.length - 1);
  const i = Math.min(table.length - 2, Math.floor(x));
  return [0, 1, 2].map((c) => lerp(table[i]![c]!, table[i + 1]![c]!, x - i)) as [number, number, number];
};
/** 两手往刀上去：左手 0.52 起往鞘口去、扣鞘时到（扣鞘到推锷照约束的解跟着鞘走），右手 0.56 起往刀柄去、推锷时到 */
const gripArms = (t: number) => {
  const L = t < CLASP ? CLASP_ARM_L[0] : armAlong(CLASP_ARM_L, liftK(t));
  const reachL = smoothstep01(win(t, 0.52, CLASP));
  const reachR = smoothstep01(win(t, 0.56, PUSH));
  return {
    armL: lerp(poses.tense.armL, L[0], reachL),
    armLRoll: lerp(poses.tense.armLRoll, L[1], reachL),
    elbowL: lerp(poses.tense.elbowL, L[2], reachL),
    armR: lerp(poses.tense.armR, PUSH_ARM_R[0], reachR),
    armRRoll: lerp(poses.tense.armRRoll, PUSH_ARM_R[1], reachR),
    elbowR: lerp(poses.tense.elbowR, PUSH_ARM_R[2], reachR),
  };
};
// 完整四阶段拔刀剑收刀（用户 12-04 第 8 条推广）：血振甩刀 → 举弧找鞘口 → 沿鞘弧两段推入 → 合锷「咔」+ 微回弹 → 松手鞘回腰；
// click 锚定原第 219 帧收刀音效时刻（动作秒 3.5374 / 画面秒 3.6374 / 故事秒 19.650s 逐刻触发 efn.yamato_in），一毫秒不漂移
const chiburiStart = cutMove.end + 0.2;
const click = cutMove.end + 0.3 + f(22);
const sheathePlan = buildKatanaSheathePlan({
  chiburiStart,
  click,
  headYaw: -14,
  headPitch: 4,
  holdSec: 0.09,
  releaseSec: 0.17,
  endPose: { ...poses.tense, headPitch: 4 },
});
const sheathePoseTrack = poseTrack([
  { t: cutMove.end, pose: { pitch: -2, twist: -16, armR: 138, armRRoll: -12, armRYaw: 0, elbowR: 16, armL: -30, armLRoll: -30, armLYaw: 0, elbowL: 30, headYaw: 6, headPitch: 24, legR: 66, kneeR: 70, legL: -36, kneeL: 22 } },
  ...sheathePlan.keys,
]);
const outWool: BlockPos = [-1080, -51, 196];
const outFeet = feetOnWool(outWool);
// 鞘归腰（releaseEnd = click + 0.26）以后起跳预备才开始（预备 8 帧，起跳在 click + 0.42）：原来 click + 0.28 起跳，预备压在收刀松手上（看片乙 必改 2）。
// 从墙上往下跳，两臂只往前下甩（armSwing 0.4），不举过头顶（用户 12-05 第 8 条）
const leapOff = leap(liFeet, outFeet, click + 0.42, { T: 0.55 });
const liTakeoff = jumpTakeoff(leapOff.t0 - f(8), { armSwing: 0.4 });
/** 跃下东墙那一跳空中的左臂：往前外侧张开找平衡（跑跳轨的跨步把左臂举到 140°，用户 12-05 第 8 条嫌诡异）；右臂照跨步，落地前垫羊毛那一挥要用 */
const dropArmL = { armL: 52, armLRoll: -34, elbowL: 28 };
// 墙外地面脚底 −51（羊毛垫在地上，站上去 −50）：从羊毛上一步跨下去，沿 z 198.5 往东（这一排地面平，没有凸起的格；这几下都在画外）
const liStepOff = leap(outFeet, G4(-1076.5, -51, 197.6), leapOff.t1 + 0.08, { vh: 34 });
const liRun = sprint([G4(-1076.5, -51, 197.6), G4(-1073.5, -51, 198.5), G4(-1066.5, -51, 198.5)], liStepOff.t1, { v: 38, v0: 30, ramp: 0.06 });
export const liTrack = track([hold(liFeet, 0, leapOff.t0, 'stand', toShooter), leapOff, styled(hold(outFeet, leapOff.t1, leapOff.t1 + 0.08, 'land'), 'soft'), liStepOff, liRun]);
const LI_GONE = liRun.t1;
const bladeAt = (t: number): BladeAim => {
  if (t < cutMove.end) return cutMove.blade!(t);
  if (t < chiburiStart) {
    // 破顶镜拍垂岩时在画外顺滑收臂起手，将刀身朝向归至 162°（刃口朝下朝外，绝不翻面）
    const k = smoothstep01(win(t, cutMove.end, chiburiStart));
    return { drawn: true, angle: lerp(176, 162, k), side: lerp(28, 12, k) };
  }
  return sheathePlan.bladeAt(t);
};
const eastYaw = nearAngle(toShooter, yawToward(1, 0));
const liStand = (t: number) => {
  if (t >= cutMove.end) return placePose(sheathePoseTrack(t), liFeet, toShooter);
  // 站着望东 → 看见那一点冷光，身子往前一压、上身拧过来 → 扣鞘、推锷、压腰 → 居合上撩 → 残心
  const notice = smoothstep01(win(t, noticeT, noticeT + 0.2));
  const ready = smoothstep01(win(t, iaiT, iaiT + 0.2));
  // 上身先拧过来（「远光」从背后看得到肩一转）：胸不拧时刀柄提到位也离右肩 11 像素，够不着
  const turn = smoothstep01(win(t, 0.48, iaiT));
  const watch = full({ ...poses.tense, pitch: -6 - 4 * notice, headPitch: 6 + 4 * notice });
  const body = { ...mixJoints(watch, full(poses.iaiReady), ready), twist: poses.iaiReady.twist * turn, headYaw: poses.iaiReady.headYaw * turn, ...gripArms(t) };
  const p = applyMove(placePose(body, liFeet, toShooter), cutMove, t);
  const extra = holdExtraTwist(t);
  if (extra) return { ...p, twist: (p.twist ?? 0) - extra, headYaw: p.headYaw + extra };
  if (t < holdSheath.release[1] || t >= hitT) return p;
  // 拔出来以后左手离开鞘口：从扶鞘那个解混到居合上撩的左手，磕上那一刻混完（那一刻的姿势照原样，刀位、斩击弧都按它算的）
  const free = smoothstep01(win(t, holdSheath.release[1], hitT));
  return { ...p, armL: lerp(RELEASE_ARM_L[0], p.armL, free), armLRoll: lerp(RELEASE_ARM_L[1], p.armLRoll, free), elbowL: lerp(RELEASE_ARM_L[2], p.elbowL ?? 0, free) };
};
export const liYingAt = (t: number): LiYingState => {
  if (t < leapOff.t0) {
    // 完整四阶段收刀完成后望一眼东边、微抬下颌，跳之前一压一蹬（jumpTakeoff）
    const look = smoothstep01(win(t, sheathePlan.marks.releaseStart, leapOff.t0));
    const p = applyMove(liStand(t), liTakeoff, t);
    const pose = onGround({ ...p, yaw: lerp(toShooter, eastYaw, look), headPitch: (p.headPitch ?? 0) + 4 * look }, liFeet[2]);
    return {
      pose,
      blade: bladeAt(t),
      sheathing: t >= chiburiStart - 0.05 ? sheathePlan.timing : t > CLASP - 0.05 && t < holdSheath.release[1] ? holdSheath : undefined,
      trail: [{ start: hitT - 0.08, end: cutDone + f(12) }, sheathePlan.trail],
    };
  }
  // 跃下东墙，落地前往脚下甩一块羊毛，往东跑（不逃，迎上去）。起跳那一招照 applyMove 自己的 8 帧混出去，不在第 6 帧硬切（原来一帧手臂从头顶掉到腰侧，用户 12-05 第 8 条）
  const p0 = moverPose(liTrack, t, { place: true, phase0: 0.2 });
  const p = t < leapOff.t1 ? { ...p0, ...dropArmL } : p0;
  return { pose: applyMove(p, liTakeoff, t), blade: sheathed, hidden: t >= LI_GONE };
};

// ---------- 黄叛 ----------
const aimYaw = yawFromTo(beamFeet, liFeet);
const aimPitch = (Math.atan2(contact[2] - (beamFeet[2] + 1.6), Math.hypot(contact[0] - beamFeet[0], contact[1] - beamFeet[1])) * 180) / Math.PI;
const stunT = hitT + 0.15;
const shoulderT = hitT + 0.95; // 扛弓
const crouchT = hpTimes.jump - 0.28;
const jumpYaw = nearAngle(aimYaw, yawFromTo(beamFeet, hpTrack.at(hpTimes.jump + 0.3)));
const bowShoulder = { armL: 160, armLRoll: 20, elbowL: 120 };
// 从梁上往下跳进广场：右臂只甩到身前平举（armSwing 0.6，用户 12-05 第 8 条同类）
const hpTakeoff = jumpTakeoff(hpTimes.jump - f(8), { armSwing: 0.6 });
export const huangPanAt = (t: number): HuangPanState => {
  if (t < release) {
    // 拉满等风扇转起来；蓄满那一截拉弦的右手绷着抖，越到放箭抖得越凶（两个频率叠，不是一条正弦）。弓在左手、箭跟着弓，只抖右手，箭尖和风扇不错开
    const strain = smoothstep01(win(t, 0.75, release));
    const shake = strain * (1.6 * Math.sin(t * 61) + 0.9 * Math.sin(t * 89 + 1.3));
    const p = drawBowPose(beamFeet, aimYaw, 0, aimPitch, 1);
    return { pose: { ...p, armR: p.armR + shake, armRYaw: (p.armRYaw ?? 0) + 0.6 * shake, legR: 18, kneeR: 16, legL: -14, kneeL: 10 }, bowPull: 1 };
  }
  if (t < shoulderT) {
    // 撒放：拉弦的右手 0.07 秒从脸前甩到右后方、略高过肩（追兵的胳膊是一整根没有肘，往后甩只能整条胳膊往外后摆；armRYaw 正 = 往里收），
    //   停住（迎面气浪那一镜从他左前方看，右臂在他头的画左边伸出去），0.3 秒后慢慢收；弓手往前一送、身子往后一仰；看见那一点火星以后愣住、放下弓
    const fling = smoothstep01(win(t, release, release + 0.07)) * (1 - 0.7 * smoothstep01(win(t, release + 0.3, release + 0.75)));
    const push = bump(t, release, release + 0.3);
    const lower = smoothstep01(win(t, stunT, stunT + 0.5));
    const p = drawBowPose(beamFeet, aimYaw, 0, aimPitch * (1 - lower), 1 - 0.8 * lower);
    return { pose: { ...p, armR: p.armR + 20 * fling, armRYaw: (p.armRYaw ?? 0) - 115 * fling, armRRoll: -10 * fling, armL: p.armL + 5 * push, pitch: 6 * push - 3 * lower, legR: 18, kneeR: 16, legL: -14, kneeL: 10 }, bowPull: 0 };
  }
  if (t < hpTimes.jump) {
    // 扛起弓、咬牙，一压一蹬（跑跳.ts 的 jumpTakeoff，左手扛着弓不甩）
    // 接：人物动作：扛弓（弓搭在左肩上，没有这一招，左臂摆成扛的样子）、咬牙
    const sh = smoothstep01(win(t, shoulderT, shoulderT + 0.3));
    const k = smoothstep01(win(t, crouchT, hpTimes.jump));
    const j = mixJoints(full(poses.tense), full({ ...poses.tense, ...bowShoulder }), sh);
    const p = applyMove(placePose(j, beamFeet, lerp(aimYaw, jumpYaw, k)), hpTakeoff, t);
    return { pose: onGround({ ...p, ...(sh > 0.5 ? bowShoulder : {}) }, beamFeet[2]) };
  }
  const p0 = moverPose(hpTrack, t, { phase0: HP_PHASE, burst: HP_BURST });
  // 起跳那一招照 applyMove 自己的 8 帧混出去（原来第 6 帧硬切，右臂一帧从举起掉下来）
  const p = applyMove(p0, hpTakeoff, t);
  const act = hpTrack.legAt(t).act;
  // 跑的时候弓还扛在肩上（左臂不摆）；广场冲刺与撞墙升为 5 槽高速残影，「墙内」正迎镜头关残影防糊脸
  const carry = act === 'run' || act === 'air' ? bowShoulder : {};
  return { pose: { ...p, ...carry }, afterimage: t < shot.wall[0] && (act === 'run' || act === 'crash') ? 'highSpeed' : false };
};

// ---------- 刘心忠 ----------
const liuLookYaw = yawFromTo(liuEnd, beamFeet);
const upPitch = (Math.atan2(beamFeet[2] + 1.5 - (liuEnd[2] + 1.6), Math.hypot(beamFeet[0] - liuEnd[0], beamFeet[1] - liuEnd[1])) * 180) / Math.PI;
export const liuAt = (t: number): LiuState => {
  if (t < liuTimes.first - 0.1) {
    // 仰头看着黄叛放箭；看见那一点火星一怔，扭头往西望
    const flinch = bump(t, hitT, hitT + 0.4);
    const west = smoothstep01(win(t, hitT + 0.3, hitT + 0.8));
    const p = placePose(poses.tense, liuEnd, liuLookYaw);
    return { pose: { ...p, headPitch: lerp(Math.min(60, upPitch * 0.8), 10, west), headYaw: lerp(0, 35, west), pitch: -6 + 8 * flinch } };
  }
  // 超高速火箭跳：腾空阶段全开 5 槽高速残影
  const air = liuTrack.legAt(t).act === 'air';
  return { pose: moverPose(liuTrack, t, { armRScale: 0.5, phase0: 0.4, height: liuHeight }), afterimage: air ? 'highSpeed' : false };
};

// ---------- 箭、炮 ----------
// 磕上以前戏里画；挑飞那一截画面画（见上）；扎进垂岩以后插在那儿（画面画的那支接着往岩体里飞，看不见）
// 飞着的箭：箭尖从搭箭处直线飞到碰点（同 风矢计划 的箭，实体在箭尖后 0.225 格）、绕长轴自转（风矢计划 默认 1260 度/秒）
const ARROW_TIP_AHEAD = 0.225;
const ARROW_SPIN = 1260;
const arrowTipAt = (t: number): V3 => lerpV(nockedTip, contact, (t - release) / (hitT - release)) as V3;
const arrowsAt = (t: number): ArrowState[] => {
  if (t < release) return [];
  if (t < hitT) return [{ p: add3(arrowTipAt(t), scale3(arrowDir, -ARROW_TIP_AHEAD)), dir: arrowDir, spin: ARROW_SPIN * (t - release) }];
  if (t < ceilingT) return [];
  return [{ p: add3(ceilingHit, scale3(deflectDir, -0.3)), dir: deflectDir, spin: 1.2 }];
};
// 刘心忠火箭跳的炮：杖尖往脚边一发（追逐.ts 的 liuMortarPaths），起跳那一刻落地炸
const mortarPaths = liuMortarPaths(0, 0, A3END);
// 箭扎进垂岩以后，岩底贯墙级大洞往下落密集细灰与成片碎石雨（剧本「破顶后落灰」）
const roofDust = (() => {
  // storyAt 认的是画面秒：扎进垂岩以前有磕那一下的停顿
  const s0 = storyAt(key, ceilingT + PARRY_HOLD);
  const at = add3(ceilingHit, [0, 0, -0.4]);
  return [
    ...fallingPuffs({ sec: s0 + 0.04, at, spread: 2.2, spreadSec: 1.0, count: 48, speed: 3.0, size: 0.42, grow: 2.8, alpha: 0.55, life: 2.3, color: DUST_LIT, seed: 331 }),
    ...fallingPuffs({ sec: s0 + 0.1, at, spread: 2.0, spreadSec: 0.85, count: 32, speed: 9.5, size: 0.12, stretch: 0.65, alpha: 1, life: 1.5, color: PEBBLE, seed: 332 }),
  ];
})();

// 「追」那一截（放箭后 0.4～0.53 秒，离放箭点 120～160 米）沿路悬着的灰和幽匿粒子：箭过的那一刻被风推开
const CHASE_DUST = [100, 175] as const;
// ---------- 墙上的振动、第二声 ----------
const wallSensor: BlockPos = [-746, -51, 219];
const wallShrieker: BlockPos = [-747, -51, 222];
const wallHit = chaseHits.find((h) => h.kind === 'wall')!;
// 墙根那两级台阶 (−743, −50, 220)、(−743, −50, 221) 在撞线边上半格（开路胶囊边上按格抖，它们留下来），冲到墙跟前那两步一脚一个踩碎。
//   时刻按腿算（hpTimes.wall = 身子中心到墙面）；打中、停顿在前沿碰上墙面那一刻（wallHit.t，早 0.035 秒，追逐.ts 的 contact）
const stepBreaks = ([220, 221] as const).map((z, i) => ({ t: hpTimes.wall - 0.07, kind: 'sphere' as const, center: cellMid([-743, -50, z]), radius: 0.5, seed: 34 + 100 * i, maxDebris: 2 }));
// 追逐.ts 按原版算的一路感测体（这两级台阶踩碎时墙脚那几只已经收下前一脚了，不另算）
const pulses = chasePulses.filter((p) => p.t < A3END);
const second = shriekAfter(pulses, wallShrieker);
if (second.by.sensor.join() !== wallSensor.join()) throw new Error(`6-风矢借道：第二声该由墙脚感测体 ${wallSensor.join(',')} 引，现在是 ${second.by.sensor.join(',')}`);
const sensorOn = second.by.t;
const shriekT = second.t;
export const times = { release, hitT, ceilingT, cutT0: cutMove.t0, sheathe: chiburiStart, click, leapOff: leapOff.t0, liGone: LI_GONE, hpJump: hpTimes.jump, hpLand: hpTimes.plazaLand, wall: wallHit.t, sensorOn, shriekT };

// ---------- 镜头 ----------
const chestOf = (p: V3, h = 1.15): V3 => [p[0], p[1], p[2] + h];
const hpAt = (t: number) => huangPanAt(t).pose.loc as V3;
const fanDir = norm3(sub3(chestOf(liFeet, 1.1), nockedTip));
/** 顺着箭往前看的右手边（水平） */
const arrowRight = norm3([arrowDir[1], -arrowDir[0], 0]);
const arrowUp = norm3([-arrowDir[0] * arrowDir[2], -arrowDir[1] * arrowDir[2], arrowDir[0] ** 2 + arrowDir[1] ** 2]);
/** 箭身中点（箭尖往回 0.45 格） */
const arrowMid = (t: number): V3 => add3(arrowTipAt(t), scale3(arrowDir, -0.45));
/** 风矢计划 的鼓风机中心：箭尖前 0.04 + 半个边长（0.3 格） */
const fanCenter = add3(nockedTip, scale3(fanDir, 0.19));
/** 黄叛拉弓的朝向：前（朝李樱）、左（南，「放」那一边；这一截机位都在箭路南边，箭一直往画左飞，不越轴） */
const aimF: V3 = [-Math.sin(rad(aimYaw)), Math.cos(rad(aimYaw)), 0];
const aimL: V3 = [-Math.cos(rad(aimYaw)), -Math.sin(rad(aimYaw)), 0];
const hpFace = add3(beamFeet, [0, 0, 1.65]);
/** 「远光」：李樱背后 8 米看 370 米外那一点冷光——风扇压在画面上方 3°（135 mm 竖着半幅 4.3°），他的后脑勺、肩在左下压一角 */
const glintAim = (from: V3): V3 => add3(fanCenter, [0, 0, -dist3(from, fanCenter) * Math.tan(rad(3))]);
const noticePos = add3(add3(liFeet, scale3(dH, -8)), add3(scale3(liRight, 0.8), [0, 0, 2.1]));
/** 「蓄满」「迎面气浪」看的那一点：风扇和他的脸中间 */
const fanFaceMid = (k: number) => lerpV(fanCenter, hpFace, k) as V3;
// 6-追兵落城 末拉满弓，这一段从风扇化出来开始（用户 12-05「编排分镜」：时间靠换机位、交叉剪辑分，不快进慢放）：
//   化扇 0.4 → 李樱察觉（远光 0.22、按刀 0.23）→ 蓄满 0.45 → 放 0.18 → 迎面气浪 0.32 → 追 0.13 → 远 → 迎 → 磕。
//   放箭后的气浪环（0.34、0.55 秒）、梁上被吹飞的灰（1 秒多）、风扇散掉（0.36 秒）都按原速设计，「放」「迎面气浪」两镜一共 0.4 秒看得完。
//   箭在放箭后 0.27 秒擦过第五根石柱顶，那时是「迎面气浪」（机位朝东、柱子在镜头背后），看不见，不给擦柱的火星和声。
// 「追」「远」「迎」的机位见各镜注释（第三版二轮、三轮复看定的）
const shot = {
  form: [0, 0.4],
  notice: [0.4, 0.62],
  grip: [0.62, 0.85],
  charge: [0.85, 1.3],
  loose: [1.3, 1.48],
  blast: [1.48, 1.8],
  // 「追」从箭飞出 120 米拍到 159 米：1.733 那一下机位擦着箭路南边一根垂岩（游戏 −819, −36, 226）过去、左半边画面盖上一格黑青块，从 1.8 开拍已经过了它
  chase: [1.8, 1.93],
  wide: [1.93, 2.17],
  meet: [2.17, 2.36],
  // 磕多留 8 帧看他撩完、箭往上飞：破顶那一镜头 8 帧箭还没到、岩底几乎全黑（复看甲 轻），裁掉
  parry: [2.36, hitT + 0.153],
  roof: [hitT + 0.153, chiburiStart - 0.03],
  flick: [chiburiStart - 0.03, leapOff.t0 + 0.25],
  // 不提前切（看片乙 可留 5 嫌梁上空镜 0.33 秒）：「跳广场」开头 14 帧他在暗处只有 6% 高，比空梁更像黑帧（静帧核过）
  takeoff: [leapOff.t0 + 0.25, 5.05],
  // 「跳广场」落地后 0.1 秒（他起跑那一刻）就切，「冲」从他已经跑起来拍：落地以后 0.5 秒里刘心忠头一炮炸在画下沿、金色放射线扫满画、
  //   镜头往西摇只剩翻滚碎块（第三版二轮复看甲 严重 2）
  dive: [5.05, hpTimes.runStart],
  // 「冲」跟到他以 91.0 m/s 爆发冲穿广场南边柱廊的豁口（7.04）：撞墙那一镜的机位在柱廊南边，他还在柱廊北边时被柱子挡着
  run: [hpTimes.runStart, 7.04],
  // 撞墙另给一镜：原来「冲」一直跟到墙根，机位停在墙根台阶前，他转向墙那几帧擦着镜头过、半屏糊块（看片甲 轻 441–444）；
  //   撞上、停 3 帧、扎进墙里都在这一镜，切在墙西面快炸开那一刻
  crash: [7.04, 7.36],
  // 墙内 + 第二声一镜拍到段尾（0.64 秒）：墙西面炸开、他迎着镜头冲出来从镜头底下穿过去，墙脚的尖啸体同时叫起来、环一圈圈往上冒。
  //   原来墙内 0.2 秒、第二声 0.28 秒分两镜，都太短读不出（复看甲 中 2）；段长不动，两样都要 0.35 秒以上只能并成一镜
  wall: [7.36, 99],
} as const;
const inShot = (t: number, [a, b]: readonly [number, number]) => t >= a && t < b;
/** 声音.ts 照分镜配鼓风机那几声：化出来、切到李樱（远光、按刀）、切回来蓄满（段内动作秒） */
export const fanShots = { fanIn: FAN_IN, notice: shot.notice[0], grip: shot.grip[0], iai: iaiT, charge: shot.charge[0] };
// 风扇在段头化出来（materialize：一圈冷光环、轮廓的棱长出来、外壳成形），0.5 秒转到满速；蓄满那一截大吸气，梁面、西边台阶上 1.2～3 格外的灰和幽匿粒子
//   打着旋卷进进风口（脚边 0.7 格里不起，不从他身后、脚底下绕：用户 10-10「人身上怎么也全都是粒子效果 这个不对吧？」）；出风口五圈压缩光环一圈圈往里缩、越来越亮。
//   梁面 = 游戏 x −720 那一格宽的加固深板岩（z 230～248，顶面 y −34）；西边台阶 = 底下 y −36 那层露出来的 x −721（顶面 y −35）
const FAN_GATHER = {
  rate: 320,
  lead: 0.75,
  reach: [1.2, 3] as const,
  floors: [
    { min: [G4(-720, 0, 0)[0], G4(0, 0, 248)[1]] as const, max: [G4(-719, 0, 0)[0], G4(0, 0, 230)[1]] as const, z: G4(0, -34, 0)[2] },
    { min: [G4(-721, 0, 0)[0], G4(0, 0, 248)[1]] as const, max: [G4(-720, 0, 0)[0], G4(0, 0, 230)[1]] as const, z: G4(0, -35, 0)[2] },
  ],
  avoid: { at: beamFeet, radius: 0.7 },
};
const FAN_CHARGE = { sec: 0.55, rings: 5, gain: 1.5 };

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  arrows: arrowsAt,
  homingMortars: [{ paths: mortarPaths }],
  // 鼓风机：化出来、起转、大吸气、压缩光环、放箭的气流锥、散掉都是 风矢计划 画的（materialize、gather、charge，见上）；箭飞那一截（自转、螺旋风痕、尾迹、风套）一直画到刀碰上、尾迹褪完
  //   dustSpan：「追」那一截沿路悬着的灰和幽匿粒子，箭过的那一刻被风推开（剧本「它掠过的屋顶上灰和幽匿粒子被掀起来」）
  //   scanSurfaces：沿路往下 7 格、往上 5 格里的面被风压掀起灰（第三版二轮复看甲「风矢掠过的城几乎没反应」；箭路 36～144 米离洞顶只有 2～5 米，192～258 米离城西的房顶 4～6 米）
  //   beacon：「远光」那一镜 370 米外看风扇只剩几个像素，风扇中心加一团 2.4 格宽的冷光晕（只这一镜给）
  //   随镜头取的（BowFanSpec 的 nearFade、farTrail、spiral）：「追」光片离镜头 0.8 格内不画、2 格画全（机位跟着箭飞，尾迹从镜头身边穿过去）；尾迹远看那层（宽 0.8 格）只在「远」给，
  //   1.5 倍（4K 下金线只有 6 像素高，三看甲 轻 2），近景里给两成（离镜头几米时它是一大片橙光）；「迎」顺着箭路往回看，箭后的螺旋压成一团白圈跟着箭（三看甲 轻 1），螺旋只给两成
  bowFans: (t): readonly BowFanSpec[] =>
    t < hitT + 0.15 && storyAt(key, t) >= fanSpinStart - 0.01
      ? [{ tip: nockedTip, dir: fanDir, spinStart: fanSpinStart, windStop: firstShot.release + 0.25, seed: firstShot.seed, visibility: 1, hitAt: contact, arrowSpeed: firstShot.speed, dustSpan: CHASE_DUST, scanSurfaces: { below: 7, above: 5 }, materialize: true, spinUpSec: 0.5, gather: FAN_GATHER, charge: FAN_CHARGE, ...(inShot(t, shot.notice) ? { beacon: 2.4 } : {}), ...(inShot(t, shot.chase) ? { nearFade: [0.8, 2.0] as const } : {}), farTrail: inShot(t, shot.wide) ? 1.5 : 0.2, ...(inShot(t, shot.meet) ? { spiral: 0.2 } : {}) }]
      : [],
  shots: [
    // 化扇：弓前大特写，机位在风扇前偏南、略高往回看，风扇在左下、他拉满的手臂和脸在后面：冷光一闪，轮廓的棱长出来、外壳成形，扇叶转快了糊成盘、吸气开始；镜头绕着风扇往正面挪、往前推
    { name: '化扇', t0: shot.form[0], t1: shot.form[1], cam: glideShot(shot.form[0], shot.form[1],
      { pos: add3(add3(add3(fanCenter, scale3(fanDir, 1.0)), scale3(aimL, 0.7)), [0, 0, 0.35]), tgt: add3(add3(fanCenter, scale3(fanDir, -0.35)), [0, 0, 0.22]), lens: 22 },
      { pos: add3(add3(add3(fanCenter, scale3(fanDir, 0.8)), scale3(aimL, 0.45)), [0, 0, 0.3]), tgt: add3(add3(fanCenter, scale3(fanDir, -0.35)), [0, 0, 0.2]), lens: 24 }) },
    // 远光：李樱背后 8 米、偏右 0.8、高 2.1，135 mm 长焦越过他右肩看东边：370 米外门框底梁上那一点冷光（真位置，加了光晕）压在画面上方，他的后脑勺、肩在左下；焦距慢推
    { name: '远光', t0: shot.notice[0], t1: shot.notice[1], cam: dollyShot(shot.notice[0], shot.notice[1], { pos: noticePos, tgt: glintAim(noticePos), lens: 125 }, { pos: noticePos, tgt: glintAim(noticePos), lens: 140 }) },
    // 按刀：他左前方中近景（同「磕」那一边，略低于脸）：两手落到刀前、压腰沉下去（poses.iaiReady，全片「手按刀柄」都是这一下），一直绷着；慢推
    { name: '按刀', t0: shot.grip[0], t1: shot.grip[1], cam: dollyShot(shot.grip[0], shot.grip[1],
      { pos: add3(add3(liFeet, scale3(dH, 1.85)), add3(scale3(liLeft, 1.05), [0, 0, 1.3])), tgt: add3(liFeet, [0, 0, 1.22]), lens: 28 },
      { pos: add3(add3(liFeet, scale3(dH, 1.7)), add3(scale3(liLeft, 0.97), [0, 0, 1.25])), tgt: add3(liFeet, [0, 0, 1.15]), lens: 30 }) },
    // 蓄满：回到黄叛，他左前方 40°、和风扇一样高（比脸低 0.4 米，微仰）：风扇满速在左下，梁面、台阶上的灰和幽匿粒子打着旋卷进进风口，出风口的光环一圈圈往里缩、越缩越亮，
    //   冷光照上脸和弓，拉弦的手在抖；慢推。
    //   不照剧本放到梁底下仰拍：比梁面低时梁的侧面一大块横在前景、他只剩上半截，正前方仰拍风扇又正挡脸；偏开 40° 风扇在左下、脸在右上，压缩光环看得出是圈
    { name: '蓄满', t0: shot.charge[0], t1: shot.charge[1], cam: dollyShot(shot.charge[0], shot.charge[1],
      { pos: add3(add3(add3(beamFeet, scale3(aimF, 2.5)), scale3(aimL, 2.0)), [0, 0, 1.2]), tgt: fanFaceMid(0.5), lens: 22 },
      { pos: add3(add3(add3(beamFeet, scale3(aimF, 2.25)), scale3(aimL, 1.8)), [0, 0, 1.22]), tgt: fanFaceMid(0.5), lens: 24 }) },
    // 放：梁南边侧面中景，出风口炸出一锥气流、一圈冲击扭曲，箭没了
    // 接：爆炸环境：梁上的灰被风矢吹飞、蜡烛一排灭掉
    //   放箭那一下机位被风往后推 0.45 米（0.12 秒缓出，不是震）
    { name: '放', t0: shot.loose[0], t1: shot.loose[1], cam: (t) => {
      const pos0 = G4(-721.3, -32.45, 239.4);
      const tgt = G4(-720.6, -32.75, 235.4);
      const blown = smoothstep01(win(t, release, release + 0.12));
      return { pos: add3(pos0, scale3(norm3(sub3(pos0, tgt)), 0.45 * blown)), tgt, lens: 22 };
    } },
    // 迎面气浪：他正前方偏南的反打（前 4.6、左 2.6、比梁面高 3 米，离箭路两米多；箭这时已在 24 米外）：两层气浪环迎着镜头扩开、从镜头身边扫过，
    //   梁面上的灰被吹飞、碎渣从梁沿往镜头这边崩，风扇崩成光点散掉，他撒放的右手甩到身后。机位偏南、抬高：正对着拍时顺着箭往外喷的那股灰
    //   0.3 秒后整个罩住他，偏开以后灰从画左边过去。头 0.15 秒机位被气浪往后推 0.35 米。debrisCap 0.22 防碎块贴镜头
    { name: '迎面气浪', t0: shot.blast[0], t1: shot.blast[1], debrisCap: 0.22, cam: glideShot(shot.blast[0], shot.blast[0] + 0.15,
      { pos: add3(add3(add3(beamFeet, scale3(aimF, 4.6)), scale3(aimL, 2.6)), [0, 0, 3.0]), tgt: add3(fanFaceMid(0.6), [0, 0, -0.17]), lens: 30 },
      { pos: add3(add3(add3(beamFeet, scale3(aimF, 4.95)), scale3(aimL, 2.65)), [0, 0, 3.02]), tgt: add3(fanFaceMid(0.6), [0, 0, -0.17]), lens: 30 }, 0.6) },
    // 追：跟着箭飞（参考片 6:46.67～6:47.07）。机位在箭身中点后 2.0 米、左（南）1.0、下 0.25，偏开箭轴 28°、一样 300 米/秒：箭杆、四片箭羽斜着看得清，
    //   箭朝画左飞，和「放」（梁南边）、「远」「迎」（都在箭路南边）同一边不越轴（原来在箭北边，一秒里箭先往左、再往右、再往左，第三版三看甲 中 1）；看着箭前 5 米
    { name: '追', t0: shot.chase[0], t1: shot.chase[1], cam: (t) => {
      const mid = arrowMid(t);
      return { pos: add3(mid, add3(scale3(arrowDir, -2.0), add3(scale3(arrowRight, -1.0), scale3(arrowUp, -0.25)))), tgt: add3(mid, add3(scale3(arrowDir, 5), scale3(arrowUp, -0.1))), lens: 26 };
    } },
    // 远：城的大远景（箭路南边 38 米、贴着洞顶往北看城），箭从画右入画那一刻切进来（第 116 帧，离镜头 30 米），一道亮线从右往左横穿，城西房顶一路被掀起灰；
    //   第 130 帧出画左就切（逐帧投过）
    { name: '远', t0: shot.wide[0], t1: shot.wide[1], cam: () => ({ pos: G4(-900.0, -33.8, 252.0), tgt: G4(-906.0, -41.5, 214.0), lens: 20 }) },
    // 迎：倒着跟——机位在箭身中点前 3.0 米、左（南）1.6、上 0.5，偏开箭轴 28°、一样 300 米/秒往后退，回头看着箭斜着扑过来，螺旋风痕、尾迹拖在它身后往城里退去
    { name: '迎', t0: shot.meet[0], t1: shot.meet[1], cam: (t) => {
      const mid = arrowMid(t);
      return { pos: add3(mid, add3(scale3(arrowDir, 3.0), add3(scale3(arrowRight, -1.6), scale3(arrowUp, 0.5)))), tgt: add3(mid, add3(scale3(arrowDir, -2.5), scale3(arrowUp, -0.2))), lens: 26 };
    } },
    // 磕：他左前方近景，居合上撩，刀刃在身前一米接住箭尖，停 6 帧
    { name: '磕', t0: shot.parry[0], t1: shot.parry[1], cam: (t) => {
      const k = smootherstep01(win(t, shot.parry[0], shot.parry[1]));
      return { pos: add3(add3(liFeet, scale3(dH, lerp(2.3, 2.1, k))), add3(scale3(liLeft, 2.0), [0, 0, 1.35])), tgt: lerpV(add3(liFeet, [0, 0, 1.2]), contact, 0.4) as V3, lens: 22 };
    } },
    // 破顶：垂岩底下东南边 4.6 米的半空，带势大圆摇镜顺滑追箭贯墙破顶（消除 0.26s 短镜五次缓动中段角加速尖峰）；debrisCap 0.22 防大碎石贴镜头爆闪
    {
      name: '破顶',
      t0: shot.roof[0],
      t1: shot.roof[1],
      debrisCap: 0.22,
      cam: glideShot(
        shot.roof[0],
        Math.max(ceilingT + 0.14, shot.roof[1]),
        { pos: G4(-1092.4, -32.2, 199.2), tgt: G4(-1093.0, -33.6, 196.0), lens: 20 },
        { pos: G4(-1092.4, -32.2, 199.2), tgt: G4(-1095.2, -31.6, 195.7), lens: 20 },
        0.15,
      ),
    },
    // 甩刀：正前微偏右 25° 黄金中近景慢推（照 6-第四声 3.5x 望远验收机位，东墙外空旷无遮挡），无遮挡看清「血振 → 找鞘口 → 沿鞘弧推入 → 合锷咔 → 回腰」，
    // 末段跃下东墙时顺势后退抬高并微广角跟拍，避免扑向镜头贴脸切李樱头顶
    { name: '甩刀', t0: shot.flick[0], t1: shot.flick[1], cam: smoothShot(shot.flick[0], shot.flick[1], (t) => {
      const p = liYingAt(Math.min(t, LI_GONE - 0.01)).pose.loc as V3;
      const push = smootherstep01(win(t, shot.flick[0], leapOff.t0));
      const jumpOut = smootherstep01(win(t, leapOff.t0 - 0.22, shot.flick[1]));
      const follow = 0.95 * smootherstep01(win(t, leapOff.t0 - 0.28, shot.flick[1]));
      const pos = add3(
        add3(liFeet, scale3(dH, lerp(2.58, 2.44, push) + 1.85 * jumpOut)),
        add3(scale3(liRight, lerp(1.24, 1.18, push) + 0.45 * jumpOut), [0, 0, lerp(1.08, 1.05, push) + 0.35 * jumpOut]),
      );
      const tgt = lerpV(add3(liFeet, [0, 0, lerp(1.07, 1.03, push)]), add3(p, [0, 0, 1.25]), follow) as V3;
      return { pos, tgt, lens: lerp(23, 25, push) - 4 * jumpOut };
    }, { posSigmaSec: 0.08, dirSigmaSec: 0.1, lensSigmaSec: 0.08 }) },
    // 起跳：梁南边侧面（同「放」那一镜的机位），黄叛扛着弓压腿、往东北一跃，越过塔东边飞出画面
    { name: '起跳', t0: shot.takeoff[0], t1: shot.takeoff[1], cam: smoothShot(shot.takeoff[0], shot.takeoff[1], (t) => ({ pos: G4(-721.3, -32.45, 239.4), tgt: lerpV(G4(-719.9, -32.6, 235.4), chestOf(hpAt(t), 0.8), 0.6 * smootherstep01(win(t, hpTimes.jump, hpTimes.jump + 0.3))) as V3, lens: 20 }), { posSigmaSec: 0, dirSigmaSec: 0.12 }) },
    // 跳广场：广场北墙头上 7 米高往下看，黄叛扛着弓从门框那边越过走廊墙飞下来，砸在右下 7 米外（地砖碎一圈、尘浪），刘心忠在左下火箭跳落进广场；
    //   原来在广场西边贴地，刘心忠正落在机位和黄叛落点中间，落地被他挡住、只看到一团白闪（看片甲 #11）
    //   落地起跑以后镜头跟着他往西摇（原来看点定在落点，他一跑就出画，后 0.17 秒画里只剩碎块）
    { name: '跳广场', t0: shot.dive[0], t1: shot.dive[1], debrisCap: 0.22, cam: smoothShot(shot.dive[0], shot.dive[1], (t) => {
      const land = smootherstep01(win(t, hpTimes.plazaLand - 0.3, hpTimes.plazaLand + 0.15));
      const run = smootherstep01(win(t, hpTimes.runStart - 0.12, hpTimes.runStart + 0.28));
      const tgt = lerpV(lerpV(chestOf(hpAt(Math.min(t, hpTimes.plazaLand)), 0.9), G4(-707.6, -49.4, 212.0), land), chestOf(hpAt(t), 0.9), run) as V3;
      return { pos: G4(-710.0, -43.0, 209.6), tgt, lens: 18 };
    }, { posSigmaSec: 0, dirSigmaSec: 0.24 }) },
    // 冲：贴着广场南沿侧后跟拍（广场 z 210～215 开阔），机位在他东南（身后）约 2.6、南 2.7 米（不越 z 215.1、开局不穿东墙 x -705）、高 1.45，
    // 视线锚定黄叛身前 1.5 米仅微带 5% 刘心忠前瞻，让 91 m/s 爆冲黄叛、破风锥与残影稳居黄金区不被右边界裁切；debrisCap 0.22 防爆墙巨石贴镜头爆闪
    { name: '冲', t0: shot.run[0], t1: shot.run[1], debrisCap: 0.22, cam: smoothShot(shot.run[0], shot.run[1], (t) => {
      const p = hpAt(t);
      const liuP = smoothPoint((u) => liuAt(u).pose.loc as V3, t, { sigmaSec: 0.2, zSigmaSec: 0.28, minSec: shot.run[0], maxSec: shot.run[1] });
      const pos: V3 = [softMin(softMax(p[0] + 2.6, G4(-729, 0, 0)[0], 1.6), G4(-706.0, 0, 0)[0], 0.8), softMax(G4(0, 0, 215.1)[1], p[1] - 2.7, 0.35), p[2] + 1.45];
      const lead: V3 = [p[0] - 1.5, p[1], p[2] + 1.05];
      return { pos, tgt: lerpV(lead, chestOf(liuP, 1.0), 0.05) as V3, lens: 20 };
    }, { posSigmaSec: 0.07, posZSigmaSec: 0.12, dirSigmaSec: 0.08 }) },
    // 撞墙：墙根东南边 6 米贴地带势大圆摇镜，稳收 91.0 m/s 爆发冲入一肩贯墙撞穿西墙（停 3 帧、宽 6.2 格锯齿巨洞）；debrisCap 0.22 防贴镜头巨石闪白
    {
      name: '撞墙',
      t0: shot.crash[0],
      t1: shot.crash[1],
      debrisCap: 0.22,
      cam: glideShot(
        shot.crash[0],
        shot.crash[1],
        { pos: G4(-737.6, -49.2, 220.4), tgt: lerpV(chestOf(hpAt(shot.crash[0]), 1.0), G4(-742.9, -49.0, 221.9), 0.42) as V3, lens: 20 },
        { pos: G4(-737.6, -49.2, 220.4), tgt: G4(-742.9, -49.0, 221.9), lens: 20 },
        0,
      ),
    },
    // 墙内：沟西边台子上空、他冲出来的那条线上往下看墙脚，墙西面贯墙级贯穿大洞、成片砖墙喷涌，墙脚第二声尖啸体硬保护完好无损并冒出 3.6x 声波环；debrisCap 0.22 防砖块贴镜头
    { name: '墙内', t0: shot.wall[0], t1: shot.wall[1], debrisCap: 0.22, cam: dollyShot(7.77, 7.97, { pos: G4(-753.5, -46.6, 224.0), tgt: G4(-746.4, -49.6, 222.6), lens: 22 }, { pos: G4(-753.5, -46.6, 224.0), tgt: G4(-746.5, -49.9, 222.5), lens: 40 }) },
  ],
  stops: [{ t: hitT, hold: PARRY_HOLD }, { t: wallHit.t, hold: WALL_HOLD }],
  hits: [
    // 放箭那一下的冲击环和震屏（风矢计划画气流锥和扭曲，震屏走打中）
    //   1.2 → 1.8（用户 12-05 第 13 条「特效保守，体现不出射箭的威力」）
    { t: release, at: nockedTip, kind: 'boom', strength: 1.8, dir: arrowDir },
    // 招架闪光缩到一半（夜幕原版 3.7 米宽的像素菱形正盖住他的脸和胸口，看片甲 12-03）
    //   灯压到三成半：离他胸口一米的白光把他整个人照成粉白（复看甲 轻 1356–1358；夜幕原版的配色不动）
    { t: hitT, at: contact, kind: 'parry', strength: 2.4, dir: arrowDir, blade: { root: bladeRoot, tip: bladeTip }, arrowVel: scale3(arrowDir, DEFLECT_V / 0.35), deflect: deflectAim, parryScale: 0.5, look: { light: { scale: 0.35 } } },
    // 箭扎进垂岩：重档（原来 1.0 一小团白，看片甲 #13）
    { t: ceilingT, at: ceilingHit, kind: 'wall', strength: 1.8, dir: deflectDir },
    { t: hpTimes.jump, at: beamFeet, kind: 'land', strength: 0.8, dir: [0, 0, -1] },
    ...chaseHits.filter((h) => h.t < A3END).map(({ hold: _h, ...h }) => h),
    // 刘心忠广场超高速火箭跳爆坑级迫击炮（3 层炽金定向推冲环 + 广场北墙脚爆墙飞石 + 近景控光严防洗白爆闪）
    //   点光压一半：跳广场末、冲那几炮把整面深板岩照成砂岩黄 6～12 帧（看片乙 该改 11）；只压这一段，6-破墙追击 照旧
    ...liuRocketHits(0, 0, A3END).map((h) => ({ ...h, look: { ...h.look, light: { ...h.look?.light, scale: (h.look?.light?.scale ?? 1) * 0.5 } } })),
  ],
  breaks: [
    // 风矢挑飞连穿垂岩贯墙级巨洞与成片碎石雨（离屋里感测体 16 格，原版听不见）
    {
      t: ceilingT,
      kind: 'capsule',
      from: add3(ceilingHit, scale3(deflectDir, -0.5)),
      to: add3(ceilingHit, scale3(deflectDir, 5.2)),
      t1: ceilingT + 0.08,
      radius: 2.35,
      height: 4.5,
      push: [0, 0, -1],
      preset: 'wallBreach',
      maxDebris: 240,
      chips: 720,
      particles: 2000,
      rimTilt: { width: 2.0, maxDeg: 30, maxLift: 0.42, density: 0.65, maxCount: 56 },
      trails: { count: 48, dur: 0.44, color: [1, 0.85, 0.42], width: 0.024, fall: 1.1, includeDebris: true },
      seed: 33,
    },
    ...chaseBreaks.filter((b) => b.t < A3END),
    ...stepBreaks,
  ],
  // 超高速观感：黄叛广场 91.0 m/s 撞墙前冲破风锥/3D流线 + 刘心忠 103～115.4 m/s 炽金火箭跳破风锥/流线/缎带
  speedDashes: [
    {
      t0: hpTimes.runStart,
      t1: shot.wall[0],
      posAt: (t) => chestOf(hpTrack.at(t), 1.0),
      style: 'knockback',
      minSpeed: 18,
      fullSpeed: 85,
      cone: { radius: 1.32, length: 4.4, lead: 0.85, rings: 3, opacity: 0.82 },
      streaks: { count: 34, radiusRange: [1.0, 3.4], length: 1.15, width: 0.02, alpha: 0.84 },
      ribbon: { lengthSec: 0.13, width: 0.36, opacity: 0.8 },
      intensity: 0.92,
      seed: 361,
    },
    ...liuTimes.hops
      .filter((h) => h.t < A3END)
      .map((h, i) => ({
        t0: h.t,
        t1: Math.min(h.land, A3END),
        posAt: (t: number) => chestOf(liuTrack.at(t), 1.0),
        style: 'rocket' as const,
        minSpeed: 16,
        fullSpeed: 95,
        cone: { radius: 1.55, length: 5.0, lead: 0.85, rings: 3, opacity: 0.8 },
        streaks: { count: 32, radiusRange: [1.0, 3.8] as const, length: 1.1, width: 0.02, alpha: 0.72 },
        ribbon: { lengthSec: 0.14, width: 0.38, opacity: 0.8 },
        intensity: 0.85,
        seed: 370 + i,
      })),
  ],
  boostRings: [
    // 放箭：出风口顺着箭炸出两层气浪环，近的一层快、远的一层大（用户 12-05 第 13 条，看片乙 该改 4）
    { t: release, at: add3(nockedTip, scale3(arrowDir, 0.35)), dir: arrowDir, radius: 3.4, durationSec: 0.34, rings: 3, style: 'wind', intensity: 0.8, seed: 391 },
    { t: release + 0.04, at: add3(nockedTip, scale3(arrowDir, 1.2)), dir: arrowDir, radius: 6.5, durationSec: 0.55, rings: 2, style: 'wind', intensity: 0.5, seed: 392 },
    // 磕箭：停顿完、招架那一闪褪下去时刀碰上那一点再炸开一圈风压（和闪光叠在一起把他整个人照白，静帧核过）
    { t: hitT + 0.02, at: contact, dir: arrowDir, radius: 3.2, durationSec: 0.32, rings: 2, style: 'wind', intensity: 0.3, seed: 393 },
    // 黄叛从门框 16 米砸落广场时的冲击气环
    { t: hpTimes.plazaLand, at: hpTrack.at(hpTimes.plazaLand), dir: [0, 0, 1], radius: 4.8, durationSec: 0.36, rings: 2, style: 'knockback', intensity: 0.78, seed: 381 },
  ],
  // 居合上撩那一刀的斩击弧（亮度 1），三点取同一把刀的刀尖（见上）
  swordArts: [{ kind: 'arc', arc: arcFromPoints(hitT - f(2), arcTips[0], arcTips[1], arcTips[2], { radiusScale: 1.3, minRadius: 1.4, sweepSec: f(3), intensity: 1, seed: 35 }) }],
  pulses,
  // 环境交互：撞穿广场西墙、落广场（碎渣一圈、尘浪、放射裂纹），疾跑每步压一个浅坑；箭扎进垂岩
  env: [
    // 放箭的风压贴着梁面顺着箭推出去、磕箭的风压擦着墙沿吹开：扬灰、吹起碎渣（用户 12-05 第 13 条）
    { kind: 'gust', t: release, at: beamFeet, dir: norm3([arrowDir[0], arrowDir[1], 0]), strength: 2.4, seed: 394 },
    { kind: 'gust', t: hitT, at: liFeet, dir: norm3([arrowDir[0], arrowDir[1], 0]), strength: 1.8, seed: 395 },
    ...chaseEnv.filter((e) => e.t < A3END),
    { kind: 'steps', t: hpTimes.runStart, steps: hpSteps.filter((s) => s.t < A3END), strong: true, by: '人', seed: 151 },
  ] satisfies EnvDef[],
  // 声波环放大 3.6 倍（原版一格大，叫后 0.5 秒才 0.4 格，看片甲 #5）
  shrieks: [{ t: shriekT, shrieker: wallShrieker, warning: 2, ringScale: 3.6 }],
  // 蓄力：鼓风机那一点冷光从放箭前 0.6 秒一路涨，放箭那一下一闪 0.18 秒褪掉（停顿以前，故事秒 − 段起点 = 动作秒）
  fx: (s) => {
    const t = s - storyAt(key, 0);
    const charge = smoothstep01(win(t, release - 0.6, release)) * (t < release ? 1 : 0);
    const flash = t >= release ? 1 - smoothstep01(win(t, release, release + 0.18)) : 0;
    const lights = charge + flash > 0.01 ? [{ at: add3(nockedTip, scale3(arrowDir, 0.4)), color: '#c8ecff', intensity: 11 * charge + 9 * flash, distance: 9 + 3 * flash }] : [];
    return { puffs: roofDust, lights };
  },
  wool: [{ t: leapOff.t1 - 0.16, cell: outWool }],
};

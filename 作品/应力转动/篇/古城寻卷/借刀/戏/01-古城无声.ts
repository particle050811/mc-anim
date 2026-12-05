// 6-古城无声（起 1，5 秒，第三版）：城西，李樱一个人，快而无声。不说话。分镜见 剧本.md「6-古城无声」，下面写的是实际落的坐标和为什么。纯函数。
// 用户 12-05 定发布版从这段开头剪、紧跟 2.5 秒高光钩子：8 秒压到 5 秒（看片甲 S1）。段从他第一跃的半空里切进来（原来头 0.3 秒画里没人），
//   跑跳原样只整体提前 HEAD 秒；屋里的站桩压掉：开箱提示 0.7 秒，闷响在他看提示时就来、他合箱起身望东一步跨上东墙。
// 路线（片场存档逐格量过，起-核对：脚下实心、身子两格空）：城西那排墙（z 206～214，顶面 y −46、脚底 −45，墙里外两层是羊毛和砖；墙顶 z 207、213 两排隔一格一个垛口）
//   东段 D 墙顶的羊毛上一跃 12 米过断口（x −1009～−1001 是空的）落在断了的桥上（z 211：x −1014～−1011 灰羊毛、上面长着幽匿脉，−1018～−1015 木板铺青地毯；
//   原版 1.20 脚步的振动按托着人的那一格算，羊毛、地毯都压振动，桥边垛口上的感测体 (−1014, −44, 213) 听不见；断口东头那块幽匿块他跳过去不踩）
//   → 一跃 16 米过豁口落在 C 段东头（羊毛 [−1035, −45, 211]，旁边墙顶上两只感测体 (−1031, −45, 210)、(−1031, −44, 207)
//   在 4～6 格里，纹丝不动：全片「羊毛 = 无声」的交代）→ 顺势滚下羊毛、沿 C 段 z 212 疾跑 → 跳到 B 段（羊毛 [−1064, −45, 212]，四周四只感测体都在 8 格内）一点就走
//   → 前空翻 22 米落在 A 段（羊毛 [−1086, −45, 212]）→ 朝北一跃 17 米越过街和南墙，落进兵营 #210 那间没顶的屋子，羊毛 [−1088, −47, 195] 就在箱子西面。
// 开箱前先往箱子和感测体 (−1092, −47, 191) 的连线上再垫一块羊毛 [−1090, −47, 193]（原版 OCCLUDES_VIBRATION_SIGNALS：开箱的 container_open 振动被它挡住；
//   脚下那块其实也在连线上，多垫这一块是他小心、也让观众看懂）。别的感测体都在箱子 8 格外。
// 末尾东边远远一声闷响：追兵跳进竖井时带下来的碎石先砸到井底（6-追兵落城 第一镜碎石在人前面落），声从 380 米外来，洞顶落灰。
import type { V3 } from '@engine/core/坐标.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { smoothPoint } from '@engine/core/机位.ts';
import { lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { lootPose, mixPose } from '../../古城戏台/古城戏.ts';
import { add3, bump, lerpV, nearAngle, norm3, scale3, win, yawToward } from '../动作/关键帧.ts';
import { dollyShot, smoothShot } from '../动作/镜头.ts';
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { spots } from '../地点.ts';
import { segmentSpans, storyAt } from '../时钟.ts';
import { DUST_LIT, fallingPuffs, motesAt, planMotes } from './落灰.ts';
import type { Beat, BlockPos, LiYingState, ScreenFx } from './类型.ts';
import { glide, hold, leap, sprint, styled, track, woolBefore } from './起-走位.ts';
import { mixPose as blendPose, moverPose } from './起-姿势.ts';

const { chestId } = spots.barracks;
const gz = (x: number, y: number, z: number): V3 => G4(x, y, z);

// ---------- 羊毛 ----------
/** 落在 C 段东头（感测体前景那一镜） */
export const woolC: BlockPos = [-1035, -45, 211];
/** B 段（一点就走） */
export const woolB: BlockPos = [-1064, -45, 212];
/** A 段（空翻落下） */
export const woolA: BlockPos = [-1086, -45, 212];
/** 屋里箱子西面，他站着开箱的那一块 */
export const standWool: BlockPos = [-1088, -47, 195];
/** 箱子 → 感测体 (−1092, −47, 191) 连线上，开箱前另垫的那一块 */
export const shieldWool: BlockPos = [-1090, -47, 193];
const standFeet = feetOnWool(standWool);

// ---------- 走位（段内秒） ----------
/** 跑跳整体比原来（第五轮）早多少秒：段第一帧他已在第一跃半空里、快落到桥上（原来 0.45 秒那一刻） */
const HEAD = 0.45;
/** 他从画面右边进来那一刻（之前在画外；现在在段开头以前） */
const ENTER = 0.3 - HEAD;
// 过断口：从 D 段墙顶羊毛 (−999, −46, 211) 上起跳，飞进画面落在桥东头的羊毛上，不停接着跑
const jump0 = leap(gz(-998.3, -45, 211.5), gz(-1011.4, -45, 211.5), 0.15 - HEAD, { vh: 35 });
const run1 = sprint([gz(-1011.4, -45, 211.5), gz(-1017.9, -45, 211.5)], jump0.t1, { v: 35, v0: 35 });
const jumpGap = leap(run1.at(run1.t1), feetOnWool(woolC), run1.t1, { vh: 35 });
const landC = hold(feetOnWool(woolC), jumpGap.land, jumpGap.land + 0.06, 'land', yawToward(-1, 0));
// 滚下羊毛（落差 1 格）往西 6 米，22 → 13 米/秒：先往西南滚到羊毛西南角、从那儿翻下墙顶 z 212 那一排（羊毛西边 z 211 那格 (−1036, −46) 是空的）
const rollC = sprint([feetOnWool(woolC), gz(-1034.95, -44, 212.0), gz(-1036.2, -45, 212.35), gz(-1040.2, -45, 212.3)], landC.t1, { v: 22, v0: 22, v1: 13, ramp: 0.01, brake: 0.24, act: 'roll' });
const runC = sprint([gz(-1040.2, -45, 212.3), gz(-1049.6, -45, 212.5)], rollC.t1, { v: 36, v0: 13, ramp: 0.08 });
const jumpB = leap(runC.at(runC.t1), feetOnWool(woolB), runC.t1, { vh: 36 });
const touchB = styled(hold(feetOnWool(woolB), jumpB.land, jumpB.land + 0.07, 'land', yawToward(-1, 0)), 'soft');
const flipA = leap(feetOnWool(woolB), feetOnWool(woolA), touchB.t1, { vh: 36, act: 'flip', yaw: yawToward(-1, 0) });
const landA = hold(feetOnWool(woolA), flipA.land, flipA.land + 0.09, 'land', yawToward(-1, 0));
const jumpRoom = leap(feetOnWool(woolA), standFeet, landA.t1, { vh: 30 });
const landRoom = hold(standFeet, jumpRoom.land, jumpRoom.land + 0.12, 'land');
export const liTrack = track([jump0, run1, jumpGap, landC, rollC, runC, jumpB, touchB, flipA, landA, jumpRoom, landRoom]);
/** 落进屋子以后：刹住、转身朝东对着箱子 */
const settle = { t0: landRoom.t1, t1: landRoom.t1 + 0.24 };

const faceNorth = yawToward(-0.12, 1);
const faceChest = nearAngle(faceNorth, yawToward(1, 0));
// 屋里一拍接一拍（用户 12-05：压站桩）：转身时甩羊毛 → 甩完就开箱 → 提示 0.7 秒 → 闷响打断他 → 合箱起身、头转向东 → 一步跨上东墙，段尾站定
const shieldAt = settle.t0 + 0.08;
// 甩羊毛那一挥（shieldAt 前 0.1 到后 0.12）挥完才换开箱的姿势
const open = shieldAt + 0.27;
const uiIn = open + 0.08;
const uiOut = uiIn + 0.7;
const standUp = uiOut + 0.05;
const stepUp = standUp + 0.2;
export const times = {
  enter: ENTER,
  landC: jumpGap.land,
  landB: jumpB.land,
  landA: flipA.land,
  landRoom: jumpRoom.land,
  shieldWool: shieldAt,
  open,
  uiIn,
  hoverTome: uiIn + 0.12,
  uiOut,
  close: standUp + 0.05,
  standUp,
  boom: uiOut + 0.02,
  lookEast: standUp,
  stepUp,
  /** 一步跨上东墙站定（段尾） */
  onWall: stepUp + 0.3,
};
/** 段长（时钟.ts 定）：远声那一镜推到段尾 */
const SEG_SEC = segmentSpans['6-古城无声'].end - segmentSpans['6-古城无声'].start;
/** 东墙墙沿（一格高的断墙，墙顶 y −47）上他垫的一块羊毛：屋里感测体 (−1092, −47, 191) 离这儿 7 格，踩在石头上会出振动（它旁边就是尖啸体） */
export const wallWool: BlockPos = [-1086, -46, 195];
/** 站在墙沿羊毛上（脚底 −45）：6-追兵落城、6-风矢借道 里他站在这儿往东望，从门框底梁看过来没有挡（起-核对 量过视线） */
export const wallFeet = feetOnWool(wallWool);
const faceEastWall = nearAngle(yawToward(1, 0), yawToward(1, -0.11));

// ---------- 李樱 ----------
/** 「城」那一镜到这儿为止：落羊毛那一镜的机位在他飞的那条线边上 1.4 米，再早切过去他还在镜头背后，头 4 帧画里只有一块羊毛（复看甲 轻）；
 *  这几帧他在「城」画心里往远处飞，看得见 */
const SHOT_CITY_END = jumpGap.land - 0.14;
export const liYingAt = (t: number): LiYingState => {
  if (t < jump0.t0) return { pose: placePose(poses.tense, jump0.at(jump0.t0), yawToward(-1, 0)), blade: sheathed, hidden: true };
  if (t < landRoom.t1) {
    const l = liTrack.legAt(t);
    // 落地前垫羊毛：右手往脚下一挥（落在桥上那一下脚下本来就是羊毛，不垫）
    const pose = moverPose(liTrack, t, { place: (l.act === 'air' || l.act === 'flip') && l !== jump0, phase0: 0.15, burst: 0.6 });
    // 残影只在「城」那一镜（侧着拍）给：落羊毛、疾行是身后跟拍，残影夹在镜头和他中间，两秒多他都是半透明的灰影（看片甲 12-03 #4）；
    // 飞跃 16m 大豁口那一瞬间升为 5 槽轻高速残影，其余段保持 3 槽，克制点缀不破坏无声潜行感
    const ghost = t < SHOT_CITY_END ? (l === jumpGap ? 'highSpeed' : l.act === 'run' || l.act === 'air' || l.act === 'flip') : false;
    return { pose, blade: sheathed, afterimage: ghost };
  }
  // 屋里：刹住转身（脚下羊毛），左手往身后连线上甩一块羊毛，蹲下开箱
  const turn = smoothstep01(win(t, settle.t0, settle.t1));
  const yaw = lerp(faceNorth, faceChest, turn);
  if (t < times.open - 0.15) {
    const fling = bump(t, times.shieldWool - 0.1, times.shieldWool + 0.12);
    const crouch = placePose({ ...poses.tense, pitch: -14, kneeR: 50, kneeL: 44, legR: 34, legL: 18 }, standFeet, yaw);
    // 接：人物动作：反手往身后甩方块（左手往后下方一挥，头不回）
    const pose = { ...crouch, armL: lerp(crouch.armL, -70, fling), armLRoll: lerp(crouch.armLRoll, -40, fling), headYaw: 12 * fling };
    // 落地卸力（跑跳轨）6 帧混进蹲姿：原来落地停住那一帧整个人一跳
    const w = smoothstep01(win(t, settle.t0, settle.t0 + 0.1));
    return { pose: w < 1 ? blendPose(moverPose(liTrack, t, { phase0: 0.15, burst: 0.6 }), pose, w) : pose, blade: sheathed };
  }
  // 开箱：lootPose 的进度（掀盖、伸手、翻），闷响以后站起来
  if (t < times.standUp) {
    const k = win(t, times.open - 0.15, times.uiOut);
    // 转身转完以前就开箱：朝向接着上一支的 yaw 走（落地后 0.24 秒转完）
    const loot = lootPose(standFeet, yaw, Math.min(0.66, k * 1.25), 1);
    const crouch = placePose({ ...poses.tense, pitch: -14, kneeR: 50, kneeL: 44, legR: 34, legL: 18 }, standFeet, yaw);
    const p = mixPose(crouch, loot, smoothstep01(win(t, times.open - 0.15, times.open + 0.05)));
    // 看提示：眼睛扫过去（头微抬一下又低回），嘴角一撇（现在只能用头一偏代）
    // 接：人物动作：嘴角一撇（脸上的小表情，骨架只有张嘴，没有嘴角）
    const glance = bump(t, times.hoverTome + 0.2, times.uiOut - 0.15);
    const scoff = bump(t, times.uiOut - 0.55, times.uiOut - 0.1);
    return { pose: { ...p, headPitch: (p.headPitch ?? 0) + 16 * glance, headYaw: (p.headYaw ?? 0) - 9 * scoff }, blade: sheathed };
  }
  // 闷响：头一下转向东（城心在 x −720、z 240，东偏南），同时合箱站起来；右手往墙沿上一甩垫一块羊毛（踩上去不出振动），一步蹬上东墙（一格高的断墙，墙外低 5 格）。
  //   站起、转头和跨步三样按权混成一路（原来分三支各算各的，跨步那一帧头、腰、左臂各跳一下）
  const look = smoothstep01(win(t, times.lookEast, times.lookEast + 0.15));
  const stand = smoothstep01(win(t, times.standUp, times.standUp + 0.2));
  const loot = lootPose(standFeet, faceChest, 0.66, 1);
  const up = mixPose(loot, placePose(poses.tense, standFeet, faceChest), stand);
  const standing: FigurePose = { ...up, headYaw: lerp(up.headYaw ?? 0, -22, look), headPitch: (up.headPitch ?? 0) + 8 * look, twist: lerp(up.twist ?? 0, -10, look) };
  const k = smoothstep01(win(t, times.stepUp, times.onWall));
  const step = bump(t, times.stepUp, times.onWall);
  const loc = lerpV(standFeet, wallFeet, k) as V3;
  const w = placePose({ ...poses.tense, legR: 14 + 55 * step, kneeR: 22 + 70 * step, pitch: -6 - 12 * step }, [loc[0], loc[1], loc[2] + 0.35 * step], lerp(faceChest, faceEastWall, k));
  const onWall: FigurePose = { ...w, headYaw: -10 * (1 - k), headPitch: 8 + 4 * k, armL: 20, armLRoll: -10 };
  const p = blendPose(standing, onWall, k);
  const fling = bump(t, times.stepUp - 0.2, times.stepUp + 0.05);
  return { pose: { ...p, headPitch: (p.headPitch ?? 0) - 20 * fling, armR: lerp(p.armR, 70, fling), armRRoll: lerp(p.armRRoll, 10, fling) }, blade: sheathed };
};

// ---------- 镜头 ----------
const chest = (p: V3, h = 1.1): V3 => [p[0], p[1], p[2] + h];
const liChest = (t: number) => chest(liYingAt(t).pose.loc as V3);
const shotT = {
  city: [0, SHOT_CITY_END],
  // 滚翻往西南翻下羊毛那一下，从这个机位看正好躲在那块羊毛后面：一滚起来就切到身后跟拍
  // 落羊毛那一镜从他飞进画左上角那一刻起（见 SHOT_CITY_END）
  wool: [SHOT_CITY_END, landC.t1 + 0.08],
  // 疾行切在他从 A 段朝北起跳那一刻（原来跟到起跳后 0.12 秒；机位按前后 0.6 秒的弦提前往北转，他在 A 段上就贴着画左边缘出画，看片甲 S7）。
  //   早切到落 A 也不行：入屋头 3 帧他还在南墙后面
  //   起跳那一帧他整个人朝北一转（跑跳轨），落在入屋头一帧（他在 22 米外）
  sprint: [landC.t1 + 0.08, jumpRoom.t0],
  room: [jumpRoom.t0, times.open - 0.2],
  // 开箱到提示框里的字出全，合上那一镜看他看提示、闷响
  open: [times.open - 0.2, times.hoverTome + 0.12],
  close: [times.hoverTome + 0.12, times.standUp + 0.05],
  far: [times.standUp + 0.05, 99],
} as const;

// 闷响以后洞顶落下来的灰（剧本「洞顶落下细灰」）：几十颗灰粒从他头顶 3 米多飘下来，落在肩上、墙沿上（motes）；几缕细灰从画上沿垂下来（puffs）。
//   落点往北（「远声」画左）挪 1.2 米、灰缕细一点：正落在他头上，静看像头顶冒烟（第三版三看甲 轻 7）。机位朝东看，往东挪只是离镜头远一点，画里还在头上
const farDustAt = (() => {
  const s0 = storyAt('6-古城无声', times.boom);
  const over = add3(lerpV(standFeet, wallFeet, 0.5) as V3, [0, 1.2, 3.0]);
  const puffs = fallingPuffs({ sec: s0 + 0.2, at: over, spread: 2.0, spreadSec: 0.8, count: 12, speed: 1.6, size: 0.15, grow: 2.5, alpha: 0.35, life: 2.6, color: DUST_LIT, seed: 172 });
  const motes = planMotes({ sec: s0 + 0.1, at: over, spread: 2.2, spreadSec: 1.0, count: 60, speed: 1.4, life: 3.0, floor: standFeet[2], seed: 171 });
  return (t: number): ScreenFx => ({ puffs, glows: motesAt(motes, t, { color: DUST_LIT, alpha: 0.55, width: 0.018 }) });
})();

export const beat: Beat = {
  key: '6-古城无声',
  liYing: liYingAt,
  huangPan: () => ({ pose: placePose(poses.rest, G4(-709.5, -50, 239.5)), hidden: true }),
  liuXinzhong: () => ({ pose: placePose(poses.rest, G4(-709.5, -50, 239.5)), hidden: true }),
  shots: [
    // 城：南边大街上离地 2.4 米仰拍那排墙（离他跑的那条线 9 米；再低就被桥南边的垛口、桥墩挡），先是古城的尺度（洞顶、墙、断桥），黑影从右边桥上冲进来、一跃过豁口，镜头跟着往左甩
    //   机位慢慢升 1.4 米（他跑过桥边那只感测体时视线从它头上过去，头不被挡）；平滑甩镜消除跟拍起手尖峰
    //   段从原来的 0.45 秒切进来（HEAD）：机位已升了大半、看点已跟上他
    { name: '城', t0: shotT.city[0], t1: shotT.city[1], cam: smoothShot(shotT.city[0], shotT.city[1], (t) => {
      const pos = gz(-1014.0, lerp(-44.8, -43.4, smootherstep01(win(t + HEAD, 0, 0.62))), 219.0);
      const idle = gz(-1013.0, -41.6, 211.0);
      const follow = smootherstep01(win(t, ENTER - 0.22, ENTER + 0.34));
      const tgt = lerpV(idle, add3(liChest(Math.max(ENTER, t + 0.06)), [0, 0, 0.3]), follow) as V3;
      return { pos, tgt, lens: 18 };
    }, { posSigmaSec: 0.1, dirSigmaSec: 0.22 }) },
    // 落羊毛：C 段东头墙顶上，镜头、感测体 (−1031, −45, 210)、落点三点一线：感测体在镜头前 1.5 米（右下前景），他从镜头左边擦着飞过去，
    //   前面噗一块羊毛，落下、一滚；感测体触须不动
    { name: '落羊毛', t0: shotT.wool[0], t1: shotT.wool[1], cam: smoothShot(shotT.wool[0], shotT.wool[1], (t) => {
      const pos = gz(-1029.05, -43.3, 210.14);
      const land = add3(feetOnWool(woolC), [0, 0, 0.45]);
      const k = smootherstep01(win(t, jumpGap.land - 0.02, rollC.t1));
      return { pos, tgt: lerpV(land, liChest(t), 0.2 + 0.6 * k) as V3, lens: 18 };
    }, { posSigmaSec: 0, dirSigmaSec: 0.10 }) },
    // 疾行：身后 3 米跟拍，滚起来沿 C 段疾跑、跳 B 一点就走、前空翻落 A、朝北一跃。
    //   走向取前后 0.6 秒的弦 + 高斯平滑跟随轨（滤除跳 B、翻滚落 A 与 90° 转向跳屋时的垂直颠簸和折角）；机位偏墙内侧 0.9 米、高 1.9 米
    //   （原来偏外侧、高 1.35，正好擦着墙顶 z 213 那排垛口上方 0.35 米过，前景垛口一帧有一帧没，看片甲 #9）。
    //   头 0.3 秒机位从他身后上方（2.2 米、高 2.6）退开：他刚从那块白羊毛上滚起来，3 米外看过去羊毛顶面占了半个画左下（复看甲 轻）；
    //   原来 1.6 米、0.15 秒退完，头几帧只看到他倒着的脸和护目镜（三看甲 轻 12）
    { name: '疾行', t0: shotT.sprint[0], t1: shotT.sprint[1], cam: smoothShot(shotT.sprint[0], shotT.sprint[1], (t) => {
      const trackAt = (x: number) => smoothPoint((u) => liTrack.at(u), x, { sigmaSec: 0.16, zSigmaSec: 0.24 });
      // 往前看不过朝北起跳那一刻：这一镜切在起跳，机位、看点不跟着他转北
      const ahead = (dt: number) => Math.min(t + dt, jumpRoom.t0);
      const p = trackAt(t - 0.03);
      const q = trackAt(ahead(0.1));
      const a0 = trackAt(t - 0.6), a1 = trackAt(ahead(0.6));
      const d = norm3([a1[0] - a0[0], a1[1] - a0[1], 0.0001]);
      const side: V3 = [d[1], -d[0], 0];
      const off = smootherstep01(win(t, shotT.sprint[0], shotT.sprint[0] + 0.35));
      return { pos: add3(add3(p, scale3(d, -lerp(2.2, 3.0, off))), add3(scale3(side, 0.9), [0, 0, lerp(2.6, 1.9, off)])), tgt: add3(q, [0, 0, 0.9]), lens: 20 };
    }, { posSigmaSec: 0.18, posZSigmaSec: 0.24, dirSigmaSec: 0.18 }) },
    // 入屋：屋子北头、感测体 (−1092, −47, 191) 东边离地 2 米：画左下是感测体和尖啸体，往南看他从南墙豁口飞进来（机位再往西，那截墙垛挡住他）、落在羊毛上刹住转身，
    //   左手往身后一甩，羊毛落在感测体和箱子的连线上、画面正中（三样一条线，看得出是拿它挡）。原来机位在箱子北边，那块羊毛离镜头一米多、
    //   在画面右下角闪一下就出画了（看片甲 12-03 #10）
    { name: '入屋', t0: shotT.room[0], t1: shotT.room[1], cam: smoothShot(shotT.room[0], shotT.room[1], (t) => {
      const pos = gz(-1089.4, -45.0, 189.6);
      const k = smootherstep01(win(t, jumpRoom.land - 0.12, settle.t1));
      const settled = lerpV(add3(standFeet, [0, 0, 0.6]), add3(feetOnWool(shieldWool), [0, 0, 0.1]), 0.45) as V3;
      return { pos, tgt: lerpV(liChest(t), settled, k) as V3, lens: 20 };
    }, { posSigmaSec: 0, dirSigmaSec: 0.14 }) },
    // 开箱：东墙外（这截墙只有一格高）正面，箱子在前景，身后那块新垫的羊毛和更后面的感测体、尖啸体同框
    { name: '开箱', t0: shotT.open[0], t1: shotT.open[1], cam: dollyShot(shotT.open[0], shotT.open[1], { pos: gz(-1084.6, -44.55, 196.45), tgt: gz(-1087.4, -45.45, 195.0), lens: 22 }, { pos: gz(-1084.75, -44.6, 196.3), tgt: gz(-1087.4, -45.45, 195.0), lens: 22 }) },
    // 合上：箱沿上仰拍脸（他低头看提示），眼睛扫过去、头一偏，合上盖子
    { name: '合上', t0: shotT.close[0], t1: shotT.close[1], cam: dollyShot(shotT.close[0], shotT.close[1], { pos: gz(-1086.2, -45.7, 194.55), tgt: gz(-1087.55, -44.4, 195.5), lens: 30 }, { pos: gz(-1086.3, -45.65, 194.65), tgt: gz(-1087.55, -44.4, 195.5), lens: 30 }) },
    // 远声：屋里他身后中景，闷响刚过、洞顶落灰，他合箱起身转头、一步跨上东墙，背影对着远处的城
    { name: '远声', t0: shotT.far[0], t1: shotT.far[1], cam: dollyShot(shotT.far[0], SEG_SEC, { pos: gz(-1090.2, -44.7, 197.3), tgt: gz(-1086.6, -44.6, 195.3), lens: 24 }, { pos: gz(-1090.6, -44.5, 197.4), tgt: gz(-1083.0, -44.6, 195.3), lens: 24 }) },
  ],
  wool: [
    { t: woolBefore(jumpGap.land), cell: woolC },
    { t: woolBefore(jumpB.land, 0.14), cell: woolB },
    { t: woolBefore(flipA.land), cell: woolA },
    { t: woolBefore(jumpRoom.land), cell: standWool },
    { t: times.shieldWool, cell: shieldWool },
    { t: times.stepUp - 0.06, cell: wallWool },
  ],
  chests: [{ chestId, open: times.open, close: times.close }],
  // 远处那一声闷响走打中的落地声（380 米外井底）
  // 洞顶落细灰见 farDust；闷响要低频、带回声
  hits: [{ t: times.boom, at: G4(-709.5, -50, 239.5), kind: 'land', strength: 0.9, dir: [0, 0, -1] }],
  // 仅在「城」镜高速飞跃 16m 豁口时点缀极克制的冰青轻风痕（不开破风锥），强化轻功速度感而不破坏无声潜行氛围
  speedDashes: [
    {
      t0: jumpGap.t0,
      t1: SHOT_CITY_END,
      posAt: (t) => chest(liTrack.at(t), 1.0),
      style: 'wind',
      minSpeed: 24,
      fullSpeed: 42,
      cone: false,
      streaks: { count: 14, radiusRange: [0.95, 2.4], length: 0.72, width: 0.014, alpha: 0.36 },
      ribbon: { lengthSec: 0.085, width: 0.2, opacity: 0.3 },
      intensity: 0.55,
      seed: 109,
    },
  ],
  fx: farDustAt,
};

/** 他这一段末尾站的地方 */
export const liYingEnd = { feet: wallFeet, yaw: faceEastWall };

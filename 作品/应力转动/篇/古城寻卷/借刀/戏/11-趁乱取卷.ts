// 7-趁乱取卷（转 4，第三版）：李樱从北边那道缺口（x −949，z 221～226）冲下来，翻过 #240 那间没顶小屋的东北角，落地前脚下甩一块羊毛（踩羊毛落地不出振动）。
//   站在羊毛上两手连放，在箱子和西墙里那几只感测体中间码一面 5×4 的羊毛墙（x −955，z 228～232，y −50～−47）。这面墙照第二版逐格量过的挡法：
//   原版 VibrationSystem.isOccluded 两头取方块中心、六个偏移的射线全穿过羊毛才算挡住，箱子到西墙三只感测体 (−956, −47, 229)、(−956, −47, 230)、(−956, −48, 231)
//   和墙外 (−957, −50, 233) 那一只都挡住了（放羊毛本身不出振动）。墙码好他才从羊毛上下来（这时候脚步声也传不过去），蹲到箱子前开箱：古卷 · 保护，
//   拿出来收进怀里，站起来长出一口气，脸松下来（段尾停在这儿：头顶那一声破空、他抬头挪进 7-交手，炮飞过头顶那一刻，看片丙复看「结构」）。没有台词。
//   画面外：两个追兵蹲在北墙顶南沿看墙下的它，它站在音爆出手的地方听墙顶的动静（都接 7-碎盾 段尾不动）。段尾四人站位照 交接.ts handoffB3。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { wardenChain, wardenStand, type WardenMove } from '@库/生物/监守者动作.ts';
import { landPoseSec, lootPose, mixPose } from '../../古城戏台/古城戏.ts';
import { add3, arcMoveTimed, bump, holdAt, lerpV, mixJoints, moveTrack, nearAngle, win, yawFromTo } from '../动作/关键帧.ts';
import { dollyShot } from '../动作/镜头.ts';
import { full, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { spots } from '../地点.ts';
import * as b10 from './10-碎盾.ts';
import { endB3, gaitTable, kneelSafe, runningPose, runSample, sprint, wardenFrameState } from './转-共用.ts';
import type { Beat, BlockPos, HuangPanState, LiuState, LiYingState, WardenState } from './类型.ts';

const key = '7-趁乱取卷';
// 6 → 6.3 秒：说明框的字多停 0.5 秒（第二行原来只露 0.23 秒），拿出来、收进怀里各往后挪，段尾不抬头（看片丙复看 M-6、结构）
const SEC = 6.3;
const { chest, chestId } = spots.tomeChest;
/** 落脚的羊毛：屋子正中偏东南（箱子南边那格留给他下来开箱站） */
export const padWool: BlockPos = [-952, -50, 230];
const PAD = feetOnWool(padWool);
/** 挡振动的羊毛墙：西边 x −955，z 228～232、y −50～−47（先下后上、由北往南码） */
export const wallWool: BlockPos[] = [];
for (let y = -50; y <= -47; y++) for (let z = 228; z <= 232; z++) wallWool.push([-955, y, z]);
const STAND = endB3.li; // 箱子南边那格的地面（handoffB3）

export const times = {
  run0: 0,
  hop: 0.3,
  land: 0.86,
  wall0: 1.12,
  wallStep: 0.07,
  stepDown: 2.6,
  open: 2.84,
  uiIn: 2.98,
  hoverTome: 3.1, // 说明框的字出齐（指上去后 0.82 秒，3.92）到窗口收起（uiOut）整字停 0.83 秒（看片丙复看 M-6：第二行原来只露 0.23 秒）
  take: 4.5, // 窗口收起前一刻从格子里拿走：手里冒出古卷，窗口收了还拿着 0.45 秒才收进怀里
  uiOut: 4.75,
  close: 4.9,
  tuck: 4.95,
  ease: 5.45,
  // 箱盖什么时候抬、什么时候合（只管盖子和开关箱的声，他的动作、镜头照 open、close 走）：「开」那一镜镜头就在箱子西边齐盖子高，盖子一抬一合都从画左扫过去，
  // 合的那一下盖住画左三四成，正压在古卷收进怀里那一下（看片丙三看 中7）。抬盖提前到他下羊毛那一步、镜头还在往下落的时候（盖子在画外），
  // 合盖挪到段尾前 3 帧（合盖先慢后快，这 3 帧盖子几乎不动，合下去那一截在 7-交手 头一镜「墙头」里，镜头在别处；「抬头」0.8 秒才回屋里，那时早合上了）
  lidOpen: 2.7,
  lidClose: SEC - 0.05,
  endA: SEC,
};
const wallDone = times.wall0 + times.wallStep * (wallWool.length - 1);
// 从缺口冲下来，翻过东北角落进屋（东北角墙顶 −47，跳的最高点要过 −46）
const run = sprint([G4(-948.5, -51, 219.6), G4(-948.5, -51, 222.4), G4(-948.6, -51, 224.4)], 0, 34, 0.05, 0.06);
const runS = runSample(run.at, gaitTable(run.at, run.t0, run.t1));
const hopFrom = G4(-948.6, -51, 224.4);
const hop = arcMoveTimed(hopFrom, PAD, times.hop, times.land, 3.3);
const stepDown = arcMoveTimed(PAD, STAND, times.stepDown, times.stepDown + 0.22, 0.25);
const move = moveTrack([run, holdAt(hopFrom, run.t1, times.hop), hop, holdAt(PAD, times.land, times.stepDown), stepDown, holdAt(STAND, stepDown.t1, SEC)]);
const chestMid = G4(chest[0] + 0.5, chest[1] + 0.5, chest[2] + 0.5);
const faceWall = yawFromTo(PAD, G4(-954.5, -48.5, 230.5));
const faceChest = nearAngle(faceWall, yawFromTo(STAND, chestMid));

// 码墙：两手轮流往西甩（一块 0.07 秒），身子跟着由北往南、由下往上扫
const blockCenter = (c: BlockPos): V3 => G4(c[0] + 0.5, c[1] + 0.5, c[2] + 0.5);
const placeYaw = (i: number) => yawFromTo(PAD, blockCenter(wallWool[Math.max(0, Math.min(wallWool.length - 1, i))]));
// 开箱蹲低些、腰和头少弯一点、头往左（箱子西半边）偏：「开」机位在他左前方、比脸低，照原样低头 45° 只拍得到头顶（看片丙 M10）
const lootLow = (p: FigurePose, w: number): FigurePose => ({
  ...p,
  pitch: p.pitch * (1 - 0.5 * w),
  headPitch: (p.headPitch ?? 0) + 22 * w,
  headYaw: (p.headYaw ?? 0) + 14 * w,
  legR: p.legR + 44 * w,
  kneeR: (p.kneeR ?? 0) + 70 * w,
  legL: p.legL + 44 * w,
  kneeL: (p.kneeL ?? 0) + 70 * w,
});
// 古卷收进怀里：左手捂到胸口，头从看箱子里抬起来（headPitch 正的是抬头）。上臂只往前抬 20°、往里收 50°：原来抬 70°，古卷举在他头边、下一帧就没了（看片丙三看 轻2）
const tucked = (p: FigurePose, w: number): FigurePose => ({ ...p, armL: lerp(p.armL ?? 0, 20, w), armLRoll: lerp(p.armLRoll ?? 0, 50, w), elbowL: lerp(p.elbowL ?? 0, 105, w), headPitch: (p.headPitch ?? 0) + 18 * w });
export const liYingAt = (a: number): LiYingState => {
  const p = move.at(a);
  if (a < run.t1) return { pose: runningPose(runS, a), blade: sheathed, afterimage: true };
  if (a < times.hop) return { pose: { ...placePose(poses.dash, p, yawFromTo(hopFrom, PAD)), pitch: -30 }, blade: sheathed };
  if (a < times.land) {
    // 半空往脚下一甩：羊毛落地前 0.16 秒冒出来
    const k = win(a, times.hop, times.land);
    const j = mixJoints(full(poses.tuck), full(poses.airSpread), smoothstep01(win(k, 0.35, 0.8)));
    return { pose: { ...placePose(j, p, yawFromTo(hopFrom, PAD)), ground: 0, armR: k > 0.62 ? 40 : 90 }, blade: sheathed, handR: k > 0.5 && k < 0.75 ? 'wool' : undefined, afterimage: k < 0.4 };
  }
  if (a < times.wall0 - 0.04) return { pose: kneelSafe((w) => mixPose(landPoseSec(PAD, faceWall, a - times.land, 0.24, 0.12), placePose(poses.tense, PAD, faceWall), w), '李樱'), blade: sheathed };
  if (a < times.stepDown) {
    // 码墙
    const x = (a - times.wall0) / times.wallStep;
    const i = Math.floor(x);
    const frac = x - i;
    const flick = a < wallDone + 0.06 && a >= times.wall0 ? Math.sin(Math.PI * Math.min(1, frac * 1.4)) : 0;
    const right = i % 2 === 0;
    const yaw = a < wallDone + 0.06 ? lerp(placeYaw(i), placeYaw(i + 1), frac) : lerp(placeYaw(wallWool.length - 1), faceChest, smoothstep01(win(a, wallDone + 0.06, times.stepDown)));
    const row = Math.floor(Math.max(0, i) / 5); // 0 = 最下一排
    const base = full(poses.placeFront);
    const armUp = -18 + 14 * row; // 低处的往下甩、高处的平甩
    return {
      pose: {
        ...placePose(base, p, yaw),
        armR: right ? 70 + armUp + 22 * flick : 20,
        armL: right ? 10 : 70 + armUp + 22 * flick,
        armLRoll: right ? -6 : 10,
        elbowR: right ? 10 : 30,
        elbowL: right ? 30 : 10,
        pitch: -8 - 3 * (3 - row),
        headPitch: -14 + 9 * row,
        kneeR: 14,
        kneeL: 12,
      },
      blade: sheathed,
      handR: right && a < wallDone + 0.06 ? 'wool' : undefined,
      handL: !right && a < wallDone + 0.06 ? 'wool' : undefined,
    };
  }
  if (a < stepDown.t1) return { pose: { ...placePose(poses.tense, p, faceChest), ground: 0.4 }, blade: sheathed };
  if (a < times.ease) {
    // 蹲到箱子前：掀盖、伸手、拿出古卷，收进怀里（接：人物动作：手里的古卷带附魔光泽，收进怀里）
    const k = win(a, times.stepDown + 0.22, times.close);
    const loot = lootLow(lootPose(STAND, faceChest, Math.min(0.62, k * 1.25), 1), smoothstep01(win(a, stepDown.t1, times.open + 0.2)));
    const crouch = placePose(poses.tense, STAND, faceChest);
    const pose = mixPose(crouch, loot, smoothstep01(win(a, stepDown.t1, times.open + 0.12)));
    // 古卷压在胸口那 5 帧缩没（收进怀里）
    return { pose: tucked(pose, smoothstep01(win(a, times.tuck, times.ease))), blade: sheathed, handL: a > times.take && a < times.ease - 0.1 ? 'tome' : undefined, handLScale: 1 - smoothstep01(win(a, times.ease - 0.19, times.ease - 0.1)) };
  }
  // 站起来（捂着古卷的左手放下来），长出一口气（肩、胳膊往下一沉，头一低，嘴微张呼气：脸上没有笑的嘴型，「嘴角一松」靠这口气读，看片丙 L7），
  // 呼完嘴合上、头再低一点，脸松下来，停在这儿（他抬头在 7-交手）
  const stand = smoothstep01(win(a, times.ease, times.ease + 0.3));
  const sigh = bump(a, times.ease + 0.1, times.ease + 0.65);
  const settled = smoothstep01(win(a, times.ease + 0.35, times.ease + 0.7));
  const loot = tucked(lootLow(lootPose(STAND, faceChest, 0.62, 1), 1), 1);
  const pose = mixPose(loot, placePose({ ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40 }, STAND, faceChest), stand);
  return {
    pose: {
      ...pose,
      headPitch: (pose.headPitch ?? 0) - 10 * sigh - 5 * settled,
      pitch: (pose.pitch ?? 0) - 4 * sigh,
      armR: (pose.armR ?? 0) - 12 * sigh - 4 * settled,
      armL: (pose.armL ?? 0) - 10 * sigh - 3 * settled,
    },
    blade: sheathed,
    mouth: sigh > 0.05 ? { open: 0.45 * sigh, width: 0.7 } : undefined,
  };
};

// 画面外的三个：接 7-碎盾 段尾。它听完墙顶的动静，顺着墙根往西慢慢走到交接点（7-碎盾 段尾在交接点东边 1.4 格，见那边），转回去面朝北墙站着、
// 头偏向墙顶上那两人（面朝他们时左臂扫进西北那块墙基 (−868, −51, 214)）；按 7-碎盾 的钟往下走，待机、心跳接得上。两人蹲在墙顶不动
const b10End = b10.endA;
const topMid = lerpV(endB3.hp, endB3.liu, 0.5) as V3;
/** 原版走路（walkCycle）慢慢挪过去，朝着走的方向 */
const walkTo = (from: WardenMove['end'], to: V3, startSec: number, speed: number): WardenMove => {
  const T = Math.hypot(to[0] - from.p[0], to[1] - from.p[1]) / speed;
  const entityYaw = yawFromTo(from.p, to) + 180;
  return {
    name: '走',
    t0: startSec,
    t1: startSec + T,
    at: (x) => {
      const s = Math.min(T, Math.max(0, x - startSec));
      return { p: lerpV(from.p, to, s / T) as V3, entityYaw, props: { sec: x, walkCycle: { legPhase: 4.5 * s, amplitude: 0.6 } } };
    },
    events: [],
    keys: [],
    end: { p: to, entityYaw },
  };
};
const walk = walkTo(b10.wardenMove.end, endB3.warden, b10.wardenMove.t1 + 0.1, 1.2);
const settleAt = wardenStand({ p: endB3.warden, entityYaw: b10.wardenMove.end.entityYaw, t0: walk.t1 + 0.2, t1: b10End + SEC, lookAt: topMid });
const wardenTail = wardenChain([b10.wardenMove, walk, settleAt], 0.5);
export const wardenAt = (a: number): WardenState => wardenFrameState(wardenTail, b10End + a, 10);
export const huangPanAt = (_a: number): HuangPanState => b10.huangPanAt(b10End);
export const liuAt = (_a: number): LiuState => b10.liuAt(b10End);
export const endA = SEC;
// 「冲」→「落」：他蹬地跳起、在墙外那个镜头里出了画顶就切到屋里
const VAULT_CUT = 0.42;
const wallCam = dollyShot(times.wall0, wallDone, { pos: G4(-953.45, -47.7, 228.3), tgt: G4(-952.0, -48.15, 232.0), lens: 20 }, { pos: G4(-953.45, -47.6, 228.3), tgt: G4(-952.05, -48.0, 232.0), lens: 20 });
const openCam = dollyShot(stepDown.t1, times.ease, { pos: G4(-953.62, -48.95, 228.3), tgt: G4(-952.4, -48.75, 229.3), lens: 17 }, { pos: G4(-953.6, -48.92, 228.32), tgt: G4(-952.4, -48.72, 229.3), lens: 18 });
const wallOpenCam = (a: number): Cam => {
  // 码完转身下羊毛、蹲下：镜头跟着他落下来、转过去；站起来时跟着抬
  const k = smoothstep01(win(a, times.stepDown, times.open + 0.3));
  const up = smoothstep01(win(a, times.ease, times.ease + 0.32));
  const stepping = bump(a, times.stepDown - 0.05, times.open + 0.3); // 下羊毛那一步他朝镜头走过来、个子变大：看点抬一点，头不出画顶
  const w = wallCam(a), o = openCam(a);
  return {
    pos: add3(lerpV(w.pos, o.pos, k) as V3, [0, 0, 0.14 * up]),
    tgt: add3(lerpV(w.tgt, o.tgt, k) as V3, [0, 0, 0.42 * up + 0.45 * stepping]),
    lens: lerp(w.lens, o.lens, k),
  };
};
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  wool: [{ t: times.land - 0.16, cell: padWool }, ...wallWool.map((cell, i) => ({ t: times.wall0 + i * times.wallStep, cell }))],
  chests: [{ chestId, open: times.lidOpen, close: times.lidClose }],
  shots: [
    // 冲：小屋东北角外头、他冲下来那条沟的南口离地 1 米往北看（看点跟着他）：他从北墙缺口顺着沟正对镜头冲过来，一蹬地往镜头左上方翻过东北角，出画就切。
    // 沟西边那道一格高的坎挡腿，镜头不放坎西边
    { name: '冲', t0: 0, t1: VAULT_CUT, cam: (a) => ({ pos: G4(-948.6, -49.0, 227.6), tgt: lerpV(G4(-948.8, -49.8, 223.0), add3(move.at(a), [0, 0, 1.0]), 0.8) as V3, lens: 20 }) },
    // 落：屋里西南角贴地（离地 1.1 米）往东北仰看：他从东北角墙头上翻进来、脚下甩一块羊毛，落在离镜头 2.6 米的羊毛上（屋子没顶）；
    // 看点从东北角墙头跟着他下来。原来一个镜头在屋外西北高处俯看，他只占画高一成不到、很暗，落脚那块羊毛看不见，跳到最高被画顶切掉一半（看片丙 L6）
    { name: '落', t0: VAULT_CUT, t1: times.wall0, cam: (a) => {
      const k = smoothstep01(win(a, times.hop + 0.1, times.land));
      return { pos: G4(-953.8, -48.9, 231.8), tgt: lerpV(G4(-950.4, -46.8, 227.4), add3(move.at(a), [0, 0, 0.9]), k) as V3, lens: 20 };
    } },
    // 围、开是一个镜头（中间不切），机位一直在屋子西北角（箱子西边、羊毛墙东边那一格）：
    // 围：比他头高一点往南斜着看，羊毛墙在画面右边顺着墙往南退（有透视，码到哪一排、哪一格看得见），他在左边两手轮流甩，往北甩那几块正好冲着镜头。
    //   原来从东南正对着墙面拍，码满以后画面六七成是一整块过曝的白（看片丙 M11）
    { name: '围', t0: times.wall0, t1: stepDown.t1, cam: (a) => wallOpenCam(a) },
    // 开：他从羊毛上下来、蹲到箱子前，镜头跟着往下落到箱子上沿那么高、往东南转，微仰着看他的脸（他朝北，镜头在他左前方、比脸低）：掀盖、古卷 · 保护，
    // 拿出来收进怀里，站起来长出一口气、脸松下来（镜头跟着他的脸抬），段尾就停在这个镜头里。背后是东墙、南墙，羊毛墙出了画。
    //   原来机位高，他低头看箱子，后脑占画面四成（看片丙 M10）；箱子正北是屋子北墙，镜头放不进去。
    //   原来破空声一响他抬头、切到他脸前上方（「抬眼」）：抬头挪进 7-交手（看片丙复看「结构」）
    { name: '开', t0: stepDown.t1, t1: 99, cam: (a) => wallOpenCam(a) },
  ],
};

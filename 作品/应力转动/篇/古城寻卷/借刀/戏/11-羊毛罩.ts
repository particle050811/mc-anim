// 7-羊毛罩（转 4）：李樱一路跑到 #240（古城西边一间没顶的小屋，箱子贴着北墙）。屋子西墙里嵌着三只感测体，墙外还有一只，都在箱子 8 格内，
//   开箱（container_open）的振动一响，墙外那只尖啸体就叫——它会把监守者引过来。她先甩一块羊毛垫脚落下（踩羊毛落地不出振动），
//   再沿西边一口气码起一面 5×4 的羊毛墙（放羊毛也不出振动），把箱子到四只感测体的连线全挡住（原版 VibrationSystem.isOccluded：两头取方块中心、六个偏移的射线全穿过羊毛）。
//   开箱：保护古卷。「保护……找到了。」收进怀里，从东边一跃出了屋子往回跑（她还要那两个人活着回去报丧，接 7-一锤）。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { landPoseSec, lootPose, mixPose } from '../../古城戏台/古城戏.ts';
import { add3, arcMoveTimed, holdAt, lerpV, lineMove, moveTrack, nearAngle, poseTrack, win, yawFromTo } from '../动作/关键帧.ts';
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { dollyShot } from '../动作/镜头.ts';
import { spots } from '../地点.ts';
import type { Beat, BlockPos, LiYingState } from './类型.ts';

const key = '7-羊毛罩';
const SEC = 7;
const { chest, chestId } = spots.tomeChest;
/** 落脚的羊毛：箱子南边一格 */
export const padWool: BlockPos = [-953, -50, 229];
const P = feetOnWool(padWool);
/** 挡振动的羊毛墙：西边 x −955，z 228～232、y −50～−47（先下后上、由北往南码） */
export const wallWool: BlockPos[] = [];
for (let y = -50; y <= -47; y++) for (let z = 228; z <= 232; z++) wallWool.push([-955, y, z]);

export const times = {
  // 从北边那道缺口（x −949，z 220～226）跑下来，翻过东北角落进屋
  runFrom: G4(-948.6, -51, 220.6),
  hop: 0.38,
  land: 0.8,
  wall0: 0.98,
  wallStep: 0.055,
  open: 2.4,
  uiIn: 2.55,
  hoverTome: 3.05,
  line: 3.4,
  uiOut: 4.7,
  close: 4.85,
  standUp: 5.0,
  leap: 5.55,
  out: 6.35,
};
const wallDone = times.wall0 + times.wallStep * wallWool.length;
const hopFrom = G4(-948.6, -50, 225.7);
// 走：从没顶的屋里往东北一跃，落回缺口里，往北跑回场子
const outTo = G4(-948.5, -51, 223.2);
const move = moveTrack([
  lineMove(times.runFrom, hopFrom, 0, times.hop, 'linear'),
  arcMoveTimed(hopFrom, P, times.hop, times.land, 2.7),
  holdAt(P, times.land, times.leap),
  arcMoveTimed(P, outTo, times.leap, times.out, 3.4),
  lineMove(outTo, G4(-948.5, -51, 212.0), times.out, SEC, 'linear'),
]);
const faceWest = yawFromTo(hopFrom, P);
const chestMid = G4(chest[0] + 0.5, chest[1] + 0.5, chest[2] + 0.5);
const faceChest = nearAngle(faceWest, yawFromTo(P, chestMid));
const faceWall = nearAngle(faceWest, yawFromTo(P, G4(-954.5, -49, 230.0)));
const faceEast = nearAngle(faceChest, yawFromTo(P, outTo));

// 码墙：右手一下一下往西甩，身子跟着由北往南扫
const placeTrack = poseTrack([
  { t: times.land + 0.12, pose: { ...poses.tense } },
  { t: times.wall0, pose: { ...poses.placeFront }, ease: 'out' },
  { t: wallDone, pose: { ...poses.placeFront, twist: -18 }, ease: 'linear' },
  { t: wallDone + 0.15, pose: { ...poses.tense }, ease: 'inOut' },
]);
export const liYingAt = (a: number): LiYingState => {
  const p = move.at(a);
  if (a < times.hop) return { pose: { ...placePose(poses.dash, p, faceWest), ground: 1, pitch: -26 }, blade: sheathed, afterimage: true };
  if (a < times.land) return { pose: { ...placePose(poses.airSpread, p, faceWest), ground: 0 }, blade: sheathed, handR: a > times.land - 0.3 ? 'wool' : undefined };
  if (a < times.land + 0.3) return { pose: landPoseSec(P, faceWest, a - times.land, 0.3, 0.2), blade: sheathed };
  if (a < times.open - 0.2) {
    // 码墙：由北往南扫，身子朝墙
    const k = win(a, times.wall0, wallDone);
    const yaw = a < wallDone ? lerp(faceWall - 25, faceWall + 30, k) : lerp(faceWall + 30, faceChest, smoothstep01(win(a, wallDone, times.open - 0.2)));
    const phase = (a - times.wall0) / times.wallStep;
    const flick = a > times.wall0 && a < wallDone ? Math.sin(Math.PI * (phase - Math.floor(phase))) : 0;
    const pose = placeTrack(a);
    return { pose: { ...placePose(pose, P, yaw), armR: (pose.armR ?? 0) + 18 * flick }, blade: sheathed, handR: a < wallDone ? 'wool' : undefined };
  }
  if (a < times.standUp) {
    const k = win(a, times.open - 0.2, times.standUp);
    const loot = lootPose(P, faceChest, Math.min(0.62, k * 1.4), 1);
    const crouch = placePose(poses.tense, P, faceChest);
    const pose = mixPose(crouch, loot, smoothstep01(win(a, times.open - 0.2, times.open + 0.1)));
    // 「保护……找到了。」从箱子上抬起眼来
    const lift = smoothstep01(win(a, times.line - 0.25, times.line + 0.05)) * (1 - smoothstep01(win(a, times.uiOut - 0.1, times.close)));
    return { pose: { ...pose, headPitch: (pose.headPitch ?? 0) + 50 * lift, headYaw: (pose.headYaw ?? 0) - 22 * lift, pitch: (pose.pitch ?? 0) + 10 * lift }, blade: sheathed };
  }
  if (a < times.leap) {
    const stand = smoothstep01(win(a, times.standUp, times.standUp + 0.3));
    const turn = smoothstep01(win(a, times.standUp + 0.2, times.leap));
    const loot = lootPose(P, faceChest, 0.62, 1);
    const pose = mixPose(loot, placePose(poses.tense, P, lerp(faceChest, faceEast, turn)), stand);
    return { pose: { ...pose, yaw: lerp(faceChest, faceEast, turn) }, blade: sheathed };
  }
  if (a < times.out) return { pose: { ...placePose(a < times.leap + 0.25 ? poses.tuck : poses.airSpread, p, faceEast), ground: 0 }, blade: sheathed };
  return { pose: { ...placePose(poses.dash, p, faceEast), ground: 1, pitch: -26 }, blade: sheathed, afterimage: true };
};

const hidden = { pose: placePose(poses.rest, G4(-864.5, -45, 214.4)), hidden: true };
const roomMid = G4(-953.0, -49.2, 229.6);
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: () => hidden,
  liuXinzhong: () => hidden,
  wool: [{ t: times.land - 0.18, cell: padWool }, ...wallWool.map((cell, i) => ({ t: times.wall0 + i * times.wallStep, cell }))],
  chests: [{ chestId, open: times.open, close: times.close }],
  lines: [{ id: '7-李樱-找到了', t: times.line, who: '李樱' }],
  shots: [
    // 到：屋子东南外面高处俯看（屋子没顶），她从东北角墙头上翻进来，甩一块羊毛落下
    { name: '到', t0: 0, t1: times.land + 0.15, cam: (a) => {
      const me = move.at(a);
      return { pos: G4(-946.4, -45.0, 234.6), tgt: add3(lerpV(me, P, 0.4) as V3, [0, 0, 0.5]), lens: 24 };
    } },
    // 墙：头顶斜俯，一块块白羊毛沿西墙码起来，她在中间一下一下甩手
    { name: '墙', t0: times.land + 0.15, t1: times.open - 0.25, cam: dollyShot(times.land + 0.15, times.open - 0.25, { pos: G4(-950.6, -43.8, 233.0), tgt: G4(-953.9, -49.4, 229.6), lens: 24 }, { pos: G4(-950.8, -44.0, 232.8), tgt: G4(-953.8, -49.3, 229.4), lens: 25 }) },
    // 开：北墙墙头上往下看，她蹲在箱子前开箱，抬眼「保护……找到了。」脸朝镜头；箱子在画面下边
    { name: '开', t0: times.open - 0.25, t1: times.uiOut + 0.1, cam: dollyShot(times.open - 0.25, times.uiOut, { pos: G4(-951.3, -46.55, 227.45), tgt: G4(-952.6, -48.05, 229.2), lens: 29 }, { pos: G4(-951.2, -46.6, 227.4), tgt: G4(-952.6, -47.95, 229.3), lens: 31 }) },
    // 出：回到东南高处，她站起来转身，一跃跳出没顶的屋子往北去
    { name: '出', t0: times.uiOut + 0.1, t1: 99, cam: (a) => {
      const me = move.at(Math.min(a, times.out - 0.1));
      return { pos: G4(-946.6, -45.2, 234.4), tgt: add3(lerpV(roomMid, me, smoothstep01(win(a, times.leap - 0.2, times.leap + 0.5))) as V3, [0, 0, 0.6]), lens: 24 };
    } },
  ],
};

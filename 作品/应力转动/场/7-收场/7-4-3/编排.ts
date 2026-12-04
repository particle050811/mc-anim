// 7-4-3 报告：全段 5 镜时间轴、机位、人的姿势与书页书写递交逆解，纯函数，输入段内秒。
// 第五轮重编（用户 12-04 拍板方案二）：
//   镜 1 炸出竖井（0.00～2.40s，坑口.ts）
//   镜 2 惊魂定调（2.40～10.95s，坑口.ts，按实配 7-黄叛-活不成 + 7-刘心忠-速报城主 时长精准对齐）
//   镜 3 机械城防室·疾书（10.95～12.35s）：11×8×6 指挥室纵深稳推，北墙齿轮/飞轮/翻牌屏/工厂仪表运转 + 东侧 5×4 无缝窗景 + 黄叛靠柱喘息同框
//   镜 4 书页特写·推测落笔（12.35～15.35s）：切入时左页与右页前两行已写完，疾笔写出右页第 3 行「未见尸首，贼人多半已死。」+ 署名，定格 1.45s 供通读
//   镜 5 合书封缄·快使急递（15.35～17.35s）：干脆拍合递出，附魔钻石甲快使跨步接书收胸转身推门疾出！
import * as THREE from 'three';
import { type Key, sample } from '@engine/anim/anim.ts';
import type { V3 } from '@engine/model/parts.tsx';
import { handMatrix, hipMatrix, standPose, type FigurePose } from '@库/角色/骨架.tsx';
import { reachFigure, solveReach, type ReachParam } from '@库/角色/手臂逆解.ts';
import { guardRestArm, guardRightArmMatrix } from '../../../角色/卫兵.tsx';
import { guardRoom, toTownPoint } from '../../../地点/边城/边城室内.tsx';
import { borderTownPos } from '../../../地点/主世界/主世界116.ts';
import { charPos, closedBookBox, guiPixel, pageCharCount, pageHeight, pageWidth, type BookPage } from '@库/物品/书.tsx';
import bookPageJson from 'asset:数据/镜头/7-4-3/书页.字';
import { pitCam, pitShot1End, pitShot2End } from './坑口.ts';
import { clamp01, lerpV, smoothstep01 } from '@engine/core/数学.ts';
import { smoothRigSpline, type Cam, type SplineKey } from '@engine/core/机位.ts';

const bookPageData = bookPageJson as unknown as { 页: string[][]; 页码: string; 数字: string };

// ---------- 五镜精确分界（全部对齐 1/60s） ----------
export const shot1End = pitShot1End; // 2.400s：镜 1 炸出竖井止
export const shot2End = pitShot2End; // 10.950s：镜 2 惊魂定调止（室外两镜至此结束，切入 11×8×6 机械城防指挥室）
export const shot3End = Math.round((shot2End + 1.4) * 60) / 60; // 12.350s：镜 3 机械城防室·疾书（1.40s）
export const shot4End = Math.round((shot3End + 3.0) * 60) / 60; // 15.350s：镜 4 书页特写·推测落笔（3.00s）
export const END = Math.round((shot4End + 2.0) * 60) / 60; // 17.350s：镜 5 合书封缄·快使急递（2.00s）

// ---------- 坐标 ----------
export const roomToWorld = (localPos: number[]): V3 => {
  const cityPos = toTownPoint(guardRoom, localPos);
  return [cityPos[0] + borderTownPos[0], cityPos[1] + borderTownPos[1], cityPos[2] + borderTownPos[2]];
};

// ---------- 书（7-起疑 直接 import 本 bookPages，零改动兼容右页第 3 行 thiefLine = 2） ----------
const pageNumFmt = bookPageData.页码;
export const bookPages: [BookPage, BookPage] = [
  { lines: bookPageData.页[0]!, pageNo: 1, pageTotal: 2, pageNumFormat: pageNumFmt },
  { lines: bookPageData.页[1]!, pageNo: 2, pageTotal: 2, pageNumFormat: pageNumFmt },
];

// 书摊在桌上：书脊中点（本地），书上边朝西（刘心忠坐东面西看是正的）。与旧版相对椅子偏移 (-1.05, 0, +0.5) 100% 相同
export const bookOnDesk: V3 = [8.45, -4.5, guardRoom.deskTopZ];
export const bookYaw = 90;
const deskBookMatrix = new THREE.Matrix4().makeTranslation(...bookOnDesk).multiply(new THREE.Matrix4().makeRotationZ((bookYaw * Math.PI) / 180));

// 书写节奏：
// - 镜 3（shot2End..shot3End）：左页已写完，右页从第 12 字疾书到第 24 字（前两行写完）
// - 镜 4（shot3End..shot4End，3.00s）：切入时右页前两行已写完（24 字）；0.85s 疾写第 3 行「未见尸首，贼人多半已死。」（12 字）
//   → 略顿 0.30s → 0.40s 落款「刘心忠  黄叛」（7 字）→ 定格 1.45s 供读者从容通读两页全文！
const preWrittenChars = [...bookPages[1].lines.slice(0, 2).join('')].length; // 右页前两行：24 字
const thiefLineChars = [...bookPages[1].lines.slice(0, 3).join('')].length; // 右页前三行：36 字
const rightPageChars = pageCharCount(bookPages[1]); // 右页全文：43 字

const writing = {
  roomStart: shot2End,
  line3Start: shot3End + 0.03,
  line3End: shot3End + 0.88,
  pauseEnd: shot3End + 1.18,
  signatureEnd: shot3End + 1.58,
};

export const charCounts = (sec: number): [number, number] => {
  const k = sample(
    [
      [writing.roomStart, Math.max(0, preWrittenChars - 12), 'linear'],
      [writing.line3Start, preWrittenChars, 'linear'],
      [writing.line3End, thiefLineChars, 'const'],
      [writing.pauseEnd, thiefLineChars, 'linear'],
      [writing.signatureEnd, rightPageChars],
    ] as Key[],
    sec,
  );
  return [999, Math.floor(k)];
};
export const isWriting = (sec: number) =>
  (sec >= writing.roomStart && sec < writing.line3End) || (sec >= writing.pauseEnd && sec < writing.signatureEnd);

// ---------- 镜 5 合书急递时刻（相对 shot4End） ----------
const at5 = (s: number) => shot4End + s;
const ramp = (t: number, t0: number, t1: number) => smoothstep01((t - t0) / (t1 - t0));

// 干脆利落拍合：0.06s 掀角 → 0.38s 拍合 → 0.48s 抓起 → 0.80s 递到 → 0.92s 交到快使手里 → 1.95s 推门冲出
const pinchStart = at5(0.06);
const pinchEnd = at5(0.16);
const flickEnd = at5(0.28);
const bookLandSec = at5(0.38);
const pickSec = at5(0.5);
const handoffHeld = at5(0.8);
const handoffReached = at5(0.88);
const handoffSec = at5(0.92);

export const closeBook = (t: number) => {
  if (t < pinchStart) return 0;
  if (t < pinchEnd) return 0.22 * ramp(t, pinchStart, pinchEnd);
  if (t < flickEnd) return 0.22 + 0.42 * clamp01((t - pinchEnd) / (flickEnd - pinchEnd));
  const u = clamp01((t - flickEnd) / (bookLandSec - flickEnd));
  return 0.64 + 0.36 * u * u;
};

// 原版「署名」：书与笔连笔化为成书，镜 5 不再握羽毛笔
const holdingQuill = (t: number) => t < shot4End;

// ---------- 刘心忠（坐于 11×8×6 机械指挥室书桌东侧，面朝西） ----------
const liuHeight = 1.95;
const liuYaw = 90;
const hipHeight = (12 / 32) * liuHeight;

const seated = (lean: number): FigurePose => ({
  ...standPose([guardRoom.chair[0] - 0.25, guardRoom.chair[1], guardRoom.chair[2] - hipHeight]),
  yaw: liuYaw,
  ground: 0,
  pitch: -lean,
  legR: 50,
  legL: 50,
  legRRoll: -6,
  legLRoll: -6,
  twist: 0,
  armR: 100,
  armRYaw: -8,
  armRRoll: 0,
  armL: 6,
  armLYaw: 0,
  armLRoll: -30,
});

const handEdge: V3 = [0, -2.3, -1.3];
const bodyParams: ReachParam[] = [
  ['armR', 2e-4],
  ['armRYaw', 2e-4],
  ['twist', 1.5e-3, [-5, 35]],
];

const chairBack = { x: [9.5 - 0.015, 10], y: [-5, -4], z: [0.5, 1 + 0.015] };
const pointsIn = (m: THREE.Matrix4, xs: number[], ys: number[], zs: number[]): THREE.Vector3[] =>
  xs.flatMap((x) => ys.flatMap((y) => zs.map((z) => new THREE.Vector3(x, y, z).applyMatrix4(m))));
type BookOnDesk = 'open' | 'closed' | 'none';
const armX = [-2.3, -1.15, 0, 1.15, 2.3];
const armY = [-2.3, 0, 2.3];
const armZ = Array.from({ length: 10 }, (_, i) => -1.3 + i * 1.4);

const deskPenalty = (book: BookOnDesk) => (pose: FigurePose): number[] => {
  const hip = hipMatrix(pose, liuHeight);
  const torso = hip.clone().multiply(new THREE.Matrix4().makeRotationZ(((pose.twist ?? 0) * Math.PI) / 180));
  const pts = [
    ...pointsIn(handMatrix(pose, liuHeight, 'R'), armX, armY, armZ),
    ...pointsIn(handMatrix(pose, liuHeight, 'L'), armX, armY, armZ),
    ...pointsIn(torso, [-4.25, 0, 4.25], [-3.25, 3.25], [4, 12, 18, 24]),
    ...[2, -2].flatMap((side) =>
      pointsIn(
        hip
          .clone()
          .multiply(new THREE.Matrix4().makeTranslation(side, 0, 12))
          .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((pose.legR * Math.PI) / 180, ((side > 0 ? -1 : 1) * 6 * Math.PI) / 180, 0, 'YXZ'))),
        [-2, 2],
        [-2, 2],
        [0, -6, -12],
      ),
    ),
  ];
  const inside = (v: THREE.Vector3, b: { x: number[]; y: number[]; z: number[] }) =>
    Math.max(0, Math.min(v.x - b.x[0]!, b.x[1]! - v.x, v.y - b.y[0]!, b.y[1]! - v.y, v.z - b.z[0]!, b.z[1]! - v.z));
  const m = 0.015;
  return pts.map((v) => {
    const dy = Math.abs(v.y - bookOnDesk[1]);
    const overBook = book !== 'none' && dy < pageWidth + 0.008 + m && Math.abs(v.x - bookOnDesk[0]) < pageHeight / 2 + 0.006 + m;
    const bookTop = !overBook ? 0 : book === 'closed' ? closedBookBox.max[2]! : coverThick + paperThick + dy * Math.sin(tilt);
    const desk = { x: [8, 9 + m], y: [-6, -2], z: [0.5 - m, guardRoom.deskTopZ + bookTop + m] };
    return 10 * (inside(v, desk) + inside(v, chairBack));
  });
};

const coverThick = 0.008;
const paperThick = 0.03;
const tilt = (6 * Math.PI) / 180;
const applyTo = (m: THREE.Matrix4, local: V3): V3 => {
  const v = new THREE.Vector3(...local).applyMatrix4(m);
  return [v.x, v.y, v.z];
};
const rightPagePoint = (local: V3): V3 =>
  applyTo(new THREE.Matrix4().copy(deskBookMatrix).multiply(new THREE.Matrix4().makeTranslation(0, 0, coverThick)).multiply(new THREE.Matrix4().makeRotationY(-tilt)), local);
const leftPagePoint = (local: V3, closed: number): V3 =>
  applyTo(
    new THREE.Matrix4()
      .copy(deskBookMatrix)
      .multiply(new THREE.Matrix4().makeTranslation(0, 0, coverThick + paperThick))
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI * closed))
      .multiply(new THREE.Matrix4().makeTranslation(0, 0, -paperThick))
      .multiply(new THREE.Matrix4().makeRotationY(tilt * (1 - closed))),
    local,
  );

const handGui = (k: number): [number, number] => {
  const i = Math.floor(k);
  const u = k - i;
  const [x0, y0] = charPos(bookPages[1], i);
  const [x1, y1] = charPos(bookPages[1], Math.min(rightPageChars, i + 1));
  const mix = (a: readonly number[], b: readonly number[], w: number): [number, number] => [a[0]! + (b[0]! - a[0]!) * w, a[1]! + (b[1]! - a[1]!) * w];
  if (y1 === y0) return mix([x0, y0], [x1, y1], u);
  const lineStart = [charPos(bookPages[1], 0)[0], y1];
  return u < 0.5 ? mix([x0, y0], lineStart, u * 2) : mix(lineStart, [x1, y1], u * 2 - 1);
};

const handK = (t: number) =>
  sample(
    [
      [writing.roomStart, Math.max(0, preWrittenChars - 12), 'linear'],
      [writing.line3Start, preWrittenChars, 'linear'],
      [writing.line3End, thiefLineChars, 'const'],
      [writing.line3End + 0.1, thiefLineChars, 'linear'],
      [writing.pauseEnd, thiefLineChars + 0.5, 'linear'],
      [writing.signatureEnd, rightPageChars],
    ] as Key[],
    t,
  );

const handSamplesPerSec = 24;
const writingHand = (t: number): V3 => {
  const window = Array.from({ length: 9 }, (_, j) => handGui(handK(t + (j - 4) / handSamplesPerSec)));
  const gx = window.reduce((a, p) => a + p[0], 0) / window.length;
  const gy = window.reduce((a, p) => a + p[1], 0) / window.length;
  const on = isWriting(t) ? 1 : 0;
  const local: V3 = [(gx + 4) * guiPixel + on * 0.008 * Math.sin(t * 11.5), pageHeight / 2 - (gy + 14) * guiPixel + on * 0.006 * Math.sin(t * 6.8 + 0.7), paperThick + 0.45];
  return rightPagePoint(local);
};

const writingPose = (t: number): FigurePose => {
  const on = isWriting(t) ? 1 : 0;
  const base = { ...seated(0), twist: 10, headPitch: -30, headYaw: on * 4.5 * Math.sin(t * 2.1) };
  return reachFigure(base, liuHeight, 'R', handEdge, writingHand(t), [['armR', 2e-4], ['armRYaw', 2e-4]]);
};

const pinchOnLeftPage: V3 = [-0.045, -pageHeight / 2 + 0.01, paperThick + 0.001];
const pinchOnClosedBook: V3 = [0.19, -pageHeight / 2 + 0.03, closedBookBox.max[2]!];
const flickPoint: V3 = [8.86, -4.45, 1.5];
const withdrawPoint: V3 = [8.95, -4.25, 1.62];
const handoffPoint: V3 = [8.68, -4.33, 1.44];
const raisedBack: V3 = [8.9, -4.25, 1.45];
const restOnDesk: V3 = [8.68, -4.3, guardRoom.deskTopZ + 0.012];

const rightHandTarget = (t: number): V3 => {
  const pinch0 = leftPagePoint(pinchOnLeftPage, 0);
  if (t < pinchStart) {
    const k = ramp(t, shot4End, pinchStart);
    const p = lerpV(writingHand(shot4End), pinch0, k);
    return [p[0], p[1], p[2] + 0.05 * Math.sin(Math.PI * k)];
  }
  if (t < pinchEnd) return leftPagePoint(pinchOnLeftPage, closeBook(t));
  if (t < flickEnd) return lerpV(leftPagePoint(pinchOnLeftPage, 0.22), flickPoint, ramp(t, pinchEnd, flickEnd));
  if (t < bookLandSec) return lerpV(flickPoint, withdrawPoint, ramp(t, flickEnd, bookLandSec));
  const grip = applyTo(deskBookMatrix, pinchOnClosedBook);
  if (t < pickSec) {
    const k = ramp(t, bookLandSec, pickSec);
    const p = lerpV(withdrawPoint, grip, k);
    return [p[0], p[1], p[2] + 0.07 * Math.sin(Math.PI * k)];
  }
  const lifted: V3 = [grip[0] + 0.02, grip[1], grip[2] + 0.2];
  if (t < at5(0.64)) return lerpV(grip, lifted, ramp(t, pickSec, at5(0.64)));
  if (t < handoffSec + 0.08) return lerpV(lifted, handoffPoint, ramp(t, at5(0.62), handoffHeld));
  if (t < handoffSec + 0.36) return lerpV(handoffPoint, raisedBack, ramp(t, handoffSec + 0.08, handoffSec + 0.36));
  return lerpV(raisedBack, restOnDesk, ramp(t, handoffSec + 0.36, handoffSec + 0.72));
};

const shot5LiuPose = (t: number): FigurePose => {
  const base: FigurePose = {
    ...seated(0),
    headPitch: sample([[at5(0), -28, 'linear'], [at5(0.48), -26], [at5(0.8), -6, 'linear'], [at5(1.5), -6], [END, -10]] as Key[], t),
    headYaw: sample([[at5(0), 0], [at5(0.18), -6, 'linear'], [at5(0.45), 0], [at5(1.35), -18], [END, -34]] as Key[], t), // 目送快使推门疾出
  };
  return reachFigure(base, liuHeight, 'R', handEdge, rightHandTarget(t), bodyParams, deskPenalty(t < bookLandSec ? 'open' : t < pickSec ? 'closed' : 'none'));
};

const liuPoses = new Map<number, FigurePose>();
const liuPose = (t: number): FigurePose => {
  let pose = liuPoses.get(t);
  if (!pose) liuPoses.set(t, (pose = t < shot4End ? writingPose(t) : shot5LiuPose(t)));
  return pose;
};
export const liuXinzhongState = (t: number) => ({ pose: liuPose(t), holdingQuill: holdingQuill(t) });

// 匠师之杖斜靠在椅子北侧空处（不碰书桌也不碰东窗）
export const staffPos: V3 = [9.72, -3.25, 0];

// ---------- 黄叛（室内同框：浑身沾灰劫后余生，靠在北墙中柱 x=5, y=-2 西南侧喘息攥弓） ----------
export const huangPanIndoorPose = (t: number): FigurePose => {
  const breath = Math.sin(t * 4.4);
  // 镜 3 侧身朝东南望向书桌上的刘心忠与东窗日光；镜 5 快使接书冲向东门时，带半个身子转头目送快使冲出
  const watchCourierK = t >= shot4End ? ramp(t, at5(0.9), at5(1.75)) : 0;
  const yaw = -114 - 30 * watchCourierK; // 面朝东偏南（面向书桌与东窗，朝镜 3/5 露出 3/4 正面）
  return {
    ...standPose(guardRoom.huangPanSpot),
    yaw,
    pitch: -5 - 2.2 * breath, // 靠柱微俯喘息
    twist: 8 - 10 * watchCourierK,
    headYaw: 12 - 26 * watchCourierK,
    headPitch: -5 + 2.8 * breath,
    legR: 8,
    legL: -10,
    kneeR: 10,
    kneeL: 6,
    armR: 12 + 3 * breath,
    armRRoll: 8,
    elbowR: 22,
    armL: -8,
    armLRoll: 10,
    elbowL: 34, // 左手低垂紧攥长弓
  };
};

// ---------- 快使卫兵（镜 5：跨步上前接书 → 迅捷收胸转身 → 绕书桌南沿推开东门疾步冲出！） ----------
export const guardPos: V3 = [7.6, -4.1, 0];
const guardApproachFrom: V3 = [6.3, -4.35, 0];
const guardDoorExitTo: V3 = [13.45, -7.55, 0]; // 穿过东门 x=12, y=-8 冲出到日光大街

const guardApproachK = (t: number) => ramp(t, at5(0.12), handoffReached);
const guardPullBackK = (t: number) => ramp(t, handoffSec + 0.04, at5(1.22));
const guardDashK = (t: number) => ramp(t, at5(1.18), END);

// 三次贝塞尔弧线：从书桌西侧退步点先向南绕过书桌南端（y=-6，留 0.8m 净空零穿桌），再折东直穿东门（12.5, -7.5）冲出
const dashBezier = (p0: V3, u: number): { pos: V3; tangentYaw: number } => {
  const p1: readonly [number, number] = [6.75, -7.35];
  const p2: readonly [number, number] = [10.45, -7.55];
  const p3: readonly [number, number] = [guardDoorExitTo[0], guardDoorExitTo[1]];
  const m = 1 - u;
  const x = m ** 3 * p0[0] + 3 * m ** 2 * u * p1[0] + 3 * m * u ** 2 * p2[0] + u ** 3 * p3[0];
  const y = m ** 3 * p0[1] + 3 * m ** 2 * u * p1[1] + 3 * m * u ** 2 * p2[1] + u ** 3 * p3[1];
  const dx = 3 * m ** 2 * (p1[0] - p0[0]) + 6 * m * u * (p2[0] - p1[0]) + 3 * u ** 2 * (p3[0] - p2[0]);
  const dy = 3 * m ** 2 * (p1[1] - p0[1]) + 6 * m * u * (p2[1] - p1[1]) + 3 * u ** 2 * (p3[1] - p2[1]);
  // 卫兵正面朝 -Y：rotationZ(yaw) 把 (0,-1) 映到 (sin yaw, -cos yaw) → yaw = atan2(dx, -dy)
  const tangentYaw = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return { pos: [x, y, 0], tangentYaw };
};

// 卫兵正面朝 -Y：yaw=90 朝东(+X)，yaw=0 朝南(-Y)；冲刺段顺着贝塞尔切线转向，零横滑
const guardYaw = (t: number) => {
  if (t <= handoffSec + 0.06) return 86;
  const reachX = guardReach().x;
  const pulled: V3 = [reachX - 0.45, guardPos[1] - 0.4, 0];
  const dash = guardDashK(t);
  const targetYaw = dashBezier(pulled, dash).tangentYaw;
  const blend = ramp(t, handoffSec + 0.06, at5(1.3));
  return 86 + (targetYaw - 86) * blend;
};

const guardPosAt = (t: number): V3 => {
  const reachX = guardReach().x;
  const approach = guardApproachK(t);
  const back = guardPullBackK(t);
  const dash = guardDashK(t);
  const atDesk: V3 = [reachX, guardPos[1], 0];
  const pulled: V3 = [reachX - 0.45, guardPos[1] - 0.4, 0];
  if (t < handoffSec + 0.04) return lerpV(guardApproachFrom, atDesk, approach) as V3;
  if (t < at5(1.18)) return lerpV(atDesk, pulled, back) as V3;
  return dashBezier(pulled, dash).pos;
};

const guardWorldAt = (pos: V3, yaw: number) => new THREE.Matrix4().makeTranslation(...pos).multiply(new THREE.Matrix4().makeRotationZ((yaw * Math.PI) / 180));
const guardWorldMatrix = (t: number) => guardWorldAt(guardPosAt(t), guardYaw(t));

const guardPalm: V3 = [-1, 11, -3];
const bookPoint = (t: number, local: V3): V3 => {
  const v = new THREE.Vector3(...local).applyMatrix4(liuBookMatrix(t));
  return [v.x, v.y, v.z];
};
const farEdgeUnder: V3 = [0.19, closedBookBox.max[1]! - 0.03, -0.02];

let guardReachCache: { arm: number[]; x: number } | null = null;
const guardReach = () => {
  if (guardReachCache) return guardReachCache;
  const target = bookPoint(handoffHeld, farEdgeUnder);
  const yaw = guardYaw(handoffReached);
  const point = (x: number[]): V3 => {
    const v = new THREE.Vector3(...guardPalm).applyMatrix4(guardWorldAt([x[2]!, guardPos[1], 0], yaw).multiply(guardRightArmMatrix([x[0]!, x[1]!, 0])));
    return [v.x, v.y, v.z];
  };
  const x = solveReach(point, [-1.45, 0, guardPos[0]], target, [1e-3, 1e-3, 1e-3]);
  guardReachCache = { arm: [x[0]!, x[1]!, 0], x: x[2]! };
  return guardReachCache;
};

const chestHold = [-1.52, -0.42, 0];
const guardRightArm = (t: number): number[] => {
  const rest = guardRestArm(t);
  const reach = guardReach().arm;
  const k1 = ramp(t, at5(0.32), at5(0.76));
  const k2 = ramp(t, handoffSec + 0.04, at5(1.24));
  return rest.map((r, i) => r + (reach[i]! - r) * k1 + (chestHold[i]! - reach[i]!) * k2);
};

export const guardState = (t: number) => {
  const approach = guardApproachK(t);
  const back = guardPullBackK(t);
  const dash = guardDashK(t);
  const dashStride = Math.sin(Math.PI * clamp01((t - at5(1.16)) / 0.84));
  return {
    yaw: guardYaw(t),
    headYaw: sample([[at5(0), 0], [at5(1.0), -26], [at5(1.35), -8], [END, 0]] as Key[], t),
    headPitch: sample([[at5(0), -8], [handoffSec, -10], [at5(1.3), -2], [END, 2]] as Key[], t),
    pos: guardPosAt(t),
    limbSwing: approach * 5.5 + back * 2.5 + dash * 19,
    stride: Math.max(0.65 * Math.sin(Math.PI * approach), 0.45 * Math.sin(Math.PI * back), 0.95 * dashStride),
    capeLift: 34 * dashStride,
    lean: 9 * dashStride,
    rightArm: guardRightArm(t),
  };
};

/** 东门被快使猛然推开的进度（0 关门 → 1 推开 92° 冲出；顺着快使到达门前 t=at5(1.52) 推开） */
export const doorOpen = (t: number): number => (t < shot4End ? 0 : ramp(t, at5(1.48), at5(1.78)));

// ---------- 书拿在手上 ----------
const liuHand = (t: number) => new THREE.Matrix4().copy(handMatrix(liuPose(t), liuHeight, 'R'));
let liuGripCache: THREE.Matrix4 | null = null;
const liuGrip = () => (liuGripCache ??= new THREE.Matrix4().copy(liuHand(pickSec)).invert().multiply(deskBookMatrix));
const liuBookMatrix = (t: number) => (t < pickSec ? deskBookMatrix.clone() : liuHand(Math.min(t, handoffSec)).multiply(liuGrip()));
const guardArmWorld = (t: number) => guardWorldMatrix(t).multiply(guardRightArmMatrix(guardRightArm(t)));
let guardGripCache: THREE.Matrix4 | null = null;
const guardGrip = () => (guardGripCache ??= guardArmWorld(handoffSec).invert().multiply(liuBookMatrix(handoffSec)));
export const bookMatrix = (t: number): THREE.Matrix4 => (t < handoffSec ? liuBookMatrix(t) : guardArmWorld(t).multiply(guardGrip()));
export const bookOnHand = (t: number) => t >= pickSec;

// ---------- 室内三镜机位（全部使用 smoothRigSpline 单调保形样条，无副本 lerpCam） ----------
// 镜 3：机械城防室·疾书（11×8×6 纵深稳推，完整框住左三分之一靠柱喘息黄叛、北墙齿轮/飞轮/翻牌屏/工厂仪表、端坐疾书刘心忠与东侧 5×4 无缝大窗）
const shot3Cam = (t: number): Cam => {
  const keys: SplineKey[] = [
    [shot2End, { pos: [2.05, -7.75, 2.4], tgt: [7.8, -3.95, 1.68], lens: 20.5 }],
    [shot3End, { pos: [3.15, -6.85, 2.18], tgt: [8.15, -4.05, 1.56], lens: 22.5 }],
  ];
  return smoothRigSpline(keys, t, { startMode: 'stop', endMode: 'stop', tangentMode: 'monotone' });
};

// 镜 4：书页特写（书正上方略偏西，滚转 180° 使两页文字全正清晰，手从下边伸入零遮挡文字）
const pageCenter: V3 = [bookOnDesk[0], bookOnDesk[1], guardRoom.deskTopZ + 0.04];
const pageAim: V3 = [pageCenter[0] + 0.05, pageCenter[1], pageCenter[2]];
const shot4Cam = (t: number): Cam => {
  const keys: SplineKey[] = [
    [shot3End, { pos: [pageCenter[0] - 0.1, pageCenter[1], pageCenter[2] + 1.4], tgt: pageAim, lens: 46, roll: 180 }],
    [shot4End, { pos: [pageCenter[0] - 0.1, pageCenter[1], pageCenter[2] + 1.38], tgt: pageAim, lens: 48, roll: 180 }],
  ];
  return smoothRigSpline(keys, t, { startMode: 'stop', endMode: 'stop', tangentMode: 'monotone' });
};

// 镜 5：合书急递（18mm 侧高广角，开场框住书桌递书、北墙运转机械、靠柱黄叛与东窗，随后平滑微摇跟拍快使接书收胸推开东门疾出！）
const shot5Cam = (t: number): Cam => {
  const keys: SplineKey[] = [
    [shot4End, { pos: [4.65, -7.75, 2.52], tgt: [8.35, -4.35, 1.38], lens: 18.5 }],
    [at5(1.05), { pos: [4.95, -7.55, 2.46], tgt: [8.75, -4.85, 1.35], lens: 19.0 }],
    [END, { pos: [5.5, -7.2, 2.38], tgt: [10.85, -6.55, 1.38], lens: 19.5 }],
  ];
  return smoothRigSpline(keys, t, { startMode: 'stop', endMode: 'stop', tangentMode: 'monotone' });
};

const localCam = (t: number): Cam => {
  if (t < shot3End) return shot3Cam(t);
  if (t < shot4End) return shot4Cam(t);
  return shot5Cam(t);
};

export const camAt = (t: number): Cam => {
  if (t < shot2End) return pitCam(t);
  const local = localCam(t);
  return { pos: roomToWorld(local.pos), tgt: roomToWorld(local.tgt), lens: local.lens, roll: local.roll };
};

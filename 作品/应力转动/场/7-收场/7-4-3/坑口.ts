// 7-4-3 镜 1（炸出竖井）与镜 2（惊魂定调）：刘心忠、黄叛从粗糙塌陷竖井高速炸出、翻身重落坑北沿滑刹，卫兵惊退围拢；
// 随即在坑北沿侧景定调——黄叛回头望深坑说 7-黄叛-活不成、刘心忠凝重望坑转身下令 7-刘心忠-速报城主（均按实配时长精准对齐 1/60s）。
// 机位全部使用 engine/core/机位.ts 的保形单调样条 smoothRigSpline + 高斯低通 smoothCam，彻底根治旧版 38 次反号高频抖动。
import type { V3 } from '@engine/model/parts.tsx';
import type { LineCue } from '@engine/audio/台词句.ts';
import { type FigurePose } from '@库/角色/骨架姿势.ts';
import { eliteLeap, type Jump } from '../../../地点/古城4x/布局/强者.ts';
import { flightPose, landPoseSec, mixPose, nearYaw, pivotStep, standAt } from '../../../篇/古城寻卷/古城戏台/古城戏.ts';
import { shaftCellCenter } from '../../../篇/古城寻卷/边城下坠/编排.ts';
import pitSurfaceTable from 'asset:数据/镜头/6-3-下坠/竖井4x.坑面';
import { buildRoughShaftPlan, USE_ROUGH_SHAFT } from '../../../地点/边城/布局/竖井几何.ts';
import { guardPoseAt, lastSec as lastSec6, guardPositions, type GuardPose } from '../../../篇/古城寻卷/边城追兵/编排.ts';
import { borderTownPos } from '../../../地点/主世界/主世界116.ts';
import { clamp01, lerp, lerpV, smoothstep01 } from '@engine/core/数学.ts';
import { smoothCam, smoothRigSpline, type Cam, type SplineKey } from '@engine/core/机位.ts';
import huangLine from '../../../台词/7-黄叛-活不成.ts';
import liuLine from '../../../台词/7-刘心忠-速报城主.ts';

const D2R = Math.PI / 180;
const add = (a: readonly number[], b: readonly number[]): V3 => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
const yawTo = (p: readonly number[], q: readonly number[]) => Math.atan2(-(q[0]! - p[0]!), q[1]! - p[1]!) / D2R;
const pitchTo = (p: readonly number[], q: readonly number[]) => Math.atan2(q[2]! - p[2]!, Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!)) / D2R;
const wrap = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

// ---------- 室外两镜精确时间轴（全部对齐 1/60 秒，与定稿配音严丝合缝，且确保镜 2 末句字幕加 0.4s 延尾后在切进镜 3 前自然收完） ----------
export const pitShot1End = 2.4; // 镜 1：炸出竖井 + 翻身重落滑刹 + 卫兵惊退围拢
export const huangLineSec = 2.45; // 7-黄叛-活不成（实止 2.86s → 5.31s，文件尾 5.399s）
export const liuLineSec = 5.45; // 7-刘心忠-速报城主（实止 5.05s → 10.50s，字幕 +0.4s 延尾止于 10.900s = 654 帧 < 657 帧切点，镜 3 首帧零残留！）
export const pitShot2End = 10.95; // 10.950s = 657 帧（保持总段长 17.350s 与镜 3–5 节奏不变）

/** 坑口两句对白 cue（秒制，fps = 1 供 sentenceNod 驱动无嘴角色随字轻点） */
export const pitLineCues: readonly LineCue[] = [
  { 句: huangLine, frame: huangLineSec },
  { 句: liuLine, frame: liuLineSec },
];

// 刘心忠台词句中停顿与下令节点（对齐 7-刘心忠-速报城主.ts：「怪物」2.24s 止、「立刻」2.72s 起、「呈送城主」4.16..5.12s）
const liuTurnStartSec = liuLineSec + 2.22;
const liuTurnEndSec = liuLineSec + 2.72;
const liuOrderStrideStartSec = liuLineSec + 4.25;

// 坑面高度（优先直读 B4 粗糙塌陷竖井 pitSurface，与 卫兵.ts 严格同源；井口和表外按 0）
const roughDepthGrid = USE_ROUGH_SHAFT ? buildRoughShaftPlan().pitSurface.depthGrid : null;
const surfaceZ = (x: number, y: number) => {
  const c = shaftCellCenter();
  const heights = roughDepthGrid ?? (pitSurfaceTable as unknown as { 高: (number | null)[][] }).高;
  const h = heights[Math.round(x - c[0]) + 11]?.[Math.round(y - c[1]) + 11];
  return c[2] + (typeof h === 'number' ? Math.max(h, -2) : 0);
};
const onSurface = (dx: number, dy: number): V3 => {
  const c = shaftCellCenter();
  return [c[0] + dx, c[1] + dy, surfaceZ(c[0] + dx, c[1] + dy)];
};

// ---------- 两人：井下炸出 → 高空翻身（~0.98s 顶点）→ 重落北沿平整石面滑刹（~1.56s）→ 起身惊魂定调 → 转身急赴指挥室 ----------
const SKID_SEC = 0.34; // 落地重压滑刹时长
const RISE_SEC = 0.34; // 滑刹稳住后起身站直

type LeaperSpec = {
  leap: Jump;
  skidTo: V3;
  armRScale: number;
  breathPhase: number;
};

const makeLeaper = (
  dx0: number,
  dy0: number,
  dx1: number,
  dy1: number,
  skidDx: number,
  skidDy: number,
  startSec: number,
  armRScale: number,
  breathPhase: number,
  apexH: number,
): LeaperSpec => {
  const c = shaftCellCenter();
  const leap = eliteLeap(add(c, [dx0, dy0, -8]), onSurface(dx1, dy1), apexH, startSec);
  const skidTo = onSurface(dx1 + skidDx, dy1 + skidDy);
  return { leap, skidTo, armRScale, breathPhase };
};

// 刘心忠率先炸出落坑北平整灰砖区（-1.2, +6.4 → 滑刹至 -1.2, +7.6）；黄叛紧随其后落坑北偏东平整灰砖区（+1.3, +6.4 → 滑刹至 +1.3, +7.6），
// 全程位于 竖井几何.ts flatClear 平整区且远离所有 11364 压斜石块与碎石 ≥ 1.1m，确保全身双靴与长弓零穿模！
const liuSpec = makeLeaper(-0.55, -0.5, -1.2, 6.4, 0.0, 1.2, 0.05, 0.5, 0.0, 6.2);
const huangSpec = makeLeaper(0.55, -0.4, 1.3, 6.4, 0.0, 1.2, 0.11, 1.0, 1.4, 5.8);

const emergeSec = (L: Jump) => L.f0 + L.tUp - Math.sqrt(Math.max(0, L.top - shaftCellCenter()[2]) / 16);

export const pitFxEvents = () => {
  const c = shaftCellCenter();
  return {
    blastAt: add(c, [0, 0.2, 0.2]),
    blastSec: 0.04,
    liuLandAt: liuSpec.leap.p1,
    liuLandSec: liuSpec.leap.f1,
    huangLandAt: huangSpec.leap.p1,
    huangLandSec: huangSpec.leap.f1,
  };
};

// 镜 2 站定后各自表演（守「转头带身」「待机小动作」规矩）
const shot2ActorPose = (who: '刘' | '黄', t: number): FigurePose => {
  const spec = who === '刘' ? liuSpec : huangSpec;
  const c = shaftCellCenter();
  const pitLookTarget = add(c, [0, 0.3, -1.5]);
  const baseLoc = spec.skidTo;
  const facePitYaw = yawTo(baseLoc, pitLookTarget);
  const fatigue = lerp(1.0, 0.45, clamp01((t - pitShot1End) / 6));
  const breath = Math.sin(t * 5.2 + spec.breathPhase) * fatigue;

  if (who === '黄') {
    // 黄叛：镜 2 开头惊魂回头望深坑说 7-黄叛-活不成，随后转半身朝西偏南看发令的刘心忠（3/4 逆光正面迎日光），末尾转身大步跟上
    const toLiuYaw = yawTo(baseLoc, liuSpec.skidTo);
    const toGateYaw = yawTo(baseLoc, add(c, [-5.0, 28.0, 0]));
    const lookLiuK = smoothstep01((t - (liuLineSec - 0.1)) / 0.55);
    const turnGoK = smoothstep01((t - (liuOrderStrideStartSec + 0.1)) / 0.45);
    const stepGoK = smoothstep01((t - (liuOrderStrideStartSec + 0.3)) / 0.72);
    const yaw1 = lerp(facePitYaw, nearYaw(facePitYaw, toLiuYaw + 18), lookLiuK);
    const yaw = lerp(yaw1, nearYaw(yaw1, toGateYaw), turnGoK);
    const headToPit = wrap(facePitYaw - yaw);
    const headToLiu = wrap(toLiuYaw - yaw);
    const headYaw = lerp(headToPit * 0.72, lerp(headToLiu * 0.72, 0, turnGoK), lookLiuK);
    const headPitch = lerp(-12, -3, lookLiuK) + 2.4 * breath;
    const loc: V3 = [baseLoc[0] - 0.45 * stepGoK, baseLoc[1] + 0.95 * stepGoK, surfaceZ(baseLoc[0] - 0.45 * stepGoK, baseLoc[1] + 0.95 * stepGoK)];
    const strideSin = Math.sin(stepGoK * Math.PI * 2.2) * Math.sin(stepGoK * Math.PI);
    let pose: FigurePose = {
      ...standAt(loc, yaw, headYaw, headPitch),
      pitch: -4 - 2.4 * breath - 4 * stepGoK,
      armR: 16 + 14 * Math.sin(t * 3.1) * clamp01((t - huangLineSec) / 0.3) * (1 - clamp01((t - (huangLineSec + huangLine.duration)) / 0.3)) - 18 * strideSin,
      armL: -6 + 18 * strideSin,
      elbowL: 42,
      legR: 26 * strideSin,
      legL: -26 * strideSin,
      kneeR: 18 + 26 * Math.max(0, strideSin),
      kneeL: 18 + 26 * Math.max(0, -strideSin),
    };
    if (turnGoK > 0.01 && turnGoK < 0.99) pose = pivotStep(pose, turnGoK, false);
    return pose;
  }

  // 刘心忠：先脸色阴沉凝望深坑（前半句「城下竟藏着那种古迹和怪物……」）；
  // 句中停顿时顺时针利落转向西南偏南（orderYaw = +142°，3/4 正面迎向日光与机位），左手果断抬起发令「立刻写急报，呈送城主！」；
  // 尾声（liuOrderStrideStartSec..pitShot2End）才转身大步迈向北门指挥室，全程避免背对机位只露紫帽后脑勺！
  const orderYaw = 142;
  const toCommandYaw = yawTo(baseLoc, add(c, [-8.5, 30.0, 0]));
  const turnOrderK = smoothstep01((t - liuTurnStartSec) / (liuTurnEndSec - liuTurnStartSec));
  const turnExitK = smoothstep01((t - (liuOrderStrideStartSec - 0.15)) / 0.42);
  const gestureK = smoothstep01((t - (liuTurnEndSec - 0.05)) / 0.25) * (1 - smoothstep01((t - (liuOrderStrideStartSec - 0.05)) / 0.35));
  const walkK = smoothstep01((t - liuOrderStrideStartSec) / (pitShot2End - liuOrderStrideStartSec));

  const yawOrder = lerp(facePitYaw, nearYaw(facePitYaw, orderYaw), turnOrderK);
  const yaw = lerp(yawOrder, nearYaw(yawOrder, toCommandYaw), turnExitK);
  const headYaw = lerp(-8, lerp(-18, 4, turnExitK), turnOrderK);
  const headPitch = lerp(-15, -2, turnOrderK) + 1.8 * breath;
  const loc: V3 = [baseLoc[0] - 0.55 * walkK, baseLoc[1] + 1.15 * walkK, surfaceZ(baseLoc[0] - 0.55 * walkK, baseLoc[1] + 1.15 * walkK)];
  const strideSin = Math.sin(walkK * Math.PI * 2.5) * Math.sin(walkK * Math.PI);
  let pose: FigurePose = {
    ...standAt(loc, yaw, headYaw, headPitch),
    pitch: -3 - 1.8 * breath - 5 * walkK,
    // 发令转身时略外展右臂（armRRoll < 0）配合 画面.tsx staffSide，让匠师之杖杖头斜离面部、绝不竖遮右眼与帽檐
    armR: 16 - 14 * strideSin,
    armRRoll: -22 * turnOrderK * (1 - 0.5 * turnExitK),
    armL: -8 + 72 * gestureK + 18 * strideSin,
    armLRoll: 8 - 14 * gestureK,
    elbowL: 24 + 22 * gestureK,
    legR: 28 * strideSin,
    legL: -28 * strideSin,
    kneeR: 12 + 28 * Math.max(0, strideSin),
    kneeL: 12 + 28 * Math.max(0, -strideSin),
  };
  if (turnOrderK > 0.01 && turnOrderK < 0.99) pose = pivotStep(pose, turnOrderK, false);
  else if (turnExitK > 0.01 && turnExitK < 0.99) pose = pivotStep(pose, turnExitK, true);
  return pose;
};

// 腾空：蹿出井口腿往下蹬直 → 上升时右膝收到胸前、左腿往后下方伸（跨步那样剪开）、上身前倾，过了顶点也这么剪着 → 落地前 REACH_SEC 秒两腿往前下伸出去找地。
//   过了顶点两腿一起收、上身又直着，就像坐在半空的椅子上（用户 12-05 嫌像伪人，姿势体检空中坐姿）；右膝最多收到 110°（方块腿折过 110 小腿就埋进大腿）
const REACH_SEC = 0.26;
const AIR_KNEE_MAX = 110;
const airPose = (leap: Jump, t: number, armRScale: number): FigurePose => {
  const p = flightPose(leap, t, { place: false, armRScale });
  const u = clamp01((t - leap.f0) / leap.T);
  const split = smoothstep01((u - 0.28) / 0.24);
  const reach = smoothstep01((REACH_SEC - (leap.f1 - t)) / 0.2);
  return {
    ...p,
    pitch: lerp(p.pitch - 22 * split, -8, reach),
    legR: lerp(p.legR, 46, reach),
    kneeR: lerp(Math.min(AIR_KNEE_MAX, (p.kneeR ?? 0) + 28 * split), 28, reach),
    legL: lerp(p.legL - 44 * split, 24, reach),
    kneeL: lerp(Math.max(0, (p.kneeL ?? 0) - 10 * split), 40, reach),
    // 找地时两臂往两边张着保持平衡：flightPose 伸手找地那段往里收 20～30°，前臂、上臂插进身子
    armRRoll: lerp(p.armRRoll, Math.min(p.armRRoll, 6), reach),
    armLRoll: lerp(p.armLRoll, Math.min(p.armLRoll, 6), reach),
  };
};
// 着地：腿先是空中伸着找地的样子，LAND_IN 秒里压进深蹲卸力（不缓就是一着地那一帧蹲到底，膝 19 → 98、上身 5 → −33，看片 12-05）；
//   膝最多屈到 LAND_KNEE_MAX（landPoseSec 压到最深是 139，姿势体检超出活动度）
const LAND_IN = 0.1;
const LAND_KNEE_MAX = 112;

export const leaperPose = (who: '刘' | '黄', t: number): FigurePose | null => {
  if (t >= pitShot1End) return shot2ActorPose(who, t);
  const spec = who === '刘' ? liuSpec : huangSpec;
  const { leap, skidTo, armRScale } = spec;
  if (t < leap.f0) return null; // 还在百米竖井下
  if (t < leap.f1) return airPose(leap, t, armRScale);
  const s = t - leap.f1;
  // 重落滑刹：沿北沿地面滑行 1.2~1.4m（先快后慢减速），同时深蹲卸力
  const skidProgress = 1 - (1 - clamp01(s / SKID_SEC)) ** 2;
  const foot = lerpV(leap.p1, skidTo, skidProgress) as V3;
  foot[2] = surfaceZ(foot[0], foot[1]);
  if (s < SKID_SEC) {
    const land = landPoseSec(foot, leap.yaw, s, SKID_SEC, 0.35);
    const pressed = { ...land, pitch: land.pitch - 12 * (1 - skidProgress), kneeR: Math.min(LAND_KNEE_MAX, land.kneeR ?? 0), kneeL: Math.min(LAND_KNEE_MAX, land.kneeL ?? 0) };
    if (s >= LAND_IN) return pressed;
    return { ...mixPose(airPose(leap, leap.f1 - 1e-6, armRScale), pressed, smoothstep01(s / LAND_IN)), loc: pressed.loc };
  }
  const c = shaftCellCenter();
  const facePitYaw = yawTo(skidTo, add(c, [0, 0.3, -1.5]));
  const riseK = smoothstep01((s - SKID_SEC) / RISE_SEC);
  // 站起来顺势带身转向深坑回望（衔接镜 2 开场无多余转身）
  const turnYaw = lerp(leap.yaw, nearYaw(leap.yaw, facePitYaw), smoothstep01((s - SKID_SEC) / (RISE_SEC + 0.15)));
  const stood = standAt(skidTo, turnYaw, 0, -14);
  const fromLand = landPoseSec(skidTo, turnYaw, SKID_SEC, SKID_SEC, 0.35);
  return mixPose(fromLand, stood, riseK);
};

// ---------- 卫兵（9 名附魔钻石甲卫兵：先惊退半步举械戒备，辨认大人后迅速收势围拢） ----------
const guardBaseSec = lastSec6;
const jitter01 = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
export const guardCount = guardPositions.length;

const guardReaction = (i: number) => {
  const feet = add(borderTownPos, guardPoseAt(guardBaseSec, i).pos);
  const who: '刘' | '黄' =
    Math.hypot(liuSpec.skidTo[0] - feet[0], liuSpec.skidTo[1] - feet[1]) < Math.hypot(huangSpec.skidTo[0] - feet[0], huangSpec.skidTo[1] - feet[1]) ? '刘' : '黄';
  const spec = who === '刘' ? liuSpec : huangSpec;
  return { who, feet, react: emergeSec(spec.leap) + 0.1 + 0.18 * jitter01(i, 21) };
};

export const guardPose = (t: number, i: number): GuardPose => {
  const base = guardPoseAt(guardBaseSec, i);
  const { who, react, feet } = guardReaction(i);
  const spec = who === '刘' ? liuSpec : huangSpec;
  const k = (t0: number, dur: number) => smoothstep01((t - t0) / dur);
  const stand = k(react, 0.18);
  // 惊退一大步（1.25m）后在两人落地站稳时略微收势（0.22m）；位于镜 1 西侧机位走廊（x < c.x - 1.5）的卫兵沿侧向让出前景视野，绝不近景遮挡主角
  const c = shaftCellCenter();
  const away = [feet[0] - spec.skidTo[0], feet[1] - spec.skidTo[1]];
  const awayLen = Math.hypot(away[0]!, away[1]!) || 1;
  const backK = k(react + 0.04, 0.34);
  const rallyK = k(spec.leap.f1 + 0.45 + 0.12 * jitter01(i, 31), 0.45);
  const offsetDist = 1.25 * backK - 0.22 * rallyK;
  const inWestSightline = feet[0] < c[0] - 1.5 && feet[1] > c[1] - 3.5 && feet[1] < c[1] + 7.2;
  const clearX = inWestSightline ? -0.4 * backK : 0;
  const clearY = inWestSightline ? (feet[1] >= c[1] + 1.5 ? 4.2 : -3.6) * backK : 0;
  const pos: V3 = [
    base.pos[0] + (away[0]! / awayLen) * offsetDist + clearX,
    base.pos[1] + (away[1]! / awayLen) * offsetDist + clearY,
    base.pos[2],
  ];

  const actor = leaperPose(who, t);
  const target = actor ? add(actor.loc, [0, 0, 1.35]) : add(shaftCellCenter(), [0, 0, -2]);
  const eye = add(add(borderTownPos, pos), [0, 0, 1.62]);
  const wantYaw = base.bodyYaw + wrap(yawTo(eye, target) - base.bodyYaw);
  const bodyYaw = lerp(base.bodyYaw, base.bodyYaw + wrap(wantYaw - base.bodyYaw) * 0.88, k(react + 0.1, 0.35));
  const headYaw = Math.max(-70, Math.min(70, wrap(wantYaw - bodyYaw))) * k(react, 0.15) + base.headYaw * (1 - k(react, 0.15));
  const headPitch = lerp(base.headPitch, -pitchTo(eye, target), k(react, 0.14));
  const stepMotion = 0.65 * Math.sin(Math.PI * backK) + 0.45 * Math.sin(Math.PI * rallyK);
  return {
    ...base,
    pos,
    bodyYaw,
    headYaw,
    headPitch,
    crouch: base.crouch * (1 - stand),
    limbSwing: base.limbSwing + (0.85 * backK + 0.32 * rallyK) / 0.28,
    stride: stepMotion,
    capeLift: 12 * stepMotion,
  };
};

// ---------- 丝滑运镜（彻底根治旧版 坑口.ts 38 次反号高频抖动） ----------
// 镜 1：站在竖井西南偏西低机位（20.5mm → 23mm）朝东偏北（ENE）望过粗糙巨坑，顺西斜午后日光正面打亮二人与东侧城景；
//       单条 Fritsch-Carlson 保形单调样条精准对准真实抛物线顶点（t≈0.98s，高 6m 空中翻身）与落点滑刹（t≈1.62s），零折角、零反号抖动！
const pitShot1Raw = (t: number): Cam => {
  const c = shaftCellCenter();
  const keys: SplineKey[] = [
    [0.0, { pos: add(c, [-9.6, -3.5, 3.2]), tgt: add(c, [0.1, 1.8, 1.6]), lens: 20.5 }],
    [0.98, { pos: add(c, [-9.2, -1.2, 3.4]), tgt: add(c, [0.2, 3.4, 5.0]), lens: 21.0 }],
    [1.62, { pos: add(c, [-8.0, 2.0, 2.8]), tgt: add(c, [0.2, 6.6, 1.75]), lens: 22.0 }],
    [pitShot1End, { pos: add(c, [-7.2, 4.1, 2.55]), tgt: add(c, [0.2, 7.6, 1.55]), lens: 23.0 }],
  ];
  return smoothRigSpline(keys, t, { startMode: 'stop', endMode: 'stop', tangentMode: 'monotone' });
};

// 镜 2：坑北沿平整石面双人正侧中近景（28mm），站在坑西北空档朝东偏北（ENE）缓轨横移，顺西斜日光正面照亮刘心忠、黄叛与东侧机械城景
const pitShot2Raw = (t: number): Cam => {
  const c = shaftCellCenter();
  const keys: SplineKey[] = [
    [pitShot1End, { pos: add(c, [-4.45, 4.95, 2.02]), tgt: add(c, [0.25, 7.65, 1.48]), lens: 28 }],
    [liuLineSec, { pos: add(c, [-4.2, 5.25, 2.0]), tgt: add(c, [0.15, 7.7, 1.48]), lens: 28.5 }],
    [liuTurnEndSec, { pos: add(c, [-4.0, 5.5, 2.02]), tgt: add(c, [-0.1, 7.95, 1.48]), lens: 29.0 }],
    [pitShot2End, { pos: add(c, [-3.85, 5.85, 2.04]), tgt: add(c, [-0.3, 8.4, 1.48]), lens: 29.4 }],
  ];
  return smoothRigSpline(keys, t, { startMode: 'stop', endMode: 'stop', tangentMode: 'monotone' });
};

export const pitCam = (t: number): Cam => {
  if (t < pitShot1End) {
    return smoothCam(pitShot1Raw, t, {
      posSigmaSec: 0.12,
      dirSigmaSec: 0.14,
      lensSigmaSec: 0.12,
      minSec: 0,
      maxSec: pitShot1End,
    });
  }
  return smoothCam(pitShot2Raw, t, {
    posSigmaSec: 0.12,
    dirSigmaSec: 0.14,
    lensSigmaSec: 0.12,
    minSec: pitShot1End,
    maxSec: pitShot2End,
  });
};

// 拔刀剑完整四阶段收刀编排（纯模块，不引 three/react，供借刀各段共用）：
//   1. 甩刀（血振）：右手持刀向右侧下方爆发一甩 + 微顿抖落残灰，左手同时搭上左腰刀鞘开始迎转；
//   2. 回引找鞘口：右手举弧将刀经身前优雅绕回左腰侧，刀尖沿鞘轴精准落进鞘口（严守佩刀弯向，刃口全程朝下朝外不翻面）；
//   3. 推刀入鞘：两段式沿鞘弧推进（先平滑滑入大半、留出金色鎺与刀根稍顿，最后短促发力一推）；
//   4. 合锷「咔」：护手与鞘口严丝合缝磕上，精准落在 click 时刻触发收刀音效，伴随微小鞘身回弹与右手轻顿，随后松手鞘回腰。
// 画面层由 借刀/画面.tsx 把 timing 交给 库/物品/拔刀剑收刀.ts 的 sheathConstraint 用两骨解析 IK 驱动双臂与刀鞘。
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { SheathTiming } from '@库/物品/拔刀剑收刀时刻.ts';
import { win, type PoseKey } from './关键帧.ts';
import { sheathed, type BladeAim, type Pose } from './姿势库.ts';

export type KatanaSheatheOptions = {
  /** 甩刀（血振）起手时刻（动作秒） */
  chiburiStart: number;
  /** 合锷「咔」的精确时刻（动作秒）：此时 drawn 由 true 变 false，与 声音.ts 的收刀咔对齐 */
  click: number;
  /** 收刀期间视线偏转（度，默认 -16 略看左前方追兵方向） */
  headYaw?: number;
  /** 抬头/低头角（度，默认 4） */
  headPitch?: number;
  /** 合锷后右手按柄残心停顿（秒，默认 0.14） */
  holdSec?: number;
  /** 松手、鞘转回左腰的耗时（秒，默认 0.28） */
  releaseSec?: number;
  /** 结束后过渡到的待机姿势（默认微松的居合架势） */
  endPose?: Pose;
};

export type KatanaSheathePlan = {
  /** 甩刀与收刀底层躯干/腿部姿势关键帧（接入 poseTrack） */
  keys: PoseKey[];
  /** 交给 LiYingState.sheathing 的纯数据时刻表 */
  timing: SheathTiming;
  /** 甩刀阶段（chiburiStart → click）的刀身方向；click 起返回 sheathed（保证声音抽样准时触发咔） */
  bladeAt: (a: number) => BladeAim;
  /** 甩刀那一瞬的短促刀光拖尾窗口（动作秒） */
  trail: { start: number; end: number };
  /** 关键时刻节点（动作秒），便于核对与测试 */
  marks: { chiburiStart: number; chiburiPeak: number; chiburiEnd: number; sheathStart: number; tipIn: number; click: number; releaseStart: number; releaseEnd: number };
};

const DEFAULT_END_POSE: Pose = {
  pitch: -9,
  headPitch: 4,
  legR: 20,
  kneeR: 26,
  legL: -14,
  kneeL: 18,
  legRRoll: -6,
  legLRoll: -8,
  // 合锷松手后右手顺势向右微收、左手向左后外展自然垂落避让左腰鞘口与紫色刀柄，避免双腕叠撞与刀柄擦穿左手
  armR: 16,
  armRRoll: 6,
  elbowR: 26,
  armL: -16,
  armLRoll: -24,
  elbowL: 10,
  twist: 8,
  headYaw: -14,
};

type P3 = readonly [number, number, number];
const RECEIVE_MOUTH: P3 = [-3.4, 7.4, 15.8];
/** 从 a 往 b 的线上、离 b 往回退 back 像素的点（方向和 a→b 一样） */
const backAlong = (a: P3, b: P3, back: number): P3 => {
  const k = 1 - back / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};
// 对口那一刻的右手握点：原来 [12.4, 5.6, 20.6]，顺鞘轴往鞘口退 1.5 像素。对口时手臂少伸一截、入鞘那一推少走 1.5 像素，右肘不再一帧弯 35°；
// 鞘轴方向（鞘口 → 握点）没变，合锷以后鞘、刀、两手都和原来一样（7-交手 第 442 帧封面候选不变）
const TIP_IN_GRIP = backAlong(RECEIVE_MOUTH, [12.4, 5.6, 20.6], 1.5);

/**
 * 构建完整四阶段收刀计划：把总时长按比例锚定到 [chiburiStart, click] 上，保证「咔」一毫秒不差落在 click。
 * 刀身方向在整个甩刀期保持 angle ∈ [124°, 164°]（刃口 −Y 恒朝下朝外、刀背 +Y 恒朝上），与后续鞘弧方向平滑衔接、绝不翻面。
 */
export const buildKatanaSheathePlan = (o: KatanaSheatheOptions): KatanaSheathePlan => {
  const { chiburiStart, click } = o;
  const span = click - chiburiStart;
  if (span < 0.36) throw new Error(`收刀时长 ${span.toFixed(3)} 秒太短，放不下完整四阶段（至少 0.36 秒）`);
  const headYaw = o.headYaw ?? -16;
  const headPitch = o.headPitch ?? 4;
  const holdSec = o.holdSec ?? 0.14;
  const releaseSec = o.releaseSec ?? 0.28;
  const endPose = o.endPose ?? DEFAULT_END_POSE;

  // 把 [chiburiStart, click] 拆成：甩刀爆发 15% + 抖落微顿 12% + 回引找鞘口 33% + 推刀入鞘 40%
  const chiburiPeak = chiburiStart + span * 0.15;
  const chiburiEnd = chiburiStart + span * 0.27;
  // 甩刀刚甩开时左手就开始搭鞘迎转，衔接流畅不僵硬
  const sheathStart = chiburiStart + span * 0.12;
  const tipIn = chiburiStart + span * 0.60;
  const releaseStart = click + holdSec;
  const releaseEnd = releaseStart + releaseSec;

  // 下盘稳住（微弓步，稍沉重心），上身随血振微微右开、随后转回中性供 sheathConstraint 叠加 +25° 胸拧
  const stance: Pose = { legR: 24, kneeR: 32, legL: -16, kneeL: 22, legRRoll: -6, legLRoll: -8 };

  const keys: PoseKey[] = [
    // 起手蓄势：刀收在前下偏右，准备外甩（armRYaw = 0，避免与后续 IK 坐标系打架）
    {
      t: chiburiStart,
      pose: { ...stance, pitch: -10, headPitch, headYaw, twist: 8, armR: 48, armRRoll: 18, armRYaw: 0, elbowR: 48, armL: 16, armLRoll: 10, armLYaw: 0, elbowL: 52 },
      ease: 'inOut',
    },
    // 血振爆发：右臂干脆利落往右外下方甩直，胸微右开，抖落残灰
    {
      t: chiburiPeak,
      pose: { ...stance, pitch: -13, headPitch: headPitch + 2, headYaw: headYaw - 4, twist: -22, armR: 40, armRRoll: -52, armRYaw: 0, elbowR: 10, armL: 14, armLRoll: 10, armLYaw: 0, elbowL: 56 },
      ease: 'snap',
    },
    // 血振微顿收势：小臂轻回收 8°，armRYaw 保持 0，此处精确交棒给 sheathConstraint
    {
      t: chiburiEnd,
      pose: { ...stance, pitch: -11, headPitch, headYaw, twist: -14, armR: 44, armRRoll: -44, armRYaw: 0, elbowR: 18, armL: 14, armLRoll: 10, armLYaw: 0, elbowL: 58 },
      ease: 'out',
    },
    // 对口那一刻底层躯干还少拧（−12；sheathConstraint 在对口前 1/8 秒另加 +25°，合计 13°），入鞘时随刀拧到合锷的 31°（右肩送到身前不穿肚）。
    // 对口就拧满 29° 时右手在胸坐标里正横在肩外、略偏后：两骨 IK 把上臂甩到身后（肩后伸 87°），左肩退后够不着鞘、左肘一帧伸直 39°（姿势体检，用户 12-05 要像真人）。
    // 头相对胸，少拧的 16° 由 headYaw 补回，脸朝向不变
    {
      t: tipIn,
      pose: { ...stance, pitch: -8, headPitch: headPitch - 2, headYaw: headYaw + 16, twist: -12, armR: 42, armRRoll: 24, armRYaw: 0, elbowR: 46, armL: 14, armLRoll: 10, armLYaw: 0, elbowL: 58 },
      ease: 'inOut',
    },
    // 合锷「咔」：身子微微一沉定住，强化敲击手感
    {
      t: click,
      pose: { ...stance, pitch: -10, headPitch: headPitch - 3, headYaw, twist: 6, armR: 28, armRRoll: 46, armRYaw: 0, elbowR: 68, armL: 14, armLRoll: 10, armLYaw: 0, elbowL: 58 },
      ease: 'inOut',
    },
    // 残心顿住（此时 wR=wL=1 由 IK 锁定双臂贴合柄头与鞘身；底层双臂提前摆向松手避让目标，确保 release 开始混合时右手顺势右收、左手左后外落避让刀柄，零互穿）
    {
      t: releaseStart,
      pose: { ...stance, pitch: -9, headPitch: headPitch - 2, headYaw, twist: 6, armR: 18, armRRoll: 10, armRYaw: 0, elbowR: 32, armL: -12, armLRoll: -20, armLYaw: 0, elbowL: 12 },
      ease: 'inOut',
    },
    // 松手鞘回腰后接回待机
    {
      t: releaseEnd,
      pose: { ...endPose, armRYaw: 0, armLYaw: 0 },
      ease: 'inOut',
    },
  ];

  // 甩刀阶段刀身方向：angle 始终在 126°～162°（刃口 −Y 朝下朝外，刀尖往右外下方甩开），绝不翻面
  const bladeAt = (a: number): BladeAim => {
    if (a >= click) return sheathed;
    if (a <= chiburiPeak) {
      const k = smoothstep01(win(a, chiburiStart, chiburiPeak));
      return { drawn: true, angle: lerp(162, 130, k), side: lerp(12, 64, k) };
    }
    // 血振末微顿（略回弹 2° 模拟手腕刹停的残振）
    const settle = smoothstep01(win(a, chiburiPeak, chiburiEnd));
    return { drawn: true, angle: lerp(130, 126, settle), side: lerp(64, 62, settle) };
  };

  const timing: SheathTiming = {
    start: chiburiEnd,
    sheathStart,
    tipIn,
    sheathed: click,
    release: [releaseStart, releaseEnd],
    // 举弧从右侧经身前平顺绕到左腰鞘口：压低垂直弧高与中间抬头角防刀尖急竖切出画顶，同时严守 9 像素臂展不脱手、不扫腿、不穿腹
    bulge: [1.0, 2.4, 0.7],
    via: [0.22, 1, -0.02],
    // 前 72% 时刻平稳滑入 85% 刀身（留最后约 2.5 像素金色鎺与亮刃稍顿），后 28% 短促发力合锷「咔」
    clickSnap: { snapAt: 0.72, pauseFrac: 0.85 },
    // 合锷瞬间沿鞘轴向后 0.55 像素干脆微回弹，0.11 秒内阻尼收住
    clickRecoil: { px: 0.55, dur: 0.11 },
    // 近景迎刀几何：左手微提鞘口至肚脐偏左（让左右双臂都在 9 像素臂展内自然微屈肘，左手握在下绪绳圈偏刀背处、避开鞘口与刀刃，右手实握刀柄、不拉直耸肩、不穿腹）
    // 鞘口在身前 7.4 像素、握点前移 2.6：贴着肚子收，右前臂、上臂插进身子 2～3.6 像素；左手扶鞘只往里收 10°，收 22～26° 左前臂插进身子（姿势体检，用户 12-05 要像真人）
    geometry: {
      receiveMouth: RECEIVE_MOUTH,
      tipInGrip: TIP_IN_GRIP,
      pullBack: 0.8,
      holdLocal: [0, 2.6, 3.3],
      maxGripSlide: 2.0,
    },
  };

  return {
    keys,
    timing,
    bladeAt,
    trail: { start: chiburiStart, end: chiburiPeak },
    marks: { chiburiStart, chiburiPeak, chiburiEnd, sheathStart, tipIn, click, releaseStart, releaseEnd },
  };
};

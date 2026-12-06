// 李樱的招式（拔刀剑，用户 12-02「明明一直都用拔刀剑战斗来着」：古城里不用重锤）：居合拔刀斩、三连斩（横、撩、劈）、腾空上撩、空中旋身斩、下落劈、
// 迅冲斩（120 米/秒穿过去）、刀鞘击、踢（前蹬、转身后踢、腾空回旋踢）、磕箭（往上挑、往下斜磕进地、往回弹）、收刀。每招返回 招式.ts 的 Move：关键帧、接触、能接下一招、刀的方向、自带位移。
// 刀的方向是身体坐标（骨架.tsx bladeInHand：angle 0 上、90 后、180 下、270 前；side 正 = 刀尖往右）：横斩 side 从 +104 扫到 −104；劈从背后（90）过头顶往前下（−150 = 210）
//   是 angle 往小里走（姿势库.ts 旧的 slashDown 往大里走、从身后下面兜过来，第三版不用它）。
// 节奏照 Linker skill：预备 6～8 帧（连招里 4 帧）、出手 4 帧、接触在出手中段（刀扫过正前方那一帧）、定 5～24 帧、收 18～24 帧；出手后 8～18 帧能接下一招。
// 刀鞘击要把鞘拿到左手（sheath.inHand）：画法见 核对/人物动作/画面.tsx（左手插槽里放 Sheath，绕 bladeInHand(…, 'L')），腰上那把这时不画。
import { lerp } from '@engine/core/数学.ts';
import { blade as bladePos, poses, type BladeAim, type Pose } from './姿势库.ts';
import { legsTo } from './跑跳.ts';
import { aimTrack, f, move, scalarTrack, type Move } from './招式.ts';

const sheathed: BladeAim = { drawn: false, angle: 0, side: 0 };
/** 刀鞘在左手里的方向（同刀的身体坐标；inHand false = 挂在腰上） */
export type SheathAim = { inHand: boolean; angle: number; side: number };
/** 挂在腰上的鞘轴（库/物品/拔刀剑.tsx 的 SHEATH_HANG 120°：鞘口朝前上 30°、鞘尾往后下）在刀的身体坐标里就是 angle 120、side 0 */
export const SHEATH_AXIS = { angle: 120, side: 0 };
export type LiYingMove = Move & { sheath?: (t: number) => SheathAim };

const drawnAt = (aim: (t: number) => { angle: number; side: number }) => (t: number): BladeAim => ({ drawn: true, ...aim(t) });

/**
 * 居合拔刀斩：从居合架势（姿势库 iaiReady）再压 8 帧，4 帧拔出横扫（刀从左腰出鞘、往右扫，side −85 → +105），扫到正前方那一帧接触，
 * 定 22 帧（残心），18 帧收回中段。出手那 4 帧整个人往前冲 lunge 米（默认 1.2）。
 */
export const iaiSlash = (t0: number, o: { coil?: number; strike?: number; hold?: number; lunge?: number } = {}): LiYingMove => {
  const coil = o.coil ?? f(8);
  const strike = o.strike ?? f(4);
  const hold = o.hold ?? f(22);
  const draw = t0 + coil;
  const done = draw + strike;
  const back = done + hold + f(18);
  const lunge = o.lunge ?? 1.2;
  const sweep = aimTrack([[draw, 270, -85], [done, 270, 105, 0], [done + hold, 272, 106], [back, bladePos.guard.angle, bladePos.guard.side]]);
  return move({
    name: '居合拔刀斩', t0,
    keys: [
      { t: t0, pose: { ...poses.iaiReady }, ease: 'out' },
      { t: draw, pose: { ...poses.iaiReady, pitch: -28, twist: 36, armR: 18, armRRoll: 52, elbowR: 78, headYaw: -30, legR: 54, kneeR: 82 }, ease: 'inOut' },
      { t: done, pose: { pitch: -18, twist: -42, armR: 88, armRRoll: -6, armRYaw: -58, elbowR: 4, armL: -30, armLRoll: -30, elbowL: 30, armLYaw: 0, headYaw: 34, headPitch: 14, legR: 72, kneeR: 74, legL: -38, kneeL: 22 }, ease: 'linear' },
      { t: done + hold, pose: { twist: -46, armRYaw: -62, pitch: -16 }, ease: 'out' },
      { t: back, pose: { ...poses.guard, armRYaw: 0, armLYaw: 0 }, ease: 'inOut' },
    ],
    hits: [draw + strike * 0.5], cancel: done + f(12), end: back,
    blade: (t) => (t < draw ? sheathed : drawnAt(sweep)(t)),
    root: (t) => ({ fwd: scalarTrack([[draw, 0], [done, lunge, 0], [done + f(6), lunge + 0.15, 2]])(t), side: 0, up: 0, spin: 0 }),
  });
};

/**
 * 三连斩：横（右往左）→ 撩（左下往右上）→ 劈（过头往前下）。头两下预备 6、4 帧、出手 4 帧、定 5 帧就接；最后一劈预备 8 帧、定 24 帧、收 24 帧。
 * 每一下往前踏一步（root.fwd 0.4、0.8、1.4 米）。hits 三个：刀扫过正前方 / 撩到胸前 / 劈到腰高那一帧
 */
export const tripleSlash = (t0: number): Move => {
  const [w1, s1, e1] = [t0 + f(6), t0 + f(10), t0 + f(15)];
  const [w2, s2, e2] = [t0 + f(19), t0 + f(23), t0 + f(28)];
  const [w3, s3, e3] = [t0 + f(36), t0 + f(40), t0 + f(64)];
  const back = e3 + f(24);
  const aim = aimTrack([
    [t0, bladePos.guard.angle, bladePos.guard.side],
    [w1, 270, 104], [s1, 270, -104, 0], [e1, 268, -100],
    [w2, 200, -40], [s2, 370, 36, 0], [e2, 368, 34],
    [w3, 440, 0], [s3, 210, 0, 0], [e3, 212, 2],
    [back, bladePos.guard.angle, bladePos.guard.side],
  ]);
  return move({
    name: '三连斩', t0,
    keys: [
      { t: t0, pose: { ...poses.guard }, ease: 'out' },
      { t: w1, pose: { twist: -52, armR: 94, armRYaw: -80, armRRoll: 0, elbowR: 38, armL: 58, armLRoll: 24, armLYaw: -20, elbowL: 54, pitch: -12, headYaw: 40, legR: 24, kneeR: 30, legL: -14, kneeL: 22 }, ease: 'inOut' },
      { t: s1, pose: { twist: 46, armR: 88, armRYaw: 76, elbowR: 4, armL: -24, armLRoll: -26, armLYaw: 8, elbowL: 30, pitch: -18, headYaw: -36, legR: 44, kneeR: 44, legL: -24, kneeL: 20 }, ease: 'linear' },
      { t: e1, pose: { twist: 50, armRYaw: 80 }, ease: 'out' },
      { t: w2, pose: { twist: 36, armR: 10, armRRoll: 46, armRYaw: 8, elbowR: 18, armL: 30, armLRoll: -10, armLYaw: 0, elbowL: 50, pitch: -26, headYaw: -30, headPitch: 18, legR: 60, kneeR: 76, legL: -10, kneeL: 40 }, ease: 'inOut' },
      { t: s2, pose: { twist: -32, armR: 172, armRRoll: -32, armRYaw: -6, elbowR: 6, armL: -30, armLRoll: -40, elbowL: 30, pitch: 4, headYaw: 28, headPitch: 22, legR: 30, kneeR: 30, legL: -20, kneeL: 16 }, ease: 'linear' },
      { t: e2, pose: { twist: -36, armR: 178, pitch: 6 }, ease: 'out' },
      { t: w3, pose: { armR: 176, armRRoll: 6, armRYaw: 0, elbowR: 66, armL: 168, armLRoll: 30, elbowL: 64, armLYaw: 0, twist: 4, pitch: 10, headYaw: -4, headPitch: 16, legR: 20, kneeR: 24, legL: -12, kneeL: 18 }, ease: 'inOut' },
      { t: s3, pose: { armR: 34, elbowR: 4, armL: 32, armLRoll: 30, elbowL: 10, twist: 10, pitch: -30, headPitch: 30, headYaw: -8, legR: 64, kneeR: 74, legL: -32, kneeL: 30 }, ease: 'linear' },
      { t: e3, pose: { armR: 28, pitch: -32 }, ease: 'out' },
      { t: back, pose: { ...poses.guard, armRYaw: 0, armLYaw: 0 }, ease: 'inOut' },
    ],
    hits: [t0 + f(8), t0 + f(21), t0 + f(39)], cancel: e3 - f(6), end: back,
    blade: drawnAt(aim),
    root: (t) => ({ fwd: scalarTrack([[w1, 0], [s1, 0.4, 0], [w2, 0.42], [s2, 0.8, 0], [w3, 0.82], [s3, 1.4, 0]])(t), side: 0, up: 0, spin: 0 }),
  });
};

/**
 * 腾空上撩：蹲 7 帧、刀拖在身后下方，一蹬起跳的同时从下往上撩（5 帧，side −20 → +20、angle 150 → 365），撩到胸前那一帧接触；
 * 撩完身子顺着刀往后仰 16°、刀臂伸直、两腿拖在下面，整个人拧着往上旋一圈（root.spin 16 帧、侧倾 22°）；起跳后 23 帧升到 2.8 米、团身（之后的落由编排或 plungeSlash 接）
 */
export const risingAirSlash = (t0: number, o: { rise?: number } = {}): Move => {
  const launch = t0 + f(7);
  const done = launch + f(5);
  const rise = o.rise ?? 2.8;
  const aim = aimTrack([[t0, 150, -20], [launch, 150, -20], [done, 365, 20, 0], [done + f(18), 368, 18]]);
  return move({
    name: '腾空上撩', t0,
    keys: [
      { t: t0, pose: { ...poses.guard }, ease: 'out' },
      { t: launch, pose: { ...legsTo(-30, [3, 7.6], [-2.5, 7.8]), armR: -30, armRRoll: -10, armRYaw: 0, elbowR: 10, armL: 40, armLRoll: 10, elbowL: 60, twist: 20, headYaw: -16, headPitch: 30, ground: 1 }, ease: 'inOut' },
      { t: done, pose: { pitch: 16, armR: 178, armRRoll: -16, elbowR: 0, armL: -50, armLRoll: -50, elbowL: 10, twist: -24, headYaw: 20, headPitch: 20, legR: -6, kneeR: 14, legL: -30, kneeL: 26, ground: 0 }, ease: 'linear' },
      { t: done + f(8), pose: { pitch: 10, legR: 30, kneeR: 50, legL: 10, kneeL: 60 }, ease: 'inOut' },
      { t: done + f(18), pose: { pitch: 4, armR: 178, legR: 92, kneeR: 112, legL: 52, kneeL: 104 }, ease: 'out' },
    ],
    hits: [launch + f(3)], cancel: done + f(10), end: done + f(18), air: [launch, Infinity],
    blade: drawnAt(aim),
    root: (t) => ({
      fwd: scalarTrack([[launch, 0], [done + f(18), 0.8, 2]])(t), side: 0, up: scalarTrack([[launch, 0], [done + f(18), rise, 2]])(t),
      spin: scalarTrack([[done, 0], [done + f(16), 360, 2]])(t), bank: scalarTrack([[launch, 0], [done, 22, 2], [done + f(12), 22], [done + f(18), 0]])(t),
    }),
  });
};

/**
 * 空中旋身斩：腾空里刀臂伸直、刀横着伸在右边，整个人绕竖轴转 turns 圈（默认 1.5 圈、一圈 14 帧），刀扫过 hitAngles（转到第几度那一刻接触，默认 60、180、300、420）的每只恼鬼。
 * 转身在 root.spin（编排加到 yaw 上），身子往左侧倾 50°（root.bank，侧倾绕身子中间），两腿一前一后劈开：刀扫的是一个斜着的大圆盘（原片 0:44 的量级）
 */
export const spinSlash = (t0: number, o: { turns?: number; perTurn?: number; hitAngles?: readonly number[] } = {}): Move => {
  const turns = o.turns ?? 1.5;
  const perTurn = o.perTurn ?? f(14);
  const spinEnd = t0 + turns * perTurn;
  const hitAngles = (o.hitAngles ?? [60, 180, 300, 420]).filter((a) => a <= turns * 360);
  return move({
    name: '空中旋身斩', t0,
    keys: [
      { t: t0 - f(4), pose: { twist: -40, armR: 90, armRYaw: -70, armRRoll: 0, elbowR: 0, armL: 60, armLRoll: 30, elbowL: 110, legR: 80, kneeR: 110, legL: 60, kneeL: 115, pitch: -4, headYaw: 30, ground: 0 }, ease: 'inOut' },
      { t: t0 + f(3), pose: { twist: 0, armR: 96, armRYaw: -30, legR: 44, kneeR: 16, legL: -36, kneeL: 30, armL: 100, armLRoll: -60, elbowL: 20, headYaw: 0 }, ease: 'out' },
      { t: spinEnd, pose: { twist: 6, armRYaw: -26 }, ease: 'linear' },
      { t: spinEnd + f(6), pose: { twist: 34, armR: 90, armRYaw: 40, legR: 70, kneeR: 90, legL: 30, kneeL: 100, armL: 60, armLRoll: 30, elbowL: 110 }, ease: 'out' },
    ],
    hits: hitAngles.map((a) => t0 + (a / 360) * perTurn), cancel: spinEnd, end: spinEnd + f(6), air: [t0 - f(4), Infinity],
    blade: (t) => ({ drawn: true, angle: 274, side: t < t0 ? 104 : t < spinEnd ? 64 : lerp(64, -30, Math.min(1, (t - spinEnd) / f(6))) }),
    root: (t) => ({ fwd: 0, side: 0, up: 0, spin: scalarTrack([[t0, 0], [spinEnd, 360 * turns, 0], [spinEnd + f(6), 360 * turns + 30, 2]])(t), bank: scalarTrack([[t0 - f(4), 0], [t0 + f(3), 50, 2], [spinEnd, 50], [spinEnd + f(6), 0]])(t) }),
  });
};

/**
 * 下落劈：落地那一刻 land 刀正好劈到底（接触 = land）。之前 windup 帧（默认 12）团身往前翻一整圈（pitch 减 360，刀跟着身子抡一圈），翻到刀举过头、身子后仰，4 帧劈下；
 * 落地 5 帧蹲到最深、定 20 帧、收 24 帧。翻过的那一圈留在 pitch 里（−360 起算），applyMove 混出时取最近的那一圈
 */
export const plungeSlash = (land: number, o: { windup?: number; strike?: number } = {}): Move => {
  const strike = o.strike ?? f(4);
  const windup = o.windup ?? f(12);
  const t0 = land - strike - windup;
  const ws = land - strike;
  const aim = aimTrack([[t0, 368, 18], [ws, 440, 0], [land, 210, 0, 0], [land + f(25), 212, 0], [land + f(49), 300, 0]]);
  const turn = (p: Pose) => ({ ...p, pitch: (p.pitch ?? 0) - 360 });
  return move({
    name: '下落劈', t0,
    keys: [
      { t: t0, pose: { pitch: 4, armR: 178, legR: 92, kneeR: 112, legL: 52, kneeL: 104, ground: 0 }, ease: 'in' },
      { t: t0 + windup * 0.5, pose: { pitch: -176, armR: 150, armRRoll: 4, elbowR: 60, armL: 150, armLRoll: 26, elbowL: 60, headPitch: 30, legR: 118, kneeR: 132, legL: 110, kneeL: 132 }, ease: 'linear' },
      { t: ws, pose: { armR: 178, armRRoll: 4, elbowR: 70, armL: 170, armLRoll: 26, elbowL: 64, pitch: -348, headPitch: 20, legR: 70, kneeR: 100, legL: 64, kneeL: 104, ground: 0 }, ease: 'inOut' },
      { t: land, pose: { armR: 30, elbowR: 5, armL: 30, elbowL: 10, armLRoll: 26, pitch: -400, headPitch: 36, legR: 40, kneeR: 50, legL: 30, kneeL: 56, ground: 0.5 }, ease: 'linear' },
      { t: land + f(5), pose: { ...turn(legsTo(-45, [2.5, 6.5], [-2, 6.8])), armR: 26, armL: 28, headPitch: 40, ground: 1 }, ease: 'snap' },
      { t: land + f(25), pose: { ...turn(legsTo(-42, [2.5, 6.9], [-2, 7.1])) }, ease: 'inOut' },
      { t: land + f(49), pose: turn(poses.guard), ease: 'inOut' },
    ],
    // 落地那 5 帧从半着地蹲到最深，小腿斜着、脚跟那个角会插进地：落地以后按身上最低处贴地
    hits: [land], cancel: land + f(14), end: land + f(49), air: [t0, land], settle: [land, land + f(49)],
    blade: drawnAt(aim),
  });
};

/**
 * 迅冲斩（120 米/秒，用户 09-30 定的速度）：居合架势压低 10 帧（手扣刀柄），go 那一刻起冲、pass 秒穿过去（路线由编排给），
 * 穿过的那一下（go + pass/2 前后 4 帧）拔刀横扫，到了以后背对目标、刀横在右边定住 hold 秒（默认 36 帧，目标在身后裂开），再收回中段。
 */
export const dashSlash = (t0: number, pass: number, o: { crouch?: number; hold?: number } = {}): Move => {
  const go = t0 + (o.crouch ?? f(10));
  const cross = go + pass / 2;
  const arrive = go + pass;
  const hold = o.hold ?? f(36);
  const back = arrive + hold + f(20);
  // 横扫前后各 2 帧，穿得比 4 帧还快时压到穿过时间的一半以内（关键帧不能越过到达那一刻）
  const hs = Math.min(f(2), pass * 0.45);
  const sweep = aimTrack([[cross - hs, 270, -80], [cross + hs, 268, 110, 0], [arrive, 272, 100], [arrive + hold, 272, 102], [back, bladePos.guard.angle, bladePos.guard.side]]);
  return move({
    name: '迅冲斩', t0,
    keys: [
      { t: t0, pose: { ...poses.guard }, ease: 'out' },
      { t: go, pose: { ...poses.iaiReady, pitch: -38, legR: 70, kneeR: 100, legL: -10, kneeL: 70, armR: 18, armRRoll: 54, elbowR: 80, armL: 6, armLRoll: 26, elbowL: 60, twist: 34, headYaw: -30, headPitch: 34 }, ease: 'inOut' },
      { t: go + Math.min(f(2), pass * 0.3), pose: { pitch: -58, legR: 110, kneeR: 90, legL: 20, kneeL: 30, headPitch: 50, ground: 0.3 }, ease: 'snap' },
      { t: cross + hs, pose: { twist: -20, armR: 80, armRRoll: -6, armRYaw: -70, elbowR: 4, armL: -50, armLRoll: -20, elbowL: 20, headYaw: 20 }, ease: 'linear' },
      { t: arrive, pose: { pitch: -24, twist: -30, legR: 50, kneeR: 64, legRRoll: -22, legL: -6, kneeL: 44, legLRoll: -18, armR: 92, armRYaw: -88, elbowR: 0, armL: 40, armLRoll: 40, elbowL: 80, headYaw: 12, headPitch: 18, ground: 1 }, ease: 'snap' },
      { t: arrive + f(6), pose: { pitch: -14, legR: 36, kneeR: 50, legL: -24, kneeL: 40 }, ease: 'out' },
      { t: arrive + hold, pose: { pitch: -12, twist: -32 }, ease: 'inOut' },
      { t: back, pose: { ...poses.guard, armRYaw: 0, legRRoll: -8, legLRoll: -10 }, ease: 'inOut' },
    ],
    hits: [cross], cancel: arrive + f(18), end: back,
    blade: (t) => (t < cross - hs ? sheathed : drawnAt(sweep)(t)),
  });
};

/** 刀鞘击（刀在鞘里、不拔）：左手把挂着的刀连鞘拿下来（4 帧），往左后一拉（6 帧），4 帧反手横抡出去（鞘从左后扫到右前），定 12 帧，再挂回腰上（44 帧收完） */
export const scabbardStrike = (t0: number): LiYingMove => {
  const [grab, wind, hit, held, ret] = [t0 + f(4), t0 + f(10), t0 + f(14), t0 + f(26), t0 + f(38)];
  const aim = aimTrack([[grab, 120, 0], [wind, 95, -70], [hit, 272, 70, 0], [held, 274, 72], [ret, 120, 0]]);
  return {
    ...move({
      name: '刀鞘击', t0,
      keys: [
        { t: t0, pose: { ...poses.guard }, ease: 'out' },
        { t: grab, pose: { armL: 8, armLRoll: 30, elbowL: 60, armLYaw: 0, twist: 0, armR: 20, armRRoll: 10, elbowR: 40 }, ease: 'inOut' },
        { t: wind, pose: { armL: -50, armLRoll: -10, armLYaw: 30, elbowL: 30, twist: 36, pitch: -10, headYaw: -30, legL: -10, kneeL: 30, legR: 20, kneeR: 34 }, ease: 'inOut' },
        { t: hit, pose: { armL: 92, armLRoll: 6, armLYaw: -62, elbowL: 6, twist: -48, pitch: -16, headYaw: 40, legL: 40, kneeL: 42, legR: -16, kneeR: 20, armR: -30, armRRoll: -20 }, ease: 'linear' },
        { t: held, pose: { twist: -50, armLYaw: -66 }, ease: 'out' },
        { t: ret, pose: { armL: 8, armLRoll: 30, elbowL: 60, armLYaw: 0, twist: 0, headYaw: 0, pitch: -8 }, ease: 'inOut' },
        { t: ret + f(6), pose: { ...poses.guard }, ease: 'inOut' },
      ],
      hits: [t0 + f(13)], cancel: held, end: ret + f(6),
      blade: () => sheathed,
    }),
    sheath: (t) => ({ inHand: t >= grab && t < ret, ...aim(t) }),
  };
};

/** 前蹬（踢开贴身的人）：收膝 5 帧（大腿抬平、小腿折到 115°），3 帧蹬直（身子后仰 18°），蹬直那一帧接触，定 6 帧、8 帧收腿 */
export const pushKick = (t0: number, o: { leg?: 'R' | 'L' } = {}): Move => {
  const R = (o.leg ?? 'R') === 'R';
  const kick = (thigh: number, knee: number, pitch: number) => (R ? { legR: thigh - pitch, kneeR: knee } : { legL: thigh - pitch, kneeL: knee });
  const stand = (thigh: number, knee: number, pitch: number) => (R ? { legL: thigh - pitch, kneeL: knee } : { legR: thigh - pitch, kneeR: knee });
  const [ch, ex] = [t0 + f(5), t0 + f(8)];
  return move({
    name: '前蹬', t0,
    keys: [
      { t: ch, pose: { pitch: 6, ...kick(92, 115, 6), ...stand(6, 22, 6), armL: 50, armLRoll: 20, elbowL: 100, armR: 40, armRRoll: 10, elbowR: 80, headPitch: -4, ground: 1 }, ease: 'inOut' },
      { t: ex, pose: { pitch: 18, ...kick(86, 5, 18), ...stand(-4, 18, 18), armL: -20, armLRoll: -20, elbowL: 40, armR: -24, armRRoll: -18, elbowR: 30, headPitch: -14 }, ease: 'linear' },
      { t: ex + f(6), pose: { pitch: 16, ...kick(84, 10, 16) }, ease: 'out' },
      { t: ex + f(14), pose: { pitch: 0, ...kick(30, 60, 0), ...stand(0, 14, 0), armL: 30, elbowL: 60, armR: 30, elbowR: 50, headPitch: 0 }, ease: 'inOut' },
      { t: ex + f(22), pose: { ...poses.guard }, ease: 'inOut' },
    ],
    hits: [ex], cancel: ex + f(8), end: ex + f(22),
  });
};

/** 转身后踢：往左转一整圈（9 帧，root.spin 0 → 360），转到 270° 时右腿横着蹬出去扫过正前方（接触），身子往后仰 20°；之后 10 帧收 */
export const spinKick = (t0: number): Move => {
  const [w, s, e] = [t0 + f(5), t0 + f(14), t0 + f(24)];
  return move({
    name: '转身后踢', t0,
    keys: [
      { t: w, pose: { twist: 30, headYaw: -30, pitch: -6, legR: 10, kneeR: 30, legL: 10, kneeL: 30, armR: 50, armRRoll: -20, elbowR: 60, armL: 50, armLRoll: -20, elbowL: 60 }, ease: 'inOut' },
      { t: w + f(6), pose: { twist: -10, headYaw: 20, pitch: 20, legR: 70, kneeR: 10, legRRoll: -60, legL: 0, kneeL: 30, armR: 40, armRRoll: -50, armL: 70, armLRoll: -40 }, ease: 'inOut' },
      { t: s, pose: { twist: -20, pitch: 22, legR: 80, kneeR: 6, legRRoll: -70 }, ease: 'linear' },
      { t: e, pose: { ...poses.guard, legRRoll: -8 }, ease: 'inOut' },
    ],
    hits: [w + f(9) * 0.75], cancel: s + f(6), end: e,
    root: (t) => ({ fwd: 0, side: 0, up: 0, spin: scalarTrack([[w, 0], [s, 360, 0]])(t) }),
  });
};

/**
 * 腾空回旋踢（540°）：蹲 6 帧一蹬，腾空里身子往左倒到 76～80°（root.bank，差不多横平）、绕竖轴转一圈半（root.spin，18 帧），右腿蹬直（膝 0）、往外张 34°（比身子高出 20° 上下），
 * 左腿往前劈开，整个人像一根横着转的桨；转到 450°（右腿扫过正前方）那一刻接触；26 帧落地、蹲住。照原片 0:44 那几下空中回旋踢（参考/原片-0041：身子横平、腿伸满）。
 * root.up 给建议的弧（顶 1.6 米）；横平时身子全在转轴（离脚底 0.9 米）上下 0.2 米里，起跳、落地那几帧也不会擦地
 */
export const airSpinKick = (t0: number, o: { rise?: number } = {}): Move => {
  const launch = t0 + f(6);
  const [s0, s1] = [launch + f(2), launch + f(20)];
  const land = launch + f(26);
  const rise = o.rise ?? 1.6;
  const spin = scalarTrack([[s0, 0], [s1, 540, 0], [land, 560, 2]]);
  return move({
    name: '腾空回旋踢', t0,
    keys: [
      { t: t0, pose: { ...poses.guard }, ease: 'out' },
      { t: launch, pose: { ...legsTo(-26, [2.5, 8], [-2.5, 8.2]), armR: -20, armRRoll: -10, elbowR: 20, armL: -30, armLRoll: -10, elbowL: 30, twist: 30, headYaw: -20, headPitch: 20, ground: 1 }, ease: 'inOut' },
      { t: s0, pose: { pitch: -4, legR: 40, kneeR: 90, legL: 70, kneeL: 110, armR: 60, armRRoll: -50, elbowR: 10, armL: 90, armLRoll: -60, elbowL: 20, twist: -20, headYaw: 10, headPitch: 6, ground: 0 }, ease: 'snap' },
      { t: s0 + f(5), pose: { pitch: 4, legR: 6, kneeR: 0, legRRoll: -34, legL: 74, kneeL: 24, legLRoll: 8, armR: 84, armRRoll: -84, elbowR: 0, armL: 120, armLRoll: -40, elbowL: 30, twist: -6, headYaw: 0, headPitch: 10 }, ease: 'snap' },
      { t: s1, pose: { pitch: 6, legR: 4, kneeR: 0, legRRoll: -36, legL: 78, kneeL: 26 }, ease: 'linear' },
      { t: land - f(3), pose: { ...legsTo(-10, [2.5, 11], [-2.5, 11.2]), legRRoll: -10, legLRoll: 0, armR: 70, armRRoll: -40, elbowR: 10, armL: 80, armLRoll: -50 }, ease: 'inOut' },
      { t: land + f(5), pose: { ...legsTo(-30, [2.5, 8.4], [-2.5, 8.6]), legRRoll: -8, armR: 50, armL: 50, headPitch: 28, ground: 1 }, ease: 'snap' },
      { t: land + f(24), pose: { ...poses.guard }, ease: 'inOut' },
    ],
    hits: [s0 + (s1 - s0) * (450 / 540)], cancel: land + f(8), end: land + f(24), air: [launch, land],
    root: (t) => ({
      fwd: scalarTrack([[launch, 0], [land, 0.8, 0]])(t), side: 0,
      up: t < launch || t > land ? 0 : rise * 4 * ((t - launch) / (land - launch)) * (1 - (t - launch) / (land - launch)),
      spin: spin(t), bank: scalarTrack([[launch, 0], [s0 + f(3), 76, 2], [s1 - f(2), 80], [land - f(1), 0]])(t),
    }),
  });
};

// ---------- 磕箭：都按箭到的那一刻 arrive 给，防守方提前 7～8 帧动（Linker：提前 4～10 帧） ----------
/** 往上挑：刀先压到前下方（3 帧前），4 帧往上一挑（angle 250 → 345），箭到那一帧刀在胸前斜上，定 14 帧、收 16 帧 */
export const deflectUp = (arrive: number, o: { side?: number } = {}): Move => {
  const t0 = arrive - f(7);
  const side = o.side ?? 25;
  const aim = aimTrack([[t0, bladePos.guard.angle, 0], [arrive - f(3), 250, -10], [arrive + f(1), 345, side, 0], [arrive + f(15), 348, side], [arrive + f(31), bladePos.guard.angle, 0]]);
  return move({
    name: '磕箭-上挑', t0,
    keys: [
      { t: t0, pose: { ...poses.guard }, ease: 'out' },
      { t: arrive - f(3), pose: { armR: 54, armRRoll: 14, elbowR: 36, twist: 22, pitch: -12 }, ease: 'inOut' },
      { t: arrive + f(1), pose: { armR: 132, armRRoll: -12, elbowR: 16, twist: -12, pitch: -2, headPitch: 16 }, ease: 'linear' },
      { t: arrive + f(15), pose: { armR: 138, twist: -16 }, ease: 'out' },
      { t: arrive + f(31), pose: { ...poses.guard }, ease: 'inOut' },
    ],
    hits: [arrive], cancel: arrive + f(10), end: arrive + f(31),
    blade: drawnAt(aim),
  });
};

/** 往下斜磕进地：刀先举到右上（4 帧前），往左下一斜劈（5 帧，angle 335 → 215），箭被压进地里；身子跟着前折 22° */
export const deflectDown = (arrive: number, o: { side?: number } = {}): Move => {
  const t0 = arrive - f(8);
  const side = o.side ?? 26;
  const aim = aimTrack([[t0, bladePos.guard.angle, 0], [arrive - f(4), 335, -28], [arrive + f(1), 215, side, 0], [arrive + f(17), 213, side], [arrive + f(33), bladePos.guard.angle, 0]]);
  return move({
    name: '磕箭-下压', t0,
    keys: [
      { t: t0, pose: { ...poses.guard }, ease: 'out' },
      { t: arrive - f(4), pose: { armR: 124, armRRoll: 4, elbowR: 40, twist: 24, pitch: -4, headPitch: 8 }, ease: 'inOut' },
      { t: arrive + f(1), pose: { armR: 44, armRRoll: 22, elbowR: 4, twist: -24, pitch: -22, headPitch: 6, legR: 40, kneeR: 50, legL: -20, kneeL: 28 }, ease: 'linear' },
      { t: arrive + f(17), pose: { armR: 40, pitch: -24 }, ease: 'out' },
      { t: arrive + f(33), pose: { ...poses.guard }, ease: 'inOut' },
    ],
    hits: [arrive], cancel: arrive + f(12), end: arrive + f(33),
    blade: drawnAt(aim),
  });
};

/** 往回弹：像挥棒一样横着从右后扫到左前（5 帧），箭到那一帧刀面正对来的方向（side 约 +10），把箭原路打回去 */
export const deflectBack = (arrive: number): Move => {
  const t0 = arrive - f(8);
  const [ws, we] = [arrive - f(3), arrive + f(2)];
  const aim = aimTrack([[t0, bladePos.guard.angle, 0], [ws, 268, 118], [we, 270, -60, 0], [we + f(12), 272, -64], [we + f(28), bladePos.guard.angle, 0]]);
  return move({
    name: '磕箭-弹回', t0,
    keys: [
      { t: t0, pose: { ...poses.guard }, ease: 'out' },
      { t: ws, pose: { twist: -46, armR: 90, armRYaw: -84, armRRoll: 0, elbowR: 30, armL: 50, armLRoll: 20, elbowL: 60, pitch: -10, headYaw: 40 }, ease: 'inOut' },
      { t: we, pose: { twist: 40, armR: 86, armRYaw: 64, elbowR: 4, armL: -20, armLRoll: -24, elbowL: 30, pitch: -14, headYaw: -34, legR: 36, kneeR: 40, legL: -20, kneeL: 22 }, ease: 'linear' },
      // 磕完往回带只带到扭身 34、上臂转 54：再往里带上臂插进胸口（姿势体检 2.8 像素）；接触那两键不动
      { t: we + f(12), pose: { twist: 34, armRYaw: 54 }, ease: 'out' },
      { t: we + f(28), pose: { ...poses.guard, armRYaw: 0 }, ease: 'inOut' },
    ],
    hits: [arrive], cancel: we + f(8), end: we + f(28),
    blade: drawnAt(aim),
  });
};

/**
 * 收刀（納刀）：先甩一下刀（血振，5 帧往右下一甩），8 帧把刀横到左腰、刀身对着鞘轴（angle 120），12 帧往里送，第 22 帧咔一声入鞘（drawn 变 false），36 帧手放下。
 * 刀送进鞘这一截手只挪得动一小段（鞘挂在腰上不动，刀身比手臂长），刀尖对鞘口是近似的；要严丝合缝得让左手把鞘拉出来迎刀（旧 6-1-2 的做法），这里没做。
 */
export const sheathe = (t0: number): Move => {
  const [flick, align, click] = [t0 + f(5), t0 + f(13), t0 + f(22)];
  const aim = aimTrack([[t0, 272, 100], [flick, 205, 40, 0], [align, SHEATH_AXIS.angle, SHEATH_AXIS.side], [click, SHEATH_AXIS.angle, SHEATH_AXIS.side]]);
  return move({
    name: '收刀', t0,
    keys: [
      { t: flick, pose: { armR: 50, armRYaw: -40, armRRoll: -10, elbowR: 4, twist: -10 }, ease: 'snap' },
      { t: align, pose: { armR: 30, armRRoll: 58, armRYaw: 20, elbowR: 86, twist: 30, armL: 4, armLRoll: 30, elbowL: 64, headYaw: -20, pitch: -10 }, ease: 'inOut' },
      { t: click, pose: { armR: 22, armRRoll: 52, elbowR: 96 }, ease: 'inOut' },
      { t: click + f(14), pose: { ...poses.rest, armRYaw: 0, twist: 0, headYaw: 0, pitch: 0 }, ease: 'inOut' },
    ],
    hits: [flick, click], cancel: click + f(4), end: click + f(14),
    blade: (t) => (t >= click ? sheathed : drawnAt(aim)(t)),
  });
};

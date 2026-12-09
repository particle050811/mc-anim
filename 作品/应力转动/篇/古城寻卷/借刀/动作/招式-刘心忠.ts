// 刘心忠的招式（右手匠师之杖）：杖指前施法、双手推杖、举杖召唤、甩杖抛炮（三到五发）、火箭跳（起跳、空中）、推盾、杖舞。每招返回 招式.ts 的 Move。
// 杖的方向（Move.staff）同 bladeInHand 的身体坐标（angle 0 上、90 后、180 下、270 前；side 正 = 杖头往右）；{ auto: true } = 照 追兵.tsx 的 liuStaffQuat 自动拿（杖头朝上、往前倾）。
// 指向：世界里仰角 elev 在身体坐标里是 270 + elev − pitch（身子前倾了，杖要往上抬回来）。火箭跳那一下杖头朝下对着地（姿势库 castDown 原来就是这么摆的）。
// 四肢要用 追兵.tsx 的 jointed（弯肘、弯膝）；整根方盒时 liuHoldStaff 会把拿杖的手肘拉直。节奏照 Linker skill，数是 Agent 取的，用户没看过。
import { legsTo } from './跑跳.ts';
import { poses } from './姿势库.ts';
import { aimTrack, f, move, scalarTrack, type Move, type StaffAim } from './招式.ts';

const AUTO: StaffAim = { auto: true };
/** 世界里仰角 elev（度，上正）、身子前倾 pitch 时杖在身体坐标里的 angle */
export const staffElev = (elev: number, pitch: number) => 270 + elev - pitch;
// 拿杖站着（杖照自动拿法：杖头前上），各招从这里起、回到这里
const ready = { pitch: -6, legR: 20, kneeR: 24, legL: -14, kneeL: 18, legRRoll: -6, legLRoll: -8, armR: 40, armRRoll: 6, elbowR: 40, armL: 20, armLRoll: 10, elbowL: 50, twist: 10, headYaw: -8, headPitch: 4, armRYaw: 0, armLYaw: 0 };
// 自动拿法在身体坐标里大约是往前倾 30°（angle 330），显式和自动之间先插到这里再换，不跳
const AUTO_ANGLE = 330;
const staffTrack = (pts: readonly (readonly [number, number, number, number?])[], from: number, to: number) => {
  const aim = aimTrack(pts);
  return (t: number): StaffAim => (t < from || t > to ? AUTO : aim(t));
};

/** 杖指前施法：8 帧把杖收到右肩、左手往前指着，4 帧往前一戳杖头指着目标（aimPitch 往上、aimYaw 往左多少度），戳直那一帧放出去（接触），定 14 帧、16 帧收 */
export const castPoint = (t0: number, o: { aimPitch?: number; aimYaw?: number; wind?: number; hold?: number } = {}): Move => {
  const elev = o.aimPitch ?? 0;
  const yaw = o.aimYaw ?? 0;
  const wind = t0 + (o.wind ?? f(8));
  const hit = wind + f(4);
  const hold = hit + (o.hold ?? f(14));
  const end = hold + f(16);
  const p1 = -14;
  return move({
    name: '杖指前施法', t0,
    keys: [
      { t: t0, pose: { ...ready }, ease: 'out' },
      { t: wind, pose: { pitch: -2, armR: 34, armRRoll: 10, elbowR: 104, armL: 70, armLRoll: 6, armLYaw: yaw, elbowL: 14, twist: 30, headYaw: -24 + yaw, legR: 6, kneeR: 30, legL: -10, kneeL: 34 }, ease: 'inOut' },
      { t: hit, pose: { pitch: p1, armR: 90 + elev - p1, armRRoll: 2, armRYaw: yaw + 10, elbowR: 2, armL: -24, armLRoll: -18, armLYaw: 0, elbowL: 34, twist: -10, headYaw: yaw + 10, headPitch: elev * 0.5, legR: 40, kneeR: 40, legL: -22, kneeL: 12 }, ease: 'linear' },
      { t: hold, pose: { pitch: p1 + 4, armR: 84 + elev - p1 }, ease: 'out' },
      { t: end, pose: { ...ready }, ease: 'inOut' },
    ],
    hits: [hit], cancel: hit + f(10), end,
    staff: staffTrack([[t0, AUTO_ANGLE, 0], [wind, 320, 0], [hit, staffElev(elev, p1), -yaw * 0.6, 0], [hold, staffElev(elev, p1 + 4), -yaw * 0.6], [end, AUTO_ANGLE, 0]], t0, end),
    root: (t) => ({ fwd: scalarTrack([[wind, 0], [hit, 0.45, 0], [hit + f(6), 0.5, 2]])(t), side: 0, up: 0, spin: 0 }),
  });
};

/** 双手推杖：杖横在胸前（杖头朝左，两手都在杖上），8 帧收到胸口、往后坐，4 帧两臂推直、往前跨（接触），定 10 帧、18 帧收 */
export const staffPush = (t0: number): Move => {
  const gather = t0 + f(8);
  const hit = gather + f(4);
  const end = hit + f(10) + f(18);
  return move({
    name: '双手推杖', t0,
    keys: [
      { t: t0, pose: { ...ready }, ease: 'out' },
      { t: gather, pose: { pitch: 4, armR: 52, armRRoll: 34, elbowR: 112, armL: 52, armLRoll: 30, elbowL: 112, twist: 0, headYaw: 0, legR: 18, kneeR: 50, legL: -12, kneeL: 44 }, ease: 'inOut' },
      { t: hit, pose: { pitch: -16, armR: 92, armRRoll: 18, elbowR: 2, armL: 92, armLRoll: 18, elbowL: 2, headPitch: 10, legR: 52, kneeR: 52, legL: -30, kneeL: 8 }, ease: 'linear' },
      { t: hit + f(10), pose: { pitch: -13, armR: 88, armL: 88 }, ease: 'out' },
      { t: end, pose: { ...ready }, ease: 'inOut' },
    ],
    hits: [hit], cancel: hit + f(8), end,
    staff: staffTrack([[t0, AUTO_ANGLE, 0], [t0 + f(5), 0, -90], [end - f(8), 0, -90], [end, AUTO_ANGLE, 0]], t0, end),
    root: (t) => ({ fwd: scalarTrack([[gather, -0.1], [hit, 0.6, 0], [hit + f(6), 0.68, 2]])(t), side: 0, up: 0, spin: 0 }),
  });
};

/** 举杖召唤：10 帧蹲下、杖竖着压低、头低着，6 帧整个人往上一挺、杖直举过头（杖头往后仰 10°）、左手往外张，举到顶那一帧接触，定 24 帧、20 帧收 */
export const summonRaise = (t0: number): Move => {
  const low = t0 + f(10);
  const hit = low + f(6);
  const end = hit + f(24) + f(20);
  return move({
    name: '举杖召唤', t0,
    keys: [
      { t: t0, pose: { ...ready }, ease: 'out' },
      { t: low, pose: { ...legsTo(-24, [2.5, 8.6], [-2.5, 8.8]), armR: 26, armRRoll: 8, elbowR: 46, armL: 34, armLRoll: 20, elbowL: 70, twist: 0, headYaw: 0, headPitch: -8 }, ease: 'inOut' },
      { t: hit, pose: { pitch: 10, legR: 6, kneeR: 4, legL: -6, kneeL: 4, armR: 176, armRRoll: -4, elbowR: 0, armL: 104, armLRoll: -62, elbowL: 10, headPitch: 34 }, ease: 'snap' },
      { t: hit + f(24), pose: { pitch: 8, armR: 172, armL: 100, headPitch: 30 }, ease: 'inOut' },
      { t: end, pose: { ...ready }, ease: 'inOut' },
    ],
    hits: [hit], cancel: hit + f(12), end,
    staff: staffTrack([[t0, AUTO_ANGLE, 0], [low, 360, 0], [hit, 370, 0, 0], [hit + f(24), 368, 0], [end, AUTO_ANGLE, 0]], t0, end),
  });
};

/**
 * 甩杖抛炮：杖从后上方往前上甩，每甩一下抛一发（hits = 每发出手那一刻，杖指着前上 40°）。n 发（3～5），头一发预备 9 帧，之后一发 13 帧（7 帧往后抡、4 帧甩、2 帧跟），
 * aimYaws 每发往左偏多少度（散着落）。最后一发后 20 帧收。
 */
export const mortarVolley = (t0: number, o: { n?: number; aimYaws?: readonly number[] } = {}): Move => {
  const n = Math.max(1, Math.min(5, o.n ?? 3));
  const yaws = o.aimYaws ?? [0, 14, -12, 24, -22];
  const releases = Array.from({ length: n }, (_, i) => t0 + f(9 + 4) + i * f(13));
  const last = releases[n - 1]!;
  const end = last + f(20);
  const keys = releases.flatMap((r, i) => {
    const y = yaws[i] ?? 0;
    return [
      { t: r - f(4), pose: { ...poses.lobWind, armRYaw: y, twist: -22 + y * 0.5, headYaw: y }, ease: 'inOut' as const },
      { t: r, pose: { ...poses.lobRelease, armRYaw: y, twist: 26 + y * 0.5, headYaw: y }, ease: 'linear' as const },
      { t: r + f(2), pose: { armR: 56, pitch: -14 }, ease: 'out' as const },
    ];
  });
  const aim = releases.flatMap((r, i) => {
    const s = -(yaws[i] ?? 0) * 0.5;
    return [[r - f(4), 120, s], [r, staffElev(40, -12), s, 0], [r + f(2), staffElev(30, -14), s]] as const;
  });
  return move({
    name: '甩杖抛炮', t0,
    keys: [{ t: t0, pose: { ...ready }, ease: 'out' }, ...keys, { t: end, pose: { ...ready }, ease: 'inOut' }],
    hits: releases, cancel: last + f(6), end,
    staff: staffTrack([[t0, AUTO_ANGLE, 0], ...aim, [end, AUTO_ANGLE, 0]], t0, end),
  });
};

/**
 * 火箭跳：6 帧蹲下、杖头朝下对着脚前的地，第 8 帧炸（接触），人笔直往上崩出去（腿并着往下伸、左手往上、杖甩到身后），
 * 16 帧后在空中收腿、身子往前探、两手张开找平衡。root 给建议的升高（rise 米，默认 5）、前冲（fwd 米，默认 3），24 帧到顶；落下由编排接（landAbsorb / landHero）。
 * 左臂举过水平以后 roll 正才是往外张（.agents/memory/画面/方块人姿势.md「坑」）：原来 −10、−60、−56 是往里收，举着的左臂横过脸前，前臂插进头 3.3 像素、上臂插进身子 2.4 像素
 * （姿势体检 6-风矢借道「冲」、6-破墙追击「拱门」，用户 12-05 要像真人），改成 +10、+30、+30 往外张
 */
export const rocketJump = (t0: number, o: { rise?: number; fwd?: number } = {}): Move => {
  const aimAt = t0 + f(6);
  const blast = t0 + f(8);
  const rise = o.rise ?? 5;
  const fwd = o.fwd ?? 3;
  return move({
    name: '火箭跳', t0,
    keys: [
      { t: t0, pose: { ...ready }, ease: 'out' },
      { t: aimAt, pose: { ...legsTo(-30, [2.5, 8.2], [-2.5, 8.4]), armR: 34, armRRoll: 10, elbowR: 6, armL: 62, armLRoll: 40, elbowL: 70, twist: 10, headPitch: -6, ground: 1 }, ease: 'inOut' },
      { t: blast, pose: { ...legsTo(-26, [2.5, 7.8], [-2.5, 8.0]), armR: 30 }, ease: 'linear' },
      { t: blast + f(3), pose: { pitch: -6, legR: 8, kneeR: 8, legL: 2, kneeL: 14, armR: -26, armRRoll: -8, elbowR: 10, armL: 164, armLRoll: 10, elbowL: 10, twist: 0, headPitch: 26, ground: 0 }, ease: 'snap' },
      { t: blast + f(16), pose: { pitch: -22, legR: 54, kneeR: 92, legL: 28, kneeL: 104, armR: -10, armRRoll: -40, elbowR: 20, armL: 120, armLRoll: 30, elbowL: 20, headPitch: 30 }, ease: 'inOut' },
      { t: blast + f(30), pose: { pitch: -16, legR: 40, kneeR: 60, legL: 20, kneeL: 70, armR: 60, armRRoll: -50, armL: 110, armLRoll: 30 }, ease: 'inOut' },
    ],
    hits: [blast], cancel: blast + f(16), end: blast + f(30), air: [blast, Infinity],
    staff: staffTrack([[t0, AUTO_ANGLE, 0], [aimAt, staffElev(-90, -30), 0], [blast + f(1), staffElev(-90, -26), 0], [blast + f(5), 130, 0], [blast + f(30), 60, 0]], t0, Infinity),
    root: (t) => ({ fwd: scalarTrack([[blast, 0], [blast + f(24), fwd, 2]])(t), side: 0, up: scalarTrack([[blast, 0], [blast + f(24), rise, 2]])(t), spin: 0 }),
  });
};

/** 推盾：6 帧左手收到左肩、左肩往后拧、屈膝，5 帧左掌往前推直、左脚往前跨（接触 = 推直那一帧，盾的特效从这里出），定 14 帧、18 帧收；右手照常拿杖 */
export const shieldPush = (t0: number): Move => {
  const brace = t0 + f(6);
  const hit = brace + f(5);
  const end = hit + f(14) + f(18);
  return move({
    name: '推盾', t0,
    keys: [
      { t: t0, pose: { ...ready }, ease: 'out' },
      { t: brace, pose: { pitch: -4, armL: 58, armLRoll: 14, elbowL: 124, armR: 34, elbowR: 40, twist: 24, headYaw: -18, legR: 10, kneeR: 34, legL: -6, kneeL: 40 }, ease: 'inOut' },
      { t: hit, pose: { ...poses.shieldPush, pitch: -14, armLYaw: 6, elbowR: 40, twist: -26, headYaw: 18, legL: 44, kneeL: 44, legR: -22, kneeR: 12 }, ease: 'linear' },
      { t: hit + f(14), pose: { pitch: -12, armL: 92, twist: -24 }, ease: 'out' },
      { t: end, pose: { ...ready }, ease: 'inOut' },
    ],
    hits: [hit], cancel: hit + f(8), end,
    staff: () => AUTO,
    root: (t) => ({ fwd: scalarTrack([[brace, 0], [hit, 0.5, 0], [hit + f(5), 0.56, 2]])(t), side: 0, up: 0, spin: 0 }),
  });
};

/** 杖舞：右手在胸前，杖在身前的竖直面里转（风车），turns 圈（默认 2）、一圈 perTurn（默认 12 帧）；每转半圈杖头扫过上方一次（hits，挡箭用），身子跟着一起一伏、左手张开 */
export const staffTwirl = (t0: number, o: { turns?: number; perTurn?: number } = {}): Move => {
  const turns = o.turns ?? 2;
  const per = o.perTurn ?? f(12);
  const s0 = t0 + f(6);
  const s1 = s0 + turns * per;
  const end = s1 + f(14);
  const bob = Array.from({ length: Math.round(turns * 2) + 1 }, (_, i) => ({ t: s0 + (i * per) / 2, pose: { pitch: i % 2 ? -10 : -6, twist: i % 2 ? -8 : 8, kneeR: i % 2 ? 34 : 24, kneeL: i % 2 ? 28 : 20 }, ease: 'inOut' as const }));
  return move({
    name: '杖舞', t0,
    keys: [
      { t: t0, pose: { ...ready }, ease: 'out' },
      { t: s0, pose: { pitch: -6, armR: 74, armRRoll: 22, elbowR: 56, armL: 96, armLRoll: -60, elbowL: 16, twist: 8, headYaw: 0, legR: 22, kneeR: 24, legL: -16, kneeL: 20 }, ease: 'inOut' },
      ...bob,
      { t: end, pose: { ...ready }, ease: 'inOut' },
    ],
    hits: Array.from({ length: Math.round(turns * 2) }, (_, i) => s0 + (i + 0.5) * (per / 2)), cancel: s1, end,
    staff: staffTrack([[t0, AUTO_ANGLE, 0], [s0, 360, 0], [s1, 360, 360 * turns, 0], [end, AUTO_ANGLE, 360 * turns]], t0, end),
  });
};

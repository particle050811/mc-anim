// 古城借刀的武打姿势库：拔刀剑、重锤、弓、法杖的关键姿态和几个招式的关键帧串。纯数据。
// 关节约定见 库/角色/骨架.tsx 文件头：面朝 +Y、右手 +X；pitch 负 = 前倾（以髋为轴）；腿、臂正 = 往前抬；knee 小腿往后折；elbow 前臂往前折；
// arm roll 正 = 手往身体中线收（负 = 往外张），只对垂在水平以下的胳膊成立：Ry(roll) 套在 Rx(arm) 外面，举过水平后反过来，正 = 往外张，举高的手给负 roll 会收到头顶、前臂插进头；
// twist 正 = 胸口转向左（右肩往前送）；yaw 正 = 整个人往左转；headPitch 正 = 抬头。
// 刀的方向另给（bladeInHand 的 angle、side：angle 0 上、90 后、180 下、270 前；side 正 = 刀尖往右偏），见 BladeAim。
// 招式节奏照 Linker 打戏 skill（记忆 fight-choreography.md）：预备 6～15 帧、出手 4～6 帧、接触 1 帧、定在出手末位 20～35 帧、收 20～45 帧（60 帧/秒）；
// 用户 12-01 要「各种武术姿势」「在动的过程中放招式」，所以这些串都只管上身和腿的形，位置由编排另给，跑着、跳着都能叠。
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { restJoints, type Joints, type PoseKey } from './关键帧.ts';

export type Pose = Partial<Joints>;
/** 把只写了几个关节的姿势补全成整组关节（没写的取站直） */
export const full = (pose: Pose): Joints => ({ ...restJoints, ...pose });
/** 把只写了几个关节的姿势补全（没写的取站直），放到脚底 loc、朝 yaw */
export const placePose = (pose: Pose, loc: V3, yaw?: number): FigurePose => ({ ...restJoints, ...pose, ...(yaw !== undefined ? { yaw } : {}), loc });
/** 刀：出鞘与否、刀身方向（身体坐标，见 骨架.tsx 的 bladeInHand） */
export type BladeAim = { drawn: boolean; angle: number; side: number };
export const sheathed: BladeAim = { drawn: false, angle: 0, side: 0 };

const f = (n: number) => n / 60; // 帧 → 秒

// ---------------- 站、走、警戒 ----------------
export const poses = {
  rest: { pitch: 0, headPitch: 0, headYaw: 0, legR: 0, legL: 0, kneeR: 0, kneeL: 0, armR: 8, armRRoll: 4, elbowR: 10, armL: -10, armLRoll: 6, elbowL: 35, twist: 0, ground: 1, legRRoll: 0, legLRoll: 0, armRYaw: 0, armLYaw: 0 },
  /** 绷着不动（监守者出来时）：微蹲、重心压低、两手半抬 */
  tense: { pitch: -6, headPitch: 4, legR: 14, kneeR: 22, legL: -6, kneeL: 18, legRRoll: -6, legLRoll: -6, armR: 25, armRRoll: -8, elbowR: 40, armL: 20, armLRoll: -10, elbowL: 50, twist: 0 },
  /** 中段：右手持刀在身前、刀尖斜向前上，左手护在刀柄后（左臂往里收 12°：收 40° 上臂插进胸口） */
  guard: { pitch: -8, headPitch: 6, legR: 22, kneeR: 28, legL: -16, kneeL: 22, legRRoll: -8, legLRoll: -10, armR: 52, armRRoll: 14, elbowR: 28, armL: 52, armLRoll: 12, elbowL: 55, twist: 16, headYaw: -12 },
  /** 居合：压低、右手虚扣在刀柄前、左手按鞘口。方块人右手够不着左腰刀柄（肩到刀柄约 13 像素、手只伸得到 9），两手只往里收 18°、6°，手悬在腹前：
   *  再往里收去够，肘插进胸口（收 48° 插 2.5 像素）。上身立直、重心靠前后腿拉开：真人双手持刀、居合躯干前倾只在 −9～+4°，前倾 22° 像弯腰扎头（docs/方块人姿势.md）。
   *  别用 armRYaw 把前臂横过去够：关键帧按关节插值，没写 yaw 的键会跟着拧过去（出刀、磕箭的接触帧也会变） */
  iaiReady: { pitch: -8, headPitch: 6, legR: 48, kneeR: 72, legL: -26, kneeL: 42, legRRoll: -6, legLRoll: -12, armR: 22, armRRoll: 18, elbowR: 72, armL: 8, armLRoll: 6, elbowL: 58, twist: 28, headYaw: -26 },
  /** 落地卸力（超级英雄式三点着地）：右膝屈、右手按地、左手往后张。膝 125°：真人到不了 150°；膝再小、上身再前倾，6-迫击炮 刘心忠落地头撞进没碎的方块（碰撞体检量过） */
  heroLand: { pitch: -42, headPitch: 46, legR: 92, kneeR: 125, legL: 38, kneeL: 110, legLRoll: -18, legRRoll: -4, armR: -8, armRRoll: -26, elbowR: 4, armL: 62, armLRoll: -46, elbowL: 18, twist: -8 },
  /** 冲刺前倾：身子压到 40°（后腿照真人蹬地和身子差不多一条线，髋伸不过 30°）；手跟对侧腿走：右腿在前，左手往前、右手往后（两臂同向往后甩不像跑，人体姿势调研-20261205.md） */
  dash: { pitch: -40, headPitch: 36, legR: 66, kneeR: 92, legL: -26, kneeL: 40, armR: -52, armRRoll: -12, elbowR: 18, armL: 40, armLRoll: -10, elbowL: 60, twist: 0, ground: 0.6 },
  /** 持刀冲刺：刀拖在身后下方 */
  dashBlade: { pitch: -38, headPitch: 34, legR: 64, kneeR: 90, legL: -26, kneeL: 40, armR: -40, armRRoll: -18, elbowR: 10, armL: 40, armLRoll: -10, elbowL: 60, twist: -12, ground: 0.6 },
  /** 肩撞（撞穿墙）：侧身、左肩在前、两臂收紧（前臂抱在胸前；扭身 44° 在脊柱扭转范围里） */
  shoulderCharge: { pitch: -30, headPitch: 22, twist: -44, legR: 58, kneeR: 80, legL: -28, kneeL: 34, armR: 58, armRRoll: 16, elbowR: 112, armL: 62, armLRoll: 10, elbowL: 116, ground: 0.6 },
  /** 空中团身（翻跟头、被炸飞时）：上身往前卷去够膝盖、手抱小腿。上身直立只把大腿抬平，像坐在看不见的椅子上（用户 12-05 说像伪人） */
  tuck: { pitch: -26, headPitch: 6, legR: 120, kneeR: 104, legL: 108, kneeL: 108, legRRoll: -10, legLRoll: -10, armR: 48, armRRoll: 10, elbowR: 104, armL: 56, armLRoll: 12, elbowL: 98, ground: 0 },
  /** 跑酷跨跳（越过沟、扑上墙头）：前腿提膝、后腿往后下方伸，上身前倾、两手往前找平衡。两腿一起团起来会经过两腿抬平、上身直着的坐姿（像伪人，用户 12-05） */
  leap: { pitch: -16, headPitch: 16, legR: 88, kneeR: 92, legL: -6, kneeL: 62, armR: 58, armRRoll: -16, elbowR: 40, armL: 76, armLRoll: -14, elbowL: 34, twist: 8, ground: 0 },
  /** 空中舒展 */
  airSpread: { pitch: 8, headPitch: 10, legR: 30, kneeR: 40, legL: -20, kneeL: 30, armR: 40, armRRoll: -50, elbowR: 20, armL: 40, armLRoll: -55, elbowL: 20, ground: 0 },
  /** 挨了一下往后仰（受击）：上身后仰、下巴往胸口收、两手往前甩、左脚后撤一步。真人往后摔下巴收向胸口（头 −31～−36°），方块人头大，头往后甩像脖子断了（docs/方块人姿势.md） */
  recoil: { pitch: 26, headPitch: -30, legR: 36, kneeR: 64, legL: -22, kneeL: 30, armR: 72, armRRoll: -24, elbowR: 30, armL: 66, armLRoll: -20, elbowL: 44, twist: 12, ground: 0.4 },
  /** 被炸飞、乱翻：四肢散开 */
  flail: { pitch: 20, headPitch: -10, legR: 50, kneeR: 70, legL: -30, kneeL: 60, armR: 120, armRRoll: 34, elbowR: 40, armL: 140, armLRoll: 40, elbowL: 30, ground: 0, twist: 20 },
  /** 蹲下开箱、伸手进箱 */
  reachChest: { pitch: -24, headPitch: -30, legR: 34, kneeR: 54, legL: 18, kneeL: 40, armR: 78, armRRoll: 6, elbowR: 24, armL: 18, armLRoll: 10, elbowL: 20 },
  /** 举着东西端详（古卷） */
  holdUpLook: { pitch: -4, headPitch: -18, legR: 6, legL: -4, armR: 62, armRRoll: 18, elbowR: 70, armL: 30, armLRoll: 30, elbowL: 80, twist: 4 },
  /** 往脚边垫方块：右手往前下方一挥 */
  placeDown: { pitch: -18, headPitch: -36, armR: 40, armRRoll: 8, elbowR: 8, armL: -10, armLRoll: -8, elbowL: 30 },
  /** 往前方放方块（平举） */
  placeFront: { pitch: -6, headPitch: -6, armR: 84, armRRoll: 6, elbowR: 6, armL: -12, armLRoll: -6, elbowL: 30 },
  /** 用传送石（原版 UseAnim.BOW 那样举在身前） */
  warpHold: { pitch: 0, headPitch: 2, armR: 82, armRRoll: 20, elbowR: 8, armRYaw: 6, armL: 70, armLRoll: 38, elbowL: 30, armLYaw: -12, legR: 6, legL: -6, kneeR: 8, kneeL: 6 },
  // ---- 重锤 ----
  /** 双手抡锤过顶（空中）：背往后弓 */
  hammerOverhead: { pitch: 22, headPitch: 6, armR: 196, armRRoll: 8, elbowR: 48, armL: 192, armLRoll: 22, elbowL: 52, legR: 62, kneeR: 96, legL: 18, kneeL: 64, ground: 0, twist: 0 },
  /** 砸下去（空中）：身子往前折，双臂往前下方伸直（世界里约前下 45°），锤头顺着前臂砸到身前下方 */
  hammerSmash: { pitch: -38, headPitch: 34, armR: 84, armRRoll: 10, elbowR: 6, armL: 82, armLRoll: 24, elbowL: 8, legR: 74, kneeR: 104, legL: 34, kneeL: 92, ground: 0, twist: 0 },
  /** 锤扛在肩上 */
  hammerShoulder: { pitch: -2, headPitch: 4, armR: 150, armRRoll: 30, elbowR: 130, armL: 10, armLRoll: 4, elbowL: 30, legR: 10, legL: -8, kneeR: 10, kneeL: 8, twist: -6 },
  // ---- 法杖（刘心忠） ----
  /** 杖指向前方放法术 */
  castForward: { pitch: -6, headPitch: 4, armR: 92, armRRoll: 4, elbowR: 2, armL: -18, armLRoll: -14, elbowL: 30, legR: 18, kneeR: 16, legL: -14, kneeL: 14, twist: 18 },
  /** 杖举过头召唤 */
  castRaise: { pitch: 6, headPitch: 22, armR: 172, armRRoll: 8, elbowR: 4, armL: 40, armLRoll: -40, elbowL: 20, legR: 8, legL: -6, twist: 0 },
  /** 抛（迫击炮）：杖从后上方往前甩 */
  lobWind: { pitch: 8, headPitch: 18, armR: 160, armRRoll: 10, elbowR: 50, armL: 50, armLRoll: -30, elbowL: 30, legR: 24, kneeR: 20, legL: -20, kneeL: 18, twist: -22 },
  lobRelease: { pitch: -12, headPitch: 14, armR: 62, armRRoll: 10, elbowR: 4, armL: -20, armLRoll: -20, elbowL: 30, legR: 30, kneeR: 30, legL: -24, kneeL: 20, twist: 26 },
  /** 杖对着自己脚下（自炸起跳） */
  castDown: { pitch: -30, headPitch: -30, armR: 30, armRRoll: 10, elbowR: 4, armL: 60, armLRoll: 50, elbowL: 80, legR: 40, kneeR: 70, legL: 10, kneeL: 50, twist: 10 },
  /** 护盾：左手推出去 */
  shieldPush: { pitch: -10, headPitch: 6, armR: 40, armRRoll: 0, elbowR: 30, armL: 96, armLRoll: 10, elbowL: 4, legR: 26, kneeR: 30, legL: -20, kneeL: 24, twist: -20 },
} satisfies Record<string, Pose>;

// ---------------- 刀位 ----------------
export const blade = {
  guard: { drawn: true, angle: 300, side: 0 },
  low: { drawn: true, angle: 150, side: 10 }, // 拖在身后下方
  up: { drawn: true, angle: 340, side: 0 },
} satisfies Record<string, BladeAim>;

// ---------------- 招式（关键帧串，t0 是起手那一刻，contact 是刀、脚碰到的那一刻） ----------------
export type MoveKeys = { keys: PoseKey[]; blade?: (t: number) => BladeAim; contact: number; end: number };

/** 横斩（右往左）：预备扭到右后、出手 5 帧扫过、定 18 帧、收 */
export const slashHorizontal = (t0: number, { wind = f(8), strike = f(5), holdFrames = 18 } = {}): MoveKeys => {
  const c = t0 + wind + strike;
  const keys: PoseKey[] = [
    { t: t0, pose: { twist: -48, armR: 92, armRYaw: -74, armRRoll: 0, elbowR: 34, armL: 56, armLRoll: 26, armLYaw: -24, elbowL: 50, pitch: -12, headYaw: 30 }, ease: 'out' },
    { t: t0 + wind, pose: { twist: -56, armR: 96, armRYaw: -82, elbowR: 40, headYaw: 36 }, ease: 'inOut' },
    { t: c, pose: { twist: 48, armR: 88, armRYaw: 78, elbowR: 4, armL: -26, armLRoll: -24, armLYaw: 10, elbowL: 30, pitch: -18, headYaw: -30 }, ease: 'linear' },
    { t: c + f(holdFrames), pose: { twist: 54, armRYaw: 84, pitch: -16 }, ease: 'out' },
  ];
  const bladeAt = (t: number): BladeAim => {
    if (t < t0) return blade.guard;
    if (t <= t0 + wind) return { drawn: true, angle: 270, side: 104 };
    if (t <= c) return { drawn: true, angle: 270, side: 104 - (208 * (t - t0 - wind)) / strike };
    return { drawn: true, angle: 272, side: -104 };
  };
  return { keys, blade: bladeAt, contact: c - strike * 0.45, end: c + f(holdFrames) };
};

/** 上撩（左下往右上） */
export const slashRising = (t0: number, { wind = f(7), strike = f(5), holdFrames = 16 } = {}): MoveKeys => {
  const c = t0 + wind + strike;
  const keys: PoseKey[] = [
    { t: t0, pose: { twist: 30, armR: 6, armRRoll: 46, elbowR: 20, pitch: -22, armL: 30, armLRoll: -20, elbowL: 40, headPitch: 10 }, ease: 'out' },
    { t: t0 + wind, pose: { twist: 40, armR: -6, armRRoll: 52, elbowR: 14, pitch: -26 }, ease: 'inOut' },
    { t: c, pose: { twist: -34, armR: 176, armRRoll: -34, elbowR: 6, pitch: 6, armL: -30, armLRoll: -40, headPitch: 26 }, ease: 'linear' },
    { t: c + f(holdFrames), pose: { twist: -38, armR: 182, armRRoll: -38, pitch: 8 }, ease: 'out' },
  ];
  const bladeAt = (t: number): BladeAim => {
    if (t < t0 + wind) return { drawn: true, angle: 200, side: -40 };
    if (t <= c) return { drawn: true, angle: 200 + (180 * (t - t0 - wind)) / strike, side: -40 + (76 * (t - t0 - wind)) / strike };
    return { drawn: true, angle: 20, side: 36 };
  };
  return { keys, blade: bladeAt, contact: c - strike * 0.4, end: c + f(holdFrames) };
};

/** 下劈（过顶往下） */
export const slashDown = (t0: number, { wind = f(9), strike = f(4), holdFrames = 20 } = {}): MoveKeys => {
  const c = t0 + wind + strike;
  const keys: PoseKey[] = [
    { t: t0, pose: { armR: 150, armRRoll: 6, elbowR: 50, armL: 140, armLRoll: 34, elbowL: 56, pitch: 4, twist: 6, headPitch: 18 }, ease: 'out' },
    { t: t0 + wind, pose: { armR: 176, elbowR: 64, armL: 168, elbowL: 64, pitch: 10, headPitch: 20 }, ease: 'inOut' },
    { t: c, pose: { armR: 34, elbowR: 4, armL: 32, armLRoll: 30, elbowL: 10, pitch: -30, twist: 10, headPitch: 30 }, ease: 'linear' },
    { t: c + f(holdFrames), pose: { armR: 28, pitch: -32 }, ease: 'out' },
  ];
  const bladeAt = (t: number): BladeAim => {
    if (t < t0 + wind) return { drawn: true, angle: 70, side: 0 };
    if (t <= c) return { drawn: true, angle: 70 + (150 * (t - t0 - wind)) / strike, side: 0 };
    return { drawn: true, angle: 222, side: 0 };
  };
  return { keys, blade: bladeAt, contact: c - strike * 0.35, end: c + f(holdFrames) };
};

/** 挡飞来的箭：刀从中段往上斜一磕（往哪边弹由 side 给：正 = 往右上弹开） */
export const parryFlick = (t0: number, side = 30, { wind = f(4), strike = f(3), holdFrames = 14 } = {}): MoveKeys => {
  const c = t0 + wind + strike;
  const keys: PoseKey[] = [
    { t: t0, pose: { ...poses.guard }, ease: 'snap' },
    { t: t0 + wind, pose: { armR: 70, armRRoll: 20, elbowR: 40, twist: 24 }, ease: 'inOut' },
    { t: c, pose: { armR: 126, armRRoll: -10, elbowR: 22, twist: -10, pitch: -4, headPitch: 14 }, ease: 'linear' },
    { t: c + f(holdFrames), pose: { armR: 132, twist: -14 }, ease: 'out' },
  ];
  const bladeAt = (t: number): BladeAim => {
    if (t < t0 + wind) return { drawn: true, angle: 296, side: -side * 0.3 };
    if (t <= c) return { drawn: true, angle: 296 + (54 * (t - t0 - wind)) / strike, side: -side * 0.3 + (side * 1.3 * (t - t0 - wind)) / strike };
    return { drawn: true, angle: 350, side };
  };
  return { keys, blade: bladeAt, contact: c - strike * 0.5, end: c + f(holdFrames) };
};

/** 往下斜磕（把箭往下打进地里） */
export const parryDown = (t0: number, side = -20, { wind = f(4), strike = f(3), holdFrames = 16 } = {}): MoveKeys => {
  const c = t0 + wind + strike;
  const keys: PoseKey[] = [
    { t: t0, pose: { ...poses.guard }, ease: 'snap' },
    { t: t0 + wind, pose: { armR: 118, armRRoll: 6, elbowR: 30, twist: 20, pitch: -2 }, ease: 'inOut' },
    { t: c, pose: { armR: 46, armRRoll: 22, elbowR: 6, twist: -20, pitch: -20, headPitch: 6 }, ease: 'linear' },
    { t: c + f(holdFrames), pose: { armR: 40, pitch: -22 }, ease: 'out' },
  ];
  const bladeAt = (t: number): BladeAim => {
    if (t < t0 + wind) return { drawn: true, angle: 330, side: 0 };
    if (t <= c) return { drawn: true, angle: 330 - (110 * (t - t0 - wind)) / strike, side: (side * (t - t0 - wind)) / strike };
    return { drawn: true, angle: 220, side };
  };
  return { keys, blade: bladeAt, contact: c - strike * 0.5, end: c + f(holdFrames) };
};

/** 回旋踢（右腿）：收膝 → 甩出去（脚背扫过）→ 收回；整个人跟着转（yaw 由编排另加 +120～180°） */
export const roundhouseKick = (t0: number, { chamber = f(6), strike = f(4), holdFrames = 10 } = {}): MoveKeys => {
  const c = t0 + chamber + strike;
  const keys: PoseKey[] = [
    { t: t0, pose: { legR: 30, kneeR: 50, legL: 6, kneeL: 14, pitch: -4, twist: 0 }, ease: 'out' },
    { t: t0 + chamber, pose: { legR: 84, kneeR: 128, legRRoll: -46, legL: 0, kneeL: 12, pitch: 14, twist: -22, armR: 56, armRRoll: 24, elbowR: 96, armL: 44, armLRoll: 30, elbowL: 104, headPitch: -6 }, ease: 'inOut' },
    { t: c, pose: { legR: 88, kneeR: 6, legRRoll: -78, pitch: 30, twist: -34, armR: 20, armRRoll: -54, elbowR: 30, armL: 70, armLRoll: 10, elbowL: 80, headPitch: -16 }, ease: 'linear' },
    { t: c + f(holdFrames), pose: { legR: 70, kneeR: 40, legRRoll: -60, pitch: 22 }, ease: 'out' },
    { t: c + f(holdFrames) + f(12), pose: { legR: 20, kneeR: 40, legRRoll: -10, pitch: 0, twist: 0, armR: 50, armRRoll: 10, elbowR: 60, armL: 40, armLRoll: 30, elbowL: 70, headPitch: 4 }, ease: 'inOut' },
  ];
  return { keys, contact: c - strike * 0.3, end: c + f(holdFrames) + f(12) };
};

/** 重锤在手里的方向（骨架.tsx bladeInHand 的身体坐标角：0 上、90 后、180 下、270 前）：顺着前臂往外伸，同 边城下坠 的 maceAngleOf */
export const maceAngleOf = (p: { armR?: number; elbowR?: number }) => (p.armR ?? 0) + (p.elbowR ?? 0) + 180;

/** 重锤空中下砸：举过头 → 砸下（锤头碰到的那一刻是 contact） */
export const hammerSlam = (t0: number, { wind = f(14), strike = f(5), holdFrames = 24 } = {}): MoveKeys => {
  const c = t0 + wind + strike;
  const keys: PoseKey[] = [
    { t: t0, pose: { ...poses.hammerOverhead, armR: 160, armL: 156, pitch: 10 }, ease: 'out' },
    { t: t0 + wind, pose: { ...poses.hammerOverhead }, ease: 'inOut' },
    { t: c, pose: { ...poses.hammerSmash }, ease: 'linear' },
    { t: c + f(holdFrames), pose: { pitch: -48, armR: 30, armL: 30 }, ease: 'out' },
  ];
  return { keys, contact: c, end: c + f(holdFrames) };
};

/** 刘心忠抛迫击炮：后上方举杖 → 往前甩出（出手 = 离杖那一刻） */
export const lobCast = (t0: number, { wind = f(8), strike = f(5), holdFrames = 10 } = {}): MoveKeys => {
  const c = t0 + wind + strike;
  const keys: PoseKey[] = [
    { t: t0, pose: { ...poses.castForward }, ease: 'out' },
    { t: t0 + wind, pose: { ...poses.lobWind }, ease: 'inOut' },
    { t: c, pose: { ...poses.lobRelease }, ease: 'linear' },
    { t: c + f(holdFrames), pose: { ...poses.lobRelease, armR: 70 }, ease: 'out' },
  ];
  return { keys, contact: c, end: c + f(holdFrames) };
};

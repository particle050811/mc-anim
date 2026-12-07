// 三渲二手书 · 少量关键帧 Live2D 精准卡点引擎
// 全部曲线与帧数 100% 源自 4 路 30fps 原生逐帧拆解（2820 帧实测：BV1TkhX6VEvz / BV1Yxbf6hEca / BV1rZgw6qEBn / BV1gjaU6qELg / WinterElegy）
// 与 BAIXO_XEQUE_full.wav 5ms 级实测拍点（92.426 BPM，BEAT = 0.64917s，BAR = 2.59668s）。
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import { clamp01, lerp } from '@engine/core/数学.ts';

/** 实测 BAIXO_XEQUE_full.wav 精确节拍常数（92.426 BPM） */
export const BEAT = 0.64917;
export const BAR = BEAT * 4; // 2.59668s

/** 全片四大音乐结构精确时间锚点（全局成片秒） */
export const MUSIC = {
  intro0: 0.275,
  intro1: 2.875,
  intro2: 5.47,
  intro3: 8.07,
  drop1Start: 10.01, // Drop 1 第一记 808 重鼓
  drop1Bar2: 12.6,
  act2Start: 15.195, // Drop 1 第 3 小节（Act 2 起点）
  breakdownStart: 31.42, // 低音抽空静谧蓄力（Act 3 起点）
  breakBar2: 34.02,
  breakBar3: 36.62,
  breakBar4: 39.21,
  drop2Start: 41.17, // Drop 2 第一记核爆重鼓
  drop2Bar2: 43.76,
  drop2Bar3: 46.355,
  act4Start: 48.955, // Drop 2 第 4 小节（Act 4 起点）
  drop2Bar5: 51.55,
  drop2Bar6: 54.145,
  drop2Bar7: 56.745,
  vacuumStart: 58.69, // 最后小节前 1 拍：0.65s 真空死寂定格
  finalBarStart: 59.34, // Drop 2 终结小节：3 段二值黑白冲击帧 + 永冬封山
  outroStart: 62.25, // 低音骤断，进入晴日雪山宁静尾声
  filmEnd: 65.4,
} as const;

/** 精准计算距前导拍点的拍序与归一化拍内进度 u ∈ [0, 1) */
export const beatClock = (sec: number, origin: number): { index: number; u: number; dt: number } => {
  const raw = (sec - origin) / BEAT;
  const index = Math.floor(raw);
  const u = raw - index;
  return { index, u, dt: u * BEAT };
};

/** 强化极值滞留的混合 Cosine-Quintic 顿挫缓动（极值端自然顿停，中段高速砸落） */
const snappyCos = (theta: number): number => {
  const c = 0.5 - 0.5 * Math.cos(theta); // 0..1
  const q = c * c * c * (c * (c * 6 - 15) + 10); // smootherstep
  return 0.65 * c + 0.35 * q;
};

/**
 * 1) BV1TkhX6VEvz 前奏 0–10s 实测大振幅顿挫步态（相位跨白闪切景严格连续不重置！）：
 *    - 每步 1 拍（0.649s），完整左右步 2 拍（1.298s）；
 *    - 垂直上下起伏极夸张（头高 ~22%），极值端自然滞留蓄力、中段疾砸；
 *    - 单向前倾点头 +1° → +8.5°（滞后 0.10s 惯性下压）；
 *    - 木棍臂 48° 大幅非对称摆动（-28° 后摆 ↔ +18° 前摆，滞后 0.13s）；
 *    - 躯干/头部 ±18° 3D 扭肩。
 */
export const bv1IntroGait = (
  sec: number,
  origin: number = MUSIC.intro0,
): {
  dz: number;
  dxLunge: number;
  headPitchDeg: number;
  armSwingDeg: number;
  torsoYawDeg: number;
  waddleRollDeg: number;
} => {
  const phaseStep = ((sec - origin) / BEAT) * Math.PI * 2;
  const phaseStepNod = ((sec - origin - 0.1) / BEAT) * Math.PI * 2;
  const phaseStride = ((sec - origin) / (BEAT * 2)) * Math.PI * 2;
  const phaseArm = ((sec - origin - 0.13) / (BEAT * 2)) * Math.PI * 2;

  const downAmt = snappyCos(phaseStep); // 0=Up最高点, 1=Down重踏最低点
  const nodAmt = snappyCos(phaseStepNod);
  const strideS = Math.sin(phaseStride);
  const armS = Math.sin(phaseArm);

  return {
    dz: (1 - downAmt) * 0.165, // 占南瓜头高 ~25%，顿挫抬砸极清晰
    dxLunge: downAmt * 0.085, // 落地时头颈顺势前探
    headPitchDeg: 1.0 + nodAmt * 7.8, // 单向前倾点头 +1° → +8.8°
    armSwingDeg: -5 + 23.5 * armS, // 后摆 -28.5° ↔ 前摆 +18.5°
    torsoYawDeg: 16 * strideS, // 跨步 3D 扭肩
    waddleRollDeg: 5.5 * Math.sign(strideS) * Math.pow(Math.abs(strideS), 0.78),
  };
};

/**
 * 2) BV1TkhX6VEvz Drop 1 居中背影实测步态（仅 2 个镜像极值态 ±8.5° + 过零高弹）：
 *    - phase0：白闪后从 0（先右倾），奇数段硬切重置到 π/2（瞬间右倾极值），偶数段硬切突进到 3π/2（瞬间左倾极值）。
 */
export const bv1DropGait = (
  subSec: number,
  phase0: number,
  halfBeatSec = BEAT,
): { rollDeg: number; dz: number; headExtraRoll: number } => {
  const phi = phase0 + Math.PI * (subSec / halfBeatSec);
  const s = Math.sin(phi);
  const c = Math.cos(phi);
  const rollDeg = 8.8 * Math.sign(s) * Math.pow(Math.abs(s), 0.82);
  return {
    rollDeg,
    dz: 0.075 * c * c, // 过竖直点微升，极值点沉重踏稳
    headExtraRoll: rollDeg * 0.22,
  };
};

/**
 * 3) BV1TkhX6VEvz 前奏切景配方：
 *    切点前 0.167s（5f@30fps）指数水平甩镜 + 水平动糊 → 切点 ±0.042s（2.5f@30fps）满白硬切 → 切点后 0.20s 指数退散零动糊！
 */
export const bv1IntroWhipCut = (
  sec: number,
  cutTimes: readonly number[],
): { whipOffset: number; whipBlur: number; whiteFlash: number } => {
  let whipOffset = 0;
  let whipBlur = 0;
  let whiteFlash = 0;

  for (const ct of cutTimes) {
    const dt = sec - ct;
    // 切前 5f@30fps (0.167s) 指数左甩 + 横糊
    if (dt >= -0.17 && dt < 0) {
      const k = clamp01((dt + 0.17) / 0.17); // 0 -> 1
      const e = Math.pow(k, 3.0);
      whipOffset = Math.max(whipOffset, e);
      whipBlur = Math.max(whipBlur, e);
      if (dt >= -0.035) {
        whiteFlash = Math.max(whiteFlash, lerp(0.55, 1.0, (dt + 0.035) / 0.035));
      }
    } else if (dt >= 0 && dt < 0.26) {
      // 切后 2f@30fps (0.067s) 满白，随后指数退散（τ ≈ 0.075s），新场景零动糊
      if (dt < 0.06) {
        whiteFlash = Math.max(whiteFlash, 1.0);
      } else {
        whiteFlash = Math.max(whiteFlash, Math.exp(-(dt - 0.06) / 0.075));
      }
    }
  }
  return { whipOffset, whipBlur, whiteFlash };
};

/**
 * 4) BV1TkhX6VEvz Drop 1 入场终极卡点（以 dropSec = 10.010s 为炸点）：
 *    - [-0.50s..-0.17s] 背景刹停压暗，主角暖光单帧点亮；
 *    - [-0.17s..-0.067s] 3f@30fps 反向右甩出画 + 横糊；
 *    - [-0.067s..0.00s] 精确 2f@30fps (4f@60fps) 纯黑真空！
 *    - [0.00s..+0.033s] 精确 1f@30fps 100% 白爆（暗角下）；
 *    - [+0.033s..+0.25s] 1.60× → 1.00× 爆炸猛拉远 + 白光指数退散！
 */
export const bv1Drop1Entry = (
  sec: number,
  dropSec: number = MUSIC.drop1Start,
): {
  reverseWhip: number;
  whipBlur: number;
  flash: number;
  zoomMul: number;
  darken: number;
  warmIgnite: boolean;
} => {
  const dt = sec - dropSec;
  if (dt < -0.55 || dt > 0.35) {
    return { reverseWhip: 0, whipBlur: 0, flash: 0, zoomMul: 1, darken: 0, warmIgnite: false };
  }
  if (dt < -0.17) {
    // 刹停蓄力压暗
    const u = clamp01((dt + 0.55) / 0.38);
    return {
      reverseWhip: 0,
      whipBlur: 0,
      flash: 0,
      zoomMul: 1,
      darken: u * 0.72,
      warmIgnite: dt >= -0.42,
    };
  }
  if (dt < -0.067) {
    // 3f@30fps 反向右甩出画
    const k = clamp01((dt + 0.17) / 0.103);
    const e = Math.pow(k, 2.4);
    return { reverseWhip: e, whipBlur: e, flash: 0, zoomMul: 1, darken: 0.78, warmIgnite: true };
  }
  if (dt < 0) {
    // 精确 2f@30fps 纯黑真空
    return { reverseWhip: 1, whipBlur: 0, flash: -1, zoomMul: 1, darken: 1, warmIgnite: true };
  }
  // dt >= 0：1f@30fps 满白爆开 + 6f@30fps 1.60×→1.00× 猛拉远！
  const flash = dt < 0.034 ? 1.0 : Math.exp(-(dt - 0.034) / 0.095);
  const zoomMul = 1.0 + 0.58 * Math.exp(-dt / 0.062);
  return { reverseWhip: 0, whipBlur: 0, flash, zoomMul, darken: 0, warmIgnite: false };
};

/**
 * 5) BV1TkhX6VEvz Drop 切敌白闪（精准 5f@30fps = 0.167s 满白 + 5f 指数退散，0 帧黑屏！）
 */
export const bv1RadialWhiteFlash = (sec: number, cutTimes: readonly number[]): number => {
  let w = 0;
  for (const ct of cutTimes) {
    const dt = sec - ct;
    if (dt >= 0 && dt < 0.34) {
      if (dt < 0.155) {
        w = Math.max(w, 1.0);
      } else {
        const f30 = (dt - 0.155) * 30;
        w = Math.max(w, 0.72 * Math.pow(0.52, f30));
      }
    }
  }
  return w;
};

/**
 * 6) BV1rZgw6qEBn (bv3) Live2D 踩拍挤压回弹：
 *    每记 808 鼓点瞬间 2f 压扁（squash = 1），随后 0.45s 弹性回弹至 0！
 *    用于第二幕完全定格的 2 心小雪傀儡与头顶红心律动。
 */
export const bv3Live2dSquash = (sec: number, origin: number = MUSIC.act2Start): number => {
  if (sec < origin - 0.001) return 0;
  const { u } = beatClock(sec, origin);
  if (u < 0.08) return u / 0.08; // 2f 极速压下
  const dec = (u - 0.08) / 0.92;
  return Math.pow(1 - dec, 2.6);
};

/**
 * 7) BV1gjaU6qELg (bv4) 进 Drop 2 前非对称 1-3-3-2-1 断奏黑闪（共 12f@30fps = 0.40s）
 */
export const bv4BlackoutStrobe = (sec: number, dropSec: number = MUSIC.drop2Start): number => {
  const dt = sec - (dropSec - 0.4);
  if (dt < 0 || dt >= 0.4) return 0;
  const f30 = Math.floor(dt * 30); // 0..11
  // 1f黑 - 3f亮 - 3f黑 - 2f亮 - 1f黑 - 2f极暗浮现
  if (f30 === 0) return -1;
  if (f30 >= 4 && f30 <= 6) return -1;
  if (f30 === 9) return -1;
  if (f30 >= 10) return -0.78;
  return 0;
};

/**
 * 8) BV1gjaU6qELg (bv4) Drop 段 9f@30fps（0.30s）极端 A/B 碎切撞击 + 径向缩放模糊！
 *    在每个 2.60s 稳扛神图末尾 0.30s 自动切出「B(2f)→A(1f)→B(1f)→A(2f)→B(1f)→A极强径向模糊(2f)→硬落B」：
 *    返回 useNext（是否显示下一张神图 B）、radialBlur、zoomMul、tiltDeg。
 */
export const bv4ABStutter = (
  sec: number,
  cutSec: number,
): { active: boolean; useNext: boolean; radialBlur: number; zoomMul: number; tiltDeg: number } => {
  const dt = sec - (cutSec - 0.3);
  if (dt < 0 || dt >= 0.3) {
    return { active: false, useNext: false, radialBlur: 0, zoomMul: 1, tiltDeg: 0 };
  }
  const f30 = Math.floor(dt * 30); // 0..8
  // f0,1: B(斜切放大) | f2: A | f3: B(略缩) | f4,5: A | f6: B | f7,8: A 极端径向模糊猛冲
  if (f30 <= 1) return { active: true, useNext: true, radialBlur: 0.25, zoomMul: 1.24, tiltDeg: -4.2 };
  if (f30 === 2) return { active: true, useNext: false, radialBlur: 0.18, zoomMul: 1.06, tiltDeg: 1.8 };
  if (f30 === 3) return { active: true, useNext: true, radialBlur: 0.3, zoomMul: 1.16, tiltDeg: 3.4 };
  if (f30 <= 5) return { active: true, useNext: false, radialBlur: 0.28, zoomMul: 1.12, tiltDeg: -2.4 };
  if (f30 === 6) return { active: true, useNext: true, radialBlur: 0.42, zoomMul: 1.08, tiltDeg: 2.0 };
  return { active: true, useNext: false, radialBlur: 0.92, zoomMul: 1.32, tiltDeg: -3.5 };
};

/**
 * 9) WinterElegy 教科书级 7f@30fps（0.233s = 14f@60fps）三段二值极性反相冲击帧：
 *    0..0.100s (3f@30fps) 正相 +1（白空黑体）
 *    0.100..0.167s (2f@30fps) 极性反相 -1（黑空白体！）
 *    0.167..0.233s (2f@30fps) 正相碎裂 +1
 */
export const winterImpactPolarity = (sec: number, hitTimes: readonly number[]): 0 | 1 | -1 => {
  for (const ht of hitTimes) {
    const dt = sec - ht;
    if (dt >= 0 && dt < 0.234) {
      if (dt < 0.1) return 1;
      if (dt < 0.167) return -1;
      return 1;
    }
  }
  return 0;
};

/** 10) 单帧/极短彩色警告闪（bv3 3f 血红 #E00000 警告 / WinterElegy 1f 冰青白闪） */
export const accentFlash = (
  sec: number,
  startSec: number,
  holdSec: number,
  decaySec: number,
): number => {
  const dt = sec - startSec;
  if (dt < 0 || dt >= holdSec + decaySec) return 0;
  if (dt < holdSec) return 1.0;
  return 1 - (dt - holdSec) / Math.max(0.01, decaySec);
};

/**
 * 11) 纯正 Live2D / 稳扛神图机位（地平线死稳 roll=0，绝不乱抖！）：
 *     只做克制单向推镜（+10%~+16%）+ 可选切入首帧爆炸拉远（1.35×→1.0×）+ 可选 A/B 碎切缩放叠加。
 */
export const steadyPosterCam = (
  sec: number,
  base: Cam,
  opts: {
    start: number;
    end: number;
    pushZoom?: number; // 单段线性推进倍率（默认 0.14 = 放大 14%）
    driftPos?: V3;
    entryZoomOut?: number; // 切入瞬间爆发拉远量（如 0.35 表示 1.35× -> 1.0× 在 0.18s 内落定）
    extraZoomMul?: number;
    extraRollDeg?: number;
  },
): Cam => {
  const dur = Math.max(0.05, opts.end - opts.start);
  const u = clamp01((sec - opts.start) / dur);
  const dt = Math.max(0, sec - opts.start);
  const dp = opts.driftPos ?? [0, 0, 0];
  const pushMul = 1 + (opts.pushZoom ?? 0.14) * u;
  const entryMul = opts.entryZoomOut ? 1 + opts.entryZoomOut * Math.exp(-dt / 0.065) : 1;
  const zoomMul = pushMul * entryMul * (opts.extraZoomMul ?? 1);
  return {
    pos: [base.pos[0] + dp[0] * u, base.pos[1] + dp[1] * u, base.pos[2] + dp[2] * u],
    tgt: [base.tgt[0], base.tgt[1], base.tgt[2]],
    lens: base.lens * zoomMul,
    roll: (base.roll ?? 0) + (opts.extraRollDeg ?? 0),
  };
};

/** Live2D 关键帧定格时钟：把 3D 巨兽与技能锁死在最具冲击力的雕塑单帧，仅留极微 5% 活态呼吸 */
export const live2dFreezeSec = (sec: number, panelStart: number, anchorSec: number, rate = 0.05): number =>
  anchorSec + Math.max(0, sec - panelStart) * rate;

/**
 * 12) 全片统一音乐踩拍律动（供血肉生物、小雪傀儡、30 格雪傀儡泰坦与血肉巨山 Boss 全程随 BAIXO XEQUE 摆动！）：
 *     - globalSec：全局成片秒（或已加段起点的全局时间），严格锁定 MUSIC.intro0 = 0.275s、BEAT = 0.64917s；
 *     - phaseBeats：可选拍数相位偏移（如 0.5 让不同生物交错踩拍，或 0 让军团整齐划一摇摆）；
 *     - pulse ∈ [0,1]：每记重鼓瞬间冲击脉冲；
 *     - sway ∈ [-1,1]：每拍交替左右摆动（极值端滞留，中段干脆甩过，复刻手书顿挫摇摆！）；
 *     - hop ∈ [0,1]：脚底踩地 0 → 拍间轻盈弹起 1；
 *     - squashZ / stretchXY：鼓点瞬间弹性挤压回弹。
 */
export const beatGroove = (
  globalSec: number,
  phaseBeats = 0,
): {
  pulse: number;
  sway: number;
  hop: number;
  squashZ: number;
  stretchXY: number;
  beatIndex: number;
} => {
  const shifted = globalSec - MUSIC.intro0 + phaseBeats * BEAT;
  const beatPos = shifted / BEAT;
  const beatIndex = Math.floor(beatPos);
  const u = beatPos - beatIndex; // [0, 1)
  // 鼓点重击脉冲（首 2 帧猛压，随后弹性回弹）
  const pulse = u < 0.09 ? u / 0.09 : Math.pow(1 - (u - 0.09) / 0.91, 2.5);
  // 每拍交替左右摆动（左 ↔ 右，带手书极值滞留）
  const s = Math.sin(beatPos * Math.PI);
  const sway = Math.sign(s) * Math.pow(Math.abs(s), 0.72);
  // 踩拍弹跳：落拍瞬间贴地 (0)，半拍处轻跃 (1)
  const hop = Math.pow(Math.abs(Math.sin(u * Math.PI)), 0.85);
  return {
    pulse,
    sway,
    hop,
    squashZ: 1 - 0.11 * pulse,
    stretchXY: 1 + 0.065 * pulse,
    beatIndex,
  };
};

/**
 * 13) SnowGolem 根节点欧拉换算（Three 默认 XYZ：Rx(pitch)*Ry(waddleRoll)*Rz(yaw)）：
 *     将角色自身坐标系下的「前倾 fwdDeg」与「左右摇摆 sideDeg」精确转为世界 X/Y 倾角，
 *     确保任意 yaw 朝向下的前倾与左右跟拍摆动方向 100% 准确！
 */
export const leanForYaw = (
  yawDeg: number,
  fwdDeg: number,
  sideDeg: number,
): { pitch: number; waddleRoll: number } => {
  const r = (yawDeg * Math.PI) / 180;
  const fx = -Math.sin(r);
  const fy = Math.cos(r);
  const rx = Math.cos(r);
  const ry = Math.sin(r);
  const dx = fwdDeg * fx + sideDeg * rx;
  const dy = fwdDeg * fy + sideDeg * ry;
  return { pitch: -dy, waddleRoll: dx };
};

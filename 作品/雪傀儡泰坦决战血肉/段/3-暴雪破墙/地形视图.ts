// 第三幕（3-暴雪破墙）纯机位与地形视图模块（不引 React/Three，供加载计划与画面共用同一台机位）。
// 全程保持在南/西南侧拍摄（不越轴）：雪傀儡泰坦恒居左侧（西 -X），Biomancy 血肉巨山恒居右侧（东 +X）。
// 11.70s Drop 2 雪崩巨浪撞碎血肉墙实施古城重做同款 8 帧打击停顿：动作按 actionSec 瞬定，镜头按均值滤波平滑放缓不停顿。
import type { Cam } from '@engine/core/机位.ts';
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { hitStop, shakeCam, shakePresets, type HitStop, type Impact } from '@库/特效/震屏.ts';
import { onGround } from '../../场景/雪原血肉坐标.ts';
import { snowFleshTerrainView } from '../../场景/雪原血肉视图.ts';
import seg from './段.ts';

/** 第三幕打击停顿表：11.70s Drop 2 覆世雪崩巨浪正面撞碎血肉墙（8 帧 = 8/60s） */
export const ACT3_STOPS: readonly HitStop[] = [{ sec: 11.7, holdSec: 8 / 60 }];

/** 故事秒 → 动作秒（停顿内角色与碰撞体定格，停顿外照常推进） */
export const act3ActionTime = (sec: number): number => hitStop(sec, ACT3_STOPS);

/** 故事秒 → 镜头缓走秒（照古城重做 12-05 看片定法：停顿窗前后 0.1s 均值滤波，放缓运镜而不死停发抖） */
export const act3CamTime = (sec: number): number => {
  const half = 6;
  const span = 0.1;
  let acc = 0;
  for (let i = -half; i <= half; i++) acc += hitStop(sec + (span * i) / half, ACT3_STOPS);
  return acc / (2 * half + 1);
};

/** 第三幕震屏冲击表：卡点泰坦落地、血肉山苏醒咆哮、8 发巨型雪球砸崖、Drop 2 核爆对撞 */
export const ACT3_IMPACTS: readonly Impact[] = [
  { sec: 1.7, strength: 0.036, durationSec: 0.62, freq: 16, dir: [0, 0, 1] },
  { sec: 4.15, ...shakePresets.explosion, dir: [-0.8, 0, 0.45] },
  { sec: 7.0, ...shakePresets.heavy, dir: [0.85, 0.2, 0.2] },
  { sec: 7.35, strength: 0.011, durationSec: 0.28, dir: [0.8, -0.25, 0.3] },
  { sec: 7.6, ...shakePresets.heavy, dir: [0.9, 0.15, -0.1] },
  { sec: 7.95, strength: 0.012, durationSec: 0.3, dir: [0.85, -0.2, 0.25] },
  { sec: 8.2, ...shakePresets.heavy, dir: [0.9, 0.25, 0.15] },
  { sec: 8.55, strength: 0.013, durationSec: 0.3, dir: [0.85, -0.15, 0.2] },
  { sec: 8.85, ...shakePresets.heavy, dir: [0.9, 0.1, 0.3] },
  { sec: 9.15, strength: 0.014, durationSec: 0.32, dir: [0.85, -0.2, 0.1] },
  { sec: 9.55, strength: 0.016, durationSec: 0.38, freq: 18, dir: [-0.9, 0, 0.35] },
  { sec: 10.25, strength: 0.018, durationSec: 0.36, freq: 20, dir: [0.7, 0, 0.6] },
  { sec: 11.7, strength: 0.044, durationSec: 0.78, freq: 18, dir: [0.9, 0.15, 0.3] },
];

/** 第三幕基础机位（漫画分镜硬切留白：跳过变身与法术飞行，每切一镜就是一张高冲击漫画构图！） */
export const act3BaseCamAt = (sec: number): Cam => {
  const ct = act3CamTime(sec);

  if (sec < 1.7) {
    // 画格 3A-1（0.0–1.7s）：省略变身过程！一开场即已满形态 30 格泰坦背影巍然矗立于雪谷，避开右侧雪脊无遮挡！
    const u = smoothstep(0, 1.7, ct);
    return {
      pos: onGround(lerp(767, 763, u), lerp(-586, -590, u), lerp(19, 22, u)),
      tgt: [808, -572, lerp(69, 73, u)],
      lens: lerp(20.5, 19.2, u),
      roll: -1.0,
    };
  }

  if (sec < 4.1) {
    // 画格 3A-2（1.7–4.1s）：漫画硬切！越过云杉树冠的英雄低仰大广角，泰坦张臂爆发永冬暴风雪 + 干雷劈天！
    const u = smoothstep(1.7, 4.1, ct);
    return {
      pos: onGround(lerp(768, 756, u), lerp(-604, -614, u), lerp(18, 22, u)),
      tgt: [lerp(802, 810, u), -573, lerp(70, 74, u)],
      lens: lerp(19, 17.8, u),
      roll: lerp(1.6, -1.4, u),
    };
  }

  if (sec < 5.85) {
    // 画格 3B（4.1–5.85s）：硬切反打！史诗广角仰拍整座三峰 Biomancy 血肉巨山苏醒咆哮、8 条崖壁巨触臂撕裂狂舞！
    const u = smoothstep(4.1, 5.85, ct);
    return {
      pos: [lerp(776, 768, u), lerp(-606, -612, u), lerp(64, 74, u)],
      tgt: [852, -568, lerp(98, 108, u)],
      lens: lerp(19, 17.6, u),
      roll: lerp(-1.5, 1.6, u),
    };
  }

  if (sec < 7.0) {
    // 画格 3C（5.85–7.0s，漫画留白镜 A · 万锥环绕！）：
    // 硬切雪傀儡泰坦斜前侧英雄定格——周身环绕 16 根悬浮巨型冰锥直指东方！
    const u = smoothstep(5.85, 7.0, ct);
    return {
      pos: [lerp(824, 820, u), lerp(-608, -603, u), lerp(74, 78, u)],
      tgt: [796, -574, lerp(73, 76, u)],
      lens: lerp(18.5, 20.5, u),
      roll: lerp(-2.2, -1.2, u),
    };
  }

  if (sec < 8.7) {
    // 画格 3D（7.0–8.7s，漫画留白镜 B · 冰锥贯岳！）：
    // 省略飞行过程，直接硬切血肉巨山全景——24 根巨型冰锥已密密麻麻斜扎满整座血肉三峰，爆裂冰霜与猩红血花！
    const u = smoothstep(7.0, 8.7, ct);
    return {
      pos: [lerp(774, 782, u), lerp(-612, -606, u), lerp(82, 92, u)],
      tgt: [846, -568, lerp(104, 108, u)],
      lens: lerp(18.5, 19.5, u),
      roll: lerp(2.4, 0.8, u),
    };
  }

  if (sec < 10.6) {
    // 画格 3E（8.7–10.6s）：硬切战场中远景——14 只强化雪傀儡已结阵齐射对撞肉块潮，22 格活体血肉墙拔地压顶！
    const u = smoothstep(8.7, 10.6, ct);
    return {
      pos: [lerp(788, 814, u), lerp(-616, -606, u), lerp(86, 92, u)],
      tgt: [lerp(816, 824, u), -572, lerp(70, 78, u)],
      lens: lerp(19.5, 20.5, u),
      roll: lerp(-1.8, 1.2, u),
    };
  }

  if (sec < 11.7) {
    // 画格 3F-1（10.6–11.7s）：硬切双浪对峙——26 格覆世雪崩巨浪与 22 格活体血肉墙迎面迫近！
    const u = smoothstep(10.6, 11.7, ct);
    return {
      pos: [lerp(804, 814, u), lerp(-628, -620, u), lerp(94, 88, u)],
      tgt: [818, -572, lerp(74, 80, u)],
      lens: lerp(18.5, 18, u),
      roll: lerp(-2.2, 2.0, u),
    };
  }

  if (sec < 14.2) {
    // 画格 3F-2（11.7–14.2s，Drop 2 核爆定格）：硬切直接切入轰碎瞬间（8 帧打击停顿 + 空间折射波 + 冰肉漫天炸裂！）
    const u = smoothstep(11.7, 14.2, ct);
    return {
      pos: [lerp(816, 806, u), lerp(-618, -624, u), lerp(86, 92, u)],
      tgt: [820, -572, lerp(80, 84, u)],
      lens: lerp(17.8, 19.2, u),
      roll: lerp(2.8, 0.5, u),
    };
  }

  // 画格 3G（14.2–16.5s）：硬切沉稳漫画全景——雪傀儡泰坦踏雪逼近浑身扎满冰锥的血肉巨山！
  const u = smoothstep(14.2, 16.5, ct);
  return {
    pos: [lerp(766, 774, u), lerp(-612, -618, u), lerp(74, 80, u)],
    tgt: [lerp(820, 828, u), -570, lerp(80, 86, u)],
    lens: lerp(19, 20, u),
    roll: 0,
  };
};

/** 第三幕最终机位（叠入按故事秒驱动的震屏偏移，画面与加载计划共用） */
export const act3CamAt = (sec: number): Cam => shakeCam(act3BaseCamAt(sec), sec, ACT3_IMPACTS);

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec) => [snowFleshTerrainView(act3CamAt(sec))],
});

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

/** 第三幕基础机位（切镜按故事秒锁死节拍，镜内运镜走 act3CamTime 顺滑穿行停顿） */
export const act3BaseCamAt = (sec: number): Cam => {
  const ct = act3CamTime(sec);

  if (sec < 4.1) {
    // 镜 1（0.0–4.1s）：低机位大广角仰拍 30 格雪傀儡泰坦在 [796, -574] 破雪暴涨落地，东方血肉巨岳压阵背景
    const u = smoothstep(0, 4.1, ct);
    const awakenU = smoothstep(0.45, 1.75, ct);
    return {
      pos: onGround(lerp(784, 756, u), lerp(-588, -604, u), lerp(4.5, 13.5, u)),
      tgt: [lerp(796, 806, u), -574, lerp(52, 69, awakenU)],
      lens: lerp(25, 18, u),
      roll: lerp(2.2, -1.8, u),
    };
  }

  if (sec < 6.5) {
    // 镜 2（4.1–6.5s）：西南谷反打史诗大远景仰拍整座三峰 Biomancy 血肉巨山苏醒咆哮、8 条崖壁巨触臂撕裂狂舞
    const u = smoothstep(4.1, 6.5, ct);
    return {
      pos: [lerp(778, 768, u), lerp(-604, -612, u), lerp(60, 74, u)],
      tgt: [852, -568, lerp(96, 108, u)],
      lens: lerp(19.5, 17.5, u),
      roll: lerp(-1.5, 1.8, u),
    };
  }

  if (sec < 9.5) {
    // 镜 3（6.5–9.5s）：高侧南翼动态绕拍全景——左侧泰坦连珠炮轰炸 + 中景雪傀儡军团对撞肉块潮 + 右侧血肉峭壁炸火花
    const u = smoothstep(6.5, 9.5, ct);
    return {
      pos: [lerp(782, 822, u), lerp(-616, -602, u), lerp(84, 96, u)],
      tgt: [lerp(812, 830, u), -571, lerp(68, 84, u)],
      lens: lerp(20, 22, u),
      roll: lerp(-2.2, 1.5, u),
    };
  }

  if (sec < 12.2) {
    // 镜 4（9.5–12.2s）：Drop 2 南侧高广角核爆对撞——左侧 26 格雪崩巨浪与右侧 20 格活体血肉墙正面轰碎于 x=817
    const u = smoothstep(9.5, 12.2, ct);
    return {
      pos: [lerp(808, 818, u), lerp(-626, -616, u), lerp(92, 86, u)],
      tgt: [819, -572, lerp(74, 82, u)],
      lens: lerp(19, 17.5, u),
      roll: lerp(-2.0, 2.8, u),
    };
  }

  // 镜 5（12.2–16.5s）：狂风暴雪与崩飞碎肉间动态侧跟拍，雪傀儡泰坦踏雪逼近血肉巨山
  const u = smoothstep(12.2, 16.5, ct);
  return {
    pos: [lerp(768, 784, u), lerp(-606, -618, u), lerp(68, 78, u)],
    tgt: [lerp(816, 828, u), -571, lerp(76, 86, u)],
    lens: lerp(19, 21, u),
    roll: lerp(1.5, -0.5, u),
  };
};

/** 第三幕最终机位（叠入按故事秒驱动的震屏偏移，画面与加载计划共用） */
export const act3CamAt = (sec: number): Cam => shakeCam(act3BaseCamAt(sec), sec, ACT3_IMPACTS);

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec) => [snowFleshTerrainView(act3CamAt(sec))],
});

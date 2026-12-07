// 第四幕（4-永冬封山）纯机位与地形视图模块（不引 React/Three，供加载计划与画面共用同一台机位）。
// - 6.40s 凝雪巨拳砸穿护核骨齿笼（10 帧打击停顿）、9.00s 紫核反扑轰碎半身（8 帧打击停顿）：动作按 actionSec 瞬定，镜头按均值滤波平滑放缓；
// - 11.90–12.30s 暴雪骤停真空定格：正面斜侧近中景从 [822, -584, 104] 凝视残破南瓜头 [835, -568, 104]；
// - 14.40–17.40s 尾声：保形样条（smoothRigSpline）由全景巍峨白雪山缓缓推进至山巅 ANCHORS.buriedSummit 半埋裂纹南瓜头。
import type { Cam, SplineKey } from '@engine/core/机位.ts';
import { smoothRigSpline } from '@engine/core/机位.ts';
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { hitStop, shakeCam, shakePresets, type HitStop, type Impact } from '@库/特效/震屏.ts';
import { ANCHORS } from '../../场景/雪原血肉坐标.ts';
import { snowFleshTerrainView } from '../../场景/雪原血肉视图.ts';
import seg from './段.ts';

/** 第四幕打击停顿表：6.40s 凝雪巨拳砸穿护核骨齿笼（10 帧）+ 9.00s 紫核反扑轰碎半身（8 帧） */
export const ACT4_STOPS: readonly HitStop[] = [
  { sec: 6.4, holdSec: 10 / 60 },
  { sec: 9.0, holdSec: 8 / 60 },
];

/** 故事秒 → 动作秒（停顿内角色动作瞬定，停顿后精准接续） */
export const act4ActionTime = (sec: number): number => hitStop(sec, ACT4_STOPS);

/** 故事秒 → 镜头缓走秒（照古城重做 12-05 定法：停顿窗前后 0.1s 均值滤波，镜头放慢不停死） */
export const act4CamTime = (sec: number): number => {
  const half = 6;
  const span = 0.1;
  let acc = 0;
  for (let i = -half; i <= half; i++) acc += hitStop(sec + (span * i) / half, ACT4_STOPS);
  return acc / (2 * half + 1);
};

/** 第四幕震屏冲击表：11.9–12.3s 真空定格与 14.4–17.4s 雪山尾声保持零抖动 */
export const ACT4_IMPACTS: readonly Impact[] = [
  { sec: 1.4, strength: 0.011, durationSec: 0.32, freq: 20, dir: [-0.4, 0.3, 0.85] },
  { sec: 4.45, ...shakePresets.heavy, dir: [-0.95, 0, 0.15] },
  { sec: 6.4, strength: 0.046, durationSec: 0.72, freq: 18, dir: [0.9, 0.15, -0.3] },
  { sec: 9.0, strength: 0.052, durationSec: 0.86, freq: 16, dir: [-0.92, -0.18, 0.25] },
  { sec: 12.32, strength: 0.058, durationSec: 1.02, freq: 14, dir: [0, 0, -1] },
];

const SUMMIT_X = ANCHORS.buriedSummit[0];
const SUMMIT_Y = ANCHORS.buriedSummit[1];
const SUMMIT_LOOK_Z = ANCHORS.buriedSummit[2] + 3.1;

// 尾声（14.4–17.4s）保形平滑推进样条：全景巍峨洁白雪山 → 掠过西雪脊 → 轻柔收束于山巅半埋裂纹南瓜头
const EPILOGUE_SPLINE: readonly SplineKey[] = [
  [14.4, { pos: [744, -620, 108], tgt: [856, -568, 116], lens: 19, roll: 0 }],
  [15.85, { pos: [812, -596, 138], tgt: [862, -567, 138.5], lens: 26, roll: 0 }],
  [17.4, { pos: [848, -578, 146.2], tgt: [SUMMIT_X, SUMMIT_Y, SUMMIT_LOOK_Z], lens: 36, roll: 0 }],
];

/** 第四幕基础机位（全部经实测高程与山体剖面校核，绝不穿模、不越轴） */
export const act4BaseCamAt = (sec: number): Cam => {
  const ct = act4CamTime(sec);

  if (sec < 4.4) {
    // 镜 1（0.0–4.4s）：高位大广角斜绕拍摄——百格体素雪龙卷吞噬血肉峭壁、实时冻碎强酸洪流！
    const u = smoothstep(0, 4.4, ct);
    return {
      pos: [lerp(776, 818, u), lerp(-626, -610, u), lerp(98, 112, u)],
      tgt: [lerp(824, 832, u), -570, lerp(88, 96, u)],
      lens: lerp(18.5, 20, u),
      roll: Math.sin(u * Math.PI) * 2.1,
    };
  }

  if (sec < 6.22) {
    // 镜 2a（4.4–6.22s）：低侧疾驰跟拍——雪傀儡泰坦硬顶吞星紫光射线，破风锥暴冲蓄起凝雪巨拳！
    const u = smoothstep(4.4, 6.22, ct);
    return {
      pos: [lerp(788, 814, u), lerp(-610, -604, u), lerp(76, 94, u)],
      tgt: [lerp(816, 836, u), -571, lerp(78, 96, u)],
      lens: lerp(20, 18.5, u),
      roll: -2.8,
    };
  }

  if (sec < 8.6) {
    // 镜 2b（6.22–8.6s）：西南高阔机位锁定山腹巨腔——凝雪巨拳凌空砸穿护核骨齿笼 + 裂屏 + 360° 霜脊钉岳！
    const u = smoothstep(6.22, 8.6, ct);
    return {
      pos: [lerp(804, 792, u), lerp(-612, -622, u), lerp(96, 102, u)],
      tgt: [838, -568, 96],
      lens: lerp(21, 18.5, u),
      roll: lerp(2.5, 0.5, u),
    };
  }

  if (sec < 11.9) {
    // 镜 3（8.6–11.9s）：悲壮逆转——紫核暴走反扑 18 条巨触手轰碎半身，雪傀儡残躯硬闯紫光死死抱核！
    const u = smoothstep(8.6, 11.9, ct);
    return {
      pos: [lerp(792, 804, u), lerp(-618, -606, u), lerp(92, 98, u)],
      tgt: [lerp(832, 838, u), lerp(-572, -568, u), lerp(88, 96, u)],
      lens: lerp(19.5, 22, u),
      roll: lerp(-3.2, 1.8, u),
    };
  }

  if (sec < 12.3) {
    // 镜 4（11.9–12.3s）：0.4 秒暴雪骤停真空定格——正面斜侧近中景 [822, -584, 104] 凝视残破南瓜头 [835, -568, 104]！
    const u = smoothstep(11.9, 12.3, sec);
    return {
      pos: [lerp(823.0, 821.0, u), lerp(-585.0, -583.0, u), lerp(103.8, 104.2, u)],
      tgt: [835, -568, 104],
      lens: lerp(19.5, 22.5, u),
      roll: 0,
    };
  }

  if (sec < 14.4) {
    // 镜 5（12.3–14.4s）：黑白剪影 RGB 撕裂冲击帧后大远景震撼见证暴雪云穹坍塌、4 波厚雪活埋三峰血肉巨山！
    const u = smoothstep(12.3, 14.4, sec);
    return {
      pos: [lerp(752, 744, u), lerp(-614, -620, u), lerp(88, 108, u)],
      tgt: [854, -568, lerp(104, 115, u)],
      lens: lerp(18.5, 19, u),
      roll: 0,
    };
  }

  // 镜 6（14.4–17.4s）：晴空雪山长眠尾声——由全景洁白雪山优雅推进至山巅半埋裂纹南瓜头
  return smoothRigSpline(EPILOGUE_SPLINE, sec, { startMode: 'moving', endMode: 'stop', tangentMode: 'monotone' });
};

/** 第四幕最终机位（叠入震屏偏移，画面与地形加载计划共用） */
export const act4CamAt = (sec: number): Cam => shakeCam(act4BaseCamAt(sec), sec, ACT4_IMPACTS);

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec) => [snowFleshTerrainView(act4CamAt(sec))],
});

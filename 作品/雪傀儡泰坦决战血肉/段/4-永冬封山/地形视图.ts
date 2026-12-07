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

// 尾声（14.4–17.4s）保形平滑推进样条：全景巍峨洁白雪山 → 留出宏阔山体轮廓 → 轻柔收束于山巅半埋裂纹南瓜头
const EPILOGUE_SPLINE: readonly SplineKey[] = [
  [14.4, { pos: [736, -624, 108], tgt: [858, -568, 118], lens: 18, roll: 0 }],
  [15.85, { pos: [792, -606, 134], tgt: [862, -567, 138.0], lens: 22, roll: 0 }],
  [17.4, { pos: [835, -586, 145.6], tgt: [SUMMIT_X, SUMMIT_Y, SUMMIT_LOOK_Z], lens: 29, roll: 0 }],
];

/** 第四幕基础机位（漫画分镜硬切留白：跳过施法前摇、击退翻滚与攀爬过渡，每切一镜直给最高张力结果画面！） */
export const act4BaseCamAt = (sec: number): Cam => {
  const ct = act4CamTime(sec);

  if (sec < 1.4) {
    // 画格 4A（0.0–1.4s）：硬切山腹巨口喷吐暗绿强酸胃液洪流席卷雪坡！
    const u = smoothstep(0, 1.4, ct);
    return {
      pos: [lerp(786, 794, u), lerp(-608, -604, u), lerp(90, 96, u)],
      tgt: [834, -569, lerp(96, 92, u)],
      lens: lerp(19.5, 20.5, u),
      roll: -1.4,
    };
  }

  if (sec < 4.4) {
    // 画格 4B（1.4–4.4s）：漫画硬切留白！跳过施法前摇，82 格 WinterElegy 体素雪龙卷已拔地吞山、将酸液实时冻成冰晶！
    const u = smoothstep(1.4, 4.4, ct);
    return {
      pos: [lerp(760, 788, u), lerp(-638, -626, u), lerp(102, 114, u)],
      tgt: [lerp(824, 834, u), -570, lerp(88, 96, u)],
      lens: lerp(18.5, 19.5, u),
      roll: Math.sin(u * Math.PI) * 1.6,
    };
  }

  if (sec < 6.4) {
    // 画格 4C（4.4–6.4s）：漫画硬切！吞星紫光等离子吐息轰出，雪傀儡泰坦已高举冰棘凝雪巨拳强顶紫光！
    const u = smoothstep(4.4, 6.4, ct);
    return {
      pos: [lerp(792, 808, u), lerp(-614, -608, u), lerp(82, 92, u)],
      tgt: [lerp(824, 834, u), -570, lerp(84, 94, u)],
      lens: lerp(19.5, 18.8, u),
      roll: -2.4,
    };
  }

  if (sec < 8.6) {
    // 画格 4D（6.4–8.6s）：漫画硬切结果！凝雪巨拳已深深砸穿护核骨齿笼，12 道 360° 霜脊冰刃拔地钉岳！
    const u = smoothstep(6.4, 8.6, ct);
    return {
      pos: [lerp(804, 792, u), lerp(-612, -622, u), lerp(96, 102, u)],
      tgt: [838, -568, 96],
      lens: lerp(21, 18.5, u),
      roll: lerp(2.2, 0.4, u),
    };
  }

  if (sec < 9.0) {
    // 画格 4E-1（8.6–9.0s）：硬切紧逼暴露的深紫本源核——160 条再生恶脉疯狂倒灌狂暴闪耀！
    const u = smoothstep(8.6, 9.0, ct);
    return {
      pos: [lerp(818, 814, u), lerp(-592, -590, u), lerp(100, 102, u)],
      tgt: [842, -568, 102],
      lens: lerp(25, 28, u),
      roll: 1.5,
    };
  }

  if (sec < 10.8) {
    // 画格 4E-2（9.0–10.8s）：漫画硬切悲壮逆转结果！18 条紫红巨触手撕裂苍穹，泰坦右臂与半肩已当场崩碎！
    const u = smoothstep(9.0, 10.8, ct);
    return {
      pos: [lerp(792, 800, u), lerp(-618, -610, u), lerp(92, 97, u)],
      tgt: [832, -571, lerp(90, 94, u)],
      lens: lerp(19.5, 20.5, u),
      roll: lerp(-3.0, -1.2, u),
    };
  }

  if (sec < 11.9) {
    // 画格 4F-1（10.8–11.9s）：漫画硬切留白！跳过缓慢攀爬，残躯泰坦已用仅存左臂死死抱住山腹暴走紫核！
    const u = smoothstep(10.8, 11.9, ct);
    return {
      pos: [lerp(802, 808, u), lerp(-606, -600, u), lerp(96, 100, u)],
      tgt: [838, -568, 98],
      lens: lerp(21.5, 23, u),
      roll: 0.8,
    };
  }

  if (sec < 12.3) {
    // 画格 4F-2（11.9–12.3s）：0.4 秒暴雪骤停真空定格——正面斜侧特写焦橙裂纹南瓜头，冰蓝独眼回光返照！
    const u = smoothstep(11.9, 12.3, sec);
    return {
      pos: [lerp(823.0, 821.0, u), lerp(-585.0, -583.0, u), lerp(103.8, 104.2, u)],
      tgt: [835, -568, 104],
      lens: lerp(19.5, 22.5, u),
      roll: 0,
    };
  }

  if (sec < 14.4) {
    // 画格 4G-1/2（12.3–14.4s）：3 帧黑白 RGB 冲击帧后大远景震撼见证 4 波厚雪活埋三峰血肉巨山！
    const u = smoothstep(12.3, 14.4, sec);
    return {
      pos: [lerp(752, 744, u), lerp(-614, -620, u), lerp(88, 108, u)],
      tgt: [854, -568, lerp(104, 115, u)],
      lens: lerp(18.5, 19, u),
      roll: 0,
    };
  }

  // 画格 4G-3（14.4–17.4s）：晴空雪山长眠尾声——由宏伟洁白雪山全景轻柔推至山巅半埋裂纹南瓜头
  return smoothRigSpline(EPILOGUE_SPLINE, sec, { startMode: 'moving', endMode: 'stop', tangentMode: 'monotone' });
};

/** 第四幕最终机位（叠入震屏偏移，画面与地形加载计划共用） */
export const act4CamAt = (sec: number): Cam => shakeCam(act4BaseCamAt(sec), sec, ACT4_IMPACTS);

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec) => [snowFleshTerrainView(act4CamAt(sec))],
});
